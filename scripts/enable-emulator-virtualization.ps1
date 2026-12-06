<#
.SYNOPSIS
Enable the two authorized emulator virtualization features without restarting.
.DESCRIPTION
Run once from an elevated Windows PowerShell. Reports before/after feature
states and restart requirements under this workspace's dist/system-setup.
#>
#requires -Version 5.1
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)] [string] $ResultPath,
    [Parameter(Mandatory = $true)] [string] $LogPath
)

$ErrorActionPreference = 'Stop'
$workspacePath = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$reportRoot = [IO.Path]::GetFullPath((Join-Path $workspacePath 'dist/system-setup')) + [IO.Path]::DirectorySeparatorChar
foreach ($path in @($ResultPath, $LogPath)) {
    if (![IO.Path]::GetFullPath($path).StartsWith($reportRoot, [StringComparison]::OrdinalIgnoreCase)) {
        throw 'Setup reports must stay in this workspace dist/system-setup directory.'
    }
}

$featureNames = @('VirtualMachinePlatform', 'HypervisorPlatform')
$report = [ordered]@{
    startedAtUtc = [DateTime]::UtcNow.ToString('o')
    requestedFeatures = $featureNames
    automaticRestart = $false
    status = 'running'
    before = @()
    after = @()
    restartNeeded = $false
    error = $null
    log = $LogPath
}
$setupExitCode = 0

try {
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
    $principal = New-Object Security.Principal.WindowsPrincipal($identity)
    if (!$principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
        throw 'Administrator authorization is required to enable Windows features.'
    }
    foreach ($featureName in $featureNames) {
        $feature = Get-WindowsOptionalFeature -Online -FeatureName $featureName -LogPath $LogPath
        $report.before += [ordered]@{ name = $featureName; state = [string] $feature.State }
        if ([string] $feature.State -eq 'EnablePending') {
            $report.restartNeeded = $true
        } elseif ([string] $feature.State -ne 'Enabled') {
            $enabled = Enable-WindowsOptionalFeature -Online -FeatureName $featureName -All -NoRestart -LogPath $LogPath
            $report.restartNeeded = $report.restartNeeded -or [bool] $enabled.RestartNeeded
        }
    }
    foreach ($featureName in $featureNames) {
        $feature = Get-WindowsOptionalFeature -Online -FeatureName $featureName -LogPath $LogPath
        $featureState = [string] $feature.State
        $report.after += [ordered]@{ name = $featureName; state = $featureState }
        if ($featureState -eq 'EnablePending') { $report.restartNeeded = $true }
        if ($featureState -notin @('Enabled', 'EnablePending')) {
            throw "Feature $featureName was not enabled: $featureState"
        }
    }
    $report.status = if ($report.restartNeeded) { 'pending-restart' } else { 'enabled' }
} catch {
    $report.status = 'failed'
    $report.error = $_.Exception.Message
    $setupExitCode = 1
} finally {
    $report.completedAtUtc = [DateTime]::UtcNow.ToString('o')
    [IO.File]::WriteAllText($ResultPath, ($report | ConvertTo-Json -Depth 8), (New-Object Text.UTF8Encoding($false)))
}

exit $setupExitCode
