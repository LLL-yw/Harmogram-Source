#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/invite-create-0.139.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.139.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Reveal([string]$label,[string]$id,[bool]$up=$false){
 for($attempt=0;$attempt -lt 14;$attempt++){
  Step 'Dump' "$label-$attempt";$n=Nodes "$label-$attempt";if($n|Where-Object {$_.id -eq $id -and $_.visible -eq 'true' -and $_.bounds -eq $_.origBounds}){return}
  $list=$n|Where-Object {$_.type -in @('List','Scroll') -and $_.visible -eq 'true' -and $_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'}|Sort-Object -Property @{Expression={if($_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){[int]$Matches[4]-[int]$Matches[2]}else{0}}} -Descending|Select-Object -First 1
  if(!$list -or $list.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw 'Observed scroll container missing'}
  $x=[int](([int]$Matches[1]+[int]$Matches[3])/2);$top=[int]$Matches[2];$height=[int]$Matches[4]-$top;$high=[int]($top+$height*0.25);$low=[int]($top+$height*0.72)
  if($up){& $hdcPath -t $Device shell uitest uiInput swipe $x $high $x $low 600|Out-Null}else{& $hdcPath -t $Device shell uitest uiInput swipe $x $low $x $high 600|Out-Null}
 };throw "Unavailable: $id"
}
function Click-Visible([string]$label,[string]$id,[bool]$up=$false){Reveal "$label-visible" $id $up;Step 'Click' $label $id}
function Open-Create([string]$label){Step 'Click' "$label-open" 'folder-invites-create-open';Wait $label 'invite-create-input'}
function Choose-Review([string]$label){Click-Visible "$label-pick" 'invite-create-chat-12';Step 'Click' "$label-review" 'invite-create-review';Wait $label 'invite-create-confirm'}
Start-App
Step 'Click' '03-other' 'chat-row-1';Input-Field '04-other-draft' '' 'Create_native_other' 'TextArea';Step 'Click' '05-main' 'chat-back';Step 'Click' '06-source' 'chat-row-4';Input-Field '07-source-draft' '' 'Create_native_source' 'TextArea';Step 'Click' '08-main' 'chat-back'
Step 'Click' '09-folders' 'open-chat-folders';Wait '10-catalog' 'folder-open-2';Step 'Click' '11-shared' 'folder-open-2';Wait '12-members' 'folder-chat-12';Step 'Click' '13-rules' 'folder-rules-toggle';Click-Visible '14-links' 'folder-invites-open';Wait '15-list' 'folder-invites-count';Capture 'create-list-initial'
Open-Create '16-chooser'
Check 'Creation starts from the current shared folder and fresh server link count' '16-chooser' {param($n) @($n|Where-Object {$_.id -eq 'invite-create-folder' -and $_.text -eq '兴趣 · 演示'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'invite-create-capacity' -and $_.text -eq '已有 2 / 上限 3 个链接'}).Count -eq 1}
Check 'The chooser is protected and renders no invite token' '16-chooser' {param($n) @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 1 -and @($n|Where-Object {$_.text -match 'https://t.me/addlist/'}).Count -eq 0}
Reveal '17-basic-visible' 'invite-create-chat-14';Step 'Dump' '17-basic'
Check 'Known basic groups are explicitly disabled to prevent automatic upgrade' '17-basic' {param($n) @($n|Where-Object {$_.id -eq 'invite-create-chat-14' -and $_.enabled -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'invite-create-reason-14' -and $_.text -eq '普通群需升级，本次不创建'}).Count -eq 1}
Check 'No selected chat leaves review disabled and confirmation absent' '17-basic' {param($n) @($n|Where-Object {$_.id -eq 'invite-create-review' -and $_.enabled -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'invite-create-confirm'}).Count -eq 0}
Capture 'create-chooser-protected';Reveal '18-input-visible' 'invite-create-input' $true;Input-Field '18-name' 'invite-create-input' 'Created_native';& $hdcPath -t $Device shell uitest uiInput keyEvent 2054|Out-Null;Choose-Review '19-review'
Check 'A chosen supergroup immediately shows its selected marker' '19-review-pick' {param($n) @($n|Where-Object {$_.id -eq 'invite-create-selected-12' -and $_.text -eq '✓'}).Count -eq 1}
Check 'Independent review binds the new name and exactly the selected supergroup' '19-review' {param($n) @($n|Where-Object {$_.id -eq 'invite-create-reviewed-name' -and $_.text -eq '链接名称：Created_native'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'invite-create-reviewed-12'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'invite-create-reviewed-14'}).Count -eq 0}
Check 'The final create action is fully visible outside the scrolling card' '19-review' {param($n) @($n|Where-Object {$_.id -eq 'invite-create-confirm' -and $_.visible -eq 'true' -and $_.bounds -eq $_.origBounds}).Count -eq 1}
Capture 'create-review-protected';Step 'Click' '20-edit' 'invite-create-edit';Wait '21-edit' 'invite-create-input'
Check 'Returning to edit keeps the name and selection without creating a link' '21-edit' {param($n) @($n|Where-Object {$_.id -eq 'invite-create-input' -and $_.text -eq 'Created_native'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'invite-create-count' -and $_.text -eq '已选 1 个会话'}).Count -eq 1}
Step 'Click' '22-stage-again' 'invite-create-review';Wait '23-cancel-review' 'invite-create-confirm';Step 'Click' '24-cancel' 'invite-create-back';Wait '25-cancel-list' 'folder-invites-count'
Check 'Canceling the reviewed creation leaves both original links and their names intact' '25-cancel-list' {param($n) @($n|Where-Object {$_.id -eq 'folder-invites-count' -and $_.text -eq '显示 2 / 已读取 2 个链接'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-invites-name-1' -and $_.text -eq '兴趣小组 · 演示'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-invites-name-2' -and $_.text -eq '未命名链接'}).Count -eq 1}
Open-Create '26-reopen'
Check 'Reopening discards the canceled draft and selection' '26-reopen' {param($n) @($n|Where-Object {$_.id -eq 'invite-create-input' -and $_.text -eq ''}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'invite-create-count' -and $_.text -eq '已选 0 个会话'}).Count -eq 1}
Input-Field '27-name-final' 'invite-create-input' 'Created_native';& $hdcPath -t $Device shell uitest uiInput keyEvent 2054|Out-Null;Choose-Review '28-final-review';Step 'Click' '29-confirm' 'invite-create-confirm';Wait '30-accepted' 'invite-create-accepted'
Check 'One explicit create reaches success only after typed receipt and complete list readback' '30-accepted' {param($n) @($n|Where-Object {$_.id -eq 'invite-create-accepted' -and $_.text -eq '新链接已创建，完整列表与原会话已回读一致'}).Count -eq 1}
Check 'Success does not expose a new token directly on the creation page' '30-accepted' {param($n) @($n|Where-Object {$_.text -match 'https://t.me/addlist/'}).Count -eq 0}
Capture 'create-accepted-protected';Step 'Click' '31-return' 'invite-create-back';Wait '32-three-list' 'folder-invites-count'
Check 'The new third link appears alongside both unchanged original links' '32-three-list' {param($n) @($n|Where-Object {$_.id -eq 'folder-invites-name-3' -and $_.text -eq 'Created_native'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-invites-name-1' -and $_.text -eq '兴趣小组 · 演示'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-invites-name-2' -and $_.text -eq '未命名链接'}).Count -eq 1}
Open-Create '33-limit'
Check 'A fresh reopen observes the server limit and blocks another create review' '33-limit' {param($n) @($n|Where-Object {$_.id -eq 'invite-create-capacity' -and $_.text -eq '已有 3 / 上限 3 个链接'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'invite-create-limit'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'invite-create-review' -and $_.enabled -eq 'false'}).Count -eq 1}
Capture 'create-at-limit-protected';Step 'Click' '34-back-list' 'invite-create-back';Wait '35-list' 'folder-invites-count';Click-Visible '36-new-detail' 'folder-invites-detail-3';Wait '37-new-detail' 'folder-invites-url'
Check 'Explicit fresh detail reveals only the newly created exact link and selected supergroup' '37-new-detail' {param($n) @($n|Where-Object {$_.id -eq 'folder-invites-url' -and $_.text -eq 'https://t.me/addlist/HarmogramSyntheticCreated1'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-invites-chat-12'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-invites-chat-14'}).Count -eq 0}
Step 'Click' '38-rename' 'folder-invites-rename-open';Wait '39-editor' 'invite-rename-input';Step 'Click' '40-clear-name' 'invite-rename-clear';Input-Field '41-name' 'invite-rename-input' 'Created_renamed';& $hdcPath -t $Device shell uitest uiInput keyEvent 2054|Out-Null;Step 'Click' '42-review-name' 'invite-rename-review';Wait '43-review-name' 'invite-rename-confirm';Step 'Click' '44-name-confirm' 'invite-rename-confirm';Wait '45-name-accepted' 'invite-rename-accepted'
Check 'A newly created link works with the independent name editing actor' '45-name-accepted' {param($n) @($n|Where-Object {$_.id -eq 'invite-rename-accepted'}).Count -eq 1}
Step 'Click' '46-name-list' 'invite-rename-back';Wait '47-renamed-list' 'folder-invites-count'
Check 'The new label is read back in the full link list' '47-renamed-list' {param($n) @($n|Where-Object {$_.id -eq 'folder-invites-name-3' -and $_.text -eq 'Created_renamed'}).Count -eq 1}
Click-Visible '48-renamed-detail' 'folder-invites-detail-3';Wait '49-renamed-detail' 'folder-invites-url';Click-Visible '50-revoke-open' 'folder-invites-revoke-open';Wait '51-revoke-ready' 'invite-revoke-review';Step 'Click' '52-revoke-review' 'invite-revoke-review';Wait '53-revoke-review' 'invite-revoke-confirm';Step 'Click' '54-revoke-confirm' 'invite-revoke-confirm';Wait '55-revoked' 'invite-revoke-accepted'
Check 'The created and renamed link can be revoked by a separate explicit operation' '55-revoked' {param($n) @($n|Where-Object {$_.id -eq 'invite-revoke-accepted'}).Count -eq 1}
Step 'Click' '56-revoke-list' 'invite-revoke-back';Wait '57-original-list' 'folder-invites-count'
Check 'Revoking only the created link restores the original two-link list' '57-original-list' {param($n) @($n|Where-Object {$_.id -eq 'folder-invites-count' -and $_.text -eq '显示 2 / 已读取 2 个链接'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-invites-name-3'}).Count -eq 0}
Open-Create '58-released-quota';Choose-Review '59-empty-name-review'
Check 'Released capacity can be reused with an explicitly unnamed new link' '59-empty-name-review' {param($n) @($n|Where-Object {$_.id -eq 'invite-create-reviewed-name' -and $_.text -eq '链接名称：未命名链接'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'invite-create-capacity' -and $_.text -eq '已有 2 / 上限 3 个链接'}).Count -eq 1}
Step 'Click' '60-create-unnamed' 'invite-create-confirm';Wait '61-unnamed-accepted' 'invite-create-accepted'
Check 'An empty label can create a separately confirmed new link' '61-unnamed-accepted' {param($n) @($n|Where-Object {$_.id -eq 'invite-create-accepted'}).Count -eq 1}
Step 'Click' '62-final-list' 'invite-create-back';Wait '63-final-list' 'folder-invites-count';Click-Visible '64-final-detail' 'folder-invites-detail-3';Wait '65-final-detail' 'folder-invites-url'
Check 'A later creation receives a distinct token instead of restoring the revoked one' '65-final-detail' {param($n) @($n|Where-Object {$_.id -eq 'folder-invites-url' -and $_.text -eq 'https://t.me/addlist/HarmogramSyntheticCreated2'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-invites-selected-name' -and $_.text -eq '未命名链接'}).Count -eq 1}
Capture 'create-new-link-protected';Step 'Click' '66-final-list' 'folder-invites-back';Wait '67-final-list' 'folder-invites-count';Step 'Click' '68-members' 'folder-invites-back';Wait '69-members' 'folder-chat-12'
Check 'Actual members remain available and token protection releases on returning to members' '69-members' {param($n) @($n|Where-Object {$_.id -eq 'folder-chat-12'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 0}
Capture 'create-members-final';Step 'Click' '70-catalog' 'folders-back';Wait '71-catalog' 'folder-open-2';Step 'Click' '72-main' 'folders-back';Wait '73-main' 'open-global-search';Step 'Click' '74-source' 'chat-row-4';Wait '75-source' 'open-scheduled-messages'
Check 'The source chat draft is unchanged' '75-source' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Create_native_source'}).Count -eq 1}
Step 'Click' '76-main' 'chat-back';Click-Visible '77-other' 'chat-row-1' $true;Wait '78-other' 'open-scheduled-messages'
Check 'The other chat draft is unchanged' '78-other' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Create_native_other'}).Count -eq 1}
Step 'Click' '79-main' 'chat-back';Wait '80-main' 'open-global-search'
Check 'Final Main has no leaked create page or token protection' '80-main' {param($n) @($n|Where-Object {$_.id -eq 'invite-create-title' -or $_.id -eq 'screen-privacy-automatic'}).Count -eq 0}
Capture 'create-main-final'
Finish-Report 'Synthetic existing fixed-only shared-folder invite creation: suitable supergroup chooser/basic-group upgrade prevention, fresh typed limits, separate review/edit/cancel/confirmation/full readback, named and unnamed new links, exhausted/released quota, new-token identity, independent rename/revoke compatibility, original links/folder/members/two drafts and privacy release. Exact unknown replies, races, expiry and permission changes core-only. Unknown creation replay blocked for this folder within connection; persistent cold-start recovery not tested. No real account/server/physical/ARM/microphone/clipboard, nonshared conversion or join/copy/share operation.'
