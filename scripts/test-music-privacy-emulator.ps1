#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/music-privacy-0.54.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.54.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Reveal([string]$label,[string]$id,[bool]$up=$false){
  for($i=0;$i -lt 8;$i++){
    Step 'Dump' "$label-$i"; $nodes=Nodes "$label-$i"
    if($nodes|Where-Object {$_.id -eq $id -and $_.visible -eq 'true'}){return}
    $scrollRegion=$nodes|Where-Object {$_.visible -eq 'true' -and $_.type -in @('List','Scroll') -and $_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'}|Sort-Object -Property @{Expression={if($_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){[int]$Matches[4]-[int]$Matches[2]}else{0}}} -Descending|Select-Object -First 1
    if(!$scrollRegion -or $scrollRegion.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw 'No observed scroll region'}
    $scrollX=[int](([int]$Matches[1]+[int]$Matches[3])/2);$scrollTop=[int]$Matches[2];$scrollHeight=[int]$Matches[4]-$scrollTop
    $scrollLow=[int]($scrollTop+$scrollHeight*0.25);$scrollHigh=[int]($scrollTop+$scrollHeight*0.82)
    if($up){& $hdcPath -t $Device shell uitest uiInput swipe $scrollX $scrollLow $scrollX $scrollHigh 600|Out-Null}else{& $hdcPath -t $Device shell uitest uiInput swipe $scrollX $scrollHigh $scrollX $scrollLow 600|Out-Null}
  };throw "Not visible: $id"
}
function Pause([string]$label){
  Wait "$label-ready" 'music-status' '^(播放中|已暂停|播放结束)'
  Step 'Dump' "$label-before"
  if((Nodes "$label-before")|Where-Object {$_.id -eq 'music-status' -and $_.text -match '^播放中'}){Reveal "$label-toggle" 'music-toggle' $true;Step 'Click' "$label-pause" 'music-toggle'}
  Wait $label 'music-status' '^已暂停'
}
function Dump-System([string]$label,[string]$part='metadata'){
  & $hdcPath -t $Device shell "hidumper -s AVSessionService -a -show_$part"|Set-Content -Encoding utf8 "$outputPath/$label.log"
}
function Check-System([string]$name,[string]$label,[string]$pattern,[string]$absent=''){
  $systemText=Get-Content "$outputPath/$label.log" -Raw
  if($systemText -notmatch $pattern -or ($absent -and $systemText -match $absent)){throw "System evidence mismatch: $name"}
  $checks.Add(@{name=$name;passed=$true;evidence="$label.log"})
}
function Open-Settings([string]$label){
  Reveal "$label-back-visible" 'music-back' $true
  Step 'Click' "$label-back" 'music-back'
  Step 'Click' "$label-settings" 'open-settings'
  Wait "$label-setting-ready" 'settings-screen-privacy'
}
function Return-Player([string]$label){
  Step 'Click' "$label-back" 'settings-back'
  Step 'Click' "$label-mini" 'music-mini-open'
  Wait "$label-player" 'music-title'
}
Start-App
Step 'Click' '03-chat' 'chat-row-2'
Reveal '04-a-download' 'media-download-103' $true
Step 'Click' '05-download-a' 'media-download-103'
Reveal '06-b-download' 'media-download-104'
Step 'Click' '07-download-b' 'media-download-104'
Reveal '08-a-visible' 'media-open-103' $true
Wait '08-a-ready' 'media-open-103'
Reveal '09-b-visible' 'media-open-104'
Wait '09-b-ready' 'media-open-104'
Reveal '09-a-return-visible' 'media-open-103' $true
Step 'Click' '10-player' 'media-open-103'
Wait '11-public-title' 'music-system-title' '^Harmogram 音乐测试 A$'
Pause '12-public-paused'
Reveal '13-back' 'music-back' $true
Step 'Click' '14-chat' 'music-back'
Step 'Click' '15-list' 'chat-back'
Step 'Click' '16-mini' 'music-mini-open'
Wait '17-public-player' 'music-system-title' '^Harmogram 音乐测试 A$'
Check 'Public audio metadata is confirmed by the actual owned system controller' '17-public-player' {param($n) @($n|Where-Object {$_.id -eq 'music-system-privacy' -and $_.text -eq '系统标题已同步'}).Count -eq 1}
Dump-System '18-public-os'
Check-System 'OS metadata exposes the expected public title and artist' '18-public-os' '(?s)title\s*: Harmogram 音乐测试 A.*artist\s*: 离线合成测试音.*duration\s*: 45000'
Capture 'music-public-metadata'
Open-Settings '19-enable-settings'
Step 'Click' '20-enable' 'settings-screen-privacy'
Wait '21-window-enabled' 'settings-screen-privacy-status' '^系统已确认窗口保护开启$'
Return-Player '22-private-player'
Wait '23-hidden-title' 'music-system-title' '^受保护的音频$'
Check 'Manual privacy redacts the confirmed system title and artist' '23-hidden-title' {param($n) @($n|Where-Object {$_.id -eq 'music-system-artist' -and $_.text -eq 'Harmogram'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'music-system-privacy' -and $_.text -eq '系统标题已隐藏'}).Count -eq 1}
Dump-System '24-private-os'
Check-System 'OS metadata itself is generic and contains no previous private title or file identifier' '24-private-os' '(?s)assetid\s*: harmogram-private-audio.*title\s*: 受保护的音频.*artist\s*: Harmogram.*duration\s*: 45000' 'Harmogram 音乐测试 A|assetid\s*: 103'
Check 'In-app track identity remains usable under the protected app window' '23-hidden-title' {param($n) @($n|Where-Object {$_.id -eq 'music-title' -and $_.text -eq 'Harmogram 音乐测试 A'}).Count -eq 1}
Check 'Privacy does not disconnect the system playback controls' '23-hidden-title' {param($n) @($n|Where-Object {$_.id -eq 'music-session-state' -and $_.text -eq '已接入系统媒体播控'}).Count -eq 1}
Reveal '25-next-visible' 'music-next' $true
Step 'Click' '26-next' 'music-next'
Wait '27-track-b' 'music-title' '^Harmogram 音乐测试 B$'
Wait '28-track-b-hidden' 'music-system-title' '^受保护的音频$'
Pause '29-private-paused'
Check 'Track changes keep private system metadata generic' '28-track-b-hidden' {param($n) @($n|Where-Object {$_.id -eq 'music-system-privacy' -and $_.text -eq '系统标题已隐藏'}).Count -eq 1}
Dump-System '30-private-b-os'
Check-System 'The next private track does not expose its real title or asset ID to AVSession' '30-private-b-os' '(?s)assetid\s*: harmogram-private-audio.*title\s*: 受保护的音频' 'Harmogram 音乐测试 B|assetid\s*: 104'
Open-Settings '31-disable-settings'
Step 'Click' '32-disable' 'settings-screen-privacy'
Wait '33-window-disabled' 'settings-screen-privacy-status' '^窗口保护未开启$'
Return-Player '34-restored-player'
Wait '35-restored-b' 'music-system-title' '^Harmogram 音乐测试 B$'
Check 'Disabling manual privacy restores only the current allowed track metadata' '35-restored-b' {param($n) @($n|Where-Object {$_.id -eq 'music-system-privacy' -and $_.text -eq '系统标题已同步'}).Count -eq 1}
Dump-System '36-restored-os'
Check-System 'OS AVSession agrees with the restored current track' '36-restored-os' '(?s)assetid\s*: 104.*title\s*: Harmogram 音乐测试 B.*artist\s*: 离线合成测试音'
Pause '37-restored-paused'
Check 'Actual player pause still works after private/public metadata transitions' '37-restored-paused' {param($n) @($n|Where-Object {$_.id -eq 'music-session-state' -and $_.text -eq '已接入系统媒体播控'}).Count -eq 1}
Dump-System '38-paused-os' 'controller_info'
Check-System 'OS controller retains the paused playback state' '38-paused-os' 'state\s*: paused'
Capture 'music-restored-metadata'
Reveal '39-stop-visible' 'music-stop' $true
Step 'Click' '40-stop' 'music-stop'
Wait '41-list-restored' 'open-global-search'
Check 'Stopping removes the mini player and returns to the conversation list' '41-list-restored' {param($n) @($n|Where-Object {$_.id -eq 'music-mini-open' -and $_.visible -eq 'true'}).Count -eq 0}
Dump-System '42-stopped-os' 'session_info'
Check-System 'Stop destroys the actual system media session' '42-stopped-os' 'Count\s*: 0'
Finish-Report 'Actual AAC playback, owned-controller metadata readback plus AVSessionService dumps, manual redaction/public restoration, next/pause/stop retained and session cleanup. Unknown/protected-source and failure races covered in core; no actual protected remote audio, lockscreen UI, physical device or real Telegram account.'
