#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/topic-attachments-0.56.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.56.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Open-Topic([string]$label,[string]$name,[int]$id){
  Step 'Click' "$label-clear" 'topics-clear'; Wait "$label-reset" 'topics-count' '^已显示 20 个话题$'
  Input-Field "$label-query" 'topics-query' $name
  Step 'Click' "$label-search" 'topics-search'; Wait "$label-row" "topics-row-$id"
  Step 'Click' "$label-open" "topics-row-$id"; Wait "$label-reader" 'forum-title' "^$name`$"
}
function Add-Sample([string]$label,[string]$kind){
  Step 'Click' "$label-menu" 'forum-attachment-add'
  Step 'Click' "$label-pick" "forum-demo-$kind"
  Wait "$label-ready" 'forum-attachment-name'
}
Start-App
Step 'Click' '03-source' 'chat-row-1'
Input-Field '04-source-draft' '' 'Topic_attachment_source' 'TextArea'
Step 'Click' '05-source-back' 'chat-back'
for($i=0;$i -lt 10;$i++){
  Step 'Dump' "06-forum-visible-$i"; $nodes=Nodes "06-forum-visible-$i"
  if($nodes|Where-Object {$_.id -eq 'chat-row-11' -and $_.visible -eq 'true'}){break}
  if($nodes|Where-Object {$_.text -eq '加载更多会话' -and $_.visible -eq 'true' -and $_.enabled -eq 'true'}){Step 'Click' "06-more-$i" '' '加载更多会话'}
  else {& $hdcPath -t $Device shell uitest uiInput swipe 700 2200 700 800 600|Out-Null}
}
Step 'Click' '07-main-forum' 'chat-row-11'; Wait '08-main' 'open-forum-topics'
Input-Field '09-main-draft' '' 'Topic_attachment_main' 'TextArea'
Step 'Click' '10-directory' 'open-forum-topics'; Wait '11-directory' 'topics-query'
Open-Topic '12-three' 'Topic_demo_03' 102
Add-Sample '13-photo' 'photo'
Check 'A prepared topic photo shows its filename and enables sending without a caption' '13-photo-ready' {param($n) @($n|Where-Object {$_.id -eq 'forum-attachment-name' -and $_.text -eq 'demo-photo.jpg'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'forum-send' -and $_.enabled -eq 'true'}).Count -eq 1}
Input-Field '14-photo-caption' 'forum-send-input' 'Topic_photo_caption'
Step 'Click' '15-directory' 'forum-back'
Open-Topic '16-four' 'Topic_demo_04' 103
Check 'An attached photo and its caption do not leak into a second topic' '16-four-reader' {param($n) @($n|Where-Object {$_.id -eq 'forum-attachment-name'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'forum-send-input' -and $_.text -eq ''}).Count -eq 1}
Step 'Click' '17-four-back' 'forum-back'
Open-Topic '18-three-restored' 'Topic_demo_03' 102
Check 'Returning to the source topic restores its photo and caption together' '18-three-restored-reader' {param($n) @($n|Where-Object {$_.id -eq 'forum-attachment-name' -and $_.text -eq 'demo-photo.jpg'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'forum-send-input' -and $_.text -eq 'Topic_photo_caption'}).Count -eq 1}
Step 'Click' '19-remove-photo' 'forum-attachment-remove'
Check 'Removing an unsubmitted topic file retains its caption' '19-remove-photo' {param($n) @($n|Where-Object {$_.id -eq 'forum-attachment-name'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'forum-send-input' -and $_.text -eq 'Topic_photo_caption'}).Count -eq 1}
Add-Sample '20-photo-again' 'photo'
Step 'Click' '21-send-photo' 'forum-send'
Wait '22-photo-finished' 'forum-reply-1050673152'
Wait '23-photo-open' 'media-open-21001'
Check 'A topic photo clears the pending attachment and exposes a completed image' '23-photo-open' {param($n) @($n|Where-Object {$_.id -eq 'forum-attachment-name'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'forum-send-input' -and $_.text -eq ''}).Count -eq 1}
Step 'Click' '24-photo-viewer' 'media-open-21001'
Wait '25-photo-decoded' '' '^图片已加载$'
Check 'The actual image viewer decodes the topic photo' '25-photo-decoded' {param($n) @($n|Where-Object {$_.id -eq 'media-viewer-back' -and $_.text -eq '返回话题'}).Count -eq 1}
Capture 'topic-photo-decoded'
Step 'Click' '26-photo-back' 'media-viewer-back'
Wait '27-topic-return' 'forum-title' '^Topic_demo_03$'
Add-Sample '28-video' 'video'
Check 'A topic video is prepared through the native metadata path' '28-video-ready' {param($n) @($n|Where-Object {$_.id -eq 'forum-attachment-name' -and $_.text -eq 'demo-video.mp4'}).Count -eq 1}
Step 'Click' '29-send-video' 'forum-send'
Wait '30-video-finished' 'forum-reply-1052770304'
Wait '31-video-open' 'media-open-21003'
Step 'Click' '32-video-viewer' 'media-open-21003'
Wait '33-video-prepared' 'video-status' '^(已暂停|播放中)'
Step 'Click' '34-video-play' '' '播放'
Wait '35-video-playing' 'video-status' '^播放中'
Check 'The actual AVPlayer plays the topic H264 video' '35-video-playing' {param($n) @($n|Where-Object {$_.id -eq 'video-status' -and $_.text -match '^播放中'}).Count -eq 1}
Step 'Click' '36-video-pause' '' '暂停'
Wait '37-video-paused' 'video-status' '^已暂停'
Check 'The topic video can pause inside the reused immersive player' '37-video-paused' {param($n) @($n|Where-Object {$_.id -eq 'video-status' -and $_.text -match '^已暂停'}).Count -eq 1}
Capture 'topic-video-paused'
Step 'Click' '38-video-back' 'media-viewer-back'
Step 'Click' '39-document-menu' 'forum-attachment-add'
Step 'Click' '40-document-picker' 'forum-pick-document'
for($i=0;$i -lt 12;$i++){
  Step 'Dump' "41-native-picker-$i" '' '' ''; $pickerNodes=Nodes "41-native-picker-$i"
  if(($pickerNodes|Where-Object {$_.text -eq '最近'}) -and ($pickerNodes|Where-Object {$_.text -eq '完成'}) -and ($pickerNodes|Where-Object {$_.text -match '^已选 \('})){Copy-Item "$outputPath/41-native-picker-$i.json" "$outputPath/41-native-picker.json";break}
}
Check 'The topic file button opens the actual system document picker' '41-native-picker' {param($n) @($n|Where-Object {$_.text -eq '最近'}).Count -ge 1 -and @($n|Where-Object {$_.text -eq '完成'}).Count -ge 1}
Step 'Back' '42-picker-cancel' '' '' ''
Wait '43-picker-return' 'forum-attachment-add'
Check 'Cancelling the native picker keeps the topic and adds no attachment' '43-picker-return' {param($n) @($n|Where-Object {$_.id -eq 'forum-attachment-name'}).Count -eq 0}
Add-Sample '44-document' 'document'
Step 'Click' '45-send-document' 'forum-send'
Wait '46-document-finished' 'forum-reply-1054867456'
Wait '47-document-open' 'media-open-21005'
Check 'A topic document reaches accepted history with its local file intact' '47-document-open' {param($n) @($n|Where-Object {$_.text -eq 'demo-document.txt'}).Count -ge 1 -and @($n|Where-Object {$_.id -eq 'forum-attachment-name'}).Count -eq 0}
Step 'Click' '48-refresh' 'forum-refresh'
Wait '49-three-files' 'forum-count' '^已显示 3 条话题消息$'
Check 'Refresh keeps exactly three topic media messages without resending' '49-three-files' {param($n) @($n|Where-Object {$_.id -eq 'forum-count' -and $_.text -eq '已显示 3 条话题消息'}).Count -eq 1}
Capture 'topic-three-media'
Step 'Click' '50-directory' 'forum-back'
Open-Topic '51-other-topic' 'Topic_demo_04' 103
Check 'No uploaded file enters a different topic history' '51-other-topic-reader' {param($n) @($n|Where-Object {$_.id -eq 'forum-count' -and $_.text -eq '已显示 0 条话题消息'}).Count -eq 1}
Step 'Click' '52-other-back' 'forum-back'; Step 'Click' '53-main-back' 'topics-back'
Wait '54-main-draft' '' '^Topic_attachment_main$'
Check 'Topic media sends preserve the main forum draft' '54-main-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Topic_attachment_main'}).Count -eq 1}
Step 'Click' '55-source-list' 'chat-back'
for($i=0;$i -lt 8;$i++){Step 'Dump' "56-source-$i";if((Nodes "56-source-$i")|Where-Object {$_.id -eq 'chat-row-1' -and $_.visible -eq 'true'}){break};& $hdcPath -t $Device shell uitest uiInput swipe 700 900 700 2250 600|Out-Null}
Step 'Click' '57-source' 'chat-row-1'; Wait '58-source-draft' '' '^Topic_attachment_source$'
Check 'Topic media sends preserve an unrelated chat draft' '58-source-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Topic_attachment_source'}).Count -eq 1}
Finish-Report 'Synthetic same-topic single photo/video/document sends, per-topic attachment/caption retention and removal, native JPEG decode and actual H264 playback/pause, native document picker open/cancel, pending-to-confirmed message IDs and file progress, three-message refresh and untouched drafts. No real Telegram uploads, native file selection/import/export round trip, physical device or injected-storage-failure runtime.'
