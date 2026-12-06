<#
.SYNOPSIS
Fetch pinned public native sources into the workspace and verify archive hashes.
#>
#requires -Version 7.0
[CmdletBinding()]
param([string] $SdkNativePath = 'E:\DevEco Studio\sdk\default\openharmony\native')

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$cmake = Join-Path $SdkNativePath 'build-tools/cmake/bin/cmake.exe'
if (!(Test-Path -LiteralPath $cmake)) { throw "Missing SDK CMake: $cmake" }
$locks = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'native-sources.json') -Raw | ConvertFrom-Json
$downloads = Join-Path $root 'native-deps/downloads'
$sources = Join-Path $root 'native-deps/sources'
$hostTools = Join-Path $root 'native-deps/host-tools'
$null = New-Item -ItemType Directory -Path $downloads, $sources, $hostTools -Force
$archives = @(
    @{ name = 'openssl'; lock = $locks.openssl; destination = $sources },
    @{ name = 'zlib'; lock = $locks.zlib; destination = $sources },
    @{ name = 'gperf'; lock = $locks.gperf; destination = $sources },
    @{ name = 'perl'; lock = $locks.perlSource; destination = $hostTools }
    @{ name = 'make'; lock = $locks.make; destination = $hostTools }
)
foreach ($module in $locks.perlModules) {
    $archives += @{ name = $module.name; lock = $module; destination = $hostTools }
}
foreach ($item in $archives) {
    $name = "$($item.name)-$($item.lock.version)"
    if ($name -notmatch '^[A-Za-z0-9._-]+$' -or $item.lock.sha256 -notmatch '^[a-f0-9]{64}$' -or
        ([uri]$item.lock.url).Scheme -ne 'https') { throw 'Invalid pinned source metadata' }
    $archive = Join-Path $downloads "$name.tar.gz"
    if (!(Test-Path -LiteralPath $archive)) {
        Write-Host "Downloading $name"
        Invoke-WebRequest -Uri $item.lock.url -OutFile $archive -TimeoutSec 180
    }
    if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash.ToLowerInvariant() -ne $item.lock.sha256) {
        throw "Checksum mismatch: $archive; existing files are preserved for inspection"
    }
    $directory = Join-Path $item.destination $name
    if (!(Test-Path -LiteralPath $directory)) {
        $entries = @(& $cmake -E tar tf $archive)
        if ($LASTEXITCODE -ne 0 -or $entries.Count -eq 0) { throw "Cannot inspect $archive" }
        foreach ($entry in $entries) {
            if ($entry -match '(^[/\\]|^[A-Za-z]:|(^|[/\\])\.\.([/\\]|$))' -or
                ($entry -ne $name -and !$entry.StartsWith("$name/", [StringComparison]::Ordinal))) { throw "Unsafe archive entry: $entry" }
        }
        Push-Location -LiteralPath $item.destination
        try {
            & $cmake -E tar xf $archive
            if ($LASTEXITCODE -ne 0) { throw "Extraction failed: $archive" }
        } finally { Pop-Location }
    }
    Write-Host "Verified archive $name; source directory $directory"
}

$commit = [string]$locks.tdlib.commit
if ($commit -notmatch '^[a-f0-9]{40}$' -or $locks.tdlib.repository -ne 'https://github.com/tdlib/td.git') {
    throw 'Review TDLib source metadata before fetching'
}
$tdSource = Join-Path $sources ("td-" + $commit.Substring(0, 8))
if (!(Test-Path -LiteralPath $tdSource)) {
    & git -c init.defaultBranch=source -c core.longpaths=true init --quiet $tdSource
    if ($LASTEXITCODE -ne 0) { throw 'TDLib git init failed' }
    & git -C $tdSource -c core.longpaths=true -c http.version=HTTP/1.1 fetch --depth 1 --no-tags $locks.tdlib.repository $commit
    if ($LASTEXITCODE -ne 0) { throw 'Pinned TDLib fetch failed' }
    & git -C $tdSource -c core.longpaths=true checkout --detach --quiet FETCH_HEAD
    if ($LASTEXITCODE -ne 0) { throw 'TDLib checkout failed' }
}
$head = (& git -C $tdSource --no-optional-locks rev-parse HEAD).Trim()
if ($LASTEXITCODE -ne 0 -or $head -ne $commit) { throw 'Existing TDLib checkout differs from the pinned commit' }
$changes = (& git -C $tdSource --no-optional-locks diff --name-only $commit --) -join "`n"
if ($LASTEXITCODE -ne 0 -or ![string]::IsNullOrWhiteSpace($changes)) { throw 'TDLib checkout has tracked changes' }
Write-Host "Pinned TDLib: $tdSource ($head)"
