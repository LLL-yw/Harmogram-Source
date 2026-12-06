#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/shared-media-0.16.0-final',[string]$Device='127.0.0.1:5557',[string]$Version='0.16.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Kind([string]$label,[string]$value){Step 'Click' "$label-options" 'library-kind';Step 'Click' $label '' $value;Wait "$label-ready" 'library-kind' "^$value$"}
function File-Hash([int]$id,[string]$name,[string]$hash){
  & $hdcPath -t $Device file recv "/data/app/el2/100/base/com.example.harmogram/haps/entry/files/media-demo/$name" "$outputPath/downloaded-$id.bin"|Out-Null
  $actual=(Get-FileHash "$outputPath/downloaded-$id.bin" -Algorithm SHA256).Hash.ToLowerInvariant()
  if($actual -ne $hash){throw "Actual file hash mismatch: $id"}
  $checks.Add(@{name="Downloaded library file $id matches original bytes";passed=$true;evidence="downloaded-$id.bin";sha256=$actual})
}
Start-App
Step 'Click' '03-chat' '' '鸿蒙开发交流 · 演示'
Input-Field '04-draft' '' 'Library_draft_stays' 'TextArea'
Step 'Click' '05-library' 'open-shared-media'
Wait '06-first-page' 'library-count' '^已加载 2 / 3$'
Check 'Shared media loads a server photo page and offers the returned cursor' '06-first-page' {param($n) @($n|Where-Object {$_.id -like 'library-item-*'}).Count -eq 2 -and @($n|Where-Object {$_.id -eq 'library-more'}).Count -eq 1}
Step 'Click' '07-more' 'library-more'
Wait '08-three-photos' 'library-count' '^已加载 3 / 3$'
Check 'Photo pagination keeps three distinct original message identities' '08-three-photos' {param($n) @($n|Where-Object {$_.id -like 'library-item-*'}).Count -eq 3 -and @($n|Where-Object {$_.id -eq 'library-exhausted'}).Count -eq 1}
Capture 'photo-months-before-download'
Step 'Click' '09-download-101' 'media-download-101'
Step 'Click' '10-download-105' 'media-download-105'
Wait '11-photo-ready' 'media-open-105'
Wait '11b-first-ready' 'media-open-101'
$fixture=Get-Content "$workspacePath/dist/library-fixtures-0.16.0.json" -Raw|ConvertFrom-Json
File-Hash 105 'photo-105.jpg' $fixture.'105'.sha256
Step 'Click' '12-photo-viewer' 'media-open-101'
Wait '13-photo-next-ready' 'media-next'
Check 'Photo viewer exposes a next item among downloaded media' '13-photo-next-ready' {param($n) @($n|Where-Object {$_.id -eq 'media-next' -and $_.enabled -eq 'true'}).Count -eq 1}
Step 'Click' '14-next-photo' 'media-next'
Wait '15-second-photo' '' '^共享媒体图片 105'
Check 'Next preview uses the second photo and preserves a previous endpoint' '15-second-photo' {param($n) @($n|Where-Object {$_.id -eq 'media-previous' -and $_.enabled -eq 'true'}).Count -eq 1}
Step 'Click' '16-previous-photo' 'media-previous'
Wait '17-first-photo-again' '' '^图片样例：'
Check 'Previous returns to the original photo' '17-first-photo-again' {param($n) @($n|Where-Object {$_.id -eq 'media-previous' -and $_.enabled -eq 'false'}).Count -eq 1}
Step 'Click' '18-return-library' 'media-viewer-back'
Wait '19-library-retained' 'library-count' '^已加载 3 / 3$'
Check 'Returning from preview preserves gallery pagination and downloaded actions' '19-library-retained' {param($n) @($n|Where-Object {$_.id -in @('media-open-101','media-open-105')}).Count -eq 2}
Step 'Click' '20-download-spoiler' 'media-download-106'
Wait '21-spoiler-downloaded' 'media-open-106'
Check 'A downloaded spoiler remains covered in the gallery' '21-spoiler-downloaded' {param($n) @($n|Where-Object {$_.text -eq '含剧透，打开后查看'}).Count -eq 1}
Capture 'photo-months-downloaded'
Kind '22-video' '视频'
Wait '23-one-video' 'library-count' '^已加载 1 / 1$'
Check 'Switching to video removes photo rows and selects its own server filter' '23-one-video' {param($n) @($n|Where-Object {$_.id -eq 'media-download-102' -or $_.id -eq 'media-open-102'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'media-open-101'}).Count -eq 0}
Step 'Click' '24-download-video' 'media-download-102'
Wait '25-video-ready' 'media-open-102'
Step 'Click' '26-video-player' 'media-open-102'
Wait '27-video-prepared' 'video-status' '已就绪|播放中|已暂停'
Check 'Gallery opens the actual native video player' '27-video-prepared' {param($n) @($n|Where-Object {$_.id -eq 'video-seek'}).Count -eq 1}
Capture 'video-from-library'
Step 'Click' '28-video-back' 'media-viewer-back'
Kind '29-audio' '音乐'
Wait '30-audio-count' 'library-count' '^已加载 2 / 2$'
Step 'Click' '31-audio-a' 'media-download-103'
Step 'Click' '32-audio-b' 'media-download-104'
Wait '33-a-ready' 'media-open-103'
Wait '34-b-ready' 'media-open-104'
Step 'Click' '35-music' 'media-open-103'
Wait '36-music-playing' 'music-status' '^播放中'
Check 'Library audio builds a two-song queue and uses the system music player' '36-music-playing' {param($n) @($n|Where-Object {$_.id -eq 'music-queue-count' -and $_.text -match '2 首'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'music-session-state' -and $_.text -eq '已接入系统媒体播控'}).Count -eq 1}
Step 'Click' '37-music-pause' 'music-toggle'
Wait '38-music-paused' 'music-status' '^已暂停'
Step 'Click' '39-music-back' 'music-back'
Wait '40-audio-retained' 'library-kind' '^音乐$'
Check 'Music return preserves the library category and shows its mini player' '40-audio-retained' {param($n) @($n|Where-Object {$_.id -eq 'music-mini-open'}).Count -eq 1}
Step 'Click' '41-stop-music' 'music-mini-stop'
Kind '42-documents' '文件'
Wait '43-one-document' 'library-count' '^已加载 1 / 1$'
Step 'Click' '44-download-document' 'media-download-107'
Wait '45-document-ready' 'media-open-107'
File-Hash 107 'library-notes.txt' $fixture.'107'.sha256
Check 'Document media is downloadable from the library' '45-document-ready' {param($n) @($n|Where-Object {$_.text -eq 'library-notes.txt'}).Count -eq 1}
Kind '46-links' '链接'
Wait '47-one-link' 'library-count' '^已加载 1 / 1$'
Check 'Link category displays text and a precise original-message action' '47-one-link' {param($n) @($n|Where-Object {$_.text -match '^共享链接 https://t.me/telegram'}).Count -eq 1 -and @($n|Where-Object {$_.id -like 'library-original-*'}).Count -eq 1}
$original=Nodes '47-one-link'|Where-Object {$_.id -like 'library-original-*'}|Select-Object -First 1
Step 'Click' '48-locate-original' $original.id
Wait '49-exact-message' 'message-text-2-742391808' '^共享链接'
Check 'Original-message action exits the library and focuses its actual message' '49-exact-message' {param($n) @($n|Where-Object {$_.id -eq 'search-focused-message'}).Count -eq 1}
Check 'Draft survives gallery, viewers, music and original-message navigation' '49-exact-message' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Library_draft_stays'}).Count -eq 1}
Step 'Click' '50-open-empty-chat' '' '周末计划 · 演示'
Step 'Click' '51-empty-library' 'open-shared-media'
Wait '52-empty-state' 'library-empty'
Check 'A chat without photos shows a dedicated empty state' '52-empty-state' {param($n) @($n|Where-Object {$_.id -eq 'library-count' -and $_.text -eq '已加载 0 / 0'}).Count -eq 1}
Step 'Back' '53-native-back'
Wait '54-native-return' 'open-shared-media'
Check 'Native Back closes the media library' '54-native-return' {param($n) @($n|Where-Object {$_.id -eq 'library-kind'}).Count -eq 0}
Finish-Report 'Actual native shared-media gallery, month grouping, server cursor, real file bytes, photo navigation/spoiler cover, video preparation, AVSession music queue, documents, links, exact original-message focus, draft preservation and empty/native Back. Telegram data synthetic.'
