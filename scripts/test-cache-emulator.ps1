#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/cache-0.17.0-final-run2',[string]$Device='127.0.0.1:5557',[string]$Version='0.17.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
$appFiles='/data/app/el2/100/base/com.example.harmogram/haps/entry/files'
function Open-Cache([string]$label){Step 'Click' "$label-settings" 'open-settings';Step 'Click' "$label-cache" 'settings-cache';Wait "$label-ready" 'cache-preview-all'}
function Local-Hash([string]$label,[string]$remote,[string]$expected){
  & $hdcPath -t $Device file recv $remote "$outputPath/$label.bin"|Out-Null
  $actual=(Get-FileHash "$outputPath/$label.bin" -Algorithm SHA256).Hash.ToLowerInvariant()
  if($actual -ne $expected){throw "Native file bytes changed: $label"}
  $checks.Add(@{name=$label;passed=$true;evidence="$label.bin";sha256=$actual})
}
function Files([string]$label){& $hdcPath -t $Device shell ls -l "$appFiles/media-demo"|Set-Content -Encoding utf8 "$outputPath/$label.log"}
function Kind([string]$label,[string]$kind){Step 'Click' "$label-options" 'cache-kind';Step 'Click' $label '' $kind;Wait "$label-ready" 'cache-kind' "^$kind$"}
$fixture=Get-Content "$workspacePath/dist/library-fixtures-0.16.0.json" -Raw|ConvertFrom-Json
$music=Get-Content "$workspacePath/dist/music-fixtures-0.12.0.json" -Raw|ConvertFrom-Json
Start-App
Step 'Click' '03-chat' '' '鸿蒙开发交流 · 演示'
Step 'Click' '04-library' 'open-shared-media'
Step 'Click' '05-audio-options' 'library-kind'
Step 'Click' '06-audio' '' '音乐'
Wait '07-audio-loaded' 'media-download-103'
Step 'Click' '08-ready-audio' 'media-download-103'
Wait '09-audio-ready' 'media-open-103'
Step 'Click' '10-play' 'media-open-103'
Wait '11-playing' 'music-status' '^播放中'
Step 'Click' '11a-loop-options' 'music-mode'
Step 'Click' '11b-loop' '' '单曲循环'
Step 'Click' '12-music-back' 'music-back'
Step 'Click' '13-library-back' 'library-back'

# Controlled sentinels prove cleanup does not walk adjacent/unknown files. No recursive host deletion is used.
[IO.File]::WriteAllText("$outputPath/protected-source.txt",'Harmogram 0.17 original test attachment source', [Text.UTF8Encoding]::new($false))
[IO.File]::WriteAllText("$outputPath/protected-unknown.txt",'Harmogram 0.17 unknown cache sentinel', [Text.UTF8Encoding]::new($false))
$sourceSend=& $hdcPath -t $Device file send -b com.example.harmogram ([IO.Path]::GetFullPath("$outputPath/protected-source.txt")) ./data/storage/el2/base/haps/entry/files/outgoing/cache-test-source-0.17.txt
$unknownSend=& $hdcPath -t $Device file send -b com.example.harmogram ([IO.Path]::GetFullPath("$outputPath/protected-unknown.txt")) ./data/storage/el2/base/haps/entry/files/media-demo/cache-test-unknown-0.17.txt
@($sourceSend,$unknownSend)|Set-Content -Encoding utf8 "$outputPath/fixture-transfer.log"
if(($sourceSend -join "`n") -notmatch 'FileTransfer finish' -or ($unknownSend -join "`n") -notmatch 'FileTransfer finish'){throw 'Sandbox test fixture transfer failed'}
$sourceHash=(Get-FileHash "$outputPath/protected-source.txt" -Algorithm SHA256).Hash.ToLowerInvariant()
$unknownHash=(Get-FileHash "$outputPath/protected-unknown.txt" -Algorithm SHA256).Hash.ToLowerInvariant()
Local-Hash 'attachment-source-prepared' "$appFiles/outgoing/cache-test-source-0.17.txt" $sourceHash
Local-Hash 'unknown-file-prepared' "$appFiles/media-demo/cache-test-unknown-0.17.txt" $unknownHash
Open-Cache '14-cache'
Wait '15-seven-cache-files' 'cache-total' '7 个媒体缓存$'
Check 'Native cache statistics rescan seven real files persisted from prior playback/gallery tests' '15-seven-cache-files' {param($n) @($n|Where-Object {$_.id -eq 'cache-chat-2' -and $_.text -match '7 个普通媒体缓存$'}).Count -eq 1}
Check 'Demo database is explicitly kept outside media cleanup' '15-seven-cache-files' {param($n) @($n|Where-Object {$_.id -eq 'cache-database' -and $_.text -eq '数据库 0 B · 保留'}).Count -eq 1}
Kind '16-photo-kind' '图片'
Step 'Click' '17-preview-chat' 'cache-preview-2'
Wait '18-confirm-scope' 'cache-confirm-estimate' '^预计 3 个'
Check 'Per-chat photo cleanup previews exactly three files and requires confirmation' '18-confirm-scope' {param($n) @($n|Where-Object {$_.id -eq 'cache-confirm-scope' -and $_.text -eq '鸿蒙开发交流 · 演示 · 图片'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'cache-confirm'}).Count -eq 1}
Check 'Preview does not stop the playing music before confirmation' '18-confirm-scope' {param($n) @($n|Where-Object {$_.id -eq 'music-mini-toggle' -and $_.text -eq '暂停'}).Count -eq 1}
Step 'Click' '19-cancel' 'cache-cancel'
Check 'Cancel removes confirmation and preserves all seven cache files in statistics' '19-cancel' {param($n) @($n|Where-Object {$_.id -eq 'cache-confirm'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'cache-total' -and $_.text -match '7 个媒体缓存$'}).Count -eq 1}
Local-Hash 'photo-105-preserved-after-cancel' "$appFiles/media-demo/photo-105.jpg" $fixture.'105'.sha256
Step 'Click' '20-preview-again' 'cache-preview-2'
Step 'Click' '21-confirm-photo-clear' 'cache-confirm'
Wait '22-four-files-remain' 'cache-total' '4 个媒体缓存$'
Check 'Confirmed photo-only cleanup reports the actual three removed files' '22-four-files-remain' {param($n) @($n|Where-Object {$_.id -eq 'cache-notice' -and $_.text -match '^已清理 3 个缓存'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'music-mini-open'}).Count -eq 0}
& $hdcPath -t $Device shell 'hidumper -s AVSessionService -a -show_session_info'|Set-Content -Encoding utf8 "$outputPath/23-music-released.log"
if((Get-Content "$outputPath/23-music-released.log" -Raw) -notmatch 'Count\s*: 0'){throw 'Cache cleanup did not release the music session'}
$checks.Add(@{name='Confirmed cleanup releases OS AVSession before deleting media';passed=$true;evidence='23-music-released.log'})
Files '24-after-photo-clear'
$listing=Get-Content "$outputPath/24-after-photo-clear.log" -Raw
foreach($name in @('photo-101.jpg','photo-105.jpg','photo-106.jpg')){if($listing -match [regex]::Escape($name)){throw "Photo survived clear: $name"}}
foreach($name in @('video-102.mp4','music-103.m4a','music-104.m4a','library-notes.txt')){if($listing -notmatch [regex]::Escape($name)){throw "Other type removed: $name"}}
$checks.Add(@{name='Actual sandbox photo files disappear while video/audio/document files remain';passed=$true;evidence='24-after-photo-clear.log'})
Local-Hash 'music-103-retained-after-photo-clear' "$appFiles/media-demo/music-103.m4a" $music.'music-103.m4a'.sha256
Local-Hash 'document-retained-after-photo-clear' "$appFiles/media-demo/library-notes.txt" $fixture.'107'.sha256
Step 'Click' '25-cache-back' 'cache-back'
Step 'Click' '26-settings-back' 'settings-back'
Step 'Click' '27-reopen-library' 'open-shared-media'
Wait '28-photo-cache-invalidated' 'media-download-105'
Check 'Cleared photo state becomes downloadable in the shared gallery' '28-photo-cache-invalidated' {param($n) @($n|Where-Object {$_.id -eq 'media-open-105'}).Count -eq 0}
Step 'Click' '29-redownload' 'media-download-105'
Wait '30-redownloaded' 'media-open-105'
Local-Hash 'photo-105-redownload-matches-original' "$appFiles/media-demo/photo-105.jpg" $fixture.'105'.sha256
Start-App
Open-Cache '31-after-restart'
Wait '32-five-persisted' 'cache-total' '5 个媒体缓存$'
Check 'Process restart rescans remaining and re-downloaded physical cache files' '32-five-persisted' {param($n) @($n|Where-Object {$_.id -eq 'cache-chat-2' -and $_.text -match '5 个普通媒体缓存$'}).Count -eq 1}
Step 'Click' '33-preview-all' 'cache-preview-all'
Wait '34-all-estimate' 'cache-confirm-estimate' '^预计 5 个'
Check 'All-chat confirmation uses the explicit all-media scope' '34-all-estimate' {param($n) @($n|Where-Object {$_.id -eq 'cache-confirm-scope' -and $_.text -eq '全部聊天 · 全部媒体'}).Count -eq 1}
Step 'Click' '35-clear-all' 'cache-confirm'
Wait '36-no-media-cache' 'cache-total' '^0 B · 0 个媒体缓存$'
Check 'All-media cleanup reports five actual removals and disables empty cleanup' '36-no-media-cache' {param($n) @($n|Where-Object {$_.id -eq 'cache-notice' -and $_.text -match '^已清理 5 个缓存'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'cache-preview-all' -and $_.enabled -eq 'false'}).Count -eq 1}
Files '37-after-all-clear'
$listing=Get-Content "$outputPath/37-after-all-clear.log" -Raw
foreach($name in @('photo-105.jpg','video-102.mp4','music-103.m4a','music-104.m4a','library-notes.txt')){if($listing -match [regex]::Escape($name)){throw "Managed cache survived clear: $name"}}
$checks.Add(@{name='Actual remaining managed files are deleted from disk';passed=$true;evidence='37-after-all-clear.log'})
Local-Hash 'attachment-source-preserved-after-cleanup' "$appFiles/outgoing/cache-test-source-0.17.txt" $sourceHash
Local-Hash 'unknown-file-preserved-after-cleanup' "$appFiles/media-demo/cache-test-unknown-0.17.txt" $unknownHash
Step 'Click' '38-refresh-empty' 'cache-refresh'
Wait '39-still-empty' 'cache-total' '^0 B · 0 个媒体缓存$'
Check 'Refreshing empty storage does not count unknown files as managed media' '39-still-empty' {param($n) @($n|Where-Object {$_.id -eq 'cache-files-total' -and $_.text -eq 'TDLib 文件总计 0 B · 0 个'}).Count -eq 1}
Capture 'cache-empty-and-protected'
Finish-Report 'Actual original cache file rescan/restart, per-chat/type preview/cancel/clear, audio FD/session release, physical file deletion, re-download SHA256 and source/unknown-file protection. TDLib storage statistics/optimization routing is offline synthetic; real account cache untested.'
