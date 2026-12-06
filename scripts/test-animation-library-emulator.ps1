#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/animation-library-0.143.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.143.0')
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
function Kind([string]$label,[string]$id,[string]$value){Step 'Click' "$label-options" $id;Step 'Click' $label '' $value;Wait "$label-ready" $id "^$value$"}
Start-App
Step 'Click' '03-other' 'chat-row-4';Input-Field '04-draft' '' 'Animation_library_draft' 'TextArea';Step 'Click' '05-main' 'chat-back';Step 'Click' '06-chat' 'chat-row-2';Wait '07-chat' 'open-shared-media';Step 'Click' '08-library' 'open-shared-media';Wait '09-library' 'library-kind';Kind '10-animation' 'library-kind' '动图';Wait '11-animation-list' 'library-count' '^已加载 2 / 2$'
Check 'Shared animation classification loads both original formats without ordinary video' '11-animation-list' {param($n) @($n|Where-Object {$_.id -like 'library-item-*'}).Count -eq 2 -and @($n|Where-Object {$_.id -eq 'media-open-102' -or $_.id -eq 'media-download-102'}).Count -eq 0}
Ensure-Downloaded '12-mp4-download' 401;Ensure-Downloaded '13-gif-download' 402 $true
Check 'Shared downloads retain distinct GIF and MP4 playback actions' '13-gif-download' {param($n) @($n|Where-Object {$_.id -eq 'media-open-402' -and $_.text -eq '播放 GIF'}).Count -eq 1}
Capture 'animation-library-protected';Step 'Click' '14-gif' 'media-open-402';Wait '15-gif' 'gif-status' '^已暂停 · 1.0 秒$'
Check 'Shared GIF opens paused with a downloaded next item and original source save permission' '15-gif' {param($n) @($n|Where-Object {$_.id -eq 'media-next' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'media-previous' -and $_.enabled -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'media-viewer-save' -and $_.enabled -eq 'true'}).Count -eq 1}
Capture 'animation-library-gif-protected';Step 'Click' '16-next' 'media-next';Wait '17-mp4' 'video-status' '^已暂停 · 0.0 / 8.0 秒$'
Check 'Next switches codec to a fresh paused MP4 player and preserves the previous endpoint' '17-mp4' {param($n) @($n|Where-Object {$_.id -eq 'gif-animator'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'media-previous' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'media-next' -and $_.enabled -eq 'false'}).Count -eq 1}
Capture 'animation-library-mp4-protected';Step 'Click' '18-previous' 'media-previous';Wait '19-gif-again' 'gif-status' '^已暂停 · 1.0 秒$'
Check 'Previous recreates GIF frames without inheriting the MP4 controller or old repeat state' '19-gif-again' {param($n) @($n|Where-Object {$_.id -eq 'video-status'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'gif-repeat-count' -and $_.text -eq '已循环 0 次'}).Count -eq 1}
Step 'Click' '20-back' 'media-viewer-back';Wait '21-library' 'library-count' '^已加载 2 / 2$'
Check 'Returning preserves the animation category and both original results' '21-library' {param($n) @($n|Where-Object {$_.id -eq 'library-kind' -and $_.text -eq '动图'}).Count -eq 1}
Kind '22-video' 'library-kind' '视频';Wait '23-video' 'library-count' '^已加载 1 / 1$'
Check 'Ordinary video stays in its own category and animation rows are removed' '23-video' {param($n) @($n|Where-Object {$_.id -eq 'media-open-401' -or $_.id -eq 'media-open-402' -or $_.id -eq 'media-download-401' -or $_.id -eq 'media-download-402'}).Count -eq 0}
Step 'Click' '24-chat' 'library-back';Wait '25-chat' 'chat-title';Step 'Click' '26-main' 'chat-back';Wait '27-main' 'open-global-search';Step 'Click' '28-global' 'open-global-search';Wait '29-search' 'search-kind';Kind '30-animation-filter' 'search-kind' '动图';Step 'Click' '31-search' 'message-search-submit';Wait '32-results' 'message-search-count' '^2 条已加载 · 服务器报告 2 条'
Check 'Global message search exposes animation-only history with two exact original results' '32-results' {param($n) @($n|Where-Object {$_.id -like 'search-result-*'}).Count -eq 2 -and @($n|Where-Object {$_.id -eq 'search-result-2-851443712'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'search-result-2-850395136'}).Count -eq 1}
Check 'Animation history search is distinct from GIF bot or sending operations' '32-results' {param($n) @($n|Where-Object {$_.id -eq 'search-kind' -and $_.text -eq '动图'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'video-status' -or $_.id -eq 'gif-status'}).Count -eq 0}
Capture 'animation-search-results';Input-Field '33-query' 'message-search-input' 'GIF';& $hdcPath -t $Device shell uitest uiInput keyEvent 2054|Out-Null;Step 'Click' '34-caption-search' 'message-search-submit';Wait '35-caption-result' 'message-search-count' '^1 条已加载 · 服务器报告 1 条'
Check 'Caption filtering combines with the animation constructor and keeps only GIF original' '35-caption-result' {param($n) @($n|Where-Object {$_.id -eq 'search-result-2-851443712'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'search-result-2-850395136'}).Count -eq 0}
Capture 'animation-search-caption';Step 'Click' '36-original' 'search-result-2-851443712';Wait '37-original' 'chat-title'
Check 'Animation search can navigate to its original source conversation' '37-original' {param($n) @($n|Where-Object {$_.id -eq 'chat-title' -and $_.text -eq '鸿蒙开发交流 · 演示'}).Count -eq 1}
Step 'Click' '38-main' 'chat-back';Wait '39-main' 'chat-row-4';Step 'Click' '40-other' 'chat-row-4';Wait '41-draft' 'open-scheduled-messages'
Check 'Category searches and codec navigation preserve the unrelated draft' '41-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Animation_library_draft'}).Count -eq 1}
Step 'Click' '42-main' 'chat-back';Wait '43-main' 'open-global-search'
Check 'Final main releases the library and animation player privacy scope' '43-main' {param($n) @($n|Where-Object {$_.id -eq 'gif-status' -or $_.id -eq 'video-status' -or $_.id -eq 'screen-privacy-automatic'}).Count -eq 0}
Capture 'animation-library-main'
Finish-Report 'Synthetic animation message history search and shared category, explicit downloads, GIF/MP4 previous-next with per-render reset, independent ordinary video, global animation-only and caption search/original source/draft/main. Preview edit/delete/permissions/path invalidation only core, not native event injection. No inline GIF bot search/send/saved mutation, real account/server/physical/ARM/MIC/clipboard/external file copy.'
