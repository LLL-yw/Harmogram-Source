#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/invite-rename-0.137.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.137.0')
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

function Open-Second([string]$label){Step 'Click' "$label-detail" 'folder-invites-detail-2';Wait "$label-detail-ready" 'folder-invites-url';Step 'Click' "$label-edit" 'folder-invites-rename-open';Wait $label 'invite-rename-input'}
function Stage-Name([string]$label){Step 'Click' "$label-stage" 'invite-rename-review';Wait $label 'invite-rename-confirm'}
Start-App
Step 'Click' '03-other' 'chat-row-1';Input-Field '04-other-draft' '' 'Rename_native_other' 'TextArea';Step 'Click' '05-main' 'chat-back';Step 'Click' '06-source' 'chat-row-4';Input-Field '07-source-draft' '' 'Rename_native_source' 'TextArea';Step 'Click' '08-main' 'chat-back'
Step 'Click' '09-folders' 'open-chat-folders';Wait '10-catalog' 'folder-open-2';Step 'Click' '11-shared' 'folder-open-2';Wait '12-members' 'folder-chat-12';Step 'Click' '13-rules' 'folder-rules-toggle';Click-Visible '14-links' 'folder-invites-open';Wait '15-list' 'folder-invites-count';Capture 'rename-initial-list'
Step 'Click' '16-basic-link' 'folder-invites-detail-1';Wait '17-basic-detail' 'folder-invites-url';Step 'Click' '18-basic-edit' 'folder-invites-rename-open';Wait '19-basic-blocked' 'invite-rename-error'
Check 'A linked basic group is refused before an endpoint could upgrade it' '19-basic-blocked' {param($n) @($n|Where-Object {$_.id -eq 'invite-rename-error'}).Count -eq 1 -and @($n|Where-Object {$_.id -in @('invite-rename-input','invite-rename-confirm')}).Count -eq 0}
Step 'Click' '20-back-links' 'invite-rename-back';Wait '21-links' 'folder-invites-count';Open-Second '22-empty-editor'
Check 'The independent editor binds the unnamed link and its exact one original association' '22-empty-editor' {param($n) @($n|Where-Object {$_.id -eq 'invite-rename-original' -and $_.text -eq '原名称：未命名链接'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'invite-rename-preserve' -and $_.text -eq '保留 1 个原关联会话及原链接'}).Count -eq 1}
Check 'Name editing remains screen protected and does not render the URL' '22-empty-editor' {param($n) @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 1 -and @($n|Where-Object {$_.text -match 'https://t.me/addlist/'}).Count -eq 0}
Capture 'rename-editor-protected';Input-Field '23-name' 'invite-rename-input' 'Renamed_native';& $hdcPath -t $Device shell uitest uiInput keyEvent 2054|Out-Null;Step 'Dump' '24-input-ready'
Check 'A different bounded name enables the separate review action' '24-input-ready' {param($n) @($n|Where-Object {$_.id -eq 'invite-rename-review' -and $_.enabled -eq 'true'}).Count -eq 1}
Stage-Name '25-review'
Check 'Review distinguishes the original unnamed link from the proposed name' '25-review' {param($n) @($n|Where-Object {$_.id -eq 'invite-rename-reviewed' -and $_.text -eq '新名称：Renamed_native'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'invite-rename-original' -and $_.text -eq '原名称：未命名链接'}).Count -eq 1}
Check 'The explicit confirmation is fully visible outside the scrolling card' '25-review' {param($n) @($n|Where-Object {$_.id -eq 'invite-rename-confirm' -and $_.visible -eq 'true' -and $_.bounds -eq $_.origBounds}).Count -eq 1}
Capture 'rename-review-protected';Step 'Click' '26-edit-again' 'invite-rename-edit';Wait '27-edit-again' 'invite-rename-input'
Check 'Returning from review preserves the local typed name without saving it' '27-edit-again' {param($n) @($n|Where-Object {$_.id -eq 'invite-rename-input' -and $_.text -eq 'Renamed_native'}).Count -eq 1}
Step 'Click' '28-cancel' 'invite-rename-back';Wait '29-canceled-list' 'folder-invites-count'
Check 'Canceling staging leaves the original link unnamed' '29-canceled-list' {param($n) @($n|Where-Object {$_.id -eq 'folder-invites-name-2' -and $_.text -eq '未命名链接'}).Count -eq 1}
Open-Second '30-reopened'
Check 'Reopening starts from the fresh original instead of the canceled draft' '30-reopened' {param($n) @($n|Where-Object {$_.id -eq 'invite-rename-input' -and $_.text -eq ''}).Count -eq 1}
Input-Field '31-new-name' 'invite-rename-input' 'Renamed_native';& $hdcPath -t $Device shell uitest uiInput keyEvent 2054|Out-Null;Stage-Name '32-final-review';Step 'Click' '33-confirm' 'invite-rename-confirm';Wait '34-accepted' 'invite-rename-accepted'
Check 'Explicit confirmation reaches success only after complete link readback' '34-accepted' {param($n) @($n|Where-Object {$_.id -eq 'invite-rename-accepted' -and $_.text -eq '名称已更新，完整链接与原名单已回读一致'}).Count -eq 1}
Capture 'rename-accepted-protected';Step 'Click' '35-return' 'invite-rename-back';Wait '36-readback' 'folder-invites-count'
Check 'List readback shows the new name while the unrelated link remains unchanged' '36-readback' {param($n) @($n|Where-Object {$_.id -eq 'folder-invites-name-2' -and $_.text -eq 'Renamed_native'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-invites-name-1' -and $_.text -eq '兴趣小组 · 演示'}).Count -eq 1}
Step 'Click' '37-refresh' 'folder-invites-refresh';Wait '38-refreshed' 'folder-invites-count'
Check 'Explicit refresh rereads the same accepted name' '38-refreshed' {param($n) @($n|Where-Object {$_.id -eq 'folder-invites-name-2' -and $_.text -eq 'Renamed_native'}).Count -eq 1}
Step 'Click' '39-detail' 'folder-invites-detail-2';Wait '40-same-link' 'folder-invites-url'
Check 'The exact URL and one original supergroup association are unchanged' '40-same-link' {param($n) @($n|Where-Object {$_.id -eq 'folder-invites-url' -and $_.text -eq 'https://t.me/addlist/HarmogramSyntheticB'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-invites-chat-12'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-invites-chat-count' -and $_.text -eq '此链接关联 1 个会话'}).Count -eq 1}
Step 'Click' '41-edit-clear' 'folder-invites-rename-open';Wait '42-editor' 'invite-rename-input';Step 'Click' '43-clear' 'invite-rename-clear';Stage-Name '44-clear-review'
Check 'Clearing a name has its own explicit review and retains the original association count' '44-clear-review' {param($n) @($n|Where-Object {$_.id -eq 'invite-rename-reviewed' -and $_.text -eq '清空后显示：未命名链接'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'invite-rename-preserve' -and $_.text -eq '保留 1 个原关联会话及原链接'}).Count -eq 1}
Capture 'rename-clear-review-protected';Step 'Click' '45-cancel-clear' 'invite-rename-back';Wait '46-kept-name' 'folder-invites-count'
Check 'Canceling a clear leaves the accepted name intact' '46-kept-name' {param($n) @($n|Where-Object {$_.id -eq 'folder-invites-name-2' -and $_.text -eq 'Renamed_native'}).Count -eq 1}
Open-Second '47-clear-reopen';Step 'Click' '48-clear-final' 'invite-rename-clear';Stage-Name '49-clear-final-review';Step 'Click' '50-clear-confirm' 'invite-rename-confirm';Wait '51-cleared' 'invite-rename-accepted'
Check 'An empty name can be explicitly saved with complete readback' '51-cleared' {param($n) @($n|Where-Object {$_.id -eq 'invite-rename-accepted'}).Count -eq 1}
Capture 'rename-cleared-protected';Step 'Click' '52-back-list' 'invite-rename-back';Wait '53-empty-name-list' 'folder-invites-count'
Check 'Final list has the original unnamed fallback and unchanged other link' '53-empty-name-list' {param($n) @($n|Where-Object {$_.id -eq 'folder-invites-name-2' -and $_.text -eq '未命名链接'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-invites-name-1' -and $_.text -eq '兴趣小组 · 演示'}).Count -eq 1}
Step 'Click' '54-members' 'folder-invites-back';Wait '55-members' 'folder-chat-12'
Check 'Closing link management restores actual folder members and releases token protection' '55-members' {param($n) @($n|Where-Object {$_.id -eq 'folder-chat-12'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 0}
Step 'Click' '56-catalog' 'folders-back';Wait '57-catalog' 'folder-open-1';Step 'Click' '58-main' 'folders-back';Wait '59-main' 'open-global-search';Step 'Click' '60-source' 'chat-row-4';Wait '61-source' 'open-scheduled-messages'
Check 'The source chat draft is unchanged' '61-source' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Rename_native_source'}).Count -eq 1}
Step 'Click' '62-main' 'chat-back';Click-Visible '63-other' 'chat-row-1' $true;Wait '64-other' 'open-scheduled-messages'
Check 'The other chat draft is unchanged' '64-other' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Rename_native_other'}).Count -eq 1}
Step 'Click' '65-main' 'chat-back';Wait '66-final' 'open-global-search'
Check 'Final Main has no leaked editor or automatic token protection' '66-final' {param($n) @($n|Where-Object {$_.id -eq 'invite-rename-title' -or $_.id -eq 'screen-privacy-automatic'}).Count -eq 0}
Capture 'rename-main-final'
Finish-Report 'Synthetic name-only shared-folder invite editing: basic-group upgrade blocked, explicit review/edit/cancel, exact original URL/one supergroup preserved, one confirmed name and one confirmed empty name with complete readbacks, unrelated link/two drafts/members retained and privacy release. Precise races/unknown replies/expiry/permission loss core-only; no real account/server/physical/ARM/microphone/clipboard or create/delete/join/share/copy operation.'
