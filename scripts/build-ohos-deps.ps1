<#
.SYNOPSIS
Build pinned zlib/OpenSSL source archives as HarmonyOS PIC static libraries.
#>
#requires -Version 7.0
[CmdletBinding()]
param(
    [string] $SdkNativePath = 'E:\DevEco Studio\sdk\default\openharmony\native',
    [string] $GitBash = 'C:\Program Files\Git\bin\bash.exe',
    [string] $MingwHome = 'C:\MinGW',
    [ValidateSet('arm64-v8a', 'x86_64')] [string] $Abi = 'arm64-v8a',
    [ValidateRange(1, 16)] [int] $Jobs = 2
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false
$dependencySuffix = if ($Abi -eq 'arm64-v8a') { '' } else { '-x86_64' }
$targetTriple = if ($Abi -eq 'arm64-v8a') { 'aarch64-linux-ohos' } else { 'x86_64-linux-ohos' }
$machinePattern = if ($Abi -eq 'arm64-v8a') { 'AArch64' } else { 'X86-64' }
$opensslTarget = if ($Abi -eq 'arm64-v8a') { 'linux-aarch64' } else { 'linux-x86_64' }
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$sdk = (Resolve-Path -LiteralPath $SdkNativePath).Path
if ($sdk -match '[%&"\r\n]') { throw 'Unsupported metacharacters in SDK path' }
$cmake = Join-Path $sdk 'build-tools/cmake/bin/cmake.exe'
$ninja = Join-Path $sdk 'build-tools/cmake/bin/ninja.exe'
$toolchain = Join-Path $sdk 'build/cmake/ohos.toolchain.cmake'
$readelf = Join-Path $sdk 'llvm/bin/llvm-readelf.exe'
foreach ($inputFile in @($cmake, $ninja, $toolchain, $readelf, $GitBash,
    (Join-Path $MingwHome 'bin/mingw32-make.exe'))) {
    if (!(Test-Path -LiteralPath $inputFile -PathType Leaf)) { throw "Missing tool: $inputFile" }
}
$locks = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'native-sources.json') -Raw | ConvertFrom-Json
foreach ($name in @('openssl', 'zlib')) {
    $lock = $locks.$name
    $reviewedVersion = if ($name -eq 'openssl') { '3.5.9' } else { '1.3.2' }
    if ($lock.version -ne $reviewedVersion) { throw "Review the $name build recipe before changing its pinned version" }
    $archive = Join-Path $root "native-deps/downloads/$name-$($lock.version).tar.gz"
    if (!(Test-Path -LiteralPath $archive) -or
        (Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash.ToLowerInvariant() -ne $lock.sha256) {
        throw "Missing or unverified source archive: $archive"
    }
}
$logs = Join-Path $root 'native-deps/build/logs'
$hostTools = Join-Path $root 'native-deps/host-tools'
$null = New-Item -ItemType Directory -Path $logs, $hostTools -Force

function Invoke-NativeTool([string] $Tool, [string[]] $Arguments, [string] $LogName) {
    & $Tool @Arguments 2>&1 | Tee-Object -FilePath (Join-Path $logs $LogName) | ForEach-Object { Write-Host $_ }
    if ($LASTEXITCODE -ne 0) { throw "$Tool exited with $LASTEXITCODE; see $LogName" }
}

function Write-DependencyRecord([string] $Prefix, [string] $Name, [string[]] $Libraries, [string] $Recipe) {
    foreach ($library in $Libraries) {
        $path = Join-Path $Prefix "lib/$library"
        if (!(Test-Path -LiteralPath $path)) { throw "Missing compiled static library: $path" }
        $headers = (& $readelf -h $path 2>&1) -join "`n"
        if ($LASTEXITCODE -ne 0) { throw "Cannot inspect $path" }
        $machines = @([regex]::Matches($headers, '(?m)^\s*Machine:\s*(.+?)\s*$') |
            ForEach-Object { $_.Groups[1].Value })
        if ($machines.Count -eq 0 -or @($machines | Where-Object { $_ -notmatch $machinePattern }).Count -gt 0) {
            throw "Non-$Abi member in $path"
        }
    }
    $record = [ordered]@{
        target = $targetTriple; abi = $Abi; positionIndependent = $true
        sdkNativePath = $sdk; version = $locks.$Name.version; source = $locks.$Name.url
        sourceSha256 = $locks.$Name.sha256; provenance = $Recipe
        libraries = @($Libraries | ForEach-Object {
            [ordered]@{ name = $_; sha256 = (Get-FileHash -LiteralPath (Join-Path $Prefix "lib/$_") -Algorithm SHA256).Hash.ToLowerInvariant() }
        })
    }
    $record | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath (Join-Path $Prefix 'harmogram-native.json') -Encoding utf8
}

$zlibSource = Join-Path $root 'native-deps/sources/zlib-1.3.2'
$zlibBuild = Join-Path $root "native-deps/build/zlib-1.3.2-ohos$dependencySuffix"
$zlibPrefix = Join-Path $root "native-deps/deps/zlib-1.3.2-ohos$dependencySuffix"
Invoke-NativeTool $cmake @('-S', $zlibSource, '-B', $zlibBuild, '-G', 'Ninja',
    "-DCMAKE_TOOLCHAIN_FILE=$toolchain", "-DCMAKE_MAKE_PROGRAM=$ninja", "-DOHOS_ARCH=$Abi",
    '-DOHOS_PLATFORM=OHOS', '-DCMAKE_BUILD_TYPE=Release', '-DCMAKE_POSITION_INDEPENDENT_CODE=ON',
    '-DZLIB_BUILD_TESTING=OFF', '-DZLIB_BUILD_SHARED=OFF', '-DZLIB_BUILD_STATIC=ON',
    "-DCMAKE_INSTALL_PREFIX=$zlibPrefix", '-DCMAKE_INSTALL_LIBDIR=lib') "zlib$dependencySuffix-configure.log"
Invoke-NativeTool $cmake @('--build', $zlibBuild, '--parallel', "$Jobs") "zlib$dependencySuffix-build.log"
Invoke-NativeTool $cmake @('--install', $zlibBuild) "zlib$dependencySuffix-install.log"
Write-DependencyRecord $zlibPrefix 'zlib' @('libz.a') 'Official zlib 1.3.2 CMake; OHOS SDK toolchain; Release; static only; CMAKE_POSITION_INDEPENDENT_CODE=ON.'

$sdkForward = $sdk.Replace('\', '/')
foreach ($wrapper in @(
    @{ name = "ohos$dependencySuffix-cc.cmd"; tool = 'clang.exe'; flags = "--target=$targetTriple --sysroot=`"$sdkForward/sysroot`" -D__MUSL__ -fPIC" },
    @{ name = "ohos$dependencySuffix-ar.cmd"; tool = 'llvm-ar.exe'; flags = '' },
    @{ name = "ohos$dependencySuffix-ranlib.cmd"; tool = 'llvm-ranlib.exe'; flags = '' }
)) {
    $compilerTool = "$sdkForward/llvm/bin/$($wrapper.tool)"
    if (!(Test-Path -LiteralPath $compilerTool)) { throw "Missing SDK tool: $compilerTool" }
    $content = "@echo off`r`n`"$compilerTool`" $($wrapper.flags) %*`r`nexit /b %errorlevel%`r`n"
    [IO.File]::WriteAllText((Join-Path $hostTools $wrapper.name), $content, [Text.UTF8Encoding]::new($false))
}
$opensslScript = Join-Path $PSScriptRoot 'build-ohos-openssl.sh'
Invoke-NativeTool $GitBash @('--noprofile', '--norc', $opensslScript, $root, $MingwHome, $sdk, "$Jobs", $Abi) "openssl$dependencySuffix-build.log"
$opensslPrefix = Join-Path $root "native-deps/deps/openssl-3.5.9-ohos$dependencySuffix"
Write-DependencyRecord $opensslPrefix 'openssl' @('libssl.a', 'libcrypto.a') "Official OpenSSL 3.5.9 Configure $opensslTarget; OHOS clang $targetTriple/sysroot and -D__MUSL__ -fPIC; no-shared no-dso no-module no-engine no-asm no-tests; generated Makefile AR commands use unique LLVM response files through GNU make 4.4.1; build_libs/install_dev."
Write-Host "OpenSSL: $opensslPrefix"
Write-Host "zlib: $zlibPrefix"
