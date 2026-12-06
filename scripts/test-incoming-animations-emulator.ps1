#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/incoming-animations-0.141.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.141.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Reveal([string]$label,[string]$id,[bool]$up=$false){
 for($attempt=0;$attempt -lt 18;$attempt++){
  Step 'Dump' "$label-$attempt";$n=Nodes "$label-$attempt";if($n|Where-Object {$_.id -eq $id -and $_.visible -eq 'true' -and $_.bounds -eq $_.origBounds}){return}
  $list=$n|Where-Object {$_.type -in @('List','Scroll') -and $_.visible -eq 'true' -and $_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'}|Sort-Object -Property @{Expression={if($_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){[int]$Matches[4]-[int]$Matches[2]}else{0}}} -Descending|Select-Object -First 1
  if(!$list -or $list.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw 'Observed scroll container missing'}
  $x=[int](([int]$Matches[1]+[int]$Matches[3])/2);$top=[int]$Matches[2];$height=[int]$Matches[4]-$top;$high=[int]($top+$height*0.25);$low=[int]($top+$height*0.72)
  if($up){& $hdcPath -t $Device shell uitest uiInput swipe $x $high $x $low 600|Out-Null}else{& $hdcPath -t $Device shell uitest uiInput swipe $x $low $x $high 600|Out-Null}
 };throw "Unavailable: $id"
}
function Ensure-Downloaded([string]$label,[int]$id,[bool]$up=$false){
 for($i=0;$i -lt 18;$i++){
  Step 'Dump' "$label-probe-$i";$nodes=Nodes "$label-probe-$i"
  $open=$nodes|Where-Object {$_.id -eq "media-open-$id" -and $_.visible -eq 'true' -and $_.bounds -eq $_.origBounds}
  if($open){Copy-Item "$outputPath/$label-probe-$i.json" "$outputPath/$label.json";return}
  $download=$nodes|Where-Object {$_.id -eq "media-download-$id" -and $_.visible -eq 'true' -and $_.bounds -eq $_.origBounds}
  if($download){Step 'Click' "$label-download" "media-download-$id";Wait $label "media-open-$id";return}
  # Reveal either action without assuming a cold or warm original fixture cache.
  $target=if($nodes|Where-Object {$_.id -eq "media-open-$id"}){"media-open-$id"}else{"media-download-$id"}
  Reveal "$label-reveal-$i" $target $up
 };throw 'Original animation download unavailable'
}
Start-App
Step 'Click' '03-other' 'chat-row-4';Input-Field '04-draft' '' 'Animation_native_draft' 'TextArea';Step 'Click' '05-main' 'chat-back';Step 'Click' '06-media-chat' 'chat-row-2';Wait '07-chat' 'chat-title'
Ensure-Downloaded '08-gif-downloaded' 402
Check 'Incoming GIF is a separate named animation file with explicit unsupported preview' '08-gif-downloaded' {param($n) @($n|Where-Object {$_.id -eq 'media-open-402' -and $_.text -eq '文件选项'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq 'GIF 文件 · 暂不支持预览'}).Count -eq 1}
Check 'A spoiler animation remains covered until an explicit file-options action' '08-gif-downloaded' {param($n) @($n|Where-Object {$_.text -eq '含剧透，打开后查看'}).Count -ge 1}
Capture 'incoming-gif-card-protected';Step 'Click' '09-gif-options' 'media-open-402';Wait '10-gif-options' 'animation-gif-unsupported'
Check 'Incoming GIF options disclose unavailable preview without silently playing video' '10-gif-options' {param($n) @($n|Where-Object {$_.id -eq 'video-status' -or $_.id -eq 'video-toggle'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'animation-gif-unsupported'}).Count -eq 1}
Check 'Normal original message export is available while saved-catalog export stays separate' '10-gif-options' {param($n) @($n|Where-Object {$_.id -eq 'media-viewer-save' -and $_.enabled -eq 'true'}).Count -eq 1}
Capture 'incoming-gif-options-protected';Step 'Click' '11-chat' 'media-viewer-back';Wait '12-chat' 'chat-title'
Ensure-Downloaded '13-mp4-downloaded' 401 $true
Check 'Incoming MP4 animation has a distinct play action and preserved original caption' '13-mp4-downloaded' {param($n) @($n|Where-Object {$_.id -eq 'media-open-401' -and $_.text -eq '播放动图'}).Count -eq 1 -and @($n|Where-Object {$_.text -match '^动图样例 · 原创静音循环画面'}).Count -ge 1}
Capture 'incoming-mp4-card-protected';Step 'Click' '14-open-mp4' 'media-open-401';Wait '15-prepared' 'video-status' '^已暂停 · 0.0 / 8.0 秒$'
Check 'The incoming original MP4 prepares paused with a normal source-bound save action' '15-prepared' {param($n) @($n|Where-Object {$_.id -eq 'media-viewer-save' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'moving-format' -and $_.text -eq '静音循环 · 手动播放'}).Count -eq 1}
Check 'The incoming viewer preserves automatic protection owned by other protected messages in its source chat' '15-prepared' {param($n) @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 1}
Capture 'incoming-mp4-paused-protected';Step 'Click' '16-play' 'video-toggle';Wait '17-playing' 'video-status' '^播放中'
Check 'Explicit incoming MP4 playback starts the native animation controller' '17-playing' {param($n) @($n|Where-Object {$_.id -eq 'video-status' -and $_.text -match '^播放中'}).Count -eq 1}
& $hdcPath -t $Device shell uitest uiInput keyEvent Home|Out-Null
& $hdcPath -t $Device shell aa start -b com.example.harmogram -a EntryAbility|Out-Null
Wait '18-background-paused' 'video-status' '^已暂停'
Check 'Backgrounding pauses an ordinary source-bound animation without autoplay on return' '18-background-paused' {param($n) @($n|Where-Object {$_.id -eq 'video-status' -and $_.text -match '^已暂停'}).Count -eq 1}
Capture 'incoming-mp4-background-paused-protected';Step 'Click' '19-return-chat' 'media-viewer-back';Wait '20-return-chat' 'chat-title'
Check 'Returning from incoming media preserves the original chat' '20-return-chat' {param($n) @($n|Where-Object {$_.id -eq 'chat-title' -and $_.text -eq '鸿蒙开发交流 · 演示'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'video-status'}).Count -eq 0}
Step 'Click' '21-main' 'chat-back';Wait '22-main' 'chat-row-4';Step 'Click' '23-other' 'chat-row-4';Wait '24-draft' 'open-scheduled-messages'
Check 'Incoming downloads and playback preserve the other conversation draft' '24-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Animation_native_draft'}).Count -eq 1}
Step 'Click' '25-main' 'chat-back';Wait '26-main' 'open-global-search'
Check 'Final main has no player or leftover automatic protection' '26-main' {param($n) @($n|Where-Object {$_.id -eq 'video-status' -or $_.id -eq 'screen-privacy-automatic'}).Count -eq 0}
Capture 'incoming-main-final'
Finish-Report 'Synthetic incoming MP4/GIF message media: explicit original downloads, spoiler card, distinct raw GIF unsupported-preview options, original source-bound save button eligibility (no external file copy in this suite), paused/native MP4 play/background pause and chat/draft/main preservation. No autoplay, actual GIF playback, real account/network/physical/ARM/microphone/clipboard result.'
