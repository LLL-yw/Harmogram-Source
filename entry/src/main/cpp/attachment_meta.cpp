#include "napi/native_api.h"
#include "multimedia/player_framework/native_avsource.h"
#include "multimedia/player_framework/native_avformat.h"
#include "multimedia/player_framework/native_avcodec_base.h"
#include <atomic>
#include <cmath>
#include <memory>
#include <new>
#include <string>
#include <sys/stat.h>
#include <unistd.h>

namespace {
std::atomic<unsigned> activeJobs{0};
struct SourceDeleter { void operator()(OH_AVSource *value) const { if (value) OH_AVSource_Destroy(value); } };
struct FormatDeleter { void operator()(OH_AVFormat *value) const { if (value) OH_AVFormat_Destroy(value); } };
using Source = std::unique_ptr<OH_AVSource, SourceDeleter>;
using Format = std::unique_ptr<OH_AVFormat, FormatDeleter>;
struct Job {
    int fd = -1;
    int64_t size = 0;
    bool h264 = false;
    std::string error;
    napi_async_work work = nullptr;
    napi_deferred deferred = nullptr;
    ~Job() { if (fd >= 0) close(fd); activeJobs.fetch_sub(1); }
};

void Inspect(napi_env, void *data)
{
    auto &job = *static_cast<Job *>(data);
    try {
        Source source(OH_AVSource_CreateWithFD(job.fd, 0, job.size));
        if (!source) { job.error = "Cannot parse video source"; return; }
        Format format(OH_AVSource_GetSourceFormat(source.get()));
        int32_t count = 0;
        if (!format || !OH_AVFormat_GetIntValue(format.get(), OH_MD_KEY_TRACK_COUNT, &count) || count < 1 || count > 64) {
            job.error = "Invalid media track count"; return;
        }
        unsigned videoTracks = 0;
        for (int32_t index = 0; index < count; ++index) {
            Format track(OH_AVSource_GetTrackFormat(source.get(), static_cast<uint32_t>(index)));
            const char *mime = nullptr;
            if (!track || !OH_AVFormat_GetStringValue(track.get(), OH_MD_KEY_CODEC_MIME, &mime) || !mime) continue;
            const std::string codec(mime);
            if (codec.compare(0, 6, "video/") == 0) {
                ++videoTracks;
                if (codec != "video/avc") { job.h264 = false; return; }
            }
        }
        job.h264 = videoTracks == 1;
    } catch (...) { job.error = "Video inspection failed"; }
}

void Complete(napi_env env, napi_status status, void *data)
{
    std::unique_ptr<Job> job(static_cast<Job *>(data));
    if (status != napi_ok && job->error.empty()) job->error = "Video inspection canceled";
    napi_value result = nullptr;
    if (job->error.empty()) {
        if (napi_get_boolean(env, job->h264, &result) == napi_ok) napi_resolve_deferred(env, job->deferred, result);
    } else {
        napi_value message = nullptr;
        if (napi_create_string_utf8(env, job->error.c_str(), NAPI_AUTO_LENGTH, &message) == napi_ok &&
            napi_create_error(env, nullptr, message, &result) == napi_ok) napi_reject_deferred(env, job->deferred, result);
    }
    napi_delete_async_work(env, job->work);
}

napi_value ProbeH264(napi_env env, napi_callback_info info)
{
    size_t argc = 2;
    napi_value args[2] = {nullptr, nullptr};
    int32_t fd = -1;
    double size = 0;
    if (napi_get_cb_info(env, info, &argc, args, nullptr, nullptr) != napi_ok || argc != 2 ||
        napi_get_value_int32(env, args[0], &fd) != napi_ok || fd < 0 ||
        napi_get_value_double(env, args[1], &size) != napi_ok || !std::isfinite(size) || size < 1 || size > 256.0 * 1024 * 1024 || std::floor(size) != size) {
        napi_throw_type_error(env, nullptr, "Invalid video file descriptor or size"); return nullptr;
    }
    const unsigned previous = activeJobs.fetch_add(1);
    if (previous >= 2) { activeJobs.fetch_sub(1); napi_throw_error(env, nullptr, "Too many video inspections"); return nullptr; }
    auto job = std::unique_ptr<Job>(new (std::nothrow) Job());
    if (!job) { activeJobs.fetch_sub(1); napi_throw_error(env, nullptr, "Cannot allocate video inspection"); return nullptr; }
    job->fd = dup(fd); job->size = static_cast<int64_t>(size);
    struct stat fileStat{};
    if (job->fd < 0 || fstat(job->fd, &fileStat) != 0 || !S_ISREG(fileStat.st_mode) || fileStat.st_size != job->size) {
        napi_throw_error(env, nullptr, "Video source must be a complete regular file"); return nullptr;
    }
    napi_value promise = nullptr, resourceName = nullptr;
    if (napi_create_promise(env, &job->deferred, &promise) != napi_ok ||
        napi_create_string_utf8(env, "HarmogramVideoInspection", NAPI_AUTO_LENGTH, &resourceName) != napi_ok ||
        napi_create_async_work(env, nullptr, resourceName, Inspect, Complete, job.get(), &job->work) != napi_ok ||
        napi_queue_async_work(env, job->work) != napi_ok) {
        if (job->work) napi_delete_async_work(env, job->work);
        napi_throw_error(env, nullptr, "Cannot schedule video inspection"); return nullptr;
    }
    job.release(); return promise;
}
napi_value Init(napi_env env, napi_value exports)
{
    napi_property_descriptor property = {"probeH264", nullptr, ProbeH264, nullptr, nullptr, nullptr, napi_default, nullptr};
    if (napi_define_properties(env, exports, 1, &property) != napi_ok) return nullptr;
    return exports;
}
napi_module module = {1, 0, nullptr, Init, "attachmentmeta", nullptr, {nullptr}};
}
extern "C" __attribute__((constructor)) void RegisterAttachmentMetaModule() { napi_module_register(&module); }
