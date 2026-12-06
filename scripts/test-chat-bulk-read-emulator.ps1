#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/chat-bulk-read-0.25.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.25.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Menu([string]$label,[int]$chatId,[string]$text){Step 'LongClick' "$label-menu" "chat-row-$chatId";Step 'Click' $label '' $text}
Start-App
Step 'Click' '03-chat-four' 'chat-row-4'
Input-Field '04-draft' '' 'Bulk_read_draft_stays' 'TextArea'
Step 'Click' '05-list' 'chat-back'
Menu '06-mark-four' 4 '手动标为未读'
Step 'Click' '07-preview-main' 'chat-bulk-read'
Wait '08-two-targets' '' '^确认批量已读$'
Check 'Main preview names the loaded filter, two targets and possible read receipts' '08-two-targets' {param($n) @($n|Where-Object {$_.text -match '^主列表已加载的当前筛选结果：本次 2 个聊天' -and $_.text -match '可能发送已读回执'}).Count -eq 1}
Capture 'bulk-read-confirmation'
Step 'Click' '09-cancel' '' '取消'
Check 'Cancel keeps manual flag and three unread messages' '09-cancel' {param($n) @($n|Where-Object {$_.id -eq 'chat-unread-4'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq '3'}).Count -eq 1}
Input-Field '10-filter-four' 'chat-list-query' '周末'
Step 'Click' '11-preview-filtered' 'chat-bulk-read'
Wait '12-one-target' '' '^确认批量已读$'
Check 'A name-filtered preview contains only the matching manual target' '12-one-target' {param($n) @($n|Where-Object {$_.text -match '^主列表已加载的当前筛选结果：本次 1 个聊天'}).Count -eq 1}
Step 'Click' '13-confirm-manual' '' '确认标为已读'
Wait '14-manual-submitted' 'chat-pin-notice' '^已提交 1 个聊天，失败 0，跳过 0'
Check 'Filtered manual-only read clears its mark and retains draft preview' '14-manual-submitted' {param($n) @($n|Where-Object {$_.id -eq 'chat-unread-4'}).Count -eq 0 -and @($n|Where-Object {$_.text -eq '草稿：Bulk_read_draft_stays'}).Count -eq 1}
Step 'Click' '15-archive-reset' 'chat-list-archive'
Step 'Click' '16-main-reset' 'chat-list-main'
Wait '17-count-independent' 'chat-row-2'
Check 'Clearing a filtered manual mark leaves another chat with three real unread messages' '17-count-independent' {param($n) @($n|Where-Object {$_.text -eq '3'}).Count -eq 1}
Menu '18-archive-group' 2 '移入归档'
Step 'Click' '19-empty-main-preview' 'chat-bulk-read'
Wait '20-main-empty-notice' 'chat-pin-notice' '^当前已加载的筛选结果没有待标记聊天$'
Check 'Main batch does not include unread chats now in Archive' '20-main-empty-notice' {param($n) @($n|Where-Object {$_.text -eq '确认批量已读'}).Count -eq 0}
Step 'Click' '21-archive' 'chat-list-archive'
Wait '22-group-ready' 'chat-row-2'
Step 'Click' '23-archive-preview' 'chat-bulk-read'
Wait '24-archive-target' '' '^确认批量已读$'
Check 'Archive preview explicitly scopes its own single unread chat' '24-archive-target' {param($n) @($n|Where-Object {$_.text -match '^归档已加载的当前筛选结果：本次 1 个聊天'}).Count -eq 1}
Step 'Back' '25-archive-cancel-back'
Check 'System Back cancels read confirmation without clearing the group count' '25-archive-cancel-back' {param($n) @($n|Where-Object {$_.text -eq '3'}).Count -eq 1}
Step 'Click' '26-archive-preview-again' 'chat-bulk-read'
Step 'Click' '27-archive-confirm' '' '确认标为已读'
Wait '28-archive-submitted' 'chat-pin-notice' '^已提交 1 个聊天，失败 0，跳过 0'
Check 'Confirmed archive read follows the server update and clears its three-message count' '28-archive-submitted' {param($n) @($n|Where-Object {$_.id -eq 'chat-row-2'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq '3'}).Count -eq 0}
Input-Field '29-no-match' 'chat-list-query' 'NoBulk_match'
Step 'Click' '30-no-match-read' 'chat-bulk-read'
Wait '31-no-match-notice' 'chat-pin-notice' '^当前已加载的筛选结果没有待标记聊天$'
Check 'An empty loaded-name filter never opens a read confirmation' '31-no-match-notice' {param($n) @($n|Where-Object {$_.text -eq '确认批量已读'}).Count -eq 0 -and @($n|Where-Object {$_.id -like 'chat-row-*'}).Count -eq 0}
Step 'Click' '32-main' 'chat-list-main'
Step 'Click' '33-draft-chat' 'chat-row-4'
Wait '34-draft-retained' '' '^Bulk_read_draft_stays$'
Check 'Read batches preserve an unrelated editable conversation draft' '34-draft-retained' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Bulk_read_draft_stays'}).Count -eq 1}
Step 'Click' '35-back' 'chat-back'
Step 'Click' '36-group-header' 'chat-row-3'
Wait '37-header-ready' 'chat-subtitle' '^3 位成员 · 离线演示$'
Check 'Phone header has a full title and a single-line status' '37-header-ready' {param($n) $title=$n|Where-Object {$_.id -eq 'chat-title'};$subtitle=$n|Where-Object {$_.id -eq 'chat-subtitle'};$subtitle.bounds -match '^\[\d+,(\d+)\]\[\d+,(\d+)\]$' -and ([int]$Matches[2]-[int]$Matches[1]) -lt 70 -and $title.text -eq 'Telegram X 研究 · 演示'}
Check 'Phone header search and media buttons have their own row below title' '37-header-ready' {param($n) $title=$n|Where-Object {$_.id -eq 'chat-title'};$search=$n|Where-Object {$_.id -eq 'open-chat-search'};$media=$n|Where-Object {$_.id -eq 'open-shared-media'};if($title.bounds -notmatch '^\[\d+,\d+\]\[\d+,(\d+)\]$'){return $false};$bottom=[int]$Matches[1];if($search.bounds -notmatch '^\[\d+,(\d+)\]'){return $false};$searchTop=[int]$Matches[1];if($media.bounds -notmatch '^\[\d+,(\d+)\]'){return $false};$searchTop -gt $bottom -and [int]$Matches[1] -gt $bottom}
Capture 'phone-chat-header'
Finish-Report 'Native bulk read loaded-list/filter preview, cancel/Back, explicit confirmation, manual-only and real unread independence, Main/Archive scope, empty filter, draft retention and phone title/status/actions layout. Telegram read updates synthetic.'
