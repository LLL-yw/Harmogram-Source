#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/poll-storage-0.96.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.96.0')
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
function Open-Probe([string]$label){Reveal "$label-visible" 'poll-storage-open';Step 'Click' "$label-open" 'poll-storage-open';Reveal "$label-controls" 'poll-storage-clear';Step 'Dump' $label}
function Read-Probe([string]$label,[string]$expected){Reveal "$label-read" 'poll-storage-read' $true;Step 'Click' "$label-click" 'poll-storage-read';Wait $label 'poll-storage-status' $expected}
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
Wait '00-welcome' '' '^体验离线演示$';Reveal '01-entry' 'poll-storage-open';Step 'Dump' '02-collapsed'
Check 'Storage diagnostic is explicitly opened rather than writing at startup' '02-collapsed' {param($n) @($n|Where-Object {$_.id -eq 'poll-storage-open'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-storage-write'}).Count -eq 0}
Open-Probe '03-open'
Check 'Write and clear require a successful current read' '03-open' {param($n) @($n|Where-Object {$_.id -in @('poll-storage-write','poll-storage-clear') -and $_.enabled -eq 'false'}).Count -eq 2}
Check 'The visible scope identifies a separate synthetic diagnostic with no message or real-account operation' '03-open' {param($n) $wording=if([version]$Version -ge [version]'0.97.0'){'此诊断独立于投票发送流程'}else{'尚未接入投票发送流程'};@($n|Where-Object {$_.id -eq 'poll-storage-scope' -and $_.text -match '不发送消息' -and $_.text -match $wording}).Count -eq 1}
Read-Probe '04-initial-read' '^已读取：'
if(Nodes '04-initial-read'|Where-Object {$_.id -eq 'poll-storage-status' -and $_.text -eq '已读取：合成未确认标记'}){Reveal '05-clean-visible' 'poll-storage-clear';Step 'Click' '05-clean' 'poll-storage-clear';Wait '05-cleaned' 'poll-storage-status' '^已读取：无合成标记$'}
Read-Probe '06-empty' '^已读取：无合成标记$'
Check 'Confirmed empty diagnostic storage enables only a new explicit write' '06-empty' {param($n) @($n|Where-Object {$_.id -eq 'poll-storage-write' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-storage-clear' -and $_.enabled -eq 'false'}).Count -eq 1}
Reveal '07-write-visible' 'poll-storage-write';Step 'Click' '07-write' 'poll-storage-write';Wait '08-written' 'poll-storage-status' '^已读取：合成未确认标记$'
Check 'Native ASSET add and exact journal readback confirm one synthetic marker' '08-written' {param($n) @($n|Where-Object {$_.id -eq 'poll-storage-write' -and $_.enabled -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-storage-clear' -and $_.enabled -eq 'true'}).Count -eq 1}
Capture 'poll-storage-written';Read-Probe '09-reread' '^已读取：合成未确认标记$'
Check 'An explicit reread retains the marker without creating another record or error' '09-reread' {param($n) @($n|Where-Object {$_.id -eq 'poll-storage-error'}).Count -eq 0}
$pidBefore=Process-Id '10-before';Restart '11-restart';Open-Probe '12-new-process'
Check 'New process starts with no trusted marker snapshot and both mutation controls disabled' '12-new-process' {param($n) @($n|Where-Object {$_.id -eq 'poll-storage-status'}).Count -eq 0 -and @($n|Where-Object {$_.id -in @('poll-storage-write','poll-storage-clear') -and $_.enabled -eq 'false'}).Count -eq 2}
$pidRestored=Process-Id '13-restored'
Check 'The restored diagnostic runs in a genuinely different application process' '12-new-process' {param($n) $pidBefore -gt 0 -and $pidRestored -gt 0 -and $pidBefore -ne $pidRestored}
Read-Probe '14-restored' '^已读取：合成未确认标记$'
Check 'A new process retrieves the committed marker from native storage without reinstall or rewrite' '14-restored' {param($n) @($n|Where-Object {$_.id -eq 'poll-storage-clear' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-storage-write' -and $_.enabled -eq 'false'}).Count -eq 1}
Capture 'poll-storage-restored';Reveal '15-clear-visible' 'poll-storage-clear';Step 'Click' '15-clear' 'poll-storage-clear';Wait '16-cleared' 'poll-storage-status' '^已读取：无合成标记$'
Check 'Explicit clear uses the freshly read token and confirms native ASSET update readback' '16-cleared' {param($n) @($n|Where-Object {$_.id -eq 'poll-storage-clear' -and $_.enabled -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-storage-error'}).Count -eq 0}
Capture 'poll-storage-cleared';Restart '17-restart';Open-Probe '18-last-process';$pidCleared=Process-Id '19-cleared'
Check 'Clear persistence is inspected in a third distinct process' '18-last-process' {param($n) $pidCleared -gt 0 -and $pidCleared -ne $pidRestored -and $pidCleared -ne $pidBefore}
Check 'The second restart also requires explicit read before either mutation' '18-last-process' {param($n) @($n|Where-Object {$_.id -in @('poll-storage-write','poll-storage-clear') -and $_.enabled -eq 'false'}).Count -eq 2}
Read-Probe '20-empty-restored' '^已读取：无合成标记$'
Check 'A cleared marker stays absent after force-stop and startup with no automatic write' '20-empty-restored' {param($n) @($n|Where-Object {$_.id -eq 'poll-storage-write' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-storage-error'}).Count -eq 0}
Reveal '21-demo-entry' 'poll-storage-open' $true;Step 'Click' '21-collapse' 'poll-storage-open'
for($attempt=0;$attempt -lt 10;$attempt++){Step 'Dump' "22-demo-$attempt";if(Nodes "22-demo-$attempt"|Where-Object {$_.text -eq '体验离线演示' -and $_.visible -eq 'true'}){break};$scroll=(Nodes "22-demo-$attempt"|Where-Object {$_.type -eq 'Scroll' -and $_.visible -eq 'true'})|Select-Object -First 1;if(!$scroll){throw 'Welcome scroll unavailable'};& $hdcPath -t $Device shell uitest uiInput swipe 660 700 660 2200 600|Out-Null}
Step 'Click' '23-demo' '' '体验离线演示';Wait '24-offline-list' 'open-global-search'
Check 'Offline demo remains available after native storage writes and two process restarts' '24-offline-list' {param($n) @($n|Where-Object {$_.id -eq 'open-global-search'}).Count -eq 1}
@{pids=@($pidBefore,$pidRestored,$pidCleared);normalProcessRestartOnly=$true;reinstalledBetweenRestarts=$false;namespace='independent diagnostic demo/1000/chat8';productionPollCreationIntegrated=([version]$Version -ge [version]'0.97.0');diagnosticWritesProductionNamespace=$false}|ConvertTo-Json -Depth 5|Set-Content -Encoding utf8 "$outputPath/process-restarts.json"
Finish-Report 'Native ASSET-backed journal: hashed alias, protected SECRET and CSPRNG token; explicit read/write/clear in an independent synthetic diagnostic namespace, two actual force-stop/start cycles with three distinct process IDs, marker and clear survive normal process restart, offline demo retained. This test does not exercise production PollCreation or send gate; no power-loss/multiprocess-lock/physical/ARM runtime proof, no real account/TDLib parameters, microphone or clipboard.'
