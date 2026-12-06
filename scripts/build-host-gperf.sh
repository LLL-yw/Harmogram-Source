#!/usr/bin/env bash
set -euo pipefail

workspace=$(cygpath -u "$1")
mingw=$(cygpath -u "$2")
mkdir -p "$workspace/native-deps/build/gperf-host"
cd "$workspace/native-deps/build/gperf-host"
export PATH="$mingw/bin:$PATH"
../../sources/gperf-3.1/configure \
  --build=i686-w64-mingw32 --host=i686-w64-mingw32 \
  CC="$(cygpath -m "$mingw/bin/gcc.exe")" \
  CXX="$(cygpath -m "$mingw/bin/g++.exe")" \
  CFLAGS=-O2 CXXFLAGS=-O2 \
  LDFLAGS='-static-libgcc -static-libstdc++'
shell=$(cygpath -m /usr/bin/sh.exe)
"$mingw/bin/mingw32-make.exe" "SHELL=$shell" -C lib -j2
"$mingw/bin/mingw32-make.exe" "SHELL=$shell" -C src -j2
