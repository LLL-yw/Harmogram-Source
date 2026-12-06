#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/audio-timestamps-0.61.0-final-run2',[string]$Device='127.0.0.1:5555',[string]$Version='0.61.0',[switch]$CheckSinglePanel)
. "$PSScriptRoot/runtime-ui-common.ps1"
function Reveal([string]$label,[string]$id,[bool]$up=$false){
  for($i=0;$i -lt 8;$i++){
    Step 'Dump' "$label-$i";$n=Nodes "$label-$i"
    if($n|Where-Object {$_.id -eq $id -and $_.visible -eq 'true'}){return}
    $region=$n|Where-Object {$_.visible -eq 'true' -and $_.type -in @('List','Scroll') -and $_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'}|Sort-Object -Property @{Expression={if($_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){[int]$Matches[4]-[int]$Matches[2]}else{0}}} -Descending|Select-Object -First 1
    if(!$region -or $region.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw 'No observed scroll area'}
    $cx=[int](([int]$Matches[1]+[int]$Matches[3])/2);$top=[int]$Matches[2];$height=[int]$Matches[4]-$top
    if($up){& $hdcPath -t $Device shell uitest uiInput swipe $cx ([int]($top+$height*0.25)) $cx ([int]($top+$height*0.82)) 600|Out-Null}else{& $hdcPath -t $Device shell uitest uiInput swipe $cx ([int]($top+$height*0.82)) $cx ([int]($top+$height*0.25)) 600|Out-Null}
  };throw "Control unavailable: $id"
}
function Open-Link([string]$label,[string]$url){
  Step 'Click' "$label-scanner" '' '扫码加好友';Wait "$label-scanner-ready" 'social-link-input'
  Reveal "$label-input" 'social-link-input';Input-Field "$label-url" 'social-link-input' $url
  Reveal "$label-button" 'social-preview-link';Step 'Click' "$label-preview" 'social-preview-link';Wait "$label-ready" 'deep-link-title' '^鸿蒙开发交流 · 演示$'
}
Start-App
Step 'Click' '03-source' 'chat-row-1';Input-Field '04-source-draft' '' 'Audio_timestamp_source' 'TextArea';Step 'Click' '05-source-back' 'chat-back'
Open-Link '06-timed' 'https://t.me/media_demo/703?t=12'
Check 'Audio timestamp exposes only a separate explicit audio action' '06-timed-ready' {param($n) @($n|Where-Object {$_.id -eq 'deep-link-audio-open' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'deep-link-video-open'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'deep-link-open' -and $_.enabled -eq 'false'}).Count -eq 1}
Step 'Click' '07-confirm-audio' 'deep-link-audio-open';Wait '08-audio-card' 'linked-audio-timestamp' '^起点 12 秒'
Check 'Confirmed target shows a media card without starting the native player' '08-audio-card' {param($n) @($n|Where-Object {$_.id -eq 'music-status'}).Count -eq 0}
Step 'Dump' '09-download-state'
if((Nodes '09-download-state')|Where-Object {$_.id -eq 'media-download-103' -and $_.visible -eq 'true' -and $_.enabled -eq 'true'}){Step 'Click' '10-explicit-download' 'media-download-103'}
Wait '11-open-audio' 'media-open-103'
Check 'Detached media card refreshes to an explicit music action after download or cache readiness' '11-open-audio' {param($n) @($n|Where-Object {$_.id -eq 'media-open-103' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'music-status'}).Count -eq 0}
Step 'Click' '12-open-player' 'media-open-103';Wait '13-initial-twelve' 'music-status' '^已暂停 · 12\.'
Check 'Actual native AVPlayer seeks to twelve seconds without autoplay' '13-initial-twelve' {param($n) @($n|Where-Object {$_.id -eq 'music-status' -and $_.text -match '^已暂停 · 12\.'}).Count -eq 1}
Check 'Audio player returns to its linked card and does not enter the source chat' '13-initial-twelve' {param($n) @($n|Where-Object {$_.id -eq 'music-back' -and $_.text -eq '返回定位音频'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'chat-title'}).Count -eq 0}
if($CheckSinglePanel){Check 'One full music panel hides the duplicate root mini player and exposes its new artwork' '13-initial-twelve' {param($n) @($n|Where-Object {$_.id -eq 'music-player-surface' -and $_.visible -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'music-mini-surface' -and $_.visible -eq 'true'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'music-artwork' -and $_.visible -eq 'true'}).Count -eq 1}}
Reveal '14-system-reveal' 'music-system-privacy';Wait '15-system-ready' 'music-system-privacy' '^系统标题已同步$'
Check 'The timestamp track uses the actual system media session and confirmed public metadata' '15-system-ready' {param($n) @($n|Where-Object {$_.id -eq 'music-session-state' -and $_.text -eq '已接入系统媒体播控'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'music-system-title' -and $_.text}).Count -eq 1}
Capture 'timed-audio-twelve-paused'
Reveal '16-toggle-reveal' 'music-toggle' $true;Step 'Click' '17-play' 'music-toggle';Wait '18-playing' 'music-status' '^播放中'
Check 'Explicit playback works after a paused timestamp selection' '18-playing' {param($n) @($n|Where-Object {$_.id -eq 'music-status' -and $_.text -match '^播放中'}).Count -eq 1}
Step 'Click' '19-pause' 'music-toggle';Wait '20-paused' 'music-status' '^已暂停'
Check 'Explicit pause works after timestamp playback' '20-paused' {param($n) @($n|Where-Object {$_.id -eq 'music-status' -and $_.text -match '^已暂停'}).Count -eq 1}
Step 'Click' '21-player-back' 'music-back';Wait '22-card-return' 'linked-audio-back'
if($CheckSinglePanel){Check 'Closing the full linked player restores one mini player without a duplicate full surface' '22-card-return' {param($n) @($n|Where-Object {$_.id -eq 'music-mini-surface' -and $_.visible -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'music-player-surface' -and $_.visible -eq 'true'}).Count -eq 0}}
Step 'Click' '23-preview-back' 'linked-audio-back';Wait '24-preview-return' 'deep-link-audio-open'
if($CheckSinglePanel){Check 'Returning to the message preview keeps one usable mini player' '24-preview-return' {param($n) @($n|Where-Object {$_.id -eq 'music-mini-open' -and $_.visible -eq 'true'}).Count -eq 1}}
Check 'Returning restores the audio link preview without losing its explicit media action' '24-preview-return' {param($n) @($n|Where-Object {$_.id -eq 'deep-link-audio-open' -and $_.enabled -eq 'true'}).Count -eq 1}
Step 'Click' '25-scanner-back' 'deep-link-back';Wait '26-scanner-return' 'social-link-input';Step 'Click' '27-list-back' 'social-back';Wait '28-source-row' 'chat-row-1';Step 'Click' '29-source' 'chat-row-1';Wait '30-source-draft' '' '^Audio_timestamp_source$'
Check 'Timestamp audio preserves an unrelated chat draft' '30-source-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Audio_timestamp_source'}).Count -eq 1}
Start-App
Open-Link '31-out-of-range' 'https://t.me/media_demo/703?t=45'
Check 'An audio timestamp at the duration has no playable or main-chat target' '31-out-of-range-ready' {param($n) @($n|Where-Object {$_.id -eq 'deep-link-audio-open' -or $_.id -eq 'music-status'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'deep-link-open' -and $_.enabled -eq 'false'}).Count -eq 1}
Check 'Rejected timestamp does not open the linked audio card' '31-out-of-range-ready' {param($n) @($n|Where-Object {$_.id -eq 'linked-audio-timestamp'}).Count -eq 0}
Capture 'timed-audio-out-of-range'
Finish-Report 'Synthetic direct-audio t=12 message link, detached download/cache updates, explicit player preparation, actual native AVPlayer paused seek and AVSession metadata confirmation, manual play/pause and source draft return, t=45 preview-only. No real Telegram account/network, voice/forum/preview-media timestamps or physical-device run.'

