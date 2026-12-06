<#
.SYNOPSIS
Build local gperf and GNU make tools; initialize Visual Studio only in this process.
#>
#requires -Version 7.0
[CmdletBinding()]
param(
    [string] $VisualStudioPath = 'D:\Vs_install',
    [string] $GitBash = 'C:\Program Files\Git\bin\bash.exe',
    [string] $MingwHome = 'C:\MinGW'
)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$tools = Join-Path $root 'native-deps/host-tools'
$logs = Join-Path $root 'native-deps/build/logs'
$null = New-Item -ItemType Directory -Path $tools, $logs -Force
if (!(Test-Path -LiteralPath (Join-Path $tools 'gperf.exe'))) {
    & $GitBash --noprofile --norc (Join-Path $PSScriptRoot 'build-host-gperf.sh') $root $MingwHome *> (Join-Path $logs 'gperf.log')
    if ($LASTEXITCODE -ne 0) { throw 'gperf build failed; inspect native-deps/build/logs/gperf.log' }
    Copy-Item -LiteralPath (Join-Path $root 'native-deps/build/gperf-host/src/gperf.exe') -Destination (Join-Path $tools 'gperf.exe')
}
if (!(Test-Path -LiteralPath (Join-Path $tools 'gnumake.exe'))) {
    $previousEnvironment = @{}
    Get-ChildItem Env: | ForEach-Object { $previousEnvironment[$_.Name] = $_.Value }
    try {
        Import-Module (Join-Path $VisualStudioPath 'Common7/Tools/Microsoft.VisualStudio.DevShell.dll')
        Enter-VsDevShell -VsInstallPath $VisualStudioPath -SkipAutomaticLocation -DevCmdArguments '-arch=x64 -host_arch=x64' | Out-Null
        Push-Location -LiteralPath (Join-Path $tools 'make-4.4.1')
        try {
            & './build_w32.bat' --without-guile *> (Join-Path $logs 'make-host.log')
            if ($LASTEXITCODE -ne 0) { throw 'GNU make build failed; inspect make-host.log' }
        } finally { Pop-Location }
        Copy-Item -LiteralPath (Join-Path $tools 'make-4.4.1/WinRel/gnumake.exe') -Destination (Join-Path $tools 'gnumake.exe')
    } finally {
        Get-ChildItem Env: | Where-Object { !$previousEnvironment.ContainsKey($_.Name) } |
            ForEach-Object { [Environment]::SetEnvironmentVariable($_.Name, $null, 'Process') }
        foreach ($name in $previousEnvironment.Keys) { [Environment]::SetEnvironmentVariable($name, $previousEnvironment[$name], 'Process') }
    }
}
$gperfVersion = @(& (Join-Path $tools 'gperf.exe') --version)
if ($LASTEXITCODE -ne 0) { throw 'gperf cannot run' }
Write-Host $gperfVersion[0]
$makeVersion = @(& (Join-Path $tools 'gnumake.exe') --version)
if ($LASTEXITCODE -ne 0) { throw 'GNU make cannot run' }
Write-Host $makeVersion[0]
