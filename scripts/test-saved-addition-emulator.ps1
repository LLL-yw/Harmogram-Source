#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/saved-addition-0.146.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.146.0')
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


function Kind([string]$label,[string]$value){Step 'Click' "$label-options" 'library-kind';Step 'Click' $label '' $value;Wait "$label-ready" 'library-kind' "^$value$"}
Start-App
Step 'Click' '03-other' 'chat-row-4';Input-Field '04-draft' '' 'Animation_addition_draft' 'TextArea';Step 'Click' '05-main' 'chat-back'
Step 'Click' '06-settings' 'open-settings';Wait '07-settings' 'settings-account';Reveal '08-entry' 'settings-saved-animations';Step 'Click' '09-catalog' 'settings-saved-animations';Wait '10-catalog' 'saved-animation-401'
Check 'Fresh synthetic account has both saved animation references' '10-catalog' {param($n) @($n|Where-Object {$_.id -in @('saved-animation-401','saved-animation-402')}).Count -eq 2}
Step 'Click' '11-select' 'saved-animation-401';Wait '12-selected' 'saved-animation-remove';Step 'Click' '13-remove' 'saved-animation-remove';Wait '14-confirm' 'saved-removal-confirm';Step 'Click' '15-remove' 'saved-removal-confirm';Wait '16-one' 'saved-animations-count' '^显示 1 / 已读取 1'
Check 'Preparation removes only the MP4 saved reference and keeps original GIF' '16-one' {param($n) @($n|Where-Object {$_.id -eq 'saved-animation-402'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'saved-animation-401'}).Count -eq 0}
Step 'Click' '17-settings' 'saved-animations-back';Step 'Click' '18-main' 'settings-back';Wait '19-main' 'chat-row-2';Step 'Click' '20-chat' 'chat-row-2';Wait '21-chat' 'open-shared-media';Step 'Click' '22-library' 'open-shared-media';Wait '23-library' 'library-kind';Kind '24-animation' '动图';Wait '25-originals' 'library-count' '^已加载 2 / 2$'
Check 'Saved reference removal preserves both original animation messages' '25-originals' {param($n) @($n|Where-Object {$_.id -like 'library-item-*'}).Count -eq 2}
Ensure-Downloaded '26-mp4' 401;Step 'Click' '27-mp4' 'media-open-401';Wait '28-mp4' 'video-status' '^已暂停'
Check 'Original MP4 preview offers explicit saved-animation addition' '28-mp4' {param($n) @($n|Where-Object {$_.id -eq 'media-animation-add' -and $_.enabled -eq 'true' -and $_.visible -eq 'true' -and $_.bounds -eq $_.origBounds}).Count -eq 1}
Step 'Click' '29-prepare' 'media-animation-add';Wait '30-confirm' 'saved-addition-confirm'
# Wait for full source/catalog reading to enable the distinct confirmation button.
for($i=0;$i -lt 12;$i++){Step 'Dump' "31-ready-$i";if(Nodes "31-ready-$i"|Where-Object {$_.id -eq 'saved-addition-confirm' -and $_.enabled -eq 'true'}){Copy-Item "$outputPath/31-ready-$i.json" "$outputPath/31-ready.json";break}}
Check 'Addition independently confirms the original MP4 filename and file identity' '31-ready' {param($n) @($n|Where-Object {$_.id -eq 'saved-addition-name' -and $_.text -eq 'animation-401.mp4'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'saved-addition-file-id' -and $_.text -eq '文件编号 401'}).Count -eq 1}
Check 'Both addition actions remain fully visible after source checking' '31-ready' {param($n) @($n|Where-Object {$_.id -in @('saved-addition-confirm','saved-addition-cancel') -and $_.enabled -eq 'true' -and $_.visible -eq 'true' -and $_.bounds -eq $_.origBounds}).Count -eq 2}
Capture 'addition-confirm-protected';Step 'Click' '32-cancel' 'saved-addition-cancel';Wait '33-paused' 'video-status' '^已暂停'
Check 'Cancel returns to the original paused player without automatic playback' '33-paused' {param($n) @($n|Where-Object {$_.id -eq 'saved-addition-title'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'video-status' -and $_.text -match '^已暂停'}).Count -eq 1}
Step 'Click' '34-prepare' 'media-animation-add';Wait '35-confirm' 'saved-addition-confirm'
for($i=0;$i -lt 12;$i++){Step 'Dump' "36-ready-$i";if(Nodes "36-ready-$i"|Where-Object {$_.id -eq 'saved-addition-confirm' -and $_.enabled -eq 'true'}){break}}
Step 'Click' '37-confirm' 'saved-addition-confirm';Wait '38-added' 'saved-addition-notice' '^已添加到保存的动图$'
Check 'Confirmed addition shows independent success and disables resubmission' '38-added' {param($n) @($n|Where-Object {$_.id -eq 'saved-addition-confirm' -and $_.enabled -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'saved-addition-error'}).Count -eq 0}
Capture 'addition-success-protected';Step 'Click' '39-return' 'saved-addition-cancel';Wait '40-player' 'video-status' '^已暂停';Step 'Click' '41-again' 'media-animation-add';Wait '42-existing' 'saved-addition-error'
Check 'Already saved animation cannot be submitted or reordered again' '42-existing' {param($n) @($n|Where-Object {$_.id -eq 'saved-addition-confirm' -and $_.enabled -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'saved-addition-notice'}).Count -eq 0}
Step 'Click' '43-return' 'saved-addition-cancel';Step 'Click' '44-library' 'media-viewer-back';Wait '45-library' 'library-count' '^已加载 2 / 2$';Ensure-Downloaded '46-gif' 402 $true;Step 'Click' '47-gif' 'media-open-402';Wait '48-gif' 'gif-status' '^已暂停'
Check 'GIF original remains viewable without unsupported add-to-saved action' '48-gif' {param($n) @($n|Where-Object {$_.id -eq 'media-animation-add' -or $_.id -eq 'saved-addition-title'}).Count -eq 0}
Step 'Click' '49-library' 'media-viewer-back';Wait '50-library' 'library-kind';Kind '51-video' '视频';Wait '52-video' 'library-count' '^已加载 1 / 1$';Ensure-Downloaded '53-video' 102;Step 'Click' '54-video' 'media-open-102';Wait '55-video' 'video-status' '^已暂停'
Check 'Ordinary video is not exposed as a saved animation' '55-video' {param($n) @($n|Where-Object {$_.id -eq 'media-animation-add'}).Count -eq 0}
Step 'Click' '56-library' 'media-viewer-back';Step 'Click' '57-chat' 'library-back';Step 'Click' '58-main' 'chat-back';Wait '59-main' 'open-settings';Step 'Click' '60-settings' 'open-settings';Wait '61-settings' 'settings-account';Reveal '62-entry' 'settings-saved-animations';Step 'Click' '63-catalog' 'settings-saved-animations';Wait '64-two' 'saved-animations-count' '^显示 2 / 已读取 2'
Check 'Full reread contains the newly added original and the unrelated GIF' '64-two' {param($n) @($n|Where-Object {$_.id -in @('saved-animation-401','saved-animation-402')}).Count -eq 2}
Check 'New saved animation is first in the authoritative catalog' '64-two' {param($n) $rows=@($n|Where-Object {$_.id -in @('saved-animation-401','saved-animation-402')});$rows.Count -eq 2 -and $rows[0].id -eq 'saved-animation-401'}
Capture 'addition-catalog-protected';Step 'Click' '65-settings' 'saved-animations-back';Step 'Click' '66-main' 'settings-back';Step 'Click' '67-other' 'chat-row-4';Wait '68-draft' 'open-scheduled-messages'
Check 'Adding a saved reference preserves the unrelated composer draft' '68-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Animation_addition_draft'}).Count -eq 1}
Step 'Click' '69-main' 'chat-back';Wait '70-main' 'open-global-search'
Check 'Final main releases confirmation, player and catalog protection scopes' '70-main' {param($n) @($n|Where-Object {$_.id -in @('saved-addition-title','video-status','gif-status','screen-privacy-automatic')}).Count -eq 0}
Capture 'addition-main-final'
Finish-Report 'Synthetic original-message MP4 saved-animation addition: remove a reference first, explicit confirmation/cancel, full source and catalog reread, one successful add, already-saved refusal, GIF/video exclusion and draft preservation. No real account/server or native fault injection.'
