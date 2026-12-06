#include "napi/native_api.h"

#include <atomic>
#include <chrono>
#include <condition_variable>
#include <cstdint>
#include <dlfcn.h>
#include <exception>
#include <memory>
#include <mutex>
#include <string>
#include <thread>
#include <utility>
#include <vector>

namespace {

constexpr size_t EVENT_QUEUE_CAPACITY = 256;
constexpr size_t MAX_REQUEST_BYTES = 1024 * 1024;
constexpr int64_t CLOSE_TIMEOUT_MS = 15000;
constexpr double RECEIVE_TIMEOUT_SECONDS = 0.1;

int64_t MonotonicMilliseconds()
{
    return std::chrono::duration_cast<std::chrono::milliseconds>(
        std::chrono::steady_clock::now().time_since_epoch()).count();
}

// Resolve only the stable C ABI, so neither TDLib headers nor a link-time
// dependency are needed for an offline/demo HAP.
struct TdApi {
    using Create = void *(*)();
    using Send = void (*)(void *, const char *);
    using Receive = const char *(*)(void *, double);
    using Destroy = void (*)(void *);

    void *library = nullptr;
    Create create = nullptr;
    Send send = nullptr;
    Receive receive = nullptr;
    Destroy destroy = nullptr;

    ~TdApi()
    {
        if (library != nullptr) {
            dlclose(library);
        }
    }

    static std::shared_ptr<TdApi> Load(std::string &error)
    {
        auto api = std::make_shared<TdApi>();
        api->library = dlopen("libtdjson.so", RTLD_NOW | RTLD_LOCAL);
        if (api->library == nullptr) {
            const char *detail = dlerror();
            error = "Cannot load libtdjson.so: ";
            error += detail == nullptr ? "unknown loader error" : detail;
            return nullptr;
        }
        api->create = reinterpret_cast<Create>(dlsym(api->library, "td_json_client_create"));
        api->send = reinterpret_cast<Send>(dlsym(api->library, "td_json_client_send"));
        api->receive = reinterpret_cast<Receive>(dlsym(api->library, "td_json_client_receive"));
        api->destroy = reinterpret_cast<Destroy>(dlsym(api->library, "td_json_client_destroy"));
        if (api->create == nullptr || api->send == nullptr ||
            api->receive == nullptr || api->destroy == nullptr) {
            error = "libtdjson.so is missing the legacy TDLib JSON client symbols";
            return nullptr;
        }
        return api;
    }
};

// Read a JSON string without mistaking escaped quotes/braces inside message
// text for object members. Only unescaped TDLib discriminator strings matter.
bool ReadJsonString(const std::string &json, size_t &position, std::string &value)
{
    value.clear();
    if (position >= json.size() || json[position] != '"') {
        return false;
    }
    ++position;
    while (position < json.size()) {
        char character = json[position++];
        if (character == '"') {
            return true;
        }
        if (character == '\\') {
            if (position >= json.size()) {
                return false;
            }
            // Escaped values cannot equal the ASCII discriminators below.
            value.push_back('\\');
            value.push_back(json[position++]);
        } else {
            value.push_back(character);
        }
    }
    return false;
}

void SkipWhitespace(const std::string &json, size_t &position)
{
    while (position < json.size() && (json[position] == ' ' ||
        json[position] == '\n' || json[position] == '\r' || json[position] == '\t')) {
        ++position;
    }
}

bool HasObjectType(const std::string &json, const std::string &expected, int expectedDepth)
{
    int depth = 0;
    size_t position = 0;
    while (position < json.size()) {
        char character = json[position];
        if (character == '{') {
            ++depth;
            ++position;
        } else if (character == '}') {
            --depth;
            ++position;
        } else if (character == '"') {
            std::string key;
            if (!ReadJsonString(json, position, key)) {
                return false;
            }
            SkipWhitespace(json, position);
            if (key != "@type" || depth != expectedDepth ||
                position >= json.size() || json[position] != ':') {
                continue;
            }
            ++position;
            SkipWhitespace(json, position);
            std::string value;
            if (ReadJsonString(json, position, value) && value == expected) {
                return true;
            }
        } else {
            ++position;
        }
    }
    return false;
}

bool IsClosedEvent(const std::string &json)
{
    return HasObjectType(json, "updateAuthorizationState", 1) &&
        HasObjectType(json, "authorizationStateClosed", 2);
}

struct Session {
    explicit Session(std::shared_ptr<TdApi> loadedApi) : api(std::move(loadedApi)) {}

    std::shared_ptr<TdApi> api;
    // clientMutex serializes send against taking the client for destruction.
    // The potentially expensive destroy call runs after releasing this mutex.
    std::mutex clientMutex;
    void *client = nullptr;
    std::atomic<bool> stopRequested {false};
    std::atomic<bool> abortRequested {false};
    std::atomic<int64_t> closeDeadline {0};

    // Every producer use/release of TSFN is under gate. Environment cleanup
    // removes it under this same gate; the native thread never uses it later.
    std::mutex gate;
    std::condition_variable changed;
    napi_threadsafe_function channel = nullptr;
    bool deliveryEnabled = true;
    bool nativeDone = false;
    size_t pendingEvents = 0;
    std::string error;

    void SetError(const std::string &message)
    {
        std::lock_guard<std::mutex> lock(gate);
        if (error.empty()) {
            error = message;
        }
    }

    void RequestStop()
    {
        if (!stopRequested.exchange(true)) {
            closeDeadline.store(MonotonicMilliseconds() + CLOSE_TIMEOUT_MS);
        }
        changed.notify_all();
    }

    bool CloseTimedOut() const
    {
        int64_t deadline = closeDeadline.load();
        return deadline != 0 && MonotonicMilliseconds() >= deadline;
    }

    void AbortDelivery()
    {
        abortRequested.store(true);
        RequestStop();
        std::lock_guard<std::mutex> lock(gate);
        deliveryEnabled = false;
        if (channel != nullptr) {
            napi_release_threadsafe_function(channel, napi_tsfn_abort);
            channel = nullptr;
        }
        changed.notify_all();
    }

    void ReleaseChannel()
    {
        std::lock_guard<std::mutex> lock(gate);
        if (channel != nullptr) {
            napi_release_threadsafe_function(channel, napi_tsfn_release);
            channel = nullptr;
        }
    }

    bool Deliver(std::string event)
    {
        auto payload = std::make_unique<std::string>(std::move(event));
        std::unique_lock<std::mutex> lock(gate);
        while (deliveryEnabled && channel != nullptr && !abortRequested.load()) {
            if (CloseTimedOut()) {
                if (error.empty()) {
                    error = "TDLIB_CLOSE_TIMEOUT: event delivery or TDLib close exceeded 15 seconds";
                }
                return false;
            }
            ++pendingEvents;
            napi_status status = napi_call_threadsafe_function(
                channel, payload.get(), napi_tsfn_nonblocking);
            if (status == napi_ok) {
                payload.release();
                return true;
            }
            --pendingEvents;
            if (status != napi_queue_full) {
                if (error.empty()) {
                    error = "TDLIB_EVENT_CHANNEL_FAILED: cannot dispatch a native update";
                }
                return false;
            }
            // Backpressure retains this same event. No later TDLib receive is
            // attempted until it fits, so updates keep their original order.
            changed.wait_for(lock, std::chrono::milliseconds(25));
        }
        return false;
    }

    void DestroyClient()
    {
        void *retired = nullptr;
        {
            std::lock_guard<std::mutex> lock(clientMutex);
            retired = client;
            client = nullptr;
        }
        if (retired != nullptr) {
            api->destroy(retired);
        }
    }

    void ReceiveLoop()
    {
        bool closeSent = false;
        try {
            while (!abortRequested.load()) {
                if (stopRequested.load() && !closeSent) {
                    std::lock_guard<std::mutex> lock(clientMutex);
                    if (client != nullptr) {
                        api->send(client, "{\"@type\":\"close\"}");
                    }
                    closeSent = true;
                }
                if (CloseTimedOut()) {
                    SetError("TDLIB_CLOSE_TIMEOUT: TDLib did not close within 15 seconds");
                    break;
                }
                const char *raw = api->receive(client, RECEIVE_TIMEOUT_SECONDS);
                if (raw == nullptr) {
                    continue;
                }
                // TDLib owns raw until the next receive on this thread.
                std::string event(raw);
                bool closed = IsClosedEvent(event);
                if (!Deliver(std::move(event)) || closed) {
                    break;
                }
            }
        } catch (const std::exception &failure) {
            SetError(std::string("TDLIB_RECEIVE_FAILED: ") + failure.what());
        } catch (...) {
            SetError("TDLIB_RECEIVE_FAILED: unknown native exception");
        }
        stopRequested.store(true);
        DestroyClient();
        ReleaseChannel();
        {
            std::lock_guard<std::mutex> lock(gate);
            nativeDone = true;
        }
        changed.notify_all();
    }
};

using SessionContext = std::shared_ptr<Session>;

void FinalizeChannel(napi_env, void *data, void *)
{
    delete static_cast<SessionContext *>(data);
}

void CallEvent(napi_env env, napi_value callback, void *context, void *data)
{
    std::unique_ptr<std::string> event(static_cast<std::string *>(data));
    auto session = *static_cast<SessionContext *>(context);
    bool deliver;
    {
        std::lock_guard<std::mutex> lock(session->gate);
        deliver = session->deliveryEnabled;
    }
    // Runtime shutdown can drain a TSFN with null env/callback. Always free
    // the event, but never invoke any Node-API on an absent environment.
    if (env != nullptr && callback != nullptr && deliver) {
        napi_value argument = nullptr;
        napi_value receiver = nullptr;
        napi_value result = nullptr;
        napi_status status = napi_create_string_utf8(env, event->data(), event->size(), &argument);
        if (status == napi_ok) {
            status = napi_get_undefined(env, &receiver);
        }
        if (status == napi_ok) {
            status = napi_call_function(env, receiver, callback, 1, &argument, &result);
        }
        if (status != napi_ok) {
            if (status == napi_pending_exception) {
                napi_value exception = nullptr;
                napi_get_and_clear_last_exception(env, &exception);
            }
            session->SetError("TDLIB_EVENT_CALLBACK_FAILED: onEvent must be synchronous and non-throwing");
            session->AbortDelivery();
        }
    }
    {
        std::lock_guard<std::mutex> lock(session->gate);
        if (session->pendingEvents > 0) {
            --session->pendingEvents;
        }
    }
    session->changed.notify_all();
}

struct BridgeState {
    std::atomic<bool> environmentAlive {true};
    std::shared_ptr<TdApi> api;
    std::shared_ptr<Session> session;
    napi_ref stopPromise = nullptr;
    bool stopping = false;
};

using BridgeContext = std::shared_ptr<BridgeState>;

void CleanupEnvironment(void *data)
{
    std::unique_ptr<BridgeContext> holder(static_cast<BridgeContext *>(data));
    auto state = *holder;
    state->environmentAlive.store(false);
    if (state->session != nullptr) {
        state->session->AbortDelivery();
    }
    // Do not join: TDLib destruction must never stall the ArkTS thread. The
    // detached receiver owns its Session until native-only cleanup finishes.
}

napi_value Undefined(napi_env env)
{
    napi_value result = nullptr;
    napi_get_undefined(env, &result);
    return result;
}

napi_value Throw(napi_env env, const char *code, const std::string &message)
{
    napi_throw_error(env, code, message.c_str());
    return nullptr;
}

std::shared_ptr<BridgeState> GetState(napi_env env, napi_callback_info info,
    size_t &argc, napi_value *arguments)
{
    void *data = nullptr;
    if (napi_get_cb_info(env, info, &argc, arguments, nullptr, &data) != napi_ok || data == nullptr) {
        Throw(env, "NATIVE_ARGUMENTS_FAILED", "Cannot read native function arguments");
        return nullptr;
    }
    return *static_cast<BridgeContext *>(data);
}

bool EnsureApi(const std::shared_ptr<BridgeState> &state, std::string &error)
{
    if (state->api == nullptr) {
        state->api = TdApi::Load(error);
    }
    return state->api != nullptr;
}

napi_value IsAvailable(napi_env env, napi_callback_info info)
{
    size_t argc = 0;
    auto state = GetState(env, info, argc, nullptr);
    if (state == nullptr) {
        return nullptr;
    }
    std::string error;
    napi_value result = nullptr;
    napi_get_boolean(env, EnsureApi(state, error), &result);
    return result;
}

napi_value Start(napi_env env, napi_callback_info info)
{
    size_t argc = 1;
    napi_value arguments[1] = {nullptr};
    auto state = GetState(env, info, argc, arguments);
    if (state == nullptr) {
        return nullptr;
    }
    napi_valuetype type = napi_undefined;
    if (argc != 1 || napi_typeof(env, arguments[0], &type) != napi_ok || type != napi_function) {
        return Throw(env, "INVALID_CALLBACK", "start requires one event callback");
    }
    if (state->session != nullptr || state->stopping) {
        return Throw(env, "TDLIB_ALREADY_STARTED", "Await stop() before starting another TDLib client");
    }
    std::string error;
    if (!EnsureApi(state, error)) {
        return Throw(env, "TDLIB_UNAVAILABLE", error);
    }
    auto session = std::make_shared<Session>(state->api);
    napi_value resourceName = nullptr;
    if (napi_create_string_utf8(env, "HarmogramTdEvents", NAPI_AUTO_LENGTH, &resourceName) != napi_ok) {
        return Throw(env, "NATIVE_CHANNEL_FAILED", "Cannot create TDLib event resource");
    }
    auto context = std::make_unique<SessionContext>(session);
    napi_status status = napi_create_threadsafe_function(env, arguments[0], nullptr,
        resourceName, EVENT_QUEUE_CAPACITY, 1, context.get(), FinalizeChannel,
        context.get(), CallEvent, &session->channel);
    if (status != napi_ok) {
        return Throw(env, "NATIVE_CHANNEL_FAILED", "Cannot create TDLib event channel");
    }
    context.release(); // Owned by the TSFN finalizer from here onward.
    session->client = state->api->create();
    if (session->client == nullptr) {
        session->AbortDelivery();
        return Throw(env, "TDLIB_CREATE_FAILED", "TDLib returned an empty client");
    }
    // Queue this before callers can submit credentials, database paths or messages.
    // The uncorrelated acknowledgement is deliberately ignored by TdClient.
    state->api->send(session->client,
        "{\"@type\":\"setLogVerbosityLevel\",\"new_verbosity_level\":0}");
    try {
        std::thread([session]() { session->ReceiveLoop(); }).detach();
    } catch (const std::exception &failure) {
        session->AbortDelivery();
        session->DestroyClient();
        return Throw(env, "NATIVE_THREAD_FAILED", failure.what());
    }
    if (state->stopPromise != nullptr) {
        napi_delete_reference(env, state->stopPromise);
        state->stopPromise = nullptr;
    }
    state->session = std::move(session);
    return Undefined(env);
}

napi_value Send(napi_env env, napi_callback_info info)
{
    size_t argc = 1;
    napi_value arguments[1] = {nullptr};
    auto state = GetState(env, info, argc, arguments);
    if (state == nullptr) {
        return nullptr;
    }
    napi_valuetype type = napi_undefined;
    if (argc != 1 || napi_typeof(env, arguments[0], &type) != napi_ok || type != napi_string) {
        return Throw(env, "INVALID_REQUEST", "send requires one JSON string");
    }
    size_t size = 0;
    if (napi_get_value_string_utf8(env, arguments[0], nullptr, 0, &size) != napi_ok ||
        size == 0 || size > MAX_REQUEST_BYTES) {
        return Throw(env, "INVALID_REQUEST", "TDLib request must contain 1 to 1048576 UTF-8 bytes");
    }
    std::vector<char> bytes(size + 1);
    size_t written = 0;
    if (napi_get_value_string_utf8(env, arguments[0], bytes.data(), bytes.size(), &written) != napi_ok ||
        written != size || std::string(bytes.data(), written).find('\0') != std::string::npos) {
        return Throw(env, "INVALID_REQUEST", "TDLib request contains an invalid or embedded NUL character");
    }
    auto session = state->session;
    if (session == nullptr || session->stopRequested.load()) {
        return Throw(env, "TDLIB_NOT_RUNNING", "Start TDLib before sending a request");
    }
    std::lock_guard<std::mutex> lock(session->clientMutex);
    if (session->client == nullptr || session->stopRequested.load()) {
        return Throw(env, "TDLIB_NOT_RUNNING", "TDLib is stopping or closed");
    }
    session->api->send(session->client, bytes.data());
    return Undefined(env);
}

struct StopWork {
    std::shared_ptr<BridgeState> state;
    std::shared_ptr<Session> session;
    napi_deferred deferred = nullptr;
    napi_async_work work = nullptr;
    std::string error;
};

void WaitForStop(napi_env, void *data)
{
    auto *work = static_cast<StopWork *>(data);
    std::unique_lock<std::mutex> lock(work->session->gate);
    work->session->changed.wait(lock, [work]() {
        return work->session->nativeDone &&
            (work->session->pendingEvents == 0 || !work->session->deliveryEnabled);
    });
    work->error = work->session->error;
}

void CompleteStop(napi_env env, napi_status status, void *data)
{
    std::unique_ptr<StopWork> work(static_cast<StopWork *>(data));
    if (env == nullptr || !work->state->environmentAlive.load()) {
        return;
    }
    work->state->stopping = false;
    if (work->state->session == work->session) {
        work->state->session.reset();
    }
    if (status != napi_ok && work->error.empty()) {
        work->error = "Native stop task was cancelled";
    }
    if (work->error.empty()) {
        napi_resolve_deferred(env, work->deferred, Undefined(env));
    } else {
        napi_value message = nullptr;
        napi_value error = nullptr;
        napi_create_string_utf8(env, work->error.c_str(), NAPI_AUTO_LENGTH, &message);
        napi_create_error(env, nullptr, message, &error);
        napi_reject_deferred(env, work->deferred, error);
    }
    napi_delete_async_work(env, work->work);
}

napi_value Stop(napi_env env, napi_callback_info info)
{
    size_t argc = 0;
    auto state = GetState(env, info, argc, nullptr);
    if (state == nullptr) {
        return nullptr;
    }
    if (state->stopPromise != nullptr) {
        napi_value previous = nullptr;
        napi_get_reference_value(env, state->stopPromise, &previous);
        return previous;
    }
    napi_value promise = nullptr;
    napi_deferred deferred = nullptr;
    if (napi_create_promise(env, &deferred, &promise) != napi_ok) {
        return Throw(env, "NATIVE_STOP_FAILED", "Cannot create stop promise");
    }
    if (state->session == nullptr) {
        napi_resolve_deferred(env, deferred, Undefined(env));
        return promise;
    }
    auto work = std::make_unique<StopWork>();
    work->state = state;
    work->session = state->session;
    work->deferred = deferred;
    napi_value resourceName = nullptr;
    napi_status status = napi_create_string_utf8(env, "HarmogramTdStop", NAPI_AUTO_LENGTH, &resourceName);
    if (status == napi_ok) {
        status = napi_create_async_work(env, nullptr, resourceName, WaitForStop,
            CompleteStop, work.get(), &work->work);
    }
    if (status == napi_ok) {
        status = napi_create_reference(env, promise, 1, &state->stopPromise);
    }
    if (status == napi_ok) {
        status = napi_queue_async_work(env, work->work);
    }
    if (status != napi_ok) {
        if (work->work != nullptr) {
            napi_delete_async_work(env, work->work);
        }
        if (state->stopPromise != nullptr) {
            napi_delete_reference(env, state->stopPromise);
            state->stopPromise = nullptr;
        }
        return Throw(env, "NATIVE_STOP_FAILED", "Cannot schedule asynchronous TDLib cleanup");
    }
    state->stopping = true;
    state->session->RequestStop();
    work.release();
    return promise;
}

napi_value Init(napi_env env, napi_value exports)
{
    auto holder = std::make_unique<BridgeContext>(std::make_shared<BridgeState>());
    if (napi_add_env_cleanup_hook(env, CleanupEnvironment, holder.get()) != napi_ok) {
        return Throw(env, "NATIVE_INIT_FAILED", "Cannot register native environment cleanup");
    }
    BridgeContext *context = holder.release();
    napi_property_descriptor properties[] = {
        {"start", nullptr, Start, nullptr, nullptr, nullptr, napi_default, context},
        {"send", nullptr, Send, nullptr, nullptr, nullptr, napi_default, context},
        {"stop", nullptr, Stop, nullptr, nullptr, nullptr, napi_default, context},
        {"isAvailable", nullptr, IsAvailable, nullptr, nullptr, nullptr, napi_default, context}
    };
    if (napi_define_properties(env, exports, sizeof(properties) / sizeof(properties[0]), properties) != napi_ok) {
        return Throw(env, "NATIVE_INIT_FAILED", "Cannot expose native bridge functions");
    }
    return exports;
}

napi_module MODULE = {1, 0, nullptr, Init, "harmogram", nullptr, {nullptr}};

} // namespace

extern "C" __attribute__((constructor)) void RegisterHarmogramModule()
{
    napi_module_register(&MODULE);
}
