// Test-only shim. This is NOT a HarmonyOS SDK header or ABI compatibility layer.
#pragma once
#include <cstddef>

using napi_env = void *;
using napi_value = void *;
using napi_callback_info = void *;
using napi_ref = void *;
using napi_deferred = void *;
using napi_async_work = void *;
using napi_threadsafe_function = void *;
enum napi_status { napi_ok, napi_generic_failure, napi_pending_exception, napi_queue_full };
enum napi_valuetype { napi_undefined, napi_function, napi_string };
enum napi_threadsafe_function_release_mode { napi_tsfn_release, napi_tsfn_abort };
enum napi_threadsafe_function_call_mode { napi_tsfn_nonblocking };
enum napi_property_attributes { napi_default };
constexpr size_t NAPI_AUTO_LENGTH = static_cast<size_t>(-1);
using napi_callback = napi_value (*)(napi_env, napi_callback_info);
struct napi_module {
    int nm_version;
    unsigned int nm_flags;
    const char *nm_filename;
    napi_value (*nm_register_func)(napi_env, napi_value);
    const char *nm_modname;
    void *nm_priv;
    void *reserved[4];
};
inline void napi_module_register(napi_module *) {}
struct napi_property_descriptor {
    const char *utf8name;
    napi_value name;
    napi_callback method;
    void *getter;
    void *setter;
    napi_value value;
    napi_property_attributes attributes;
    void *data;
};
using napi_finalize = void (*)(napi_env, void *, void *);
using napi_threadsafe_function_call_js = void (*)(napi_env, napi_value, void *, void *);
using napi_async_execute_callback = void (*)(napi_env, void *);
using napi_async_complete_callback = void (*)(napi_env, napi_status, void *);

napi_status napi_call_threadsafe_function(napi_threadsafe_function, void *, napi_threadsafe_function_call_mode);
napi_status napi_release_threadsafe_function(napi_threadsafe_function, napi_threadsafe_function_release_mode);

// Unused ArkTS export APIs fail explicitly in this native lifecycle harness.
inline napi_status napi_create_string_utf8(napi_env, const char *, size_t, napi_value *) { return napi_generic_failure; }
inline napi_status napi_get_undefined(napi_env, napi_value *) { return napi_generic_failure; }
inline napi_status napi_call_function(napi_env, napi_value, napi_value, size_t, const napi_value *, napi_value *) { return napi_generic_failure; }
inline napi_status napi_get_and_clear_last_exception(napi_env, napi_value *) { return napi_generic_failure; }
inline napi_status napi_throw_error(napi_env, const char *, const char *) { return napi_generic_failure; }
inline napi_status napi_get_cb_info(napi_env, napi_callback_info, size_t *, napi_value *, napi_value *, void **) { return napi_generic_failure; }
inline napi_status napi_get_boolean(napi_env, bool, napi_value *) { return napi_generic_failure; }
inline napi_status napi_typeof(napi_env, napi_value, napi_valuetype *) { return napi_generic_failure; }
inline napi_status napi_create_threadsafe_function(napi_env, napi_value, napi_value, napi_value, size_t, size_t,
    void *, napi_finalize, void *, napi_threadsafe_function_call_js, napi_threadsafe_function *) { return napi_generic_failure; }
inline napi_status napi_delete_reference(napi_env, napi_ref) { return napi_generic_failure; }
inline napi_status napi_get_value_string_utf8(napi_env, napi_value, char *, size_t, size_t *) { return napi_generic_failure; }
inline napi_status napi_resolve_deferred(napi_env, napi_deferred, napi_value) { return napi_generic_failure; }
inline napi_status napi_reject_deferred(napi_env, napi_deferred, napi_value) { return napi_generic_failure; }
inline napi_status napi_create_error(napi_env, napi_value, napi_value, napi_value *) { return napi_generic_failure; }
inline napi_status napi_delete_async_work(napi_env, napi_async_work) { return napi_generic_failure; }
inline napi_status napi_get_reference_value(napi_env, napi_ref, napi_value *) { return napi_generic_failure; }
inline napi_status napi_create_promise(napi_env, napi_deferred *, napi_value *) { return napi_generic_failure; }
inline napi_status napi_create_async_work(napi_env, napi_value, napi_value, napi_async_execute_callback,
    napi_async_complete_callback, void *, napi_async_work *) { return napi_generic_failure; }
inline napi_status napi_create_reference(napi_env, napi_value, unsigned int, napi_ref *) { return napi_generic_failure; }
inline napi_status napi_queue_async_work(napi_env, napi_async_work) { return napi_generic_failure; }
inline napi_status napi_add_env_cleanup_hook(napi_env, void (*)(void *), void *) { return napi_generic_failure; }
inline napi_status napi_define_properties(napi_env, napi_value, size_t, const napi_property_descriptor *) { return napi_generic_failure; }
