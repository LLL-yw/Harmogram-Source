#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/chat-archive-0.23.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.23.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Menu([string]$label,[int]$chatId,[string]$action) { Step 'LongClick' "$label-menu" "chat-row-$chatId"; Step 'Click' $label '' $action }
function Back-ToList([string]$label) {
  Step 'Dump' "$label-navigation"
  if((Nodes "$label-navigation")|Where-Object {$_.text -eq '‹' -and $_.visible -eq 'true'}){Step 'Click' $label '' '‹'}
}
Start-App
Step 'Click' '03-empty-archive' 'chat-list-archive'
Wait '04-empty-state' '' '^暂无匹配会话$'
Check 'Archive is an independent empty list and does not fall back to Main chats' '04-empty-state' {param($n) @($n|Where-Object {$_.id -like 'chat-row-*'}).Count -eq 0}
Step 'Click' '05-main' 'chat-list-main'
Wait '06-main-ready' 'chat-row-4'
Check 'Returning to Main restores the original conversations' '06-main-ready' {param($n) @($n|Where-Object {$_.id -eq 'chat-row-2'}).Count -eq 1}
Step 'Click' '07-open-four' 'chat-row-4'
Input-Field '08-draft' '' 'Archive_draft_stays' 'TextArea'
Back-ToList '09-back-list'
Step 'LongClick' '10-cancel-menu' 'chat-row-4'
Step 'Back' '11-canceled'
Check 'Canceling the chat menu does not archive or discard the draft' '11-canceled' {param($n) @($n|Where-Object {$_.id -eq 'chat-row-4'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq '草稿：Archive_draft_stays'}).Count -eq 1}
Menu '12-manual-unread' 4 '手动标为未读'
Menu '13-notifications' 4 '通知与静音'
Step 'Click' '14-mute-options' '' '选择静音时长'
Step 'Click' '15-mute-four' '' '长期静音'
Wait '16-four-muted' 'chat-muted-4'
Menu '17-archive-four' 4 '移入归档'
Step 'Dump' '18-main-without-four'
Check 'Server position update removes the moved chat only from Main' '18-main-without-four' {param($n) @($n|Where-Object {$_.id -eq 'chat-row-4'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'chat-row-2'}).Count -eq 1}
Step 'Click' '19-archive' 'chat-list-archive'
Wait '20-archived-four' 'chat-row-4'
Check 'Archive retains the manual unread flag, mute and draft preview' '20-archived-four' {param($n) @($n|Where-Object {$_.id -eq 'chat-unread-4'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'chat-muted-4'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq '草稿：Archive_draft_stays'}).Count -eq 1}
Menu '21-pin-archive' 4 '置顶会话'
Wait '22-archive-pinned' 'chat-pin-4'
Check 'Archived chats can be pinned in their own list' '22-archive-pinned' {param($n) @($n|Where-Object {$_.id -eq 'chat-pin-4'}).Count -eq 1}
Step 'Click' '23-main-again' 'chat-list-main'
Menu '24-archive-group' 2 '移入归档'
Step 'Click' '25-archive-again' 'chat-list-archive'
Wait '26-two-archived' 'chat-row-2'
Check 'Archive order puts its own pinned conversation first and preserves group unread count' '26-two-archived' {param($n) @($n|Where-Object {$_.id -like 'chat-row-*'}|Select-Object -First 1).id -eq 'chat-row-4' -and @($n|Where-Object {$_.text -eq '3'}).Count -eq 1}
Capture 'archive-pinned-unread-muted'
Input-Field '27-archive-filter' '' 'NoArchive_match' 'TextInput'
Check 'Archive filtering applies only to the selected loaded list' '27-archive-filter' {param($n) @($n|Where-Object {$_.id -like 'chat-row-*'}).Count -eq 0 -and @($n|Where-Object {$_.text -eq '暂无匹配会话'}).Count -eq 1}
Step 'Click' '28-main-clear-filter' 'chat-list-main'
Step 'Click' '29-archive-clear-filter' 'chat-list-archive'
Wait '30-archive-results-restored' 'chat-row-4'
Check 'Switching lists clears the old list filter and restores archived results' '30-archive-results-restored' {param($n) @($n|Where-Object {$_.id -like 'chat-row-*'}).Count -eq 2}
Step 'Click' '31-open-archived' 'chat-row-4'
Wait '32-draft-in-archive' '' '^Archive_draft_stays$'
Check 'Opening an archived conversation restores its existing draft' '32-draft-in-archive' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Archive_draft_stays'}).Count -eq 1}
Back-ToList '33-back-archive'
Menu '34-unarchive-four' 4 '取消归档'
Step 'Dump' '35-archive-without-four'
Check 'Unarchive removes only its target and leaves the other archived chat' '35-archive-without-four' {param($n) @($n|Where-Object {$_.id -eq 'chat-row-4'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'chat-row-2'}).Count -eq 1}
Step 'Click' '36-main-return' 'chat-list-main'
Wait '37-four-in-main' 'chat-row-4'
Check 'Returning to Main preserves flags and mute while archive pin does not become a Main pin' '37-four-in-main' {param($n) @($n|Where-Object {$_.id -eq 'chat-pin-4'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'chat-unread-4'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'chat-muted-4'}).Count -eq 1}
Step 'Click' '38-four-again' 'chat-row-4'
Wait '39-draft-after-return' '' '^Archive_draft_stays$'
Check 'Unarchive keeps the draft editable in the same conversation' '39-draft-after-return' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Archive_draft_stays'}).Count -eq 1}
Back-ToList '40-final-list'
Menu '41-saved-messages-refused' 1 '移入归档'
Wait '42-server-refusal' 'chat-pin-notice' '会话移动失败'
Check 'A server-disallowed move surfaces failure and retains Saved Messages' '42-server-refusal' {param($n) @($n|Where-Object {$_.id -eq 'chat-row-1'}).Count -eq 1}
Finish-Report 'Native Main/Archive switching, empty list, cancel, move/unmove, own pins/order, mute/manual/unread independence, loaded filter and draft preservation; server eligibility refusal. Telegram list/state responses synthetic.'
