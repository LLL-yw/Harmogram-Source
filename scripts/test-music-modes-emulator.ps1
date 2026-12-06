#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/music-modes-0.14.0-final-run4',[string]$Device='127.0.0.1:5557',[string]$Version='0.14.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Position([string]$label){
  $status=(Nodes $label|Where-Object {$_.id -eq 'music-status'}|Select-Object -First 1).text
  if($status -notmatch '· ([\d.]+) /'){throw "Missing playback time: $label"};return [double]$Matches[1]
}
function Mode([string]$label,[string]$value){Step 'Click' "$label-options" 'music-mode';Step 'Click' $label '' $value;Wait "$label-ready" 'music-mode' "^$value$"}
function Pause([string]$label){
  Step 'Dump' "$label-before"
  if((Nodes "$label-before")|Where-Object {$_.id -eq 'music-status' -and $_.text -match '^准备中'}){
    Wait "$label-prepared" 'music-status' '^(播放中|已暂停|播放结束)'
    Step 'Dump' "$label-before"
  }
  if((Nodes "$label-before")|Where-Object {$_.id -eq 'music-status' -and $_.text -match '^播放中'}){Step 'Click' "$label-click" 'music-toggle'}
  Wait $label 'music-status' '^已暂停'
}
function Seek([string]$label,[double]$fraction){
  & "$PSScriptRoot/emulator-ui.ps1" -Device $Device -Action Seek -NodeId music-seek -Fraction $fraction -Label $label -OutputDirectory $OutputDirectory|Out-Null
}
function System-Mode([string]$label,[string]$mode){
  & $hdcPath -t $Device shell 'hidumper -s AVSessionService -a -show_controller_info'|Set-Content -Encoding utf8 "$outputPath/$label.log"
  $blocks=(Get-Content "$outputPath/$label.log" -Raw) -split 'curretn controller pid'
  if(!($blocks|Where-Object {$_ -match "loopmode\s*: $mode" -and $_ -match 'Related Sessionid\s*:\s*[A-Fa-f0-9]{64}'})){throw "OS mode mismatch: $mode"}
  $checks.Add(@{name="OS AVSession reports $mode playback mode";passed=$true;evidence="$label.log"})
}
Start-App
Step 'Click' '03-chat' '' '鸿蒙开发交流 · 演示'
Step 'Click' '04-download-a' 'media-download-103'
Step 'Click' '05-download-b' 'media-download-104'
Wait '06-a-ready' 'media-open-103';Wait '07-b-ready' 'media-open-104'
Step 'Click' '08-player' 'media-open-103'
Pause '09-paused'
Mode '10-single' '单曲循环'
System-Mode '11-os-single' 'single'
Check 'Selecting single repeat does not start paused audio' '10-single-ready' {param($n) @($n|Where-Object {$_.id -eq 'music-status' -and $_.text -match '^已暂停'}).Count -eq 1}
Seek '12-near-end' 0.99
Step 'Dump' '13-end-position'
if((Position '13-end-position') -lt 43){throw 'Near-end seek failed'}
Step 'Click' '14-play-single' 'music-toggle'
Wait '15-single-restarted' 'music-status' '^播放中 · [0-9]\.\d / 45.0 秒$'
Check 'Actual AAC completion repeats the same track from the beginning' '15-single-restarted' {param($n) @($n|Where-Object {$_.id -eq 'music-title' -and $_.text -ceq 'Harmogram 音乐测试 A'}).Count -eq 1}
Pause '16-single-paused'
Mode '17-list' '列表循环'
System-Mode '18-os-list' 'list'
Step 'Click' '19-last-track' 'music-track-104'
Pause '20-last-paused'
Seek '21-list-near-end' 0.99
Step 'Click' '22-play-list' 'music-toggle'
Wait '23-list-wrapped' 'music-title' '^Harmogram 音乐测试 A$'
Wait '23b-list-playing' 'music-status' '^播放中'
Check 'Actual last-track completion wraps the list to its first track' '23b-list-playing' {param($n) @($n|Where-Object {$_.id -eq 'music-title' -and $_.text -ceq 'Harmogram 音乐测试 A'}).Count -eq 1}
Pause '24-list-paused'
Mode '25-shuffle' '随机播放'
System-Mode '26-os-shuffle' 'shuffle'
Step 'Click' '27-shuffle-next' 'music-next'
Wait '28-shuffle-b' 'music-title' '^Harmogram 音乐测试 B$'
Check 'Two-song shuffle changes to a different track' '28-shuffle-b' {param($n) @($n|Where-Object {$_.id -eq 'music-error'}).Count -eq 0}
Pause '29-shuffle-paused'
Seek '30-rewind-b' 0.01
Step 'Click' '31-shuffle-previous' 'music-previous'
Wait '32-shuffle-history' 'music-title' '^Harmogram 音乐测试 A$'
Check 'Shuffle previous follows actual playback history' '32-shuffle-history' {param($n) @($n|Where-Object {$_.id -eq 'music-title' -and $_.text -ceq 'Harmogram 音乐测试 A'}).Count -eq 1}
Pause '33-paused-for-queue'
& $hdcPath -t $Device shell uitest uiInput swipe 1180 10 1180 1600 500|Out-Null
Step 'Dump' '33a-system-center' '' '' ''
Step 'LongClick' '33a1-expanded' 'control_center_media_card' '' ''
if((Nodes '33a1-expanded')|Where-Object {$_.text -ceq '查看歌词、随心跟唱'}){
  Step 'Back' '33a2-close-functional-tip' '' '' ''
  Step 'LongClick' '33a3-reexpanded' 'control_center_media_card' '' ''
}
Wait '33a4-loop-ready' 'buttonLoopModeEnd' '' ''
Step 'Click' '33b-system-loop' 'buttonLoopModeEnd' '' ''
Step 'Back' '33c1-close-expanded' '' '' ''
Step 'Back' '33c-system-return' '' '' ''
Wait '33d-system-sequence' 'music-mode' '^顺序播放$'
Check 'Actual Control Center loop button changes the app mode without starting paused audio' '33d-system-sequence' {param($n) @($n|Where-Object {$_.id -eq 'music-status' -and $_.text -match '^已暂停'}).Count -eq 1}
System-Mode '33e-os-sequence' 'sequence'
Mode '33f-restore-shuffle' '随机播放'
Step 'Click' '34-reorder' 'music-down-103'
Check 'Queue reorder preserves the paused current song and changes the displayed order' '34-reorder' {param($n) $ids=@($n|Where-Object {$_.id -like 'music-track-*'}|ForEach-Object {$_.id}); $ids.Count -eq 2 -and $ids[0] -eq 'music-track-104' -and $ids[1] -eq 'music-track-103' -and @($n|Where-Object {$_.id -eq 'music-status' -and $_.text -match '^已暂停'}).Count -eq 1}
Capture 'music-shuffle-queue'
Step 'Click' '35-remove-other' 'music-remove-104'
Check 'Removing another queued song leaves the current file paused' '35-remove-other' {param($n) @($n|Where-Object {$_.id -eq 'music-queue-count' -and $_.text -match '1 首'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'music-title' -and $_.text -ceq 'Harmogram 音乐测试 A'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'music-status' -and $_.text -match '^已暂停'}).Count -eq 1}
Step 'Click' '36-chat' 'music-back'
Step 'Click' '37-restore-queue' 'media-open-104'
Pause '38-b-paused'
Step 'Click' '39-remove-current' 'music-remove-104'
Wait '40-current-replaced' 'music-title' '^Harmogram 音乐测试 A$'
Check 'Removing the paused current song prepares its successor without auto-playing' '40-current-replaced' {param($n) @($n|Where-Object {$_.id -eq 'music-status' -and $_.text -match '^已暂停'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'music-queue-count' -and $_.text -match '1 首'}).Count -eq 1}
Step 'Click' '41-empty-queue' 'music-remove-103'
Wait '42-no-track' 'music-title' '^尚未选择音乐$'
Check 'Removing the final song clears the queue and disables next' '42-no-track' {param($n) @($n|Where-Object {$_.id -eq 'music-queue-count' -and $_.text -match '0 首'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'music-next' -and $_.enabled -eq 'false'}).Count -eq 1}
& $hdcPath -t $Device shell 'hidumper -s AVSessionService -a -show_session_info'|Set-Content -Encoding utf8 "$outputPath/43-empty-session.log"
if((Get-Content "$outputPath/43-empty-session.log" -Raw) -notmatch 'Count\s*: 0'){throw 'Empty queue retained AVSession'}
$checks.Add(@{name='Removing the last song releases OS AVSession';passed=$true;evidence='43-empty-session.log'})
Step 'Click' '44-return-chat' 'music-back'
Check 'An empty queue leaves no mini player in the conversation' '44-return-chat' {param($n) @($n|Where-Object {$_.id -eq 'music-mini-open'}).Count -eq 0}
Finish-Report 'Actual AAC completion for single/list looping; shuffle history; OS loop state; queue reorder/remove/paused preservation and final AVSession cleanup'
