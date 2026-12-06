#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/saved-animations-0.141.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.141.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Reveal([string]$label,[string]$id,[bool]$up=$false){
 for($attempt=0;$attempt -lt 16;$attempt++){
  Step 'Dump' "$label-$attempt";$n=Nodes "$label-$attempt";if($n|Where-Object {$_.id -eq $id -and $_.visible -eq 'true' -and $_.bounds -eq $_.origBounds}){return}
  $list=$n|Where-Object {$_.type -in @('List','Scroll') -and $_.visible -eq 'true' -and $_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'}|Sort-Object -Property @{Expression={if($_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){[int]$Matches[4]-[int]$Matches[2]}else{0}}} -Descending|Select-Object -First 1
  if(!$list -or $list.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw 'Observed scroll container missing'}
  $x=[int](([int]$Matches[1]+[int]$Matches[3])/2);$top=[int]$Matches[2];$height=[int]$Matches[4]-$top;$high=[int]($top+$height*0.25);$low=[int]($top+$height*0.72)
  if($up){& $hdcPath -t $Device shell uitest uiInput swipe $x $high $x $low 600|Out-Null}else{& $hdcPath -t $Device shell uitest uiInput swipe $x $low $x $high 600|Out-Null}
 };throw "Unavailable: $id"
}
function Ensure-Downloaded([string]$label,[int]$id){Step 'Dump' "$label-before";if(Nodes "$label-before"|Where-Object {$_.id -eq "media-download-$id" -and $_.visible -eq 'true'}){Step 'Click' "$label-download" "media-download-$id"};Wait $label "media-open-$id"}
Start-App
Step 'Click' '03-settings' 'open-settings';Wait '04-settings' 'settings-account';Reveal '05-entry-visible' 'settings-saved-animations';Step 'Click' '06-open' 'settings-saved-animations';Wait '07-catalog' 'saved-animation-401'
Check 'The complete synthetic saved catalog distinguishes two original file formats' '07-catalog' {param($n) @($n|Where-Object {$_.id -eq 'saved-animation-401'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'saved-animation-402'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'saved-animations-count' -and $_.text -eq '显示 2 / 已读取 2 个动图'}).Count -eq 1}
Check 'Saved catalog is automatically protected without opening a player or file picker' '07-catalog' {param($n) @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'video-status' -or $_.id -eq 'media-viewer-save'}).Count -eq 0}
Capture 'saved-catalog-protected'
Input-Field '08-filter' 'saved-animations-filter' 'GIF'; & $hdcPath -t $Device shell uitest uiInput keyEvent 2054|Out-Null;Wait '09-filtered' 'saved-animations-count' '^显示 1'
Check 'Local format filtering retains the original complete count and excludes MP4' '09-filtered' {param($n) @($n|Where-Object {$_.id -eq 'saved-animation-401'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'saved-animation-402'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'saved-animations-count' -and $_.text -eq '显示 1 / 已读取 2 个动图'}).Count -eq 1}
Capture 'saved-filter-protected';Step 'Click' '10-refresh' 'saved-animations-refresh';Wait '11-refreshed' 'saved-animation-402'
Check 'Refreshing the complete saved source preserves the local filter' '11-refreshed' {param($n) @($n|Where-Object {$_.id -eq 'saved-animations-filter' -and $_.text -eq 'GIF'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'saved-animations-count' -and $_.text -eq '显示 1 / 已读取 2 个动图'}).Count -eq 1}
Step 'Click' '12-clear' 'saved-animations-filter-clear';Wait '13-full' 'saved-animation-401'
Check 'Explicit clear restores both formats and disables the empty clear action' '13-full' {param($n) @($n|Where-Object {$_.id -eq 'saved-animation-401'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'saved-animations-filter-clear' -and $_.enabled -eq 'false'}).Count -eq 1}
Step 'Click' '14-select' 'saved-animation-401';Wait '15-selected' 'saved-animation-selected-name'
Check 'Fresh selection names the original MP4 and withholds message export permission' '15-selected' {param($n) @($n|Where-Object {$_.id -eq 'saved-animation-selected-name' -and $_.text -eq 'animation-401.mp4'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'media-save-restricted-401'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'video-status'}).Count -eq 0}
Ensure-Downloaded '16-downloaded' 401
Check 'Explicit original MP4 download reaches a completed open action' '16-downloaded' {param($n) @($n|Where-Object {$_.id -eq 'media-open-401' -and $_.text -eq '播放动图' -and $_.enabled -eq 'true'}).Count -eq 1}
Capture 'saved-selected-protected';Step 'Click' '17-open' 'media-open-401';Wait '18-prepared' 'video-status' '^已暂停 · 0.0 / 8.0 秒$'
Check 'Saved MP4 prepares paused at zero and the protected viewer cannot export it' '18-prepared' {param($n) @($n|Where-Object {$_.id -eq 'media-viewer-save' -and $_.enabled -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 1}
Check 'Animation controls explicitly identify static mute and loop behavior' '18-prepared' {param($n) @($n|Where-Object {$_.id -eq 'moving-format' -and $_.text -eq '静音循环 · 手动播放'}).Count -eq 1}
Capture 'saved-paused-protected';Step 'Click' '19-play' 'video-toggle';Wait '20-playing' 'video-status' '^播放中'
$taskLoopClock=[Diagnostics.Stopwatch]::StartNew();Start-Sleep -Milliseconds 10000;Step 'Dump' '21-looped';$taskLoopClock.Stop()
@{elapsedAfterPlayingSeconds=$taskLoopClock.Elapsed.TotalSeconds;originalDurationSeconds=8;scope='Bounded actual native status sample after more than one full original duration; not a precision or audible-volume measurement'}|ConvertTo-Json|Set-Content -Encoding utf8 "$outputPath/loop-measurement.json"
Check 'Native animation still advances in playback after a complete eight second cycle' '21-looped' {param($n) @($n|Where-Object {$_.id -eq 'video-status' -and $_.text -match '^播放中 · [0-7]\.\d / 8.0 秒$'}).Count -eq 1}
Capture 'saved-looping-protected';Step 'Click' '22-pause' 'video-toggle';Wait '23-paused' 'video-status' '^已暂停'
Check 'Explicit pause stops the animation toggle' '23-paused' {param($n) @($n|Where-Object {$_.id -eq 'video-toggle' -and $_.accessibilityText -eq '播放'}).Count -eq 1 -or @($n|Where-Object {$_.id -eq 'video-status' -and $_.text -match '^已暂停'}).Count -eq 1}
Step 'Click' '24-card' 'media-viewer-back';Wait '25-card' 'media-open-401';Step 'Click' '26-reopen' 'media-open-401';Wait '27-reset' 'video-status' '^已暂停 · 0.0 / 8.0 秒$'
Check 'Returning and reopening rechecks the catalog and resets the player without autoplay' '27-reset' {param($n) @($n|Where-Object {$_.id -eq 'video-speed' -and $_.text -eq '1×'}).Count -eq 1}
Step 'Click' '28-card' 'media-viewer-back';Wait '29-card' 'saved-animations-back';Step 'Click' '30-catalog' 'saved-animations-back';Wait '31-catalog' 'saved-animation-402';Step 'Click' '32-gif' 'saved-animation-402';Wait '33-gif' 'saved-animation-selected-name';Ensure-Downloaded '34-gif-downloaded' 402
Check 'Raw GIF remains a distinct downloaded file rather than a video playback action' '34-gif-downloaded' {param($n) @($n|Where-Object {$_.id -eq 'media-open-402' -and $_.text -eq '文件选项'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq 'GIF 文件 · 暂不支持预览'}).Count -eq 1}
Step 'Click' '35-gif-options' 'media-open-402';Wait '36-gif-options' 'animation-gif-unsupported'
Check 'GIF options honestly declare unsupported preview without a video player' '36-gif-options' {param($n) @($n|Where-Object {$_.id -eq 'animation-gif-unsupported' -and $_.text -match '暂不支持 GIF 预览'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'video-toggle' -or $_.id -eq 'video-status'}).Count -eq 0}
Check 'Saved GIF also withholds external saving under automatic protection' '36-gif-options' {param($n) @($n|Where-Object {$_.id -eq 'media-viewer-save' -and $_.enabled -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 1}
Capture 'saved-gif-protected';Step 'Click' '37-card' 'media-viewer-back';Wait '38-card' 'saved-animations-back';Step 'Click' '39-catalog' 'saved-animations-back';Wait '40-catalog' 'saved-animation-401'
& $hdcPath -t $Device shell uitest uiInput keyEvent Home|Out-Null
& $hdcPath -t $Device shell aa start -b com.example.harmogram -a EntryAbility|Out-Null
Wait '41-resumed' 'saved-animations-refresh'
Check 'Background suspension clears the catalog and prior file descriptors' '41-resumed' {param($n) @($n|Where-Object {$_.id -eq 'saved-animation-401' -or $_.id -eq 'saved-animation-402' -or $_.id -eq 'video-status'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'saved-animations-count' -and $_.text -eq '显示 0 / 已读取 0 个动图'}).Count -eq 1}
Step 'Click' '42-refresh' 'saved-animations-refresh';Wait '43-reloaded' 'saved-animation-401'
Check 'Foreground explicit refresh obtains a new complete catalog' '43-reloaded' {param($n) @($n|Where-Object {$_.id -eq 'saved-animations-count' -and $_.text -eq '显示 2 / 已读取 2 个动图'}).Count -eq 1}
Step 'Click' '44-settings' 'saved-animations-back';Wait '45-settings' 'settings-account'
Check 'Leaving saved animations releases its automatic window protection' '45-settings' {param($n) @($n|Where-Object {$_.id -eq 'screen-privacy-automatic' -or $_.id -eq 'saved-animations-title'}).Count -eq 0}
Capture 'saved-settings-final';Step 'Click' '46-main' 'settings-back';Wait '47-main' 'open-global-search'
Check 'Saved media inspection preserves safe main navigation and stops the viewer' '47-main' {param($n) @($n|Where-Object {$_.id -eq 'video-status' -or $_.id -eq 'screen-privacy-automatic'}).Count -eq 0}
Capture 'saved-main-final'
Finish-Report 'Synthetic saved animation catalog: complete format list, local filter/clear/refresh, fresh selection/download/protected preview/no external export, actual native MP4 remains in playback after original duration, pause/per-view reset, raw GIF explicit unsupported-preview options, background clears source/reopen, exit privacy release. Mute/loop properties compiled; no audible-volume measurement or actual GIF playback. No real account/server/ARM/physical, microphone/clipboard capture, animation search/send or saved-list mutation.'
