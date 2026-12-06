// Test-only loader declarations; the harness supplies a fake C ABI.
#pragma once
constexpr int RTLD_NOW = 2;
constexpr int RTLD_LOCAL = 0;
void *dlopen(const char *, int);
void *dlsym(void *, const char *);
int dlclose(void *);
const char *dlerror();
