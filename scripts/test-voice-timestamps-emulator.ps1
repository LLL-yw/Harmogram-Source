#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/voice-timestamps-0.71.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.71.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Reveal([string]$label,[string]$id){
  for($i=0;$i -lt 8;$i++){
    Step 'Dump' "$label-$i";$n=Nodes "$label-$i";if($n|Where-Object {$_.id -eq $id -and $_.visible -eq 'true'}){return}
    $r=$n|Where-Object {$_.visible -eq 'true' -and $_.type -in @('List','Scroll') -and $_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'}|Sort-Object -Property @{Expression={if($_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){[int]$Matches[4]-[int]$Matches[2]}else{0}}} -Descending|Select-Object -First 1
    if(!$r -or $r.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw 'No observed scroll area'}
    $x=[int](([int]$Matches[1]+[int]$Matches[3])/2);$top=[int]$Matches[2];$height=[int]$Matches[4]-$top
    & $hdcPath -t $Device shell uitest uiInput swipe $x ([int]($top+$height*0.8)) $x ([int]($top+$height*0.25)) 600|Out-Null
  };throw "Unavailable: $id"
}
function Open-Link([string]$label,[string]$url){Step 'Click' "$label-scanner" '' '扫码加好友';Wait "$label-scanner-ready" 'social-link-input';Input-Field "$label-url" 'social-link-input' $url;Reveal "$label-button" 'social-preview-link';Step 'Click' "$label-preview" 'social-preview-link';Wait "$label-ready" 'deep-link-title'}
function Close-Link([string]$label){Step 'Click' "$label-back" 'deep-link-back';Wait "$label-scanner" 'social-link-input';Step 'Click' "$label-list" 'social-back';Wait "$label-list-ready" 'chat-row-1'}
function Ready-File([string]$label,[int]$id){Step 'Dump' "$label-file";if((Nodes "$label-file")|Where-Object {$_.id -eq "media-download-$id" -and $_.visible -eq 'true'}){Step 'Click' "$label-download" "media-download-$id"};Wait "$label-open" "media-open-$id"}
function Stop-Card([string]$label,[int]$id){Step 'Click' "$label-player" "media-open-$id";Wait "$label-paused" 'music-status' '^已暂停';Step 'Click' "$label-stop" 'music-stop';Wait "$label-card" 'linked-audio-back';Step 'Click' "$label-preview" 'linked-audio-back';Wait "$label-preview-ready" 'deep-link-voice-open'}
Start-App
Step 'Click' '03-source' 'chat-row-1';Input-Field '04-source-draft' '' 'Voice_timestamp_source' 'TextArea';Step 'Click' '05-list' 'chat-back'
Open-Link '06-public' 'https://t.me/media_demo/801?t=0%3A12'
Check 'Voice time links expose a separate explicit action and keep main/audio/video navigation unavailable' '06-public-ready' {param($n) @($n|Where-Object {$_.id -eq 'deep-link-voice-open' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -in @('deep-link-audio-open','deep-link-video-open')}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'deep-link-open' -and $_.enabled -eq 'false'}).Count -eq 1}
Step 'Click' '07-card' 'deep-link-voice-open';Wait '08-before-download' 'voice-listened-201' '^未收听$'
Check 'A detached voice card starts unheard and does not prepare the player by opening the link' '08-before-download' {param($n) @($n|Where-Object {$_.id -eq 'music-status'}).Count -eq 0}
Ready-File '09-public' 201
Check 'Explicit download leaves the detached voice unheard without autoplay' '09-public-open' {param($n) @($n|Where-Object {$_.id -eq 'voice-listened-201' -and $_.text -eq '未收听'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'music-status'}).Count -eq 0}
Step 'Click' '10-prepare' 'media-open-201';Wait '11-twelve-paused' 'music-status' '^已暂停 · 12\.'
Check 'Actual Opus AVPlayer prepares and seeks to twelve while staying paused in voice presentation' '11-twelve-paused' {param($n) @($n|Where-Object {$_.id -eq 'music-panel-title' -and $_.text -eq '语音播放'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'music-back' -and $_.text -eq '返回定位语音'}).Count -eq 1}
Capture 'linked-voice-twelve-paused'
Step 'Click' '12-card-return' 'music-back';Wait '13-still-unheard' 'voice-listened-201' '^未收听$'
Check 'Paused seeking and voice readback cannot mark the detached content listened' '13-still-unheard' {param($n) @($n|Where-Object {$_.id -eq 'voice-listened-201' -and $_.text -eq '未收听'}).Count -eq 1}
Step 'Click' '14-reprepare' 'media-open-201';Wait '15-twelve-paused' 'music-status' '^已暂停 · 12\.';Step 'Click' '16-play' 'music-toggle';Wait '17-playing' 'music-status' '^播放中 · 1[2-9]';Step 'Click' '18-pause' 'music-toggle';Wait '19-paused' 'music-status' '^已暂停'
Check 'Only explicit playback starts the real timestamped voice player' '19-paused' {param($n) @($n|Where-Object {$_.id -eq 'music-panel-title' -and $_.text -eq '语音播放'}).Count -eq 1}
Step 'Click' '20-refresh-card' 'music-back';Wait '21-listened' 'voice-listened-201' '^已收听$'
Check 'Returning rereads the exact voice and displays the actual synthetic content-open listened update' '21-listened' {param($n) @($n|Where-Object {$_.id -eq 'voice-listened-201' -and $_.text -eq '已收听'}).Count -eq 1}
Check 'Timestamp voice playback never enters the target main chat' '21-listened' {param($n) @($n|Where-Object {$_.id -eq 'chat-title' -and $_.visible -eq 'true'}).Count -eq 0}
Stop-Card '22-public' 201;Close-Link '23-public'
Open-Link '24-private' 'https://t.me/protected_demo/802?t=5s'
Check 'A protected voice timestamp retains a separate action without main-chat navigation' '24-private-ready' {param($n) @($n|Where-Object {$_.id -eq 'deep-link-voice-open' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'deep-link-open' -and $_.enabled -eq 'false'}).Count -eq 1}
Step 'Click' '25-private-card' 'deep-link-voice-open';Wait '26-private-unheard' 'voice-listened-202' '^未收听$';Ready-File '27-private' 202
Check 'Protected voice export restriction survives the detached timestamp card' '27-private-open' {param($n) @($n|Where-Object {$_.id -eq 'media-save-restricted-202'}).Count -eq 1}
Step 'Click' '28-private-prepare' 'media-open-202';Wait '29-five-paused' 'music-status' '^已暂停 · 5\.'
Check 'Actual protected AAC prepares and seeks to five without autoplay' '29-five-paused' {param($n) @($n|Where-Object {$_.id -eq 'music-panel-title' -and $_.text -eq '语音播放'}).Count -eq 1}
Wait '30-private-system' 'music-system-title' '^受保护的音频$'
Check 'Protected timestamp voice retains confirmed redacted system metadata' '30-private-system' {param($n) @($n|Where-Object {$_.id -eq 'music-system-privacy' -and $_.text -eq '系统标题已隐藏'}).Count -eq 1}
Capture 'linked-voice-protected-paused';Step 'Click' '31-private-card' 'music-back';Wait '32-private-unheard' 'voice-listened-202' '^未收听$'
Check 'Preparing and rereading a protected voice remains unheard until playback' '32-private-unheard' {param($n) @($n|Where-Object {$_.id -eq 'voice-listened-202' -and $_.text -eq '未收听'}).Count -eq 1}
Stop-Card '33-private' 202;Close-Link '34-private';Step 'Click' '35-settings' 'open-settings';Wait '36-window-restored' 'settings-screen-privacy-status' '^窗口保护未开启$'
Check 'Stopping and leaving protected voice releases the automatic window requirement' '36-window-restored' {param($n) @($n|Where-Object {$_.id -eq 'settings-screen-privacy' -and $_.text -eq '开启屏幕保护'}).Count -eq 1}
Step 'Click' '37-list' 'settings-back';Capture 'linked-voice-list-restored'
Open-Link '38-end' 'https://t.me/media_demo/801?t=0%3A45'
Check 'Voice timestamps at duration cannot become a media or main-chat action' '38-end-ready' {param($n) @($n|Where-Object {$_.id -eq 'deep-link-voice-open' -or $_.id -eq 'deep-link-audio-open'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'deep-link-open' -and $_.enabled -eq 'false'}).Count -eq 1}
Capture 'linked-voice-end-preview';Close-Link '39-end';Step 'Click' '40-source' 'chat-row-1';Wait '41-source-draft' '' '^Voice_timestamp_source$'
Check 'Public/protected voice timestamps and listened updates preserve the unrelated draft' '41-source-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Voice_timestamp_source'}).Count -eq 1}
Finish-Report 'Synthetic incoming ordinary Opus/protected AAC body voice time links, actual native AVPlayer paused seek at twelve/five, no listened update before explicit play, typed voice-only action, revalidated listened readback outside loaded history, redacted protected metadata/black screenshot and released window, at-duration preview-only and source draft. Playback ownership races core-tested. No real Telegram account/network, microphone capture, real recipient receipt, browser dispatch or physical-device/ARM64 run.'
