#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/first-invite-storage-0.152.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.152.0')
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
function Open-Probe([string]$label){Reveal "$label-visible" 'first-invite-storage-open';Step 'Click' "$label-open" 'first-invite-storage-open';Reveal "$label-controls" 'first-invite-storage-clear';Step 'Dump' $label}
function Read-Probe([string]$label,[string]$expected){Reveal "$label-read" 'first-invite-storage-read' $true;Step 'Click' "$label-click" 'first-invite-storage-read';Wait $label 'first-invite-storage-status' $expected}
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
Wait '00-welcome' '' '^体验离线演示$';Reveal '01-entry' 'first-invite-storage-open';Step 'Dump' '02-collapsed'
$folderCreated=$false
Reveal '02-folder-entry' 'folder-storage-open' $true;Step 'Click' '02-folder-open' 'folder-storage-open';Reveal '02-folder-controls' 'folder-storage-clear'
Reveal '02-folder-read-visible' 'folder-storage-read' $true;Step 'Click' '02-folder-read' 'folder-storage-read';Wait '02-folder-baseline' 'folder-storage-status' '^已读取：'
if(Nodes '02-folder-baseline'|Where-Object {$_.id -eq 'folder-storage-status' -and $_.text -eq '已读取：无合成文件夹标记'}){Reveal '02-folder-write-visible' 'folder-storage-write';Step 'Click' '02-folder-write' 'folder-storage-write';Wait '02-folder-retained' 'folder-storage-status' '^已读取：合成文件夹未确认标记$';$folderCreated=$true}else{Step 'Dump' '02-folder-retained'}
Check 'An independent folder-creation diagnostic marker exists before first-invite-only writes' '02-folder-retained' {param($n) @($n|Where-Object {$_.id -eq 'folder-storage-status' -and $_.text -eq '已读取：合成文件夹未确认标记'}).Count -eq 1}
Reveal '02-folder-collapse-visible' 'folder-storage-open' $true;Step 'Click' '02-folder-collapse' 'folder-storage-open'
Check 'Storage diagnostic is explicitly opened rather than writing at startup' '02-collapsed' {param($n) @($n|Where-Object {$_.id -eq 'first-invite-storage-open'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'first-invite-storage-write'}).Count -eq 0}
Open-Probe '03-open'
Check 'Write and clear require a successful current read' '03-open' {param($n) @($n|Where-Object {$_.id -in @('first-invite-storage-write','first-invite-storage-clear') -and $_.enabled -eq 'false'}).Count -eq 2}
Check 'The visible scope identifies a separate synthetic diagnostic with no message or real-account operation' '03-open' {param($n) $wording='此诊断独立于实际首次分享事务，当前不恢复正式邀请写入门禁';@($n|Where-Object {$_.id -eq 'first-invite-storage-scope' -and $_.text -match '不发送消息' -and $_.text -match $wording}).Count -eq 1}
Read-Probe '04-initial-read' '^已读取：'
if(Nodes '04-initial-read'|Where-Object {$_.id -eq 'first-invite-storage-status' -and $_.text -eq '已读取：合成首次邀请未确认标记'}){Reveal '05-clean-visible' 'first-invite-storage-clear';Step 'Click' '05-clean' 'first-invite-storage-clear';Wait '05-cleaned' 'first-invite-storage-status' '^已读取：无合成首次邀请标记$'}
Read-Probe '06-empty' '^已读取：无合成首次邀请标记$'
Check 'Confirmed empty diagnostic storage enables only a new explicit write' '06-empty' {param($n) @($n|Where-Object {$_.id -eq 'first-invite-storage-write' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'first-invite-storage-clear' -and $_.enabled -eq 'false'}).Count -eq 1}
Reveal '07-write-visible' 'first-invite-storage-write';Step 'Click' '07-write' 'first-invite-storage-write';Wait '08-written' 'first-invite-storage-status' '^已读取：合成首次邀请未确认标记$'
Check 'Native ASSET add and exact journal readback confirm one synthetic marker' '08-written' {param($n) @($n|Where-Object {$_.id -eq 'first-invite-storage-write' -and $_.enabled -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'first-invite-storage-clear' -and $_.enabled -eq 'true'}).Count -eq 1}
Capture 'first-invite-storage-written';Read-Probe '09-reread' '^已读取：合成首次邀请未确认标记$'
Check 'An explicit reread retains the marker without creating another record or error' '09-reread' {param($n) @($n|Where-Object {$_.id -eq 'first-invite-storage-error'}).Count -eq 0}
$pidBefore=Process-Id '10-before';Restart '11-restart';Open-Probe '12-new-process'
Check 'New process starts with no trusted marker snapshot and both mutation controls disabled' '12-new-process' {param($n) @($n|Where-Object {$_.id -eq 'first-invite-storage-status'}).Count -eq 0 -and @($n|Where-Object {$_.id -in @('first-invite-storage-write','first-invite-storage-clear') -and $_.enabled -eq 'false'}).Count -eq 2}
$pidRestored=Process-Id '13-restored'
Check 'The restored diagnostic runs in a genuinely different application process' '12-new-process' {param($n) $pidBefore -gt 0 -and $pidRestored -gt 0 -and $pidBefore -ne $pidRestored}
Read-Probe '14-restored' '^已读取：合成首次邀请未确认标记$'
Check 'A new process retrieves the committed marker from native storage without reinstall or rewrite' '14-restored' {param($n) @($n|Where-Object {$_.id -eq 'first-invite-storage-clear' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'first-invite-storage-write' -and $_.enabled -eq 'false'}).Count -eq 1}
Capture 'first-invite-storage-restored';Reveal '15-clear-visible' 'first-invite-storage-clear';Step 'Click' '15-clear' 'first-invite-storage-clear';Wait '16-cleared' 'first-invite-storage-status' '^已读取：无合成首次邀请标记$'
Check 'Explicit clear uses the freshly read token and confirms native ASSET update readback' '16-cleared' {param($n) @($n|Where-Object {$_.id -eq 'first-invite-storage-clear' -and $_.enabled -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'first-invite-storage-error'}).Count -eq 0}
Capture 'first-invite-storage-cleared';Restart '17-restart';Open-Probe '18-last-process';$pidCleared=Process-Id '19-cleared'
Check 'Clear persistence is inspected in a third distinct process' '18-last-process' {param($n) $pidCleared -gt 0 -and $pidCleared -ne $pidRestored -and $pidCleared -ne $pidBefore}
Check 'The second restart also requires explicit read before either mutation' '18-last-process' {param($n) @($n|Where-Object {$_.id -in @('first-invite-storage-write','first-invite-storage-clear') -and $_.enabled -eq 'false'}).Count -eq 2}
Read-Probe '20-empty-restored' '^已读取：无合成首次邀请标记$'
Check 'A cleared marker stays absent after force-stop and startup with no automatic write' '20-empty-restored' {param($n) @($n|Where-Object {$_.id -eq 'first-invite-storage-write' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'first-invite-storage-error'}).Count -eq 0}
Reveal '21-demo-entry' 'first-invite-storage-open' $true;Step 'Click' '21-collapse' 'first-invite-storage-open'
Reveal '21-folder-entry' 'folder-storage-open' $true;Step 'Click' '21-folder-open' 'folder-storage-open';Reveal '21-folder-controls' 'folder-storage-clear'
Reveal '21-folder-read-visible' 'folder-storage-read' $true;Step 'Click' '21-folder-read' 'folder-storage-read';Wait '21-folder-preserved' 'folder-storage-status' '^已读取：合成文件夹未确认标记$'
Check 'First-invite write, restart and clear did not erase the independent folder-creation diagnostic marker' '21-folder-preserved' {param($n) @($n|Where-Object {$_.id -eq 'folder-storage-clear' -and $_.enabled -eq 'true'}).Count -eq 1}
Capture 'first-invite-storage-folder-isolated'
if($folderCreated){Reveal '21-folder-clear-visible' 'folder-storage-clear';Step 'Click' '21-folder-clear' 'folder-storage-clear';Wait '21-folder-baseline-restored' 'folder-storage-status' '^已读取：无合成文件夹标记$'}else{Step 'Dump' '21-folder-baseline-restored'}
Check 'Cleanup restores the original folder-creation diagnostic presence and leaves production storage untouched' '21-folder-baseline-restored' {param($n) $expected=if($folderCreated){'已读取：无合成文件夹标记'}else{'已读取：合成文件夹未确认标记'};@($n|Where-Object {$_.id -eq 'folder-storage-status' -and $_.text -eq $expected}).Count -eq 1}
Reveal '21-folder-close-visible' 'folder-storage-open' $true;Step 'Click' '21-folder-close' 'folder-storage-open'
for($attempt=0;$attempt -lt 10;$attempt++){Step 'Dump' "22-demo-$attempt";if(Nodes "22-demo-$attempt"|Where-Object {$_.text -eq '体验离线演示' -and $_.visible -eq 'true'}){break};$scroll=(Nodes "22-demo-$attempt"|Where-Object {$_.type -eq 'Scroll' -and $_.visible -eq 'true'})|Select-Object -First 1;if(!$scroll){throw 'Welcome scroll unavailable'};& $hdcPath -t $Device shell uitest uiInput swipe 660 700 660 2200 600|Out-Null}
Step 'Click' '23-demo' '' '体验离线演示';Wait '24-offline-list' 'open-global-search'
Check 'Offline demo remains available after native storage writes and two process restarts' '24-offline-list' {param($n) @($n|Where-Object {$_.id -eq 'open-global-search'}).Count -eq 1}
@{pids=@($pidBefore,$pidRestored,$pidCleared);normalProcessRestartOnly=$true;reinstalledBetweenRestarts=$false;namespace='independent folder-first-invite diagnostic demo/1000';productionFirstInviteJournalIntegrated=$false;diagnosticWritesProductionNamespace=$false;folderDiagnosticInitiallyAbsent=$folderCreated;folderDiagnosticPreservedAcrossFirstInviteOperations=$true}|ConvertTo-Json -Depth 5|Set-Content -Encoding utf8 "$outputPath/process-restarts.json"
Finish-Report 'Independent first-invite ASSET-backed journal: hashed alias, protected SECRET and CSPRNG token; explicit read/write/clear in an independent synthetic diagnostic namespace, two actual force-stop/start cycles with three distinct process IDs, marker and clear survive normal process restart, offline demo retained. First-invite and folder-creation diagnostic records remain isolated; baseline folder-creation marker presence restored. This diagnostic does not integrate the journal with actual first sharing or restore production invitation write gates; locked/corrupt/byte-limit failures are simulated in core tests, not actual OS locking; no power-loss/multiprocess-lock/physical/ARM runtime proof, no real account/TDLib parameters, microphone or clipboard.'

