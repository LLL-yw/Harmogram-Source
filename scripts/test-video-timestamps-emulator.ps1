#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/video-timestamps-0.60.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.60.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Reveal([string]$label,[string]$id){
  for($i=0;$i -lt 8;$i++){
    Step 'Dump' "$label-$i"; $n=Nodes "$label-$i"
    if($n|Where-Object {$_.id -eq $id -and $_.visible -eq 'true'}){return}
    $region=$n|Where-Object {$_.visible -eq 'true' -and $_.type -in @('List','Scroll') -and $_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'}|Sort-Object -Property @{Expression={if($_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){[int]$Matches[4]-[int]$Matches[2]}else{0}}} -Descending|Select-Object -First 1
    if(!$region -or $region.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw 'No observed scroll area'}
    $cx=[int](([int]$Matches[1]+[int]$Matches[3])/2);$top=[int]$Matches[2];$height=[int]$Matches[4]-$top
    & $hdcPath -t $Device shell uitest uiInput swipe $cx ([int]($top+$height*0.82)) $cx ([int]($top+$height*0.25)) 600|Out-Null
  };throw "Control unavailable: $id"
}
function Open-Link([string]$label,[string]$url){
  Step 'Click' "$label-scanner" '' '扫码加好友';Wait "$label-scanner-ready" 'social-link-input'
  Reveal "$label-input" 'social-link-input';Input-Field "$label-url" 'social-link-input' $url
  Reveal "$label-button" 'social-preview-link';Step 'Click' "$label-preview" 'social-preview-link';Wait "$label-ready" 'deep-link-title' '^鸿蒙开发交流 · 演示$'
}
Start-App
Step 'Click' '03-source' 'chat-row-1';Input-Field '04-source-draft' '' 'Timestamp_source_draft' 'TextArea';Step 'Click' '05-source-back' 'chat-back'
Open-Link '06-timed' 'https://t.me/media_demo/500?t=5'
Check 'Timed video preview offers a separate video target and keeps main-chat navigation disabled' '06-timed-ready' {param($n) @($n|Where-Object {$_.id -eq 'deep-link-video-open' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'deep-link-open' -and $_.enabled -eq 'false'}).Count -eq 1}
Step 'Click' '07-confirm-video' 'deep-link-video-open';Wait '08-video-card' 'linked-video-timestamp' '^起点 5 秒'
Check 'Confirming the link shows the original media card without starting a player' '08-video-card' {param($n) @($n|Where-Object {$_.id -eq 'video-status'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'linked-video-timestamp' -and $_.text -match '^起点 5 秒'}).Count -eq 1}
Step 'Dump' '09-download-state'
if((Nodes '09-download-state')|Where-Object {$_.id -eq 'media-download-102' -and $_.visible -eq 'true' -and $_.enabled -eq 'true'}){Step 'Click' '10-explicit-download' 'media-download-102'}
Wait '11-open-video' 'media-open-102'
Check 'The original file requires an explicit playback action after cache/download readiness' '11-open-video' {param($n) @($n|Where-Object {$_.id -eq 'media-open-102' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'video-status'}).Count -eq 0}
Step 'Click' '12-open-player' 'media-open-102'
Wait '13-initial-five' 'video-status' '^已暂停 · 5\.'
Check 'Actual native video preparation seeks to five seconds and remains paused' '13-initial-five' {param($n) @($n|Where-Object {$_.id -eq 'video-status' -and $_.text -match '^已暂停 · 5\.'}).Count -eq 1}
Check 'The timestamp player has a scoped return action instead of navigating into the source chat' '13-initial-five' {param($n) @($n|Where-Object {$_.id -eq 'media-viewer-back' -and $_.text -eq '返回定位视频'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'chat-title'}).Count -eq 0}
Capture 'timed-video-five-paused'
# Seek away from the last three seconds before testing play/pause so UITest round trips cannot race natural completion.
& "$PSScriptRoot/emulator-ui.ps1" -Device $Device -Action Seek -Fraction 0.25 -Label '14-manual-seek' -OutputDirectory $OutputDirectory|Out-Null
Wait '15-manual-position' 'video-status' '^已暂停 · [1-3]\.'
Check 'Manual seeking remains available after the initial linked timestamp' '15-manual-position' {param($n) @($n|Where-Object {$_.id -eq 'video-status' -and $_.text -match '^已暂停 · [1-3]\.'}).Count -eq 1}
Step 'Click' '16-play' '' '播放';Wait '17-playing' 'video-status' '^播放中'
Check 'The timestamp-opened native video still plays after explicit input' '17-playing' {param($n) @($n|Where-Object {$_.id -eq 'video-status' -and $_.text -match '^播放中'}).Count -eq 1}
Step 'Click' '18-pause' '' '暂停';Wait '19-paused' 'video-status' '^已暂停'
Check 'The timestamp-opened player still pauses correctly' '19-paused' {param($n) @($n|Where-Object {$_.id -eq 'video-status' -and $_.text -match '^已暂停'}).Count -eq 1}
Step 'Click' '20-player-back' 'media-viewer-back';Wait '21-card-return' 'linked-video-back'
Step 'Click' '22-link-return' 'linked-video-back';Wait '23-preview-return' 'deep-link-video-open'
Check 'Returning restores the existing link preview and its separate media action' '23-preview-return' {param($n) @($n|Where-Object {$_.id -eq 'deep-link-video-open' -and $_.enabled -eq 'true'}).Count -eq 1}
Step 'Click' '24-preview-back' 'deep-link-back';Wait '25-scanner-return' 'social-link-input';Step 'Click' '26-list-return' 'social-back'
Wait '27-source-row' 'chat-row-1';Step 'Click' '28-source' 'chat-row-1';Wait '29-source-draft' '' '^Timestamp_source_draft$'
Check 'Timed playback leaves the unrelated source draft unchanged' '29-source-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Timestamp_source_draft'}).Count -eq 1}
# New offline process clears only synthetic test state and gives the second URL a fresh empty scanner input.
Start-App
Open-Link '30-out-of-range' 'https://t.me/media_demo/500?t=8'
Check 'An end-of-duration timestamp remains preview-only with no playback target' '30-out-of-range-ready' {param($n) @($n|Where-Object {$_.id -eq 'deep-link-video-open'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'deep-link-open' -and $_.enabled -eq 'false'}).Count -eq 1}
Check 'An invalid timed target starts neither the media card nor the native player' '30-out-of-range-ready' {param($n) @($n|Where-Object {$_.id -eq 'linked-video-timestamp' -or $_.id -eq 'video-status'}).Count -eq 0}
Capture 'timed-video-out-of-range'
Finish-Report 'Synthetic direct-video t=5 link, explicit preview/media/play actions, actual native paused seek to five seconds, manual seek/play/pause and draft return; fresh offline t=8 preview-only negative case. Cached file or explicit demo download, no real Telegram network/account, audio/forum/preview-media timestamps or physical device.'
