// Compile ONLY as a host test with -I tests/host-stubs. Never add to the HAP.
#if defined(_MSC_VER) && !defined(__clang__)
// Module registration is outside this harness; MSVC has no GNU constructor
// attribute. This shim affects this host test translation unit only.
#define __attribute__(attributes)
#endif
#include "../harmogram.cpp"
#include <cassert>
#include <deque>
#include <iostream>

struct FakeChannel {
    std::mutex mutex;
    std::deque<void *> queue;
    bool released = false;
    bool aborted = false;
    int callsAfterRelease = 0;
};

struct FakeClient {
    std::mutex mutex;
    std::deque<std::string> incoming;
    std::string received;
    std::atomic<int> receives {0};
    std::atomic<int> closes {0};
};

const std::string CLOSED = "{\"@type\":\"updateAuthorizationState\",\"authorization_state\":{\"@type\":\"authorizationStateClosed\"}}";
bool libraryAvailable = true;
bool symbolsAvailable = true;
std::atomic<int> destroys {0};

void *FakeCreate() { return new FakeClient(); }
void FakeSend(void *opaque, const char *request)
{
    auto *client = static_cast<FakeClient *>(opaque);
    if (std::string(request) == "{\"@type\":\"close\"}") {
        std::lock_guard<std::mutex> lock(client->mutex);
        ++client->closes;
        client->incoming.push_back(CLOSED);
    }
}
const char *FakeReceive(void *opaque, double)
{
    auto *client = static_cast<FakeClient *>(opaque);
    ++client->receives;
    {
        std::lock_guard<std::mutex> lock(client->mutex);
        if (!client->incoming.empty()) {
            client->received = std::move(client->incoming.front());
            client->incoming.pop_front();
            return client->received.c_str();
        }
    }
    std::this_thread::sleep_for(std::chrono::milliseconds(1));
    return nullptr;
}
void FakeDestroy(void *opaque) { ++destroys; delete static_cast<FakeClient *>(opaque); }

void *dlopen(const char *, int) { return libraryAvailable ? reinterpret_cast<void *>(1) : nullptr; }
void *dlsym(void *, const char *name)
{
    if (!symbolsAvailable) { return nullptr; }
    std::string symbol(name);
    if (symbol == "td_json_client_create") { return reinterpret_cast<void *>(FakeCreate); }
    if (symbol == "td_json_client_send") { return reinterpret_cast<void *>(FakeSend); }
    if (symbol == "td_json_client_receive") { return reinterpret_cast<void *>(FakeReceive); }
    if (symbol == "td_json_client_destroy") { return reinterpret_cast<void *>(FakeDestroy); }
    return nullptr;
}
int dlclose(void *) { return 0; }
const char *dlerror() { return "host test: missing shared library"; }

napi_status napi_call_threadsafe_function(napi_threadsafe_function opaque, void *event,
    napi_threadsafe_function_call_mode)
{
    auto *channel = static_cast<FakeChannel *>(opaque);
    std::lock_guard<std::mutex> lock(channel->mutex);
    if (channel->released) { ++channel->callsAfterRelease; return napi_generic_failure; }
    if (channel->queue.size() >= EVENT_QUEUE_CAPACITY) { return napi_queue_full; }
    channel->queue.push_back(event);
    return napi_ok;
}
napi_status napi_release_threadsafe_function(napi_threadsafe_function opaque,
    napi_threadsafe_function_release_mode mode)
{
    auto *channel = static_cast<FakeChannel *>(opaque);
    std::lock_guard<std::mutex> lock(channel->mutex);
    assert(!channel->released);
    channel->released = true;
    channel->aborted = mode == napi_tsfn_abort;
    return napi_ok;
}

template <typename Predicate> void Await(Predicate predicate)
{
    auto end = std::chrono::steady_clock::now() + std::chrono::seconds(5);
    while (!predicate()) {
        assert(std::chrono::steady_clock::now() < end);
        std::this_thread::sleep_for(std::chrono::milliseconds(1));
    }
}

std::shared_ptr<Session> NewSession(FakeChannel &channel)
{
    std::string error;
    auto api = TdApi::Load(error);
    assert(api != nullptr);
    auto session = std::make_shared<Session>(api);
    session->client = api->create();
    session->channel = &channel;
    return session;
}

bool NativeDone(const std::shared_ptr<Session> &session)
{
    std::lock_guard<std::mutex> lock(session->gate);
    return session->nativeDone;
}

size_t QueueSize(FakeChannel &channel)
{
    std::lock_guard<std::mutex> lock(channel.mutex);
    return channel.queue.size();
}

bool Consume(FakeChannel &channel, SessionContext &session, std::vector<std::string> &events)
{
    void *event = nullptr;
    {
        std::lock_guard<std::mutex> lock(channel.mutex);
        if (channel.queue.empty()) { return false; }
        event = channel.queue.front();
        channel.queue.pop_front();
    }
    events.push_back(*static_cast<std::string *>(event));
    CallEvent(nullptr, nullptr, &session, event);
    return true;
}

void TestLoaderAndClosedDetection()
{
    std::string error;
    libraryAvailable = false;
    assert(TdApi::Load(error) == nullptr);
    assert(error.find("Cannot load") != std::string::npos);
    libraryAvailable = true;
    symbolsAvailable = false;
    assert(TdApi::Load(error) == nullptr);
    symbolsAvailable = true;
    assert(IsClosedEvent(CLOSED));
    assert(IsClosedEvent("{ \"@type\" : \"updateAuthorizationState\", \"authorization_state\" : { \"@type\" : \"authorizationStateClosed\" }}"));
    assert(!IsClosedEvent("{\"@type\":\"updateNewMessage\",\"text\":\"\\\"@type\\\":\\\"authorizationStateClosed\\\"\"}"));
    std::cout << "PASS missing library/symbols and closed event parsing\n";
}

void TestOrderedBackpressure()
{
    FakeChannel channel;
    auto session = NewSession(channel);
    auto *client = static_cast<FakeClient *>(session->client);
    for (int index = 0; index < 600; ++index) { client->incoming.push_back(std::to_string(index)); }
    client->incoming.push_back(CLOSED);
    std::thread receiver([session]() { session->ReceiveLoop(); });
    Await([&]() { return QueueSize(channel) == EVENT_QUEUE_CAPACITY; });
    std::this_thread::sleep_for(std::chrono::milliseconds(50));
    assert(client->receives.load() <= static_cast<int>(EVENT_QUEUE_CAPACITY + 1));
    std::vector<std::string> events;
    Await([&]() {
        while (Consume(channel, session, events)) {}
        return NativeDone(session) && QueueSize(channel) == 0;
    });
    receiver.join();
    assert(events.size() == 601);
    for (int index = 0; index < 600; ++index) { assert(events[index] == std::to_string(index)); }
    assert(events.back() == CLOSED);
    assert(session->pendingEvents == 0 && session->error.empty());
    assert(channel.callsAfterRelease == 0);
    std::cout << "PASS 600 updates stay ordered; queue full applies backpressure\n";
}

void TestStopWaitsForCallbacks()
{
    FakeChannel channel;
    auto session = NewSession(channel);
    std::thread receiver([session]() { session->ReceiveLoop(); });
    session->RequestStop();
    Await([&]() { return NativeDone(session); });
    assert(QueueSize(channel) == 1);
    StopWork work;
    work.session = session;
    std::atomic<bool> stopFinished {false};
    std::thread waiter([&]() { WaitForStop(nullptr, &work); stopFinished.store(true); });
    std::this_thread::sleep_for(std::chrono::milliseconds(30));
    assert(!stopFinished.load());
    std::vector<std::string> events;
    assert(Consume(channel, session, events));
    waiter.join();
    receiver.join();
    assert(stopFinished.load() && work.error.empty() && events.front() == CLOSED);
    std::cout << "PASS close sends final authorization state; stop waits for delivery\n";
}

void TestEnvironmentCleanupWhileFull()
{
    FakeChannel channel;
    auto session = NewSession(channel);
    auto *client = static_cast<FakeClient *>(session->client);
    for (int index = 0; index < 600; ++index) { client->incoming.push_back(std::to_string(index)); }
    std::thread receiver([session]() { session->ReceiveLoop(); });
    Await([&]() { return QueueSize(channel) == EVENT_QUEUE_CAPACITY; });
    auto state = std::make_shared<BridgeState>();
    state->session = session;
    CleanupEnvironment(new BridgeContext(state));
    Await([&]() { return NativeDone(session); });
    receiver.join();
    std::vector<std::string> events;
    while (Consume(channel, session, events)) {}
    assert(!state->environmentAlive.load() && channel.aborted);
    assert(channel.callsAfterRelease == 0 && session->pendingEvents == 0);
    std::cout << "PASS cleanup wakes full queue; receiver stops using released TSFN\n";
}

void TestCloseTimeout()
{
    FakeChannel channel;
    auto session = NewSession(channel);
    session->stopRequested.store(true);
    session->closeDeadline.store(MonotonicMilliseconds() - 1);
    std::thread receiver([session]() { session->ReceiveLoop(); });
    receiver.join();
    assert(NativeDone(session));
    assert(session->error.find("TDLIB_CLOSE_TIMEOUT") == 0);
    std::cout << "PASS close timeout reports failure and destroys client\n";
}

int main()
{
    TestLoaderAndClosedDetection();
    TestOrderedBackpressure();
    TestStopWaitsForCallbacks();
    TestEnvironmentCleanupWhileFull();
    TestCloseTimeout();
    assert(destroys.load() == 4);
    std::cout << "All host native lifecycle checks passed. HarmonyOS ABI remains unverified.\n";
}
