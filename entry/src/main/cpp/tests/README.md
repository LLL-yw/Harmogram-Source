# Host native lifecycle checks

This harness includes the real bridge source and supplies test-only N-API and
TDLib loader shims. It checks event ordering and queue backpressure, graceful
close and pending callback drain, cleanup during saturation, missing binaries,
and close timeout. It does not check HarmonyOS ABI compatibility, ArkTS exports,
HAP packaging, the actual N-API scheduler, or real Telegram connections.

From the repository root, with a C++ compiler supporting threads:

```sh
g++ -std=c++17 -Wall -Wextra -Wpedantic -pthread -I entry/src/main/cpp/tests/host-stubs entry/src/main/cpp/tests/native_lifecycle_test.cpp -o native-lifecycle-test
./native-lifecycle-test
```

On this Windows machine, the installed MinGW 4.9 lacks `std::thread` support,
and the SDK Clang is too old for the installed MSVC standard library. Use the
installed MSVC compiler from a Developer PowerShell instead:

```powershell
cl /nologo /std:c++17 /EHsc /W4 /Ientry/src/main/cpp/tests/host-stubs `
  entry/src/main/cpp/tests/native_lifecycle_test.cpp `
  /Fedist/runtime-tests/native-lifecycle-0.42.exe `
  /Fodist/runtime-tests/native-lifecycle-0.42.obj
./dist/runtime-tests/native-lifecycle-0.42.exe
```

All five checks passed with MSVC on 2026-10-17. The harness ignores the GNU
constructor attribute under MSVC because it does not exercise module
registration. This shim exists only in the host test translation unit.
It does not change production bridge code or the HarmonyOS include path.
The final message refers to the scope of this host harness; separate emulator
runtime evidence is recorded in the release report.

The TDLib bridge target includes only
`harmogram.cpp`; the attachment metadata target builds separately against the
real HarmonyOS AVSource API. These fake headers must never enter the production include path.
