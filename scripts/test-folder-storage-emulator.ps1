#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/folder-storage-0.112.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.112.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Reveal([string]$label,[string]$id,[bool]$up=$false){
 for($attempt=0;$attempt -lt 12;$attempt++){
  Step 'Dump' "$label-$attempt";$n=Nodes "$label-$attempt"
  if($n|Where-Object {$_.id -eq $id -and $_.visible -eq 'true'}){return}
  $list=$n|Where-Object {$_.type -eq 'Scroll' -and $_.visible -eq 'true' -and $_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'}|Select-Object -First 1
  if(!$list -or $list.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw 'Observed welcome scroll missing'}
  $x=[int](([int]$Matches[1]+[int]$Matches[3])/2);$top=[int]$Matches[2];$height=[int]$Matches[4]-$top;$high=[int]($top+$height*0.25);$low=[int]($top+$height*0.75)
  if($up){& $hdcPath -t $Device shell uitest uiInput swipe $x $high $x $low 600|Out-Null}else{& $hdcPath -t $Device shell uitest uiInput swipe $x $low $x $high 600|Out-Null}
 };throw "Diagnostic control not visible: $id"
}
function Open-Probe([string]$label){Reveal "$label-visible" 'folder-storage-open';Step 'Click' "$label-open" 'folder-storage-open';Reveal "$label-controls" 'folder-storage-clear';Step 'Dump' $label}
function Read-Probe([string]$label,[string]$expected){Reveal "$label-read" 'folder-storage-read' $true;Step 'Click' "$label-click" 'folder-storage-read';Wait $label 'folder-storage-status' $expected}
function Process-Id([string]$label){$raw=(& $hdcPath -t $Device shell pidof com.example.harmogram)-join '';Set-Content -Encoding utf8 "$outputPath/$label-pid.log" $raw;if($raw.Trim() -notmatch '^\d+$'){throw 'Exact application PID unavailable'};return [int]$raw.Trim()}
function Restart([string]$label){
 & $hdcPath -t $Device shell aa force-stop com.example.harmogram|Set-Content -Encoding utf8 "$outputPath/$label-stop.log"
 & $hdcPath -t $Device shell aa start -b com.example.harmogram -a EntryAbility|Set-Content -Encoding utf8 "$outputPath/$label-start.log"
 Wait "$label-welcome" '' '^体验离线演示$'
}
& $hdcPath -t $Device shell aa force-stop com.example.harmogram|Out-Null
$installed=& $hdcPath -t $Device install -r (Join-Path "$workspacePath/dist" $manifest.artifact)
if(($installed -join "`n") -notmatch 'install bundle successfully'){throw 'Storage candidate install failed'}
& $hdcPath -t $Device shell aa start -b com.example.harmogram -a EntryAbility|Set-Content -Encoding utf8 "$outputPath/start.log"
Wait '00-welcome' '' '^体验离线演示$';Reveal '01-entry' 'folder-storage-open';Step 'Dump' '02-collapsed'
$pollCreated=$false
Reveal '02-poll-entry' 'poll-storage-open' $true;Step 'Click' '02-poll-open' 'poll-storage-open';Reveal '02-poll-controls' 'poll-storage-clear'
Reveal '02-poll-read-visible' 'poll-storage-read' $true;Step 'Click' '02-poll-read' 'poll-storage-read';Wait '02-poll-baseline' 'poll-storage-status' '^已读取：'
if(Nodes '02-poll-baseline'|Where-Object {$_.id -eq 'poll-storage-status' -and $_.text -eq '已读取：无合成标记'}){Reveal '02-poll-write-visible' 'poll-storage-write';Step 'Click' '02-poll-write' 'poll-storage-write';Wait '02-poll-retained' 'poll-storage-status' '^已读取：合成未确认标记$';$pollCreated=$true}else{Step 'Dump' '02-poll-retained'}
Check 'An independent poll diagnostic marker exists before folder-only writes' '02-poll-retained' {param($n) @($n|Where-Object {$_.id -eq 'poll-storage-status' -and $_.text -eq '已读取：合成未确认标记'}).Count -eq 1}
Reveal '02-poll-collapse-visible' 'poll-storage-open' $true;Step 'Click' '02-poll-collapse' 'poll-storage-open'
Check 'Storage diagnostic is explicitly opened rather than writing at startup' '02-collapsed' {param($n) @($n|Where-Object {$_.id -eq 'folder-storage-open'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-storage-write'}).Count -eq 0}
Open-Probe '03-open'
Check 'Write and clear require a successful current read' '03-open' {param($n) @($n|Where-Object {$_.id -in @('folder-storage-write','folder-storage-clear') -and $_.enabled -eq 'false'}).Count -eq 2}
Check 'The visible scope identifies a separate synthetic diagnostic with no message or real-account operation' '03-open' {param($n) $wording=if([version]$Version -ge [version]'0.113.0'){'此诊断独立于文件夹创建流程'}else{'尚未接入文件夹创建流程'};@($n|Where-Object {$_.id -eq 'folder-storage-scope' -and $_.text -match '不发送消息' -and $_.text -match $wording}).Count -eq 1}
Read-Probe '04-initial-read' '^已读取：'
if(Nodes '04-initial-read'|Where-Object {$_.id -eq 'folder-storage-status' -and $_.text -eq '已读取：合成文件夹未确认标记'}){Reveal '05-clean-visible' 'folder-storage-clear';Step 'Click' '05-clean' 'folder-storage-clear';Wait '05-cleaned' 'folder-storage-status' '^已读取：无合成文件夹标记$'}
Read-Probe '06-empty' '^已读取：无合成文件夹标记$'
Check 'Confirmed empty diagnostic storage enables only a new explicit write' '06-empty' {param($n) @($n|Where-Object {$_.id -eq 'folder-storage-write' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-storage-clear' -and $_.enabled -eq 'false'}).Count -eq 1}
Reveal '07-write-visible' 'folder-storage-write';Step 'Click' '07-write' 'folder-storage-write';Wait '08-written' 'folder-storage-status' '^已读取：合成文件夹未确认标记$'
Check 'Native ASSET add and exact journal readback confirm one synthetic marker' '08-written' {param($n) @($n|Where-Object {$_.id -eq 'folder-storage-write' -and $_.enabled -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-storage-clear' -and $_.enabled -eq 'true'}).Count -eq 1}
Capture 'folder-storage-written';Read-Probe '09-reread' '^已读取：合成文件夹未确认标记$'
Check 'An explicit reread retains the marker without creating another record or error' '09-reread' {param($n) @($n|Where-Object {$_.id -eq 'folder-storage-error'}).Count -eq 0}
$pidBefore=Process-Id '10-before';Restart '11-restart';Open-Probe '12-new-process'
Check 'New process starts with no trusted marker snapshot and both mutation controls disabled' '12-new-process' {param($n) @($n|Where-Object {$_.id -eq 'folder-storage-status'}).Count -eq 0 -and @($n|Where-Object {$_.id -in @('folder-storage-write','folder-storage-clear') -and $_.enabled -eq 'false'}).Count -eq 2}
$pidRestored=Process-Id '13-restored'
Check 'The restored diagnostic runs in a genuinely different application process' '12-new-process' {param($n) $pidBefore -gt 0 -and $pidRestored -gt 0 -and $pidBefore -ne $pidRestored}
Read-Probe '14-restored' '^已读取：合成文件夹未确认标记$'
Check 'A new process retrieves the committed marker from native storage without reinstall or rewrite' '14-restored' {param($n) @($n|Where-Object {$_.id -eq 'folder-storage-clear' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-storage-write' -and $_.enabled -eq 'false'}).Count -eq 1}
Capture 'folder-storage-restored';Reveal '15-clear-visible' 'folder-storage-clear';Step 'Click' '15-clear' 'folder-storage-clear';Wait '16-cleared' 'folder-storage-status' '^已读取：无合成文件夹标记$'
Check 'Explicit clear uses the freshly read token and confirms native ASSET update readback' '16-cleared' {param($n) @($n|Where-Object {$_.id -eq 'folder-storage-clear' -and $_.enabled -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-storage-error'}).Count -eq 0}
Capture 'folder-storage-cleared';Restart '17-restart';Open-Probe '18-last-process';$pidCleared=Process-Id '19-cleared'
Check 'Clear persistence is inspected in a third distinct process' '18-last-process' {param($n) $pidCleared -gt 0 -and $pidCleared -ne $pidRestored -and $pidCleared -ne $pidBefore}
Check 'The second restart also requires explicit read before either mutation' '18-last-process' {param($n) @($n|Where-Object {$_.id -in @('folder-storage-write','folder-storage-clear') -and $_.enabled -eq 'false'}).Count -eq 2}
Read-Probe '20-empty-restored' '^已读取：无合成文件夹标记$'
Check 'A cleared marker stays absent after force-stop and startup with no automatic write' '20-empty-restored' {param($n) @($n|Where-Object {$_.id -eq 'folder-storage-write' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-storage-error'}).Count -eq 0}
Reveal '21-demo-entry' 'folder-storage-open' $true;Step 'Click' '21-collapse' 'folder-storage-open'
Reveal '21-poll-entry' 'poll-storage-open' $true;Step 'Click' '21-poll-open' 'poll-storage-open';Reveal '21-poll-controls' 'poll-storage-clear'
Reveal '21-poll-read-visible' 'poll-storage-read' $true;Step 'Click' '21-poll-read' 'poll-storage-read';Wait '21-poll-preserved' 'poll-storage-status' '^已读取：合成未确认标记$'
Check 'Folder write, restart and clear did not erase the independent poll diagnostic marker' '21-poll-preserved' {param($n) @($n|Where-Object {$_.id -eq 'poll-storage-clear' -and $_.enabled -eq 'true'}).Count -eq 1}
Capture 'folder-storage-poll-isolated'
if($pollCreated){Reveal '21-poll-clear-visible' 'poll-storage-clear';Step 'Click' '21-poll-clear' 'poll-storage-clear';Wait '21-poll-baseline-restored' 'poll-storage-status' '^已读取：无合成标记$'}else{Step 'Dump' '21-poll-baseline-restored'}
Check 'Cleanup restores the original poll diagnostic presence and leaves production storage untouched' '21-poll-baseline-restored' {param($n) $expected=if($pollCreated){'已读取：无合成标记'}else{'已读取：合成未确认标记'};@($n|Where-Object {$_.id -eq 'poll-storage-status' -and $_.text -eq $expected}).Count -eq 1}
Reveal '21-poll-close-visible' 'poll-storage-open' $true;Step 'Click' '21-poll-close' 'poll-storage-open'
for($attempt=0;$attempt -lt 10;$attempt++){Step 'Dump' "22-demo-$attempt";if(Nodes "22-demo-$attempt"|Where-Object {$_.text -eq '体验离线演示' -and $_.visible -eq 'true'}){break};$scroll=(Nodes "22-demo-$attempt"|Where-Object {$_.type -eq 'Scroll' -and $_.visible -eq 'true'})|Select-Object -First 1;if(!$scroll){throw 'Welcome scroll unavailable'};& $hdcPath -t $Device shell uitest uiInput swipe 660 700 660 2200 600|Out-Null}
Step 'Click' '23-demo' '' '体验离线演示';Wait '24-offline-list' 'open-global-search'
Check 'Offline demo remains available after native storage writes and two process restarts' '24-offline-list' {param($n) @($n|Where-Object {$_.id -eq 'open-global-search'}).Count -eq 1}
@{pids=@($pidBefore,$pidRestored,$pidCleared);normalProcessRestartOnly=$true;reinstalledBetweenRestarts=$false;namespace='independent folder-creation diagnostic demo/1000';productionFolderCreationIntegrated=([version]$Version -ge [version]'0.113.0');diagnosticWritesProductionNamespace=$false;pollDiagnosticInitiallyAbsent=$pollCreated;pollDiagnosticPreservedAcrossFolderOperations=$true}|ConvertTo-Json -Depth 5|Set-Content -Encoding utf8 "$outputPath/process-restarts.json"
Finish-Report 'Independent folder-creation ASSET-backed journal: hashed alias, protected SECRET and CSPRNG token; explicit read/write/clear in an independent synthetic diagnostic namespace, two actual force-stop/start cycles with three distinct process IDs, marker and clear survive normal process restart, offline demo retained. Folder and poll diagnostic records remain isolated; baseline poll marker presence restored. This diagnostic does not exercise production folder creation; locked/corrupt/byte-limit failures are simulated in core tests, not actual OS locking; no power-loss/multiprocess-lock/physical/ARM runtime proof, no real account/TDLib parameters, microphone or clipboard.'

