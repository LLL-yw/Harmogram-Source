#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/topic-manager-0.57.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.57.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Query([string]$label,[string]$text){Step 'Click' "$label-clear" 'topics-clear';Wait "$label-ready" 'topics-query' '^$';Input-Field "$label-query" 'topics-query' $text;Step 'Click' "$label-search" 'topics-search';Wait "$label-result" 'topics-row-500'}
function Manage([string]$label){Step 'Click' "$label-open" 'topics-manage-500';Wait "$label-ready" 'topic-manager-name';Wait "$label-permission" 'topic-manager-toggle'}
function Confirm([string]$label,[string]$notice){Step 'Click' "$label-confirm" 'topic-manager-confirm';Wait "$label-done" 'topic-manager-notice' "^$notice`$"}
Start-App
Step 'Click' '03-source' 'chat-row-1';Input-Field '04-source-draft' '' 'Topic_management_source' 'TextArea';Step 'Click' '05-source-back' 'chat-back'
for($i=0;$i -lt 10;$i++){Step 'Dump' "06-forum-$i";$n=Nodes "06-forum-$i";if($n|Where-Object {$_.id -eq 'chat-row-11' -and $_.visible -eq 'true'}){break};if($n|Where-Object {$_.text -eq '加载更多会话' -and $_.visible -eq 'true' -and $_.enabled -eq 'true'}){Step 'Click' "06-more-$i" '' '加载更多会话'}else{& $hdcPath -t $Device shell uitest uiInput swipe 700 2200 700 800 600|Out-Null}}
Step 'Click' '07-main-forum' 'chat-row-11';Wait '08-main' 'open-forum-topics';Input-Field '09-main-draft' '' 'Topic_management_main' 'TextArea'
Step 'Click' '10-directory' 'open-forum-topics';Wait '11-create-entry' 'topics-create'
Step 'Click' '12-create-form' 'topics-create';Wait '13-create-input' 'topic-manager-name'
Check 'Create opens an empty form with an enabled name field' '13-create-input' {param($n) @($n|Where-Object {$_.id -eq 'topic-manager-name' -and $_.text -eq '' -and $_.enabled -eq 'true'}).Count -eq 1}
Input-Field '14-created-name' 'topic-manager-name' 'Created_native_topic'
Step 'Click' '15-create-review' 'topic-manager-save';Wait '16-confirmation' 'topic-manager-confirm'
Step 'Click' '17-cancel-create' 'topic-manager-cancel'
Check 'Cancel stops creation and retains the proposed name' '17-cancel-create' {param($n) @($n|Where-Object {$_.id -eq 'topic-manager-name' -and $_.text -eq 'Created_native_topic'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'topic-manager-notice'}).Count -eq 0}
Step 'Click' '18-create-again' 'topic-manager-save';Confirm '19-create' '新话题已回读确认'
Check 'New-topic creation is confirmed only after readback and cannot repeat on the consumed form' '19-create-done' {param($n) @($n|Where-Object {$_.id -eq 'topic-manager-save' -and $_.enabled -eq 'false'}).Count -eq 1}
Step 'Click' '20-created-back' 'topic-manager-back';Query '21-created-directory' 'Created_native_topic'
Check 'The new topic appears in a fresh server-backed synthetic directory query' '21-created-directory-result' {param($n) @($n|Where-Object {$_.id -eq 'topics-name-500' -and $_.text -eq 'Created_native_topic'}).Count -eq 1}
Manage '22-rename-form';Wait '23-original-name' 'topic-manager-original' '^Created_native_topic$'
Step 'Click' '24-clear-name' 'topic-manager-clear';Input-Field '25-renamed-name' 'topic-manager-name' 'Renamed_native_topic'
Step 'Click' '26-review-rename' 'topic-manager-save';Confirm '27-rename' '话题名称已回读确认'
Check 'Renaming completes only after the changed name is read back' '27-rename-done' {param($n) @($n|Where-Object {$_.id -eq 'topic-manager-notice' -and $_.text -eq '话题名称已回读确认'}).Count -eq 1}
Check 'A confirmed rename immediately updates the form heading to the new name' '27-rename-done' {param($n) @($n|Where-Object {$_.id -eq 'topic-manager-original' -and $_.text -eq 'Renamed_native_topic'}).Count -eq 1}
Step 'Click' '28-renamed-back' 'topic-manager-back';Query '29-renamed-directory' 'Renamed_native_topic'
Check 'Directory search reflects the new topic name' '29-renamed-directory-result' {param($n) @($n|Where-Object {$_.id -eq 'topics-name-500' -and $_.text -eq 'Renamed_native_topic'}).Count -eq 1}
Manage '30-close-form';Step 'Click' '31-close-review' 'topic-manager-toggle';Wait '32-close-confirm' 'topic-manager-confirm'
Step 'Click' '33-cancel-close' 'topic-manager-cancel'
Check 'Cancel closing leaves the freshly read open state untouched' '33-cancel-close' {param($n) @($n|Where-Object {$_.id -eq 'topic-manager-status' -and $_.text -eq '当前开放'}).Count -eq 1}
Step 'Click' '34-close-review-again' 'topic-manager-toggle';Confirm '35-close' '话题关闭已回读确认'
Check 'A confirmed close immediately updates the visible form state' '35-close-done' {param($n) @($n|Where-Object {$_.id -eq 'topic-manager-status' -and $_.text -eq '当前已关闭'}).Count -eq 1}
Step 'Click' '36-closed-back' 'topic-manager-back';Wait '37-closed-row' 'topics-preview-500' '^已关闭 · 仍可阅读$'
Check 'A confirmed close is visible in the directory' '37-closed-row' {param($n) @($n|Where-Object {$_.id -eq 'topics-preview-500' -and $_.text -eq '已关闭 · 仍可阅读'}).Count -eq 1}
Step 'Click' '38-closed-reader' 'topics-row-500';Wait '39-readonly' 'forum-read-only'
Check 'The closed topic reader removes the sending composer' '39-readonly' {param($n) @($n|Where-Object {$_.id -eq 'forum-send-input'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'forum-status' -and $_.text -eq '该话题已关闭'}).Count -eq 1}
Capture 'managed-topic-closed'
Step 'Click' '40-closed-reader-back' 'forum-back';Manage '41-reopen-form';Wait '42-closed-state' 'topic-manager-status' '^当前已关闭$'
Step 'Click' '43-reopen-review' 'topic-manager-toggle';Confirm '44-reopen' '话题重新开放已回读确认'
Check 'Reopening is separately confirmed by a fresh topic read' '44-reopen-done' {param($n) @($n|Where-Object {$_.id -eq 'topic-manager-notice' -and $_.text -eq '话题重新开放已回读确认'}).Count -eq 1}
Check 'A confirmed reopen immediately updates the form state and removes the stale closed label' '44-reopen-done' {param($n) @($n|Where-Object {$_.id -eq 'topic-manager-status' -and $_.text -eq '当前开放'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'topic-manager-status' -and $_.text -eq '当前已关闭'}).Count -eq 0}
Capture 'managed-topic-reopened'
Step 'Click' '45-reopened-back' 'topic-manager-back';Wait '46-reopened-row' 'topics-row-500'
Step 'Click' '47-reopened-reader' 'topics-row-500';Wait '48-writable' 'forum-send-input'
Check 'The reopened newly created topic restores its writable composer' '48-writable' {param($n) @($n|Where-Object {$_.id -eq 'forum-send-input' -and $_.enabled -eq 'true'}).Count -eq 1}
Input-Field '49-managed-text' 'forum-send-input' 'Managed_topic_text';Step 'Click' '50-send-managed' 'forum-send';Wait '51-managed-message' 'forum-message-1049624576' '^Managed_topic_text$'
Check 'A created and reopened topic accepts a text into its own history' '51-managed-message' {param($n) @($n|Where-Object {$_.id -eq 'forum-count' -and $_.text -eq '已显示 1 条话题消息'}).Count -eq 1}
Step 'Click' '52-topic-back' 'forum-back';Step 'Click' '53-main-back' 'topics-back';Wait '54-main-draft' '' '^Topic_management_main$'
Check 'Management preserves the main forum draft' '54-main-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Topic_management_main'}).Count -eq 1}
Step 'Click' '55-main-list' 'chat-back';for($i=0;$i -lt 8;$i++){Step 'Dump' "56-source-$i";if((Nodes "56-source-$i")|Where-Object {$_.id -eq 'chat-row-1' -and $_.visible -eq 'true'}){break};& $hdcPath -t $Device shell uitest uiInput swipe 700 900 700 2250 600|Out-Null}
Step 'Click' '57-source' 'chat-row-1';Wait '58-source-draft' '' '^Topic_management_source$'
Check 'Management preserves an unrelated chat draft' '58-source-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Topic_management_source'}).Count -eq 1}
Finish-Report 'Synthetic owner-role create/rename/close/reopen with explicit cancel/confirm, post-RPC readback, fresh directory query and closed/readable-to-reopened/writable transitions, one new-topic text and untouched drafts. Permission revocation, timeouts and races are core simulations; no real Telegram management or device run.'
