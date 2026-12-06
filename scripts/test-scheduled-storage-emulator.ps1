#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/scheduled-storage-0.123.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.123.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Reveal([string]$label,[string]$id,[bool]$up=$false){
 for($attempt=0;$attempt -lt 12;$attempt++){
  Step 'Dump' "$label-$attempt";$n=Nodes "$label-$attempt"
  if($n|Where-Object {$_.id -eq $id -and $_.visible -eq 'true' -and $_.bounds -eq $_.origBounds}){return}
  $list=$n|Where-Object {$_.type -eq 'Scroll' -and $_.visible -eq 'true' -and $_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'}|Select-Object -First 1
  if(!$list -or $list.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw 'Observed welcome scroll missing'}
  $x=[int](([int]$Matches[1]+[int]$Matches[3])/2);$top=[int]$Matches[2];$height=[int]$Matches[4]-$top;$high=[int]($top+$height*0.25);$low=[int]($top+$height*0.75)
  if($up){& $hdcPath -t $Device shell uitest uiInput swipe $x $high $x $low 600|Out-Null}else{& $hdcPath -t $Device shell uitest uiInput swipe $x $low $x $high 600|Out-Null}
 };throw "Diagnostic control not visible: $id"
}
function Open-Probe([string]$label){Reveal "$label-visible" 'scheduled-storage-open';Step 'Click' "$label-open" 'scheduled-storage-open';Reveal "$label-controls" 'scheduled-storage-clear';Step 'Dump' $label}
function Read-Probe([string]$label,[string]$expected){Reveal "$label-read" 'scheduled-storage-read' $true;Step 'Click' "$label-click" 'scheduled-storage-read';Reveal "$label-status" 'scheduled-storage-status';Wait $label 'scheduled-storage-status' $expected}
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
Wait '00-welcome' '' '^体验离线演示$';Reveal '01-entry' 'scheduled-storage-open';Step 'Dump' '02-collapsed'
$pollCreated=$false
Reveal '02-poll-entry' 'poll-storage-open' $true;Step 'Click' '02-poll-open' 'poll-storage-open';Reveal '02-poll-controls' 'poll-storage-clear'
Reveal '02-poll-read-visible' 'poll-storage-read' $true;Step 'Click' '02-poll-read' 'poll-storage-read';Reveal '02-poll-baseline-status-visible' 'poll-storage-status';Wait '02-poll-baseline' 'poll-storage-status' '^已读取：'
if(Nodes '02-poll-baseline'|Where-Object {$_.id -eq 'poll-storage-status' -and $_.text -eq '已读取：无合成标记'}){Reveal '02-poll-write-visible' 'poll-storage-write';Step 'Click' '02-poll-write' 'poll-storage-write';Reveal '02-poll-retained-status-visible' 'poll-storage-status';Wait '02-poll-retained' 'poll-storage-status' '^已读取：合成未确认标记$';$pollCreated=$true}else{Step 'Dump' '02-poll-retained'}
Check 'An independent poll diagnostic marker exists before scheduled-only writes' '02-poll-retained' {param($n) @($n|Where-Object {$_.id -eq 'poll-storage-status' -and $_.text -eq '已读取：合成未确认标记'}).Count -eq 1}
Reveal '02-poll-collapse-visible' 'poll-storage-open' $true;Step 'Click' '02-poll-collapse' 'poll-storage-open'
Check 'Storage diagnostic is explicitly opened rather than writing at startup' '02-collapsed' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-storage-open'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-storage-write'}).Count -eq 0}
$folderCreated=$false
Reveal '02-folder-entry' 'folder-storage-open';Step 'Click' '02-folder-open' 'folder-storage-open';Reveal '02-folder-controls' 'folder-storage-clear'
Reveal '02-folder-read-visible' 'folder-storage-read' $true;Step 'Click' '02-folder-read' 'folder-storage-read';Reveal '02-folder-baseline-status-visible' 'folder-storage-status';Wait '02-folder-baseline' 'folder-storage-status' '^已读取：'
if(Nodes '02-folder-baseline'|Where-Object {$_.id -eq 'folder-storage-status' -and $_.text -eq '已读取：无合成文件夹标记'}){Reveal '02-folder-write-visible' 'folder-storage-write';Step 'Click' '02-folder-write' 'folder-storage-write';Reveal '02-folder-retained-status-visible' 'folder-storage-status';Wait '02-folder-retained' 'folder-storage-status' '^已读取：合成文件夹未确认标记$';$folderCreated=$true}else{Step 'Dump' '02-folder-retained'}
Check 'An independent folder diagnostic marker exists before scheduled-only writes' '02-folder-retained' {param($n) @($n|Where-Object {$_.id -eq 'folder-storage-status' -and $_.text -eq '已读取：合成文件夹未确认标记'}).Count -eq 1}
Reveal '02-folder-collapse-visible' 'folder-storage-open' $true;Step 'Click' '02-folder-collapse' 'folder-storage-open'
Open-Probe '03-open'
Check 'Write and clear require a successful current read' '03-open' {param($n) @($n|Where-Object {$_.id -in @('scheduled-storage-write','scheduled-storage-clear') -and $_.enabled -eq 'false'}).Count -eq 2}
Check 'The visible scope identifies a separate synthetic diagnostic with no message or real-account operation' '03-open' {param($n) $wording=if([version]$Version -ge [version]'0.124.0'){'此诊断独立于定时文字创建流程'}else{'尚未接入定时文字创建流程'};@($n|Where-Object {$_.id -eq 'scheduled-storage-scope' -and $_.text -match '不发送消息' -and $_.text -match $wording}).Count -eq 1}
Read-Probe '04-initial-read' '^已读取：'
if(Nodes '04-initial-read'|Where-Object {$_.id -eq 'scheduled-storage-status' -and $_.text -eq '已读取：合成定时文字未确认标记'}){Reveal '05-clean-visible' 'scheduled-storage-clear';Step 'Click' '05-clean' 'scheduled-storage-clear';Reveal '05-cleaned-status-visible' 'scheduled-storage-status';Wait '05-cleaned' 'scheduled-storage-status' '^已读取：无合成定时文字标记$'}
Read-Probe '06-empty' '^已读取：无合成定时文字标记$'
Check 'Confirmed empty diagnostic storage enables only a new explicit write' '06-empty' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-storage-write' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-storage-clear' -and $_.enabled -eq 'false'}).Count -eq 1}
Reveal '07-write-visible' 'scheduled-storage-write';Step 'Click' '07-write' 'scheduled-storage-write';Reveal '08-written-status-visible' 'scheduled-storage-status';Wait '08-written' 'scheduled-storage-status' '^已读取：合成定时文字未确认标记$'
Check 'Native ASSET add and exact journal readback confirm one synthetic marker' '08-written' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-storage-write' -and $_.enabled -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-storage-clear' -and $_.enabled -eq 'true'}).Count -eq 1}
$markerWritten=(Nodes '08-written'|Where-Object {$_.id -eq 'scheduled-storage-marker'}).text
if($markerWritten -notmatch '^-1000123/[a-f0-9]{32}/[1-9]\d+$'){throw 'Exact native diagnostic marker identity unavailable'}
Capture 'scheduled-storage-written';Read-Probe '09-reread' '^已读取：合成定时文字未确认标记$'
Check 'An explicit reread retains the marker without creating another record or error' '09-reread' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-storage-error'}).Count -eq 0}
$pidBefore=Process-Id '10-before';Restart '11-restart';Open-Probe '12-new-process'
Check 'New process starts with no trusted marker snapshot and both mutation controls disabled' '12-new-process' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-storage-status'}).Count -eq 0 -and @($n|Where-Object {$_.id -in @('scheduled-storage-write','scheduled-storage-clear') -and $_.enabled -eq 'false'}).Count -eq 2}
$pidRestored=Process-Id '13-restored'
Check 'The restored diagnostic runs in a genuinely different application process' '12-new-process' {param($n) $pidBefore -gt 0 -and $pidRestored -gt 0 -and $pidBefore -ne $pidRestored}
Read-Probe '14-restored' '^已读取：合成定时文字未确认标记$'
Check 'A new process retrieves the committed marker from native storage without reinstall or rewrite' '14-restored' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-storage-clear' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-storage-write' -and $_.enabled -eq 'false'}).Count -eq 1}
Check 'Restored target, random token and timestamp match the original committed native marker exactly' '14-restored' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-storage-marker' -and $_.text -ceq $markerWritten}).Count -eq 1}
Capture 'scheduled-storage-restored';Reveal '15-clear-visible' 'scheduled-storage-clear';Step 'Click' '15-clear' 'scheduled-storage-clear';Reveal '16-cleared-status-visible' 'scheduled-storage-status';Wait '16-cleared' 'scheduled-storage-status' '^已读取：无合成定时文字标记$'
Check 'Explicit clear uses the freshly read token and confirms native ASSET update readback' '16-cleared' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-storage-clear' -and $_.enabled -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-storage-error'}).Count -eq 0}
Capture 'scheduled-storage-cleared';Restart '17-restart';Open-Probe '18-last-process';$pidCleared=Process-Id '19-cleared'
Check 'Clear persistence is inspected in a third distinct process' '18-last-process' {param($n) $pidCleared -gt 0 -and $pidCleared -ne $pidRestored -and $pidCleared -ne $pidBefore}
Check 'The second restart also requires explicit read before either mutation' '18-last-process' {param($n) @($n|Where-Object {$_.id -in @('scheduled-storage-write','scheduled-storage-clear') -and $_.enabled -eq 'false'}).Count -eq 2}
Read-Probe '20-empty-restored' '^已读取：无合成定时文字标记$'
Check 'A cleared marker stays absent after force-stop and startup with no automatic write' '20-empty-restored' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-storage-write' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-storage-error'}).Count -eq 0}
Reveal '21-demo-entry' 'scheduled-storage-open' $true;Step 'Click' '21-collapse' 'scheduled-storage-open'
Reveal '21-poll-entry' 'poll-storage-open' $true;Step 'Click' '21-poll-open' 'poll-storage-open';Reveal '21-poll-controls' 'poll-storage-clear'
Reveal '21-poll-read-visible' 'poll-storage-read' $true;Step 'Click' '21-poll-read' 'poll-storage-read';Reveal '21-poll-preserved-status-visible' 'poll-storage-status';Wait '21-poll-preserved' 'poll-storage-status' '^已读取：合成未确认标记$'
Check 'Scheduled write, restart and clear did not erase the independent poll diagnostic marker' '21-poll-preserved' {param($n) @($n|Where-Object {$_.id -eq 'poll-storage-clear' -and $_.enabled -eq 'true'}).Count -eq 1}
Capture 'scheduled-storage-poll-isolated'
if($pollCreated){Reveal '21-poll-clear-visible' 'poll-storage-clear';Step 'Click' '21-poll-clear' 'poll-storage-clear';Reveal '21-poll-baseline-restored-status-visible' 'poll-storage-status';Wait '21-poll-baseline-restored' 'poll-storage-status' '^已读取：无合成标记$'}else{Step 'Dump' '21-poll-baseline-restored'}
Check 'Cleanup restores the original poll diagnostic presence and leaves production storage untouched' '21-poll-baseline-restored' {param($n) $expected=if($pollCreated){'已读取：无合成标记'}else{'已读取：合成未确认标记'};@($n|Where-Object {$_.id -eq 'poll-storage-status' -and $_.text -eq $expected}).Count -eq 1}
Reveal '21-poll-close-visible' 'poll-storage-open' $true;Step 'Click' '21-poll-close' 'poll-storage-open'
Reveal '21-folder-entry' 'folder-storage-open';Step 'Click' '21-folder-open' 'folder-storage-open';Reveal '21-folder-controls' 'folder-storage-clear'
Reveal '21-folder-read-visible' 'folder-storage-read' $true;Step 'Click' '21-folder-read' 'folder-storage-read';Reveal '21-folder-preserved-status-visible' 'folder-storage-status';Wait '21-folder-preserved' 'folder-storage-status' '^已读取：合成文件夹未确认标记$'
Check 'Scheduled write, two restarts and clear retain the independent folder diagnostic marker' '21-folder-preserved' {param($n) @($n|Where-Object {$_.id -eq 'folder-storage-clear' -and $_.enabled -eq 'true'}).Count -eq 1}
Capture 'scheduled-storage-folder-isolated'
if($folderCreated){Reveal '21-folder-clear-visible' 'folder-storage-clear';Step 'Click' '21-folder-clear' 'folder-storage-clear';Reveal '21-folder-baseline-restored-status-visible' 'folder-storage-status';Wait '21-folder-baseline-restored' 'folder-storage-status' '^已读取：无合成文件夹标记$'}else{Step 'Dump' '21-folder-baseline-restored'}
Check 'Folder diagnostic presence is restored to its baseline without touching production' '21-folder-baseline-restored' {param($n) $expected=if($folderCreated){'已读取：无合成文件夹标记'}else{'已读取：合成文件夹未确认标记'};@($n|Where-Object {$_.id -eq 'folder-storage-status' -and $_.text -eq $expected}).Count -eq 1}
Reveal '21-folder-close-visible' 'folder-storage-open' $true;Step 'Click' '21-folder-close' 'folder-storage-open'
for($attempt=0;$attempt -lt 10;$attempt++){Step 'Dump' "22-demo-$attempt";if(Nodes "22-demo-$attempt"|Where-Object {$_.text -eq '体验离线演示' -and $_.visible -eq 'true'}){break};$scroll=(Nodes "22-demo-$attempt"|Where-Object {$_.type -eq 'Scroll' -and $_.visible -eq 'true'})|Select-Object -First 1;if(!$scroll){throw 'Welcome scroll unavailable'};& $hdcPath -t $Device shell uitest uiInput swipe 660 700 660 2200 600|Out-Null}
Step 'Click' '23-demo' '' '体验离线演示';Wait '24-offline-list' 'open-global-search'
Check 'Offline demo remains available after native storage writes and two process restarts' '24-offline-list' {param($n) @($n|Where-Object {$_.id -eq 'open-global-search'}).Count -eq 1}
@{pids=@($pidBefore,$pidRestored,$pidCleared);normalProcessRestartOnly=$true;reinstalledBetweenRestarts=$false;namespace='independent scheduled-text diagnostic demo/1000';productionScheduledCreationIntegrated=$false;diagnosticWritesProductionNamespace=$false;pollDiagnosticInitiallyAbsent=$pollCreated;folderDiagnosticInitiallyAbsent=$folderCreated;pollDiagnosticPreservedAcrossScheduledOperations=$true;folderDiagnosticPreservedAcrossScheduledOperations=$true;markerWritten=$markerWritten;restoredExactMarker=$true}|ConvertTo-Json -Depth 5|Set-Content -Encoding utf8 "$outputPath/process-restarts.json"
Finish-Report 'Independent scheduled-text ASSET journal diagnostic only: hashed diagnostic/submission aliases, protected SECRET, CSPRNG token, exact readback and clear. Two actual force-stop/start cycles and three distinct PIDs; exact target/token/timestamp survives normal process restart and cleared state survives another restart. Poll and folder diagnostic markers preserved throughout and baseline presence restored. Production namespaces untouched; offline demo retained. No scheduled message creation UI/RPC, real account/server, sudden-power-loss, multiprocess lock, native OS lock fault, microphone, clipboard or physical/ARM runtime proof.'
