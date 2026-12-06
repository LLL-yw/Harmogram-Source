<#
.SYNOPSIS
Build a pinned local TDLib checkout for HarmonyOS arm64 or x86_64, without downloads.
.DESCRIPTION
Requires PowerShell 7, a HarmonyOS native SDK, host C++17 compiler/gperf,
and prebuilt HarmonyOS PIC static OpenSSL/zlib. External inputs are read-only.
Host code generation runs in an archived workspace copy of the pinned source.
Each run creates new native-deps/build and native-deps/dist subdirectories.
The pinned build has been exercised with the installed OHOS SDK; device use is unverified.
.EXAMPLE
./scripts/build-tdlib.ps1 -Help
.EXAMPLE
./scripts/build-tdlib.ps1 -SdkNativePath 'E:\DevEco Studio\sdk\default\openharmony\native' -TdlibSourcePath C:\sources\td -OpensslRoot C:\deps\ohos\openssl -ZlibRoot C:\deps\ohos\zlib -HostToolsPath C:\tools\host -ValidateOnly
#>
#requires -Version 7.0
[CmdletBinding()]
param(
    [string] $SdkNativePath,
    [string] $TdlibSourcePath,
    [string] $OpensslRoot,
    [string] $ZlibRoot,
    [string] $HostToolsPath,
    [ValidateSet('arm64-v8a', 'x86_64')] [string] $Abi = 'arm64-v8a',
    [ValidatePattern('^[a-fA-F0-9]{40}$')]
    [string] $TdlibCommit = 'c15d3f5a5de6e3ba5839822c451152e5e18bb700',
    [string] $HostCCompiler,
    [string] $HostCxxCompiler,
    [string] $CppRuntimeLibrary,
    [ValidateRange(1, 64)] [int] $Jobs = 4,
    [string] $ResumeBuildPath,
    [switch] $ValidateOnly,
    [switch] $Help
)

$ErrorActionPreference = 'Stop'
$targetTriple = if ($Abi -eq 'arm64-v8a') { 'aarch64-linux-ohos' } else { 'x86_64-linux-ohos' }
$machinePattern = if ($Abi -eq 'arm64-v8a') { 'AArch64' } else { 'X86-64' }
$cpuName = if ($Abi -eq 'arm64-v8a') { 'aarch64' } else { 'x86_64' }
if ($Help) {
    Write-Output @'
Harmogram TDLib HarmonyOS arm64 / x86_64 build (PowerShell 7)

Required: -SdkNativePath -TdlibSourcePath -OpensslRoot -ZlibRoot -HostToolsPath
Optional: -TdlibCommit <full SHA> -HostCCompiler <exe> -HostCxxCompiler <exe>
          -Abi arm64-v8a (default) or x86_64; dependency ABI must match
          -CppRuntimeLibrary <SDK libc++_shared.so> -Jobs 4 -ValidateOnly
          -ResumeBuildPath <failed run with matching build-inputs.json>

SdkNativePath points to native/, with build/cmake/ohos.toolchain.cmake.
Use the installed SDK path/version selected for the application; any numbered
SDK paths shown in older documentation are examples, not a pinned toolchain.
HostToolsPath contains host gperf and C++17 clang/clang++, directly or in bin/.
SDK cmake/ninja are used; explicit host compiler paths also support MSVC from
an initialized Developer PowerShell. The old MinGW 4.9 host test compiler is
NOT sufficient for TDLib code generation (C++17 required).
OpenSSL/zlib roots need include/, PIC .a libraries in lib/ or lib64/, and
harmogram-native.json describing target, ABI, PIC, SDK path and provenance.
See docs/NATIVE.md for the metadata schema and preparation constraints.

ValidateOnly checks existing inputs and archive architecture without creating
build outputs. A build exports the exact commit into a new workspace copy,
runs host prepare_cross_compiling, then cross-compiles tdjson with the OHOS
SDK and c++_shared. It audits ELF/SONAME/exports/dependencies and prints a new
native-deps/dist/<run>/<Abi> bundle plus manifest. It does not copy into
entry/libs, download dependencies, modify external inputs, or delete files.
The pinned HarmonyOS compilation is verified; real device use remains unverified.
'@
    return
}

function Resolve-InputDirectory([string] $Path, [string] $Label) {
    if ([string]::IsNullOrWhiteSpace($Path) -or !(Test-Path -LiteralPath $Path -PathType Container)) {
        throw "$Label directory is missing: '$Path'. See -Help and docs/NATIVE.md."
    }
    return (Resolve-Path -LiteralPath $Path).Path
}

function Resolve-InputFile([string[]] $Candidates, [string] $Label) {
    foreach ($candidate in $Candidates) {
        if (![string]::IsNullOrWhiteSpace($candidate) -and (Test-Path -LiteralPath $candidate -PathType Leaf)) {
            return (Resolve-Path -LiteralPath $candidate).Path
        }
    }
    throw "$Label is missing. Looked for: $($Candidates -join ', ')"
}

function Read-ToolOutput([string] $Tool, [string[]] $Arguments) {
    $result = @(& $Tool @Arguments 2>&1 | ForEach-Object { "$_" })
    if ($LASTEXITCODE -ne 0) {
        throw "$Tool exited with $LASTEXITCODE.`n$($result -join "`n")"
    }
    return $result -join "`n"
}

function Invoke-BuildTool([string] $Tool, [string[]] $Arguments, [string] $LogPath) {
    Write-Host "Running $(Split-Path -Leaf $Tool); log: $LogPath"
    & $Tool @Arguments 2>&1 | Tee-Object -FilePath $LogPath | Write-Host
    if ($LASTEXITCODE -ne 0) {
        throw "Build command exited with $LASTEXITCODE. Inspect $LogPath. No distribution was published."
    }
}

function Cmake-Path([string] $Path) { return $Path.Replace('\', '/') }

function Assert-SafeOutput([string] $Path) {
    $absolute = [IO.Path]::GetFullPath($Path)
    $prefix = $workspacePath.TrimEnd([IO.Path]::DirectorySeparatorChar) + [IO.Path]::DirectorySeparatorChar
    if (!$absolute.StartsWith($prefix, [StringComparison]::OrdinalIgnoreCase)) {
        throw "Output escapes the workspace: $absolute"
    }
    $cursor = $absolute
    while ($cursor.Length -ge $workspacePath.Length) {
        if (Test-Path -LiteralPath $cursor) {
            $item = Get-Item -LiteralPath $cursor -Force
            if (($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) {
                throw "Output ancestor is a link/reparse point: $cursor"
            }
        }
        if ($cursor -eq $workspacePath) { break }
        $cursor = Split-Path -Parent $cursor
    }
    return $absolute
}

function Assert-TargetElf([string] $Path) {
    $headers = Read-ToolOutput $readelfPath @('-h', $Path)
    $machines = @([regex]::Matches($headers, '(?m)^\s*Machine:\s*(.+?)\s*$') |
        ForEach-Object { $_.Groups[1].Value })
    if ($machines.Count -eq 0 -or @($machines | Where-Object { $_ -notmatch $machinePattern }).Count -gt 0) {
        throw "Expected an $Abi ELF/archive, got a different or unreadable architecture: $Path"
    }
}

function Read-DependencyMetadata([string] $Root, [string] $Label) {
    $metadataPath = Resolve-InputFile @((Join-Path $Root 'harmogram-native.json')) "$Label provenance metadata"
    $metadata = Get-Content -LiteralPath $metadataPath -Raw | ConvertFrom-Json
    if ($metadata.target -ne $targetTriple -or $metadata.abi -ne $Abi -or
        $metadata.positionIndependent -isnot [bool] -or $metadata.positionIndependent -ne $true -or
        [string]::IsNullOrWhiteSpace($metadata.provenance)) {
        throw "$Label metadata must declare OHOS $Abi, positionIndependent=true and build provenance. Android libraries are unsupported."
    }
    $dependencySdk = Resolve-InputDirectory $metadata.sdkNativePath "$Label recorded SDK"
    if ($dependencySdk -ne $sdkPath) {
        throw "$Label was recorded against a different SDK. Rebuild with $sdkPath."
    }
    return $metadata
}

function Read-ElfReport([string] $Path) {
    Assert-TargetElf $Path
    return Read-ToolOutput $readelfPath @('-d', '--dyn-syms', '--wide', $Path)
}

function Needed-Libraries([string] $Report) {
    return @([regex]::Matches($Report, '\(NEEDED\)[^\r\n]*\[([^\]]+)\]') |
        ForEach-Object { $_.Groups[1].Value } | Select-Object -Unique)
}

$workspacePath = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$sdkPath = Resolve-InputDirectory $SdkNativePath 'HarmonyOS native SDK'
$sourcePath = Resolve-InputDirectory $TdlibSourcePath 'TDLib source'
$opensslPath = Resolve-InputDirectory $OpensslRoot 'OpenSSL'
$zlibPath = Resolve-InputDirectory $ZlibRoot 'zlib'
$hostTools = Resolve-InputDirectory $HostToolsPath 'Host tools'
$suffix = if ($IsWindows) { '.exe' } else { '' }
$toolchainPath = Resolve-InputFile @((Join-Path $sdkPath 'build/cmake/ohos.toolchain.cmake')) 'OHOS toolchain'
$cmakePath = Resolve-InputFile @((Join-Path $sdkPath "build-tools/cmake/bin/cmake$suffix")) 'SDK CMake'
$ninjaPath = Resolve-InputFile @((Join-Path $sdkPath "build-tools/cmake/bin/ninja$suffix"),
    (Join-Path $sdkPath "build-tools/ninja/ninja$suffix")) 'SDK Ninja'
$readelfPath = Resolve-InputFile @((Join-Path $sdkPath "llvm/bin/llvm-readelf$suffix")) 'SDK llvm-readelf'
$gperfPath = Resolve-InputFile @((Join-Path $hostTools "gperf$suffix"),
    (Join-Path $hostTools "bin/gperf$suffix")) 'Host gperf'
$hostCcPath = Resolve-InputFile @($HostCCompiler, (Join-Path $hostTools "clang$suffix"),
    (Join-Path $hostTools "bin/clang$suffix")) 'Host C compiler'
$hostCxxPath = Resolve-InputFile @($HostCxxCompiler, (Join-Path $hostTools "clang++$suffix"),
    (Join-Path $hostTools "bin/clang++$suffix")) 'Host C++17 compiler'
$gitPath = (Get-Command git -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
$cryptoPath = Resolve-InputFile @((Join-Path $opensslPath 'lib/libcrypto.a'), (Join-Path $opensslPath 'lib64/libcrypto.a')) 'OHOS static libcrypto'
$sslPath = Resolve-InputFile @((Join-Path $opensslPath 'lib/libssl.a'), (Join-Path $opensslPath 'lib64/libssl.a')) 'OHOS static libssl'
$zlibArchive = Resolve-InputFile @((Join-Path $zlibPath 'lib/libz.a'), (Join-Path $zlibPath 'lib64/libz.a')) 'OHOS static zlib'
$null = Resolve-InputFile @((Join-Path $opensslPath 'include/openssl/ssl.h')) 'OpenSSL headers'
$null = Resolve-InputFile @((Join-Path $zlibPath 'include/zlib.h')) 'zlib headers'
$opensslMetadata = Read-DependencyMetadata $opensslPath 'OpenSSL'
$zlibMetadata = Read-DependencyMetadata $zlibPath 'zlib'

$head = (Read-ToolOutput $gitPath @('--no-optional-locks', '-C', $sourcePath, 'rev-parse', 'HEAD')).Trim()
if ($head -ne $TdlibCommit) { throw "TDLib HEAD mismatch. Expected $TdlibCommit; found $head. No checkout/reset is performed." }
$changes = Read-ToolOutput $gitPath @('--no-optional-locks', '-C', $sourcePath, 'diff', '--name-only', $TdlibCommit, '--')
if (![string]::IsNullOrWhiteSpace($changes)) { throw "TDLib has tracked local changes. Supply a clean pinned checkout; the script will not overwrite it." }
$tree = Read-ToolOutput $gitPath @('--no-optional-locks', '-C', $sourcePath, 'ls-tree', '-r', $TdlibCommit)
if ($tree -match '(?m)^(160000|120000) ') { throw 'This source tree has submodules or symlinks. This archive workflow requires a reviewed adaptation; it will not dereference external content.' }
$null = Read-ToolOutput $cmakePath @('--version')
$null = Read-ToolOutput $ninjaPath @('--version')
$null = Read-ToolOutput $gperfPath @('--version')
$hostCcProbe = if ((Split-Path -Leaf $hostCcPath) -match '^cl(\.exe)?$') { '/?' } else { '--version' }
$hostCxxProbe = if ((Split-Path -Leaf $hostCxxPath) -match '^cl(\.exe)?$') { '/?' } else { '--version' }
$null = Read-ToolOutput $hostCcPath @($hostCcProbe)
$null = Read-ToolOutput $hostCxxPath @($hostCxxProbe)
Assert-TargetElf $cryptoPath
Assert-TargetElf $sslPath
Assert-TargetElf $zlibArchive
if ($ValidateOnly) {
    Write-Output "Inputs validated for TDLib $head / OHOS $Abi. No build was run; C++17/PIC/link/runtime compatibility still requires the actual build."
    return
}

$inputs = [ordered]@{
    tdlibCommit = $head; abi = $Abi; sdkNativePath = $sdkPath; hostCc = $hostCcPath; hostCxx = $hostCxxPath
    cryptoSha256 = (Get-FileHash -LiteralPath $cryptoPath -Algorithm SHA256).Hash
    sslSha256 = (Get-FileHash -LiteralPath $sslPath -Algorithm SHA256).Hash
    zlibSha256 = (Get-FileHash -LiteralPath $zlibArchive -Algorithm SHA256).Hash
}
if (![string]::IsNullOrWhiteSpace($ResumeBuildPath)) {
    $buildPath = Assert-SafeOutput (Resolve-InputDirectory $ResumeBuildPath 'Resume build')
    $runId = Split-Path -Leaf $buildPath
    if (!$runId.StartsWith('tdlib-' + $head.Substring(0, 12) + '-')) { throw 'Resume directory does not match pinned TDLib' }
    $recorded = Get-Content -LiteralPath (Join-Path $buildPath 'build-inputs.json') -Raw | ConvertFrom-Json
    foreach ($key in $inputs.Keys) { if ($recorded.$key -ne $inputs[$key]) { throw "Resume input differs: $key" } }
} else {
    $runId = 'tdlib-' + $head.Substring(0, 12) + '-' + $Abi + '-' + [DateTime]::UtcNow.ToString('yyyyMMdd-HHmmss') + '-' + [Guid]::NewGuid().ToString('N').Substring(0, 8)
    $buildPath = Assert-SafeOutput (Join-Path $workspacePath "native-deps/build/$runId")
    if (Test-Path -LiteralPath $buildPath) { throw 'Run directory already exists' }
    $null = New-Item -ItemType Directory -Path $buildPath
    $inputs | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $buildPath 'build-inputs.json') -Encoding utf8
}
$distPath = Assert-SafeOutput (Join-Path $workspacePath "native-deps/dist/$runId")
if (Test-Path -LiteralPath $distPath) { throw 'Distribution already exists. Nothing will be overwritten.' }
$stagePath = Join-Path $buildPath 'source'
$hostBuild = Join-Path $buildPath 'host'
$targetBuild = Join-Path $buildPath 'target'
$wrapperPath = Join-Path $buildPath 'wrapper'
$null = New-Item -ItemType Directory -Path $wrapperPath -Force
$archivePath = Join-Path $buildPath 'source.tar'
if ([string]::IsNullOrWhiteSpace($ResumeBuildPath)) {
    $null = New-Item -ItemType Directory -Path $stagePath
Invoke-BuildTool $gitPath @('--no-optional-locks', '-C', $sourcePath, 'archive', '--format=tar', "--output=$archivePath", $head) (Join-Path $buildPath 'archive.log')
Push-Location -LiteralPath $stagePath
try { Invoke-BuildTool $cmakePath @('-E', 'tar', 'xf', $archivePath) (Join-Path $buildPath 'extract.log') }
finally { Pop-Location }
} else {
    foreach ($relative in @('CMakeLists.txt', 'td/generate/scheme/td_api.tl')) {
        if ((Get-FileHash -LiteralPath (Join-Path $stagePath $relative)).Hash -ne
            (Get-FileHash -LiteralPath (Join-Path $sourcePath $relative)).Hash) { throw "Resume source differs: $relative" }
    }
}
$patchPath = Join-Path $PSScriptRoot 'patches/tdlib-ohos-affinity.patch'
$affinityHeader = Join-Path $stagePath 'tdutils/td/utils/port/detail/ThreadPthread.h'
if ((Get-Content -LiteralPath $affinityHeader -Raw) -notmatch 'HARMOGRAM_OHOS') {
    Invoke-BuildTool $gitPath @('-C', $stagePath, 'apply', '--check', $patchPath) (Join-Path $buildPath 'ohos-patch-check.log')
    Invoke-BuildTool $gitPath @('-C', $stagePath, 'apply', $patchPath) (Join-Path $buildPath 'ohos-patch.log')
}
$rootCmake = Get-Content -LiteralPath (Join-Path $stagePath 'CMakeLists.txt') -Raw
if ($rootCmake -notmatch 'prepare_cross_compiling' -or $rootCmake -notmatch 'TD_GENERATE_SOURCE_FILES') {
    throw 'This TDLib revision does not expose the reviewed host code-generation targets. Inspect its CMake before adapting the script.'
}
Invoke-BuildTool $cmakePath @('-S', $stagePath, '-B', $hostBuild, '-G', 'Ninja',
    "-DCMAKE_MAKE_PROGRAM=$(Cmake-Path $ninjaPath)", "-DCMAKE_C_COMPILER=$(Cmake-Path $hostCcPath)", "-DCMAKE_CXX_COMPILER=$(Cmake-Path $hostCxxPath)",
    '-DCMAKE_BUILD_TYPE=Release', '-DCMAKE_CXX_STANDARD=17', '-DTD_GENERATE_SOURCE_FILES=ON',
    "-DGPERF_EXECUTABLE=$(Cmake-Path $gperfPath)", '-DPHP_EXECUTABLE=PHP_EXECUTABLE-NOTFOUND', '-DBUILD_TESTING=OFF') (Join-Path $buildPath 'host-configure.log')
Invoke-BuildTool $cmakePath @('--build', $hostBuild, '--target', 'prepare_cross_compiling', '--parallel', "$Jobs") (Join-Path $buildPath 'host-codegen.log')
$generated = @('td/generate/auto/td/telegram/td_api.h', 'td/generate/auto/td/telegram/td_api_json.h',
    'td/generate/auto/td/mtproto/mtproto_api.h', 'tdutils/generate/auto/mime_type_to_extension.cpp',
    'tdutils/generate/auto/extension_to_mime_type.cpp')
foreach ($relative in $generated) {
    $null = Resolve-InputFile @((Join-Path $stagePath $relative)) "Generated source $relative"
}

# Configure an original wrapper, leaving the archived upstream source intact.
# Removing SOVERSION avoids versioned symlinks and makes the actual ELF SONAME
# match the fixed dlopen name. This is audited again after linking.
$cmakeStage = $stagePath.Replace('\', '/')
if ($cmakeStage -match '[";$\r\n]') { throw 'Workspace path contains unsupported CMake metacharacters.' }
$wrapper = @'
cmake_minimum_required(VERSION 3.16)
project(HarmogramTdlib LANGUAGES C CXX)
if(NOT CMAKE_CROSSCOMPILING OR NOT CMAKE_SYSTEM_NAME STREQUAL "OHOS")
  message(FATAL_ERROR "Expected a HarmonyOS cross toolchain; Android/host targets are unsupported")
endif()
set(CMAKE_POSITION_INDEPENDENT_CODE ON)
set(CMAKE_EXPORT_COMPILE_COMMANDS ON)
set(CMAKE_SKIP_RPATH ON)
add_compile_definitions(HARMOGRAM_OHOS=1)
add_subdirectory("@STAGED_SOURCE@" tdlib)
if(NOT TARGET tdjson)
  message(FATAL_ERROR "TDLib did not configure tdjson; check OpenSSL/zlib and generation")
endif()
set_property(TARGET tdjson PROPERTY VERSION)
set_property(TARGET tdjson PROPERTY SOVERSION)
# A git archive has no .git directory. Record the verified input commit in
# the generated GitCommitHash.cpp rather than GITDIR-NOTFOUND.
set(TD_GIT_COMMIT_HASH "@PINNED_COMMIT@")
configure_file("@STAGED_SOURCE@/td/telegram/GitCommitHash.cpp.in" "${CMAKE_BINARY_DIR}/tdlib/td/telegram/GitCommitHash.cpp" @ONLY)
file(GENERATE OUTPUT "${CMAKE_BINARY_DIR}/tdjson-artifact.txt" CONTENT "$<TARGET_FILE:tdjson>")
'@
Set-Content -LiteralPath (Join-Path $wrapperPath 'CMakeLists.txt') -Value $wrapper.Replace('@STAGED_SOURCE@', $cmakeStage).Replace('@PINNED_COMMIT@', $head) -Encoding utf8
Invoke-BuildTool $cmakePath @('-S', $wrapperPath, '-B', $targetBuild, '-G', 'Ninja',
    "-DCMAKE_MAKE_PROGRAM=$(Cmake-Path $ninjaPath)", "-DCMAKE_TOOLCHAIN_FILE=$(Cmake-Path $toolchainPath)", "-DOHOS_ARCH=$Abi",
    '-DOHOS_PLATFORM=OHOS', '-DOHOS_STL=c++_shared', '-DCMAKE_BUILD_TYPE=Release', '-DCMAKE_CXX_STANDARD=17',
    '-DCMAKE_POSITION_INDEPENDENT_CODE=ON', '-DBUILD_TESTING=OFF', '-DTD_ENABLE_JNI=OFF', '-DTD_ENABLE_DOTNET=OFF',
    '-DTD_GENERATE_SOURCE_FILES=OFF', '-DTD_INSTALL_STATIC_LIBRARIES=OFF', '-DTD_INSTALL_SHARED_LIBRARIES=ON',
    '-DCMAKE_DISABLE_FIND_PACKAGE_Crc32c=ON', '-DTD_WITH_ABSEIL=OFF', '-DOPENSSL_USE_STATIC_LIBS=TRUE',
    "-DOPENSSL_ROOT_DIR=$(Cmake-Path $opensslPath)", "-DOPENSSL_INCLUDE_DIR=$(Cmake-Path (Join-Path $opensslPath 'include'))",
    "-DOPENSSL_CRYPTO_LIBRARY=$(Cmake-Path $cryptoPath)", "-DOPENSSL_SSL_LIBRARY=$(Cmake-Path $sslPath)",
    "-DZLIB_INCLUDE_DIR=$(Cmake-Path (Join-Path $zlibPath 'include'))", "-DZLIB_LIBRARY=$(Cmake-Path $zlibArchive)") (Join-Path $buildPath 'target-configure.log')
$commandsPath = Join-Path $targetBuild 'compile_commands.json'
$commands = Get-Content -LiteralPath $commandsPath -Raw
if ($commands -notmatch ([regex]::Escape($cpuName) + '[^\s"]*-linux-ohos') -or $commands -match '-linux-android') {
    throw "Target compile commands do not demonstrate the OHOS $Abi compiler target. Refusing to build a host/Android substitute."
}
Invoke-BuildTool $cmakePath @('--build', $targetBuild, '--target', 'tdjson', '--parallel', "$Jobs") (Join-Path $buildPath 'target-build.log')
$artifactPath = (Get-Content -LiteralPath (Join-Path $targetBuild 'tdjson-artifact.txt') -Raw).Trim()
$artifactPath = Assert-SafeOutput $artifactPath
if (!$artifactPath.StartsWith($buildPath + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) {
    throw "Generated artifact is outside this run: $artifactPath"
}
$report = Read-ElfReport $artifactPath
if ($report -notmatch '\(SONAME\)[^\r\n]*\[libtdjson\.so\]' -or
    $report -match '\((RPATH|RUNPATH|TEXTREL)\)' -or $report -match '\(FLAGS\)[^\r\n]*TEXTREL') {
    throw 'TDLib SONAME must be libtdjson.so, without host RPATH/RUNPATH or non-PIC text relocations.'
}
foreach ($symbol in @('td_json_client_create', 'td_json_client_send', 'td_json_client_receive', 'td_json_client_destroy')) {
    if ($report -notmatch "(?m)^\s*\d+:\s+\S+\s+\d+\s+FUNC\s+GLOBAL\s+DEFAULT\s+(?!UND)\S+\s+$symbol(?:@\S+)?\s*$") {
        throw "TDLib does not define the required dynamic export: $symbol"
    }
}
Set-Content -LiteralPath (Join-Path $buildPath 'tdjson-elf.txt') -Value $report -Encoding utf8
$needed = @(Needed-Libraries $report)
$systemLibraries = @('libc.so', 'libm.so', 'libdl.so', 'libpthread.so', 'librt.so', 'libatomic.so', "ld-musl-$cpuName.so.1")
$runtimeInputs = @{}
foreach ($name in $needed) {
    if ($systemLibraries -contains $name) { continue }
    if ($name -notin @('libc++_shared.so', 'libc++.so')) {
        throw "Unexpected DT_NEEDED '$name'. Static OpenSSL/zlib and the reviewed SDK runtime are required. Inspect tdjson-elf.txt before extending the bundle."
    }
    if (![string]::IsNullOrWhiteSpace($CppRuntimeLibrary)) {
        $runtimePath = Resolve-InputFile @($CppRuntimeLibrary) 'SDK C++ runtime'
    } else {
        $runtimePath = $null
        foreach ($candidate in @(Get-ChildItem -LiteralPath $sdkPath -Recurse -File -Filter $name)) {
            try { Assert-TargetElf $candidate.FullName; $runtimePath = $candidate.FullName; break }
            catch { continue }
        }
        if ($null -eq $runtimePath) { throw "Cannot locate $Abi $name in the SDK. Provide -CppRuntimeLibrary explicitly." }
    }
    $runtimeFullPath = (Resolve-Path -LiteralPath $runtimePath).Path
    if (!$runtimeFullPath.StartsWith($sdkPath + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) {
        throw 'C++ runtime must come from the same HarmonyOS SDK; Android/third-party runtimes are unsupported.'
    }
    $runtimeReport = Read-ElfReport $runtimeFullPath
    if ($runtimeReport -notmatch ('\(SONAME\)[^\r\n]*\[' + [regex]::Escape($name) + '\]')) {
        throw "SDK runtime SONAME does not match $name. Do not rename an incompatible runtime."
    }
    foreach ($runtimeNeeded in @(Needed-Libraries $runtimeReport)) {
        if ($systemLibraries -notcontains $runtimeNeeded) { throw "Unresolved SDK runtime dependency: $runtimeNeeded. Inspect your SDK packaging requirements." }
    }
    $runtimeInputs[$name] = $runtimeFullPath
}

$bundlePath = Assert-SafeOutput (Join-Path $distPath $Abi)
$null = New-Item -ItemType Directory -Path $bundlePath
Copy-Item -LiteralPath $artifactPath -Destination (Join-Path $bundlePath 'libtdjson.so')
foreach ($name in $runtimeInputs.Keys) { Copy-Item -LiteralPath $runtimeInputs[$name] -Destination (Join-Path $bundlePath $name) }
$null = Copy-Item -LiteralPath (Join-Path $stagePath 'LICENSE_1_0.txt') -Destination (Join-Path $distPath 'TDLib-LICENSE_1_0.txt')
$manifest = [ordered]@{
    tdlibCommit = $head; target = $targetTriple; abi = $Abi; stl = 'c++_shared'
    sdkNativePath = $sdkPath; sourceCheckout = $sourcePath; buildPath = $buildPath
    soname = 'libtdjson.so'; needed = $needed; opensslProvenance = $opensslMetadata; zlibProvenance = $zlibMetadata
    modifications = @('Workspace wrapper removes tdjson VERSION/SOVERSION and records verified commit in generated GitCommitHash.cpp; archived upstream CMake is unchanged', 'OHOS target disables optional pthread CPU-affinity methods absent in the SDK; other thread and protocol code is unchanged')
    libraries = @(Get-ChildItem -LiteralPath $bundlePath -File | ForEach-Object {
        [ordered]@{ name = $_.Name; sha256 = (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash }
    })
    verification = 'Cross-build/ELF audit completed; HAP packaging and HarmonyOS device execution remain required'
}
$manifest | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath (Join-Path $distPath 'manifest.json') -Encoding utf8
Write-Output "TDLib artifact bundle: $bundlePath"
Write-Output "Build provenance: $(Join-Path $distPath 'manifest.json')"
Write-Output "Next: review licenses and dependency packaging, copy bundle libraries into entry/libs/$Abi, build the HAP and validate on a HarmonyOS device."
