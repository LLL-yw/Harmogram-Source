#!/usr/bin/env bash
set -euo pipefail

workspace=$(cygpath -u "$1")
mingw=$(cygpath -u "$2")
abi=${5:-arm64-v8a}
case "$abi" in
  arm64-v8a) suffix=''; openssl_target=linux-aarch64 ;;
  x86_64) suffix=-x86_64; openssl_target=linux-x86_64 ;;
  *) printf 'Unsupported OHOS ABI: %s\n' "$abi" >&2; exit 1 ;;
esac
mkdir -p "$workspace/native-deps/build/openssl-3.5.9-ohos$suffix"
cd "$workspace/native-deps/build/openssl-3.5.9-ohos$suffix"
tools="$workspace/native-deps/host-tools"
sdk=$(cygpath -u "$3")
jobs="$4"
export PERL5LIB="$tools/ExtUtils-MakeMaker-7.78/lib:$tools/Locale-Maketext-Simple-0.21/lib${PERL5LIB:+:$PERL5LIB}"
for module in Pod-Usage Pod-Simple Pod-Escapes podlators; do
  PERL5LIB="$tools/perl-5.38.2/cpan/$module/lib:$PERL5LIB"
done
export PERL5LIB
export MSYS2_ENV_CONV_EXCL=PERL5LIB
prefix=$(cygpath -m "$workspace/native-deps/deps/openssl-3.5.9-ohos$suffix")
export CC="$(cygpath -m "$tools/ohos$suffix-cc.cmd")"
export AR="$(cygpath -m "$tools/ohos$suffix-ar.cmd")"
export RANLIB="$(cygpath -m "$tools/ohos$suffix-ranlib.cmd")"
perl ../../sources/openssl-3.5.9/Configure "$openssl_target" \
  no-shared no-dso no-module no-engine no-asm no-tests \
  --prefix="$prefix" --openssldir="$prefix/ssl" --libdir=lib
"$sdk/../../../../tools/node/node.exe" "$workspace/scripts/openssl-ar-response.mjs" Makefile
shell=$(cygpath -m /usr/bin/sh.exe)
"$tools/gnumake.exe" "SHELL=$shell" -j"$jobs" build_libs
"$tools/gnumake.exe" "SHELL=$shell" install_dev
