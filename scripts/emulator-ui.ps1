param(
  [ValidateSet('Dump','Click','LongClick','Text','Back','Home','Swipe','Seek')] [string]$Action = 'Dump',
  [string]$Text = '', [int]$Index = 0,
  [string]$Label = 'snapshot', [string]$Bundle = 'com.example.harmogram',
  [string]$Device = '127.0.0.1:5555', [string]$OutputDirectory = '', [double]$Fraction = 0.6, [string]$NodeId = ''
)
$ErrorActionPreference = 'Stop'
$hdcPath = 'E:\DevEco Studio\sdk\default\openharmony\toolchains\hdc.exe'
if (!$OutputDirectory) { $OutputDirectory = 'dist/runtime-tests/media-20261012' }
$outputDirectory = [IO.Path]::GetFullPath((Join-Path (Join-Path $PSScriptRoot '..') $OutputDirectory))
New-Item -ItemType Directory -Force $outputDirectory | Out-Null
function Walk($node) { $node; foreach ($child in $node.children) { Walk $child } }
function Snapshot([string]$suffix) {
  $path = Join-Path $outputDirectory "$Label$suffix.json"
  $args = @('-t', $Device, 'shell','uitest','dumpLayout')
  if ($Bundle) { $args += @('-b', $Bundle) }
  & $hdcPath @args '-p' '/data/local/tmp/harmogram-media.json' | Out-Null
  & $hdcPath -t $Device file recv /data/local/tmp/harmogram-media.json $path | Out-Null
  $layout = Get-Content -LiteralPath $path -Raw | ConvertFrom-Json
  return @(Walk $layout | ForEach-Object { $_.attributes } | Where-Object { $_ })
}
$nodes = Snapshot '-before'
if ($Action -eq 'Click' -or $Action -eq 'LongClick' -or $Action -eq 'Seek') {
  if ($Action -ne 'Seek' -and !$NodeId -and !$Text) { throw 'A click requires an observed node ID or non-empty exact text' }
  $visibleNodes = @($nodes | Where-Object { $_.visible -eq 'true' -and (!$_.opacity -or [double]$_.opacity -gt 0) })
  $matches = if ($NodeId) { @($visibleNodes | Where-Object { $_.id -eq $NodeId }) }
    elseif ($Action -eq 'Seek') { @($visibleNodes | Where-Object { $_.id -eq 'video-seek' }) } else { @($visibleNodes | Where-Object { $_.text -ceq $Text }) }
  if ($Index -ge $matches.Count) { throw "Text not found: $Text (index $Index)" }
  $bounds = $matches[$Index].bounds
  if ($bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$') { throw "Invalid bounds: $bounds" }
  $x = [int](([int]$Matches[1] + [int]$Matches[3]) / 2)
  $y = [int](([int]$Matches[2] + [int]$Matches[4]) / 2)
  if ($Action -eq 'Seek') { $x = [int]([int]$Matches[1] + ([int]$Matches[3] - [int]$Matches[1]) * [Math]::Clamp($Fraction,[double]0,[double]1)) }
  $clickCommand = if ($Action -eq 'LongClick') { 'longClick' } else { 'click' }
  & $hdcPath -t $Device shell uitest uiInput $clickCommand $x $y
} elseif ($Action -eq 'Text') {
  & $hdcPath -t $Device shell uitest uiInput text $Text
} elseif ($Action -eq 'Back' -or $Action -eq 'Home') {
  & $hdcPath -t $Device shell uitest uiInput keyEvent $Action
} elseif ($Action -eq 'Swipe') {
  & $hdcPath -t $Device shell uitest uiInput swipe 700 2200 700 800 600
}
if ($Action -ne 'Dump') { $nodes = Snapshot '' }
$nodes | Where-Object { $_.text -or $_.hint } | Select-Object type,text,hint,bounds | Format-Table -AutoSize
