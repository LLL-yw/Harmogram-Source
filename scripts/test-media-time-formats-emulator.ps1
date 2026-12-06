#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/media-time-formats-0.69.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.69.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Reveal([string]$label,[string]$id){
  for($i=0;$i -lt 8;$i++){
    Step 'Dump' "$label-$i";$n=Nodes "$label-$i";if($n|Where-Object {$_.id -eq $id -and $_.visible -eq 'true'}){return}
    $r=$n|Where-Object {$_.visible -eq 'true' -and $_.type -in @('List','Scroll') -and $_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'}|Sort-Object -Property @{Expression={if($_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){[int]$Matches[4]-[int]$Matches[2]}else{0}}} -Descending|Select-Object -First 1
    if(!$r -or $r.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw 'No observed scroll region'}
    $x=[int](([int]$Matches[1]+[int]$Matches[3])/2);$top=[int]$Matches[2];$height=[int]$Matches[4]-$top
    & $hdcPath -t $Device shell uitest uiInput swipe $x ([int]($top+$height*0.8)) $x ([int]($top+$height*0.25)) 600|Out-Null
  };throw "Unavailable: $id"
}
function Open-Link([string]$label,[string]$url){
  Step 'Click' "$label-scanner" '' '扫码加好友';Wait "$label-scanner-ready" 'social-link-input';Input-Field "$label-url" 'social-link-input' $url
  Reveal "$label-button" 'social-preview-link';Step 'Click' "$label-preview" 'social-preview-link';Wait "$label-ready" 'deep-link-title' '^鸿蒙开发交流 · 演示$'
}
function Return-List([string]$label){Step 'Click' "$label-preview-back" 'deep-link-back';Wait "$label-scanner" 'social-link-input';Step 'Click' "$label-list-back" 'social-back';Wait "$label-list" 'chat-row-1'}
function Check-Audio([string]$label,[string]$time){
  Open-Link $label "https://t.me/media_demo/703?t=$time"
  Check "Audio time format offers a separate action [$label]" "$label-ready" {param($n) @($n|Where-Object {$_.id -eq 'deep-link-audio-open' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'deep-link-open' -and $_.enabled -eq 'false'}).Count -eq 1}
  Step 'Click' "$label-confirm" 'deep-link-audio-open';Wait "$label-card" 'linked-audio-timestamp' '^起点 12 秒';Step 'Dump' "$label-file"
  if((Nodes "$label-file")|Where-Object {$_.id -eq 'media-download-103' -and $_.visible -eq 'true'}){Step 'Click' "$label-download" 'media-download-103'}
  Wait "$label-open" 'media-open-103';Step 'Click' "$label-player" 'media-open-103';Wait "$label-position" 'music-status' '^已暂停 · 12\.'
  Check "Native AAC prepares and seeks to twelve without autoplay [$label]" "$label-position" {param($n) @($n|Where-Object {$_.id -eq 'music-toggle' -and $_.text -eq '播放'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'music-panel-title' -and $_.text -eq '音乐播放'}).Count -eq 1}
  Capture "$label-paused"
  Step 'Click' "$label-stop" 'music-stop';Step 'Click' "$label-card-back" 'linked-audio-back';Wait "$label-preview-return" 'deep-link-audio-open';Return-List $label
  Check "Returning from timed audio leaves no playback or main-chat side effect [$label]" "$label-list" {param($n) @($n|Where-Object {$_.id -eq 'music-mini-open' -or $_.id -eq 'chat-title'}).Count -eq 0}
}
function Check-Video([string]$label,[string]$time){
  Open-Link $label "https://t.me/media_demo/500?t=$time"
  Check "Video time format offers a separate action [$label]" "$label-ready" {param($n) @($n|Where-Object {$_.id -eq 'deep-link-video-open' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'deep-link-open' -and $_.enabled -eq 'false'}).Count -eq 1}
  Step 'Click' "$label-confirm" 'deep-link-video-open';Wait "$label-card" 'linked-video-back';Step 'Dump' "$label-file"
  if((Nodes "$label-file")|Where-Object {$_.id -eq 'media-download-102' -and $_.visible -eq 'true'}){Step 'Click' "$label-download" 'media-download-102'}
  Wait "$label-open" 'media-open-102';Step 'Click' "$label-player" 'media-open-102';Wait "$label-position" 'video-status' '^已暂停 · 5\.'
  Check "Native H264 prepares and seeks to five without autoplay [$label]" "$label-position" {param($n) @($n|Where-Object {$_.id -eq 'video-toggle' -and $_.enabled -eq 'true' -and $_.visible -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'video-status' -and $_.text -match '^已暂停 · 5\.\d / 8\.0 秒$'}).Count -eq 1}
  Capture "$label-paused"
  Step 'Click' "$label-viewer-back" 'media-viewer-back';Step 'Click' "$label-card-back" 'linked-video-back';Wait "$label-preview-return" 'deep-link-video-open';Return-List $label
  Check "Returning from timed video leaves no main-chat navigation [$label]" "$label-list" {param($n) @($n|Where-Object {$_.id -eq 'chat-title'}).Count -eq 0}
}
Start-App
Step 'Click' '03-source' 'chat-row-1';Input-Field '04-draft' '' 'Media_time_format_source' 'TextArea';Step 'Click' '05-list' 'chat-back'
Check-Audio '06-audio-clock' '0%3A12'
Check-Audio '07-audio-units' '0h0m12s'
Check-Video '08-video-clock' '0%3A05'
Check-Video '09-video-units' '0h0m5s'
Open-Link '10-audio-end' 'https://t.me/media_demo/703?t=0%3A45'
Check 'A normalized time exactly at duration remains preview-only' '10-audio-end-ready' {param($n) @($n|Where-Object {$_.id -eq 'deep-link-audio-open' -or $_.id -eq 'music-status'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'deep-link-open' -and $_.enabled -eq 'false'}).Count -eq 1}
Check 'Out-of-range normalized time never creates a detached playable card' '10-audio-end-ready' {param($n) @($n|Where-Object {$_.id -eq 'linked-audio-timestamp'}).Count -eq 0}
Capture 'media-time-end-preview';Return-List '10-audio-end';Step 'Click' '11-source' 'chat-row-1';Wait '12-source-draft' '' '^Media_time_format_source$'
Check 'All time formats preserve the unrelated source draft' '12-source-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Media_time_format_source'}).Count -eq 1}
Finish-Report 'Canonical clock/unit URLs resolve synthetic exact audio/video targets; actual native AAC/H264 prepare and paused seek at twelve/five seconds; explicit detached actions, no autoplay/main-chat navigation, at-duration preview-only and source draft restoration. No real Telegram account/network/server link classification, browser dispatch or physical device; microphone not started.'
