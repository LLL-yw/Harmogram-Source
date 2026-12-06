#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/gif-animations-0.142.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.142.0')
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
function Ensure-Incoming-Downloaded([string]$label,[int]$id,[bool]$up=$false){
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
function Loop-Count([string]$label){$text=((Nodes $label)|Where-Object {$_.id -eq 'gif-repeat-count'}|Select-Object -First 1).text;if($text -notmatch '^已循环 (\d+) 次$'){throw 'Native repeat count missing'};return [int]$Matches[1]}
Start-App
Step 'Click' '03-other' 'chat-row-4';Input-Field '04-draft' '' 'Gif_native_draft' 'TextArea';Step 'Click' '05-main' 'chat-back';Step 'Click' '06-settings' 'open-settings';Wait '07-settings' 'settings-account';Reveal '08-entry' 'settings-saved-animations';Step 'Click' '09-saved' 'settings-saved-animations';Wait '10-catalog' 'saved-animation-402'
Check 'The saved catalog still contains both independent animation formats' '10-catalog' {param($n) @($n|Where-Object {$_.id -eq 'saved-animation-401'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'saved-animation-402'}).Count -eq 1}
Step 'Click' '11-gif' 'saved-animation-402';Wait '12-gif-card' 'saved-animation-selected-name';Ensure-Downloaded '13-downloaded' 402
Check 'Raw GIF has its own explicit playback action after original-file download' '13-downloaded' {param($n) @($n|Where-Object {$_.id -eq 'media-open-402' -and $_.text -eq '播放 GIF'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq 'GIF 动图'}).Count -eq 1}
Step 'Click' '14-open' 'media-open-402';Wait '15-prepared' 'gif-status' '^已暂停 · 1.0 秒$'
Check 'Actual native GIF decoding reaches a paused one second cycle without an MP4 video player' '15-prepared' {param($n) @($n|Where-Object {$_.id -eq 'gif-viewer-title' -and $_.text -eq 'GIF 动图'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'gif-animator'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'video-status' -or $_.id -eq 'animation-gif-unsupported' -or $_.id -eq 'gif-error'}).Count -eq 0}
Check 'The native GIF surface and explicit playback controls fit completely' '15-prepared' {param($n) @($n|Where-Object {$_.id -in @('gif-animator','gif-toggle','media-viewer-back','media-viewer-save') -and $_.visible -eq 'true' -and $_.bounds -eq $_.origBounds}).Count -eq 4}
Check 'Saved GIF keeps automatic protection and cannot export without an original message' '15-prepared' {param($n) @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'media-viewer-save' -and $_.enabled -eq 'false'}).Count -eq 1}
Start-Sleep -Milliseconds 1200;Step 'Dump' '16-no-autoplay'
Check 'No native GIF loop starts before the explicit play action' '16-no-autoplay' {param($n) @($n|Where-Object {$_.id -eq 'gif-repeat-count' -and $_.text -eq '已循环 0 次'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'gif-status' -and $_.text -match '^已暂停'}).Count -eq 1}
Capture 'gif-saved-paused-protected';Step 'Click' '17-play' 'gif-toggle';Wait '18-playing' 'gif-status' '^播放中';Wait '19-repeated' 'gif-repeat-count' '^已循环 [1-9]'
Check 'Native ImageAnimator starts and reports an actual completed GIF cycle' '19-repeated' {param($n) @($n|Where-Object {$_.id -eq 'gif-status' -and $_.text -match '^播放中'}).Count -eq 1 -and (Loop-Count '19-repeated') -ge 1}
Capture 'gif-saved-playing-protected';Step 'Click' '20-pause' 'gif-toggle';Wait '21-paused' 'gif-status' '^已暂停';$taskPausedCount=Loop-Count '21-paused';Start-Sleep -Milliseconds 1300;Step 'Dump' '22-paused-stable'
Check 'The native pause callback stops playback and further completed-cycle progress' '22-paused-stable' {param($n) @($n|Where-Object {$_.id -eq 'gif-status' -and $_.text -match '^已暂停'}).Count -eq 1 -and (Loop-Count '22-paused-stable') -eq $taskPausedCount}
Step 'Click' '23-reload' 'gif-reload';Wait '24-reloaded' 'gif-status' '^已暂停 · 1.0 秒$'
Check 'Explicit reload replaces decoded frames and resets native cycles without autoplay' '24-reloaded' {param($n) @($n|Where-Object {$_.id -eq 'gif-repeat-count' -and $_.text -eq '已循环 0 次'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'gif-error'}).Count -eq 0}
Step 'Click' '25-play-again' 'gif-toggle';Wait '26-play-again' 'gif-status' '^播放中'
& $hdcPath -t $Device shell uitest uiInput keyEvent Home|Out-Null
& $hdcPath -t $Device shell aa start -b com.example.harmogram -a EntryAbility|Out-Null
Wait '27-saved-cleared' 'saved-animations-refresh'
Check 'Background source suspension removes the saved GIF renderer and old catalog' '27-saved-cleared' {param($n) @($n|Where-Object {$_.id -eq 'gif-status' -or $_.id -eq 'gif-animator' -or $_.id -eq 'saved-animation-402'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'saved-animations-count' -and $_.text -eq '显示 0 / 已读取 0 个动图'}).Count -eq 1}
Capture 'gif-saved-cleared-protected';Step 'Click' '28-refresh' 'saved-animations-refresh';Wait '29-refreshed' 'saved-animation-402';Step 'Click' '30-reselect' 'saved-animation-402';Wait '31-reselected' 'saved-animation-selected-name';Ensure-Downloaded '32-reselected-file' 402;Step 'Click' '33-reopen' 'media-open-402';Wait '34-reopened' 'gif-status' '^已暂停 · 1.0 秒$'
Check 'Fresh foreground selection opens a new paused GIF renderer with no previous cycle state' '34-reopened' {param($n) @($n|Where-Object {$_.id -eq 'gif-repeat-count' -and $_.text -eq '已循环 0 次'}).Count -eq 1}
Step 'Click' '35-card' 'media-viewer-back';Wait '36-card' 'saved-animations-back';Step 'Click' '37-catalog' 'saved-animations-back';Wait '38-catalog' 'saved-animation-402';Step 'Click' '39-settings' 'saved-animations-back';Wait '40-settings' 'settings-back'
Check 'Leaving the saved GIF flow releases its independent privacy requirement' '40-settings' {param($n) @($n|Where-Object {$_.id -eq 'gif-status' -or $_.id -eq 'screen-privacy-automatic'}).Count -eq 0}
Capture 'gif-settings-final';Step 'Click' '41-main' 'settings-back';Wait '42-main' 'chat-row-2';Step 'Click' '43-source-chat' 'chat-row-2';Wait '44-chat' 'chat-title';Ensure-Incoming-Downloaded '45-incoming-downloaded' 402
Check 'The incoming message retains its explicit GIF play action and spoiler cover' '45-incoming-downloaded' {param($n) @($n|Where-Object {$_.id -eq 'media-open-402' -and $_.text -eq '播放 GIF'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq '含剧透，打开后查看'}).Count -ge 1}
Step 'Click' '46-incoming-open' 'media-open-402';Wait '47-incoming-ready' 'gif-status' '^已暂停 · 1.0 秒$'
Check 'An incoming GIF can offer original-message saving while parent chat privacy remains active' '47-incoming-ready' {param($n) @($n|Where-Object {$_.id -eq 'media-viewer-save' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 1}
Capture 'gif-incoming-paused-protected';Step 'Click' '48-incoming-play' 'gif-toggle';Wait '49-incoming-playing' 'gif-status' '^播放中';Wait '50-incoming-loop' 'gif-repeat-count' '^已循环 [1-9]'
Check 'Original-message GIF playback also receives native completed-cycle callbacks' '50-incoming-loop' {param($n) (Loop-Count '50-incoming-loop') -ge 1}
& $hdcPath -t $Device shell uitest uiInput keyEvent Home|Out-Null
& $hdcPath -t $Device shell aa start -b com.example.harmogram -a EntryAbility|Out-Null
Wait '51-incoming-background-paused' 'gif-status' '^已暂停';$taskBackgroundCount=Loop-Count '51-incoming-background-paused';Start-Sleep -Milliseconds 1300;Step 'Dump' '52-incoming-stable'
Check 'Backgrounding an incoming GIF receives native pause and leaves cycles stopped on return' '52-incoming-stable' {param($n) @($n|Where-Object {$_.id -eq 'gif-status' -and $_.text -match '^已暂停'}).Count -eq 1 -and (Loop-Count '52-incoming-stable') -eq $taskBackgroundCount}
Capture 'gif-incoming-background-protected';Step 'Click' '53-chat' 'media-viewer-back';Wait '54-chat' 'chat-title'
Check 'Returning from incoming GIF keeps the source conversation and removes its native canvas' '54-chat' {param($n) @($n|Where-Object {$_.id -eq 'chat-title' -and $_.text -eq '鸿蒙开发交流 · 演示'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'gif-animator'}).Count -eq 0}
Step 'Click' '55-main' 'chat-back';Wait '56-main' 'chat-row-4';Step 'Click' '57-other' 'chat-row-4';Wait '58-draft' 'open-scheduled-messages'
Check 'GIF decode/play/reload/background operations preserve the unrelated draft' '58-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Gif_native_draft'}).Count -eq 1}
Step 'Click' '59-main' 'chat-back';Wait '60-main' 'open-global-search'
Check 'Final main has no GIF canvas, player or leftover automatic protection' '60-main' {param($n) @($n|Where-Object {$_.id -eq 'gif-animator' -or $_.id -eq 'gif-status' -or $_.id -eq 'screen-privacy-automatic'}).Count -eq 0}
Capture 'gif-main-final'
Finish-Report 'Actual native GIF ImageSource decode of original two-frame 80x48 asset, bounded complete plan/PixelMaps, explicit paused start/play/native completed-cycle callback/native pause/reload and new renderer, saved-catalog no-export/protection/background clearing, incoming original-message save eligibility/parent privacy/native background pause, source/draft/main preservation. Protected black captures only prove protection; no visual claim through black screenshots. No decoder peak-memory measurement, codec stress/device/real account/network/GIF search/send/saved mutation/MIC/clipboard/external file copy.'
