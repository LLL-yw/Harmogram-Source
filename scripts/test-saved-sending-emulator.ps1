#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/saved-sending-0.149.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.149.0')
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
function Review-Ready([string]$label){
 for($i=0;$i -lt 12;$i++){Step 'Dump' "$label-$i";if(Nodes "$label-$i"|Where-Object {$_.id -eq 'saved-send-confirm' -and $_.enabled -eq 'true'}){Copy-Item "$outputPath/$label-$i.json" "$outputPath/$label.json";return}}
 throw 'Fresh sending confirmation not ready'
}
function Prepare-Send([string]$label,[int]$target,[string]$caption){
 Step 'Click' "$label-target" "saved-send-target-$target";Wait "$label-caption" 'saved-send-caption'
 if($label -eq '19-review-cancel'){
  Step 'Dump' '19-composer'
  Check 'Selected target and caption are fully visible without scrolling the target list' '19-composer' {param($n) @($n|Where-Object {$_.id -in @('saved-send-selected-target','saved-send-caption','saved-send-change-target') -and $_.visible -eq 'true' -and $_.bounds -eq $_.origBounds}).Count -eq 3 -and @($n|Where-Object {$_.id -like 'saved-send-target-*'}).Count -eq 0}
  Capture 'sending-composer-protected'
 }
 Input-Field "$label-text" 'saved-send-caption' $caption
 if($label -eq '19-review-cancel'){
  Step 'Click' '19-change' 'saved-send-change-target';Wait '19-changed' 'saved-send-target-4'
  Check 'Changing the target returns to the chooser without a stale review or editable caption' '19-changed' {param($n) @($n|Where-Object {$_.id -in @('saved-send-confirm','saved-send-caption')}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'saved-send-prepare' -and $_.enabled -eq 'false'}).Count -eq 1}
  Step 'Click' '19-reselect' 'saved-send-target-4';Wait '19-restored' 'saved-send-caption'
  Check 'Reselecting a target retains the exact previously typed caption' '19-restored' {param($n) @($n|Where-Object {$_.id -eq 'saved-send-caption' -and $_.text -eq 'Cancel_animation_caption'}).Count -eq 1}
 }
 Step 'Click' "$label-prepare" 'saved-send-prepare';Review-Ready $label
}
Start-App
Step 'Click' '03-other' 'chat-row-4';Input-Field '04-draft' '' 'Saved_animation_draft' 'TextArea';Step 'Click' '05-main' 'chat-back'
Step 'Click' '06-settings' 'open-settings';Wait '07-settings' 'settings-account';Reveal '08-entry' 'settings-saved-animations';Step 'Click' '09-catalog' 'settings-saved-animations';Wait '10-catalog' 'saved-animation-401'
Check 'Fresh saved catalog contains the original MP4 and GIF' '10-catalog' {param($n) @($n|Where-Object {$_.id -in @('saved-animation-401','saved-animation-402')}).Count -eq 2}
Step 'Click' '11-gif' 'saved-animation-402';Wait '12-gif' 'saved-animation-selected-name'
Check 'GIF original has no unsupported send entry' '12-gif' {param($n) @($n|Where-Object {$_.id -eq 'saved-animation-send'}).Count -eq 0}
Step 'Click' '13-catalog' 'saved-animations-back';Wait '14-catalog' 'saved-animation-401';Step 'Click' '15-mp4' 'saved-animation-401';Wait '16-mp4' 'saved-animation-send'
Check 'Original MP4 exposes a separate send action without requiring download first' '16-mp4' {param($n) @($n|Where-Object {$_.id -eq 'saved-animation-send' -and $_.enabled -eq 'true'}).Count -eq 1}
Step 'Click' '17-send' 'saved-animation-send';Wait '18-targets' 'saved-send-prepare'
Check 'Target selection cannot submit before an explicit target is selected' '18-targets' {param($n) @($n|Where-Object {$_.id -eq 'saved-send-prepare' -and $_.enabled -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'saved-send-confirm'}).Count -eq 0}
Check 'Private and ordinary group targets are offered and channel rows are excluded' '18-targets' {param($n) @($n|Where-Object {$_.id -in @('saved-send-target-2','saved-send-target-4')}).Count -eq 2 -and @($n|Where-Object {$_.id -eq 'saved-send-target-5'}).Count -eq 0}
Input-Field '18-no-match-input' 'saved-send-query' 'NoMatchingTarget148';Wait '18-no-match' 'saved-send-no-targets'
Check 'Unmatched target search explains the empty chooser and offers no target rows' '18-no-match' {param($n) @($n|Where-Object {$_.id -eq 'saved-send-no-targets' -and $_.text -eq '没有匹配的聊天，请修改名称'}).Count -eq 1 -and @($n|Where-Object {$_.id -like 'saved-send-target-*'}).Count -eq 0}
Capture 'sending-no-match-protected';Step 'Click' '18-query-focus' 'saved-send-query';& $hdcPath -t $Device shell uitest uiInput keyEvent 2072 2017|Out-Null;& $hdcPath -t $Device shell uitest uiInput keyEvent 2055|Out-Null;& $hdcPath -t $Device shell uitest uiInput keyEvent 2054|Out-Null;Wait '18-query-cleared' 'saved-send-target-4'
Check 'Clearing the target search restores the chooser with no selected target' '18-query-cleared' {param($n) @($n|Where-Object {$_.id -eq 'saved-send-query' -and $_.text -eq ''}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'saved-send-no-targets'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'saved-send-prepare' -and $_.enabled -eq 'false'}).Count -eq 1}
Prepare-Send '19-review-cancel' 4 'Cancel_animation_caption'
Check 'Independent review binds original name, file identity, target and typed caption' '19-review-cancel' {param($n) @($n|Where-Object {$_.id -eq 'saved-send-name' -and $_.text -eq 'animation-401.mp4'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'saved-send-file-id' -and $_.text -eq '文件编号 401'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'saved-send-review-target' -and $_.text -eq '目标：周末计划 · 演示'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'saved-send-review-caption' -and $_.text -eq 'Cancel_animation_caption'}).Count -eq 1}
Check 'Confirm and cancel are fully visible after reviewing the source' '19-review-cancel' {param($n) @($n|Where-Object {$_.id -in @('saved-send-confirm','saved-send-back') -and $_.enabled -eq 'true' -and $_.visible -eq 'true' -and $_.bounds -eq $_.origBounds}).Count -eq 2}
Capture 'sending-confirm-protected';Step 'Click' '20-cancel' 'saved-send-back';Wait '21-mp4' 'saved-animation-send'
Check 'Cancel returns to the original saved MP4 without success or a pending confirmation' '21-mp4' {param($n) @($n|Where-Object {$_.id -in @('saved-send-confirm','saved-send-notice')}).Count -eq 0}
Step 'Click' '22-send' 'saved-animation-send';Wait '23-targets' 'saved-send-target-4';Prepare-Send '24-review-private' 4 'Saved_animation_caption'
Step 'Click' '25-confirm' 'saved-send-confirm';Wait '26-private-submitted' 'saved-send-notice' '^已提交到「周末计划 · 演示」'
Check 'One confirmed private submission removes the confirm action and retains an explicit return' '26-private-submitted' {param($n) @($n|Where-Object {$_.id -eq 'saved-send-confirm'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'saved-send-back' -and $_.text -eq '返回动图'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'saved-send-error'}).Count -eq 0}
Capture 'sending-submitted-protected';Step 'Click' '27-return' 'saved-send-back';Wait '28-mp4' 'saved-animation-send';Step 'Click' '29-catalog' 'saved-animations-back';Wait '30-catalog' 'saved-animation-401'
Check 'Sending does not remove or reorder the saved catalog' '30-catalog' {param($n) @($n|Where-Object {$_.id -in @('saved-animation-401','saved-animation-402')}).Count -eq 2 -and @($n|Where-Object {$_.id -eq 'saved-animations-count' -and $_.text -eq '显示 2 / 已读取 2 个动图'}).Count -eq 1}
Step 'Click' '31-settings' 'saved-animations-back';Step 'Click' '32-main' 'settings-back';Wait '33-main' 'chat-row-4';Step 'Click' '34-private' 'chat-row-4';Wait '35-private' '' '^Saved_animation_caption$'
Check 'Private target contains the submitted animation caption but no canceled caption' '35-private' {param($n) @($n|Where-Object {$_.text -eq 'Saved_animation_caption'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq 'Cancel_animation_caption'}).Count -eq 0 -and @($n|Where-Object {$_.id -in @('media-open-401','media-download-401')}).Count -eq 1}
Check 'Explicit animation send preserves the existing target composer draft' '35-private' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Saved_animation_draft'}).Count -eq 1}
Capture 'sending-private-final';Step 'Click' '36-main' 'chat-back';Step 'Click' '37-settings' 'open-settings';Wait '38-settings' 'settings-account';Reveal '39-entry' 'settings-saved-animations';Step 'Click' '40-catalog' 'settings-saved-animations';Wait '41-catalog' 'saved-animation-401';Step 'Click' '42-mp4' 'saved-animation-401';Wait '43-mp4' 'saved-animation-send';Step 'Click' '44-send' 'saved-animation-send';Wait '45-targets' 'saved-send-target-2';Prepare-Send '46-review-group' 2 'Saved_group_animation'
Check 'The second review binds the ordinary group instead of the previous private target' '46-review-group' {param($n) @($n|Where-Object {$_.id -eq 'saved-send-review-target' -and $_.text -eq '目标：鸿蒙开发交流 · 演示'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'saved-send-review-caption' -and $_.text -eq 'Saved_group_animation'}).Count -eq 1}
Step 'Click' '47-confirm' 'saved-send-confirm';Wait '48-group-submitted' 'saved-send-notice' '^已提交到「鸿蒙开发交流 · 演示」';Step 'Click' '49-return' 'saved-send-back';Step 'Click' '50-catalog' 'saved-animations-back';Wait '51-catalog' 'saved-animation-402';Capture 'sending-catalog-protected'
Step 'Click' '52-settings' 'saved-animations-back';Step 'Click' '53-main' 'settings-back';Step 'Click' '54-group' 'chat-row-2';Wait '55-group' 'open-shared-media';Step 'Click' '56-library' 'open-shared-media';Wait '57-library' 'library-kind';Step 'Click' '58-kind' 'library-kind';Step 'Click' '59-animation' '' '动图';Wait '60-animation' 'library-count' '^已加载 2 / 3$';Reveal '61-more' 'library-more';Step 'Click' '62-more' 'library-more';Wait '63-three' 'library-count' '^已加载 3 / 3$'
Check 'Group animation category contains the new message plus both untouched originals' '63-three' {param($n) @($n|Where-Object {$_.id -like 'library-item-*'}).Count -eq 3 -and @($n|Where-Object {$_.text -eq 'Saved_group_animation'}).Count -eq 1}
Capture 'sending-group-library-protected';Step 'Click' '64-chat' 'library-back';Step 'Click' '65-main' 'chat-back';Wait '66-main' 'open-global-search'
Check 'Final main releases the sending, player and catalog privacy scope' '66-main' {param($n) @($n|Where-Object {$_.id -in @('saved-send-title','saved-send-confirm','screen-privacy-automatic')}).Count -eq 0}
Capture 'sending-main-final'
Finish-Report 'Synthetic compact saved MP4 target chooser and caption composer, no-match/clear search, explicit target change preserving caption, plus one private and one ordinary group: explicit target/review/cancel/confirm, exact captions, original catalog and messages preserved, draft isolation and group animation classification. No real account/server, native fault injection or paid/secret/forum/channel send.'
