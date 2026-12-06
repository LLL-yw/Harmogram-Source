<#
.SYNOPSIS
Build and audit an unsigned Harmogram HAP with DevEco's bundled tools.
.EXAMPLE
./scripts/build-hap.ps1
.EXAMPLE
./scripts/build-hap.ps1 -DevEcoHome 'E:\DevEco Studio' -BuildMode release
.EXAMPLE
./scripts/build-hap.ps1 -Target emulator
#>
#requires -Version 7.0
[CmdletBinding()]
param(
    [string] $DevEcoHome = 'E:\DevEco Studio',
    [ValidateSet('debug', 'release')] [string] $BuildMode = 'debug',
    [ValidateSet('default', 'emulator', 'emulatorlive')] [string] $Target = 'default'
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false
$workspacePath = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$BuildMode = $BuildMode.ToLowerInvariant()
$Target = $Target.ToLowerInvariant()
$abi = if ($Target -ne 'default') { 'x86_64' } else { 'arm64-v8a' }
$elfMachine = if ($Target -ne 'default') { 62 } else { 183 }
$machineName = if ($Target -ne 'default') { 'X86-64' } else { 'AArch64' }
$artifactSuffix = if ($Target -eq 'emulator') { 'x86_64-demo' } elseif ($Target -eq 'emulatorlive') { 'x86_64-tdlib' } else { 'arm64' }

# Reject version drift before SDK work, and never overwrite a validated release.
$appSource = Get-Content -LiteralPath (Join-Path $workspacePath 'AppScope/app.json5') -Raw | ConvertFrom-Json
$sourceVersion = [string]$appSource.app.versionName
$versionModule = Get-Content -LiteralPath (Join-Path $workspacePath 'entry/src/main/ets/core/AppVersion.ts') -Raw
if ($sourceVersion -notmatch '^\d+\.\d+\.\d+$' -or $versionModule -notmatch "APP_VERSION\s*:\s*string\s*=\s*'([^']+)'" -or $Matches[1] -ne $sourceVersion) { throw 'AppScope and AppVersion must have the same explicit version before building.' }
$validatedReportPath = Join-Path $workspacePath "dist/runtime-tests/Harmogram-$sourceVersion-validation.json"
if (Test-Path -LiteralPath $validatedReportPath -PathType Leaf) {
    $validatedReport = Get-Content -LiteralPath $validatedReportPath -Raw | ConvertFrom-Json
    if ($validatedReport.promotionDeferred -ne $true) { throw "Validated release $sourceVersion is frozen. Increment both source versions before building." }
}

function Require-File([string] $Path) {
    if (!(Test-Path -LiteralPath $Path -PathType Leaf)) { throw "Required file is missing: $Path" }
    return (Resolve-Path -LiteralPath $Path).Path
}

function Invoke-NodeTool([string[]] $Arguments, [string] $LogPath) {
    Write-Host "Running $($Arguments[0]); log: $LogPath"
    & $nodePath @Arguments 2>&1 | Tee-Object -FilePath $LogPath | ForEach-Object { Write-Host $_ }
    if ($LASTEXITCODE -ne 0) { throw "Build command exited with $LASTEXITCODE. Inspect $LogPath." }
}

function Read-EntryText($Entry) {
    $reader = [IO.StreamReader]::new($Entry.Open())
    try { return $reader.ReadToEnd() } finally { $reader.Dispose() }
}

function Assert-TargetElf($Entry) {
    $reader = [IO.BinaryReader]::new($Entry.Open())
    try { $header = $reader.ReadBytes(20) } finally { $reader.Dispose() }
    if ($header.Length -ne 20 -or $header[0] -ne 0x7f -or $header[1] -ne 0x45 -or
        $header[2] -ne 0x4c -or $header[3] -ne 0x46 -or $header[4] -ne 2 -or
        $header[5] -ne 1 -or ($header[16] -bor ($header[17] -shl 8)) -ne 3 -or
        ($header[18] -bor ($header[19] -shl 8)) -ne $elfMachine) {
        throw "Package library is not a little-endian ELF64 $machineName shared object: $($Entry.FullName)"
    }
}

if (!(Test-Path -LiteralPath $DevEcoHome -PathType Container)) { throw "DevEcoHome is missing: $DevEcoHome" }
$DevEcoHome = (Resolve-Path -LiteralPath $DevEcoHome).Path
$sdkPath = Join-Path $DevEcoHome 'sdk'
$javaPath = Join-Path $DevEcoHome 'jbr'
$nodePath = Require-File (Join-Path $DevEcoHome 'tools/node/node.exe')
$ohpmPath = Require-File (Join-Path $DevEcoHome 'tools/ohpm/bin/pm-cli.js')
$hvigorPath = Require-File (Join-Path $DevEcoHome 'tools/hvigor/bin/hvigorw.js')
$null = Require-File (Join-Path $javaPath 'bin/java.exe')
$null = Require-File (Join-Path $sdkPath 'default/sdk-pkg.json')
$null = Require-File (Join-Path $sdkPath 'default/openharmony/native/oh-uni-package.json')
$null = Require-File (Join-Path $sdkPath 'default/openharmony/native/build/cmake/ohos.toolchain.cmake')
$null = Require-File (Join-Path $sdkPath 'default/openharmony/native/sysroot/usr/include/napi/native_api.h')
$readelfPath = Require-File (Join-Path $sdkPath 'default/openharmony/native/llvm/bin/llvm-readelf.exe')
$null = Require-File (Join-Path $workspacePath 'build-profile.json5')

$distPath = Join-Path $workspacePath 'dist'
$runName = 'hap-{0}-{1}-{2}-{3}' -f $Target, $BuildMode, [DateTime]::UtcNow.ToString('yyyyMMdd-HHmmss'), [Guid]::NewGuid().ToString('N').Substring(0, 8)
$logPath = Join-Path $distPath "build-logs/$runName"
$null = New-Item -ItemType Directory -Path $logPath -Force
$ohpmLog = Join-Path $logPath 'ohpm.log'
$hvigorLog = Join-Path $logPath 'hvigor.log'
$previousEnvironment = @{}
foreach ($name in @('DEVECO_SDK_HOME', 'JAVA_HOME', 'PATH')) {
    $previousEnvironment[$name] = [Environment]::GetEnvironmentVariable($name, 'Process')
}

Push-Location -LiteralPath $workspacePath
try {
    [Environment]::SetEnvironmentVariable('DEVECO_SDK_HOME', $sdkPath, 'Process')
    [Environment]::SetEnvironmentVariable('JAVA_HOME', $javaPath, 'Process')
    $toolPath = (Split-Path $nodePath -Parent), (Split-Path $ohpmPath -Parent), (Join-Path $javaPath 'bin')
    [Environment]::SetEnvironmentVariable('PATH', (($toolPath + $previousEnvironment['PATH']) -join ';'), 'Process')
    Invoke-NodeTool @($ohpmPath, 'install', '--all') $ohpmLog
    Invoke-NodeTool @($hvigorPath, '--mode', 'module', '-p', "product=$Target", '-p', "module=entry@$Target", '-p', "buildMode=$BuildMode", 'assembleHap', '--no-daemon') $hvigorLog

    $sourceHap = Require-File (Join-Path $workspacePath "entry/build/$Target/outputs/$Target/entry-$Target-unsigned.hap")
    $archive = [IO.Compression.ZipFile]::OpenRead($sourceHap)
    try {
        $entryNames = @($archive.Entries | ForEach-Object { $_.FullName })
        if (@($entryNames | Group-Object | Where-Object { $_.Count -gt 1 }).Count -gt 0) { throw 'HAP contains duplicate entry names.' }
        foreach ($name in @('module.json', 'ets/modules.abc', 'resources.index', "libs/$abi/libharmogram.so", "libs/$abi/libattachmentmeta.so", "libs/$abi/libc++_shared.so")) {
            $entry = $archive.GetEntry($name)
            if ($null -eq $entry -or $entry.Length -eq 0) { throw "Required HAP entry is missing or empty: $name" }
        }
        $nativeLibraries = @($archive.Entries | Where-Object { $_.FullName -match '^libs/[^/]+/[^/]+\.so(?:\..*)?$' })
        foreach ($entry in $nativeLibraries) {
            if (!$entry.FullName.StartsWith("libs/$abi/")) { throw "Unexpected native ABI: $($entry.FullName)" }
            Assert-TargetElf $entry
        }
        $moduleJson = (Read-EntryText $archive.GetEntry('module.json')) | ConvertFrom-Json -AsHashtable
        if ($moduleJson.app.buildMode -ne $BuildMode -or $moduleJson.module.name -ne 'entry') { throw 'Packaged module/build mode differs from the requested build.' }
        $versionName = [string] $moduleJson.app.versionName
        if ($versionName -notmatch '^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$' -or
            [string]::IsNullOrWhiteSpace($moduleJson.app.bundleName) -or
            [string]::IsNullOrWhiteSpace($moduleJson.app.compileSdkVersion)) { throw 'Required packaged app metadata is missing or invalid.' }
        $tdlibIncluded = @($entryNames | Where-Object { $_ -match '^libs/[^/]+/libtdjson\.so(?:\..*)?$' }).Count -gt 0
        if ($Target -eq 'emulator' -and $tdlibIncluded) { throw 'The emulator demo artifact must not include an unverified TDLib library.' }
        if ($Target -eq 'emulatorlive' -and !$tdlibIncluded) { throw 'The live emulator artifact requires an audited x86_64 TDLib library.' }
        $tdlibAudit = $null
        if ($tdlibIncluded) {
            $tdEntries = @($archive.Entries | Where-Object { $_.FullName -match '^libs/[^/]+/libtdjson\.so(?:\..*)?$' })
            if ($tdEntries.Count -ne 1 -or $tdEntries[0].FullName -ne "libs/$abi/libtdjson.so") { throw 'TDLib must use one exact ABI and libtdjson.so filename.' }
            $stagedTdlib = Join-Path $logPath 'packaged-libtdjson.so'
            [IO.Compression.ZipFileExtensions]::ExtractToFile($tdEntries[0], $stagedTdlib)
            $elfReport = @(& $readelfPath '-d' '--dyn-syms' '--wide' $stagedTdlib 2>&1 | ForEach-Object { "$_" }) -join "`n"
            if ($LASTEXITCODE -ne 0) { throw 'Cannot inspect packaged TDLib dynamic metadata.' }
            Set-Content -LiteralPath (Join-Path $logPath 'packaged-tdlib-elf.txt') -Value $elfReport -Encoding utf8
            if ($elfReport -notmatch '\(SONAME\)[^\r\n]*\[libtdjson\.so\]' -or
                $elfReport -match '\((RPATH|RUNPATH|TEXTREL)\)' -or $elfReport -match '\(FLAGS\)[^\r\n]*TEXTREL') { throw 'Packaged TDLib has an invalid SONAME, runtime search path or text relocation.' }
            $exports = @('td_json_client_create', 'td_json_client_send', 'td_json_client_receive', 'td_json_client_destroy')
            foreach ($symbol in $exports) {
                if ($elfReport -notmatch "(?m)^\s*\d+:\s+\S+\s+\d+\s+FUNC\s+GLOBAL\s+DEFAULT\s+(?!UND)\S+\s+$symbol(?:@\S+)?\s*$") { throw "Packaged TDLib is missing export: $symbol" }
            }
            $needed = @([regex]::Matches($elfReport, '\(NEEDED\)[^\r\n]*\[([^\]]+)\]') | ForEach-Object { $_.Groups[1].Value } | Select-Object -Unique)
            $loaderName = if ($abi -eq 'arm64-v8a') { 'ld-musl-aarch64.so.1' } else { 'ld-musl-x86_64.so.1' }
            $systemLibraries = @('libc.so', 'libm.so', 'libdl.so', 'libpthread.so', 'librt.so', 'libatomic.so', $loaderName)
            foreach ($library in $needed) {
                if ($systemLibraries -notcontains $library -and $entryNames -notcontains "libs/$abi/$library") { throw "Packaged TDLib has an unresolved dependency: $library" }
            }
            $tdlibAudit = [ordered]@{ soname = 'libtdjson.so'; sha256 = (Get-FileHash -LiteralPath $stagedTdlib -Algorithm SHA256).Hash.ToLowerInvariant(); exports = $exports; needed = $needed; elfReport = (Join-Path $logPath 'packaged-tdlib-elf.txt') }
        }
        $libraryMetadata = @($nativeLibraries | ForEach-Object { [ordered]@{ path = $_.FullName; bytes = $_.Length; elfClass = 64; machine = $machineName } })
    } finally { $archive.Dispose() }

    $artifactName = "Harmogram-$versionName-$artifactSuffix-unsigned.hap"
    $artifactPath = Join-Path $distPath $artifactName
    $shaPath = "$artifactPath.sha256"
    $manifestPath = Join-Path $distPath "Harmogram-$versionName-$artifactSuffix-unsigned.manifest.json"
    # Stage all deliverables before publishing; the manifest is published last.
    $stagedHap = Join-Path $logPath $artifactName
    Copy-Item -LiteralPath $sourceHap -Destination $stagedHap
    $sha256 = (Get-FileHash -LiteralPath $stagedHap -Algorithm SHA256).Hash.ToLowerInvariant()
    $manifest = [ordered]@{
        builtAtUtc = [DateTime]::UtcNow.ToString('o'); artifact = $artifactName
        sha256 = $sha256; bytes = (Get-Item -LiteralPath $stagedHap).Length
        buildMode = $BuildMode; target = $Target; abi = $abi; signed = $false; tdlibIncluded = $tdlibIncluded
        deviceTested = $false; devEcoHome = $DevEcoHome; sdkHome = $sdkPath; tdlibAudit = $tdlibAudit
        sourceHap = $sourceHap; logs = $logPath; moduleJson = $moduleJson; nativeLibraries = $libraryMetadata
    }
    $stagedSha = Join-Path $logPath 'artifact.sha256'
    $stagedManifest = Join-Path $logPath 'manifest.pending.json'
    [IO.File]::WriteAllText($stagedSha, "$sha256 *$artifactName`n", [Text.UTF8Encoding]::new($false))
    [IO.File]::WriteAllText($stagedManifest, ($manifest | ConvertTo-Json -Depth 30), [Text.UTF8Encoding]::new($false))
    [IO.File]::Move($stagedHap, $artifactPath, $true)
    [IO.File]::Move($stagedSha, $shaPath, $true)
    [IO.File]::Move($stagedManifest, $manifestPath, $true)
    Write-Host "Unsigned HAP: $artifactPath"
    Write-Host "SHA256: $sha256"
    Write-Host "Manifest: $manifestPath"
} finally {
    foreach ($name in $previousEnvironment.Keys) { [Environment]::SetEnvironmentVariable($name, $previousEnvironment[$name], 'Process') }
    Pop-Location
}
