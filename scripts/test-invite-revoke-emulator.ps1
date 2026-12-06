#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/invite-revoke-0.138.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.138.0')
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
function Open-Revoke([string]$label,[string]$key='1'){Step 'Click' "$label-detail" "folder-invites-detail-$key";Wait "$label-detail-ready" 'folder-invites-url';Click-Visible "$label-open" 'folder-invites-revoke-open';Wait $label 'invite-revoke-review'}
function Stage-Revoke([string]$label){Step 'Click' "$label-stage" 'invite-revoke-review';Wait $label 'invite-revoke-confirm'}
Start-App
Step 'Click' '03-other' 'chat-row-1';Input-Field '04-other-draft' '' 'Revoke_native_other' 'TextArea';Step 'Click' '05-main' 'chat-back';Step 'Click' '06-source' 'chat-row-4';Input-Field '07-source-draft' '' 'Revoke_native_source' 'TextArea';Step 'Click' '08-main' 'chat-back'
Step 'Click' '09-folders' 'open-chat-folders';Wait '10-catalog' 'folder-open-2';Step 'Click' '11-shared' 'folder-open-2';Wait '12-members' 'folder-chat-12';Step 'Click' '13-rules' 'folder-rules-toggle';Click-Visible '14-links' 'folder-invites-open';Wait '15-list' 'folder-invites-count';Capture 'revoke-initial-list'
Open-Revoke '16-ready'
Check 'The independent revocation page binds the named link with both original group associations' '16-ready' {param($n) @($n|Where-Object {$_.id -eq 'invite-revoke-name' -and $_.text -eq '兴趣小组 · 演示'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'invite-revoke-count' -and $_.text -eq '此链接原关联 2 个会话'}).Count -eq 1}
Check 'The protected page does not render the URL or a premature confirmation' '16-ready' {param($n) @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 1 -and @($n|Where-Object {$_.text -match 'https://t.me/addlist/' -or $_.id -eq 'invite-revoke-confirm'}).Count -eq 0}
Capture 'revoke-ready-protected';Stage-Revoke '17-review'
Check 'Review states the irreversible single-link scope and preserved folder/chats/other links' '17-review' {param($n) @($n|Where-Object {$_.id -eq 'invite-revoke-preserve' -and $_.text -eq '保留文件夹、已有聊天和其他邀请链接。撤销后不能恢复原链接。'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'invite-revoke-effect' -and $_.text -eq '仅撤销这一条邀请链接'}).Count -eq 1}
Check 'Explicit destructive confirmation is fully visible outside the scroll card' '17-review' {param($n) @($n|Where-Object {$_.id -eq 'invite-revoke-confirm' -and $_.visible -eq 'true' -and $_.bounds -eq $_.origBounds -and $_.text -eq '确认撤销此链接'}).Count -eq 1}
Capture 'revoke-review-protected';Step 'Click' '18-edit' 'invite-revoke-edit';Wait '19-edit' 'invite-revoke-review'
Check 'Returning from review removes confirmation and preserves the exact named target' '19-edit' {param($n) @($n|Where-Object {$_.id -eq 'invite-revoke-confirm'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'invite-revoke-name' -and $_.text -eq '兴趣小组 · 演示'}).Count -eq 1}
Stage-Revoke '20-cancel-review';Step 'Click' '21-cancel' 'invite-revoke-back';Wait '22-canceled-list' 'folder-invites-count'
Check 'Canceling a reviewed deletion leaves both original links intact' '22-canceled-list' {param($n) @($n|Where-Object {$_.id -eq 'folder-invites-name-1' -and $_.text -eq '兴趣小组 · 演示'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-invites-name-2' -and $_.text -eq '未命名链接'}).Count -eq 1}
Open-Revoke '23-reopened'
Check 'Reopening requires a new independent review' '23-reopened' {param($n) @($n|Where-Object {$_.id -eq 'invite-revoke-review'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'invite-revoke-confirm'}).Count -eq 0}
Stage-Revoke '24-final-review';Step 'Click' '25-confirm' 'invite-revoke-confirm';Wait '26-accepted' 'invite-revoke-accepted'
Check 'A link containing a basic group can be revoked with complete readback' '26-accepted' {param($n) @($n|Where-Object {$_.id -eq 'invite-revoke-accepted' -and $_.text -eq '链接已撤销，其他链接和文件夹已回读一致'}).Count -eq 1}
Capture 'revoke-accepted-protected';Step 'Click' '27-return' 'invite-revoke-back';Wait '28-one-left' 'folder-invites-count'
Check 'Only the unnamed unrelated link remains after deletion' '28-one-left' {param($n) @($n|Where-Object {$_.id -eq 'folder-invites-name-1' -and $_.text -eq '未命名链接'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-invites-name-2' -or $_.text -eq '兴趣小组 · 演示'}).Count -eq 0}
Check 'Returning to the list keeps token protection latched' '28-one-left' {param($n) @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 1}
Step 'Click' '29-refresh' 'folder-invites-refresh';Wait '30-refreshed' 'folder-invites-count'
Check 'Explicit refresh reads exactly one remaining link' '30-refreshed' {param($n) @($n|Where-Object {$_.id -eq 'folder-invites-count' -and $_.text -eq '显示 1 / 已读取 1 个链接'}).Count -eq 1}
Step 'Click' '31-remaining' 'folder-invites-detail-1';Wait '32-remaining-detail' 'folder-invites-url'
Check 'Remaining link retains its exact URL and original supergroup association' '32-remaining-detail' {param($n) @($n|Where-Object {$_.id -eq 'folder-invites-url' -and $_.text -eq 'https://t.me/addlist/HarmogramSyntheticB'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-invites-chat-12'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-invites-chat-count' -and $_.text -eq '此链接关联 1 个会话'}).Count -eq 1}
Click-Visible '33-last-open' 'folder-invites-revoke-open';Wait '34-last-ready' 'invite-revoke-review'
Check 'The second operation binds the remaining unnamed link rather than the deleted first row' '34-last-ready' {param($n) @($n|Where-Object {$_.id -eq 'invite-revoke-name' -and $_.text -eq '未命名链接'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'invite-revoke-count' -and $_.text -eq '此链接原关联 1 个会话'}).Count -eq 1}
Stage-Revoke '35-last-review';Step 'Click' '36-last-confirm' 'invite-revoke-confirm';Wait '37-last-accepted' 'invite-revoke-accepted'
Check 'The final link can be explicitly revoked and confirmed against an empty list' '37-last-accepted' {param($n) @($n|Where-Object {$_.id -eq 'invite-revoke-accepted'}).Count -eq 1}
Step 'Click' '38-list' 'invite-revoke-back';Wait '39-empty-list' 'folder-invites-empty'
Check 'Empty list shows zero links and no stale clickable detail row' '39-empty-list' {param($n) @($n|Where-Object {$_.id -eq 'folder-invites-count' -and $_.text -eq '显示 0 / 已读取 0 个链接'}).Count -eq 1 -and @($n|Where-Object {$_.id -match '^folder-invites-detail-'}).Count -eq 0}
Check 'Empty link list remains protected until leaving the link surface' '39-empty-list' {param($n) @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 1}
Capture 'revoke-empty-list-protected';Step 'Click' '40-members' 'folder-invites-back';Wait '41-members' 'folder-chat-12'
Check 'Actual folder members remain available after both links are deleted' '41-members' {param($n) @($n|Where-Object {$_.id -eq 'folder-chat-12'}).Count -eq 1}
Check 'Returning to actual members releases automatic token protection' '41-members' {param($n) @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 0}
Capture 'revoke-members-final';Step 'Click' '42-catalog' 'folders-back';Wait '43-catalog' 'folder-open-2'
Check 'Deleting links does not remove the shared folder from its catalog' '43-catalog' {param($n) @($n|Where-Object {$_.id -eq 'folder-open-2'}).Count -eq 1}
Step 'Click' '44-main' 'folders-back';Wait '45-main' 'open-global-search';Step 'Click' '46-source' 'chat-row-4';Wait '47-source' 'open-scheduled-messages'
Check 'The source chat draft is unchanged' '47-source' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Revoke_native_source'}).Count -eq 1}
Step 'Click' '48-main' 'chat-back';Click-Visible '49-other' 'chat-row-1' $true;Wait '50-other' 'open-scheduled-messages'
Check 'The other chat draft is unchanged' '50-other' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Revoke_native_other'}).Count -eq 1}
Step 'Click' '51-main' 'chat-back';Wait '52-final' 'open-global-search'
Check 'Final Main contains no revocation page or automatic token protection' '52-final' {param($n) @($n|Where-Object {$_.id -eq 'invite-revoke-title' -or $_.id -eq 'screen-privacy-automatic'}).Count -eq 0}
Capture 'revoke-main-final'
Finish-Report 'Synthetic single-link revocation: independent review/back/cancel, one named link with a basic-group association and then the final unnamed link deleted using explicit confirmations and full readback; unrelated URL/associations, folder/members/two drafts retained, empty state and privacy release. Exact races, malformed/unknown replies, identity changes and expiry core-only. No real account/server/physical/ARM/microphone/clipboard or create/edit/join/leave/share/copy operation.'

