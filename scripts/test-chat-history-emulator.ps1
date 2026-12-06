#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/chat-history-0.26.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.26.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Open-HistoryMenu([string]$label,[int]$chatId=4){Step 'LongClick' "$label-menu" "chat-row-$chatId";Step 'Click' "$label-open" '' '历史与会话管理';Wait $label '' '^清空历史（仅自己）$'}
Start-App
Step 'Click' '03-chat-four' 'chat-row-4'
Input-Field '04-draft' '' 'History_draft_keep' 'TextArea'
Step 'Click' '05-back' 'chat-back'
Open-HistoryMenu '06-options'
Check 'Private chat history options distinguish self/all and a protected draft' '06-options' {param($n) @($n|Where-Object {$_.text -eq '清空历史（所有人）'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq '移除会话（先处理草稿）'}).Count -eq 1}
Step 'Click' '07-self-preview' '' '清空历史（仅自己）'
Wait '08-self-confirm' '' '^确认清空自己的历史$'
Check 'Self-only clear confirmation identifies chat, scope and draft preservation' '08-self-confirm' {param($n) @($n|Where-Object {$_.text -match '^“周末计划 · 演示”' -and $_.text -match '其他人的记录保留，输入草稿保留'}).Count -eq 1}
Capture 'clear-self-confirmation'
Step 'Click' '09-self-cancel' '' '取消'
Step 'Click' '10-verify-cancel' 'chat-row-4'
Wait '11-old-message-remains' 'message-text-4-629145600'
Check 'Cancel preserves actual history and the current draft' '11-old-message-remains' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'History_draft_keep'}).Count -eq 1}
Step 'Click' '12-back' 'chat-back'
Open-HistoryMenu '13-protected-remove'
Step 'Click' '14-remove-blocked' '' '移除会话（先处理草稿）'
Wait '15-draft-protection' 'chat-pin-notice' '请先清空.*草稿'
Check 'A draft blocks list removal and leaves the chat in place' '15-draft-protection' {param($n) @($n|Where-Object {$_.id -eq 'chat-row-4'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq '确认移除会话'}).Count -eq 0}
Open-HistoryMenu '16-self-again'
Step 'Click' '17-self-choice' '' '清空历史（仅自己）'
Step 'Click' '18-self-confirmed' '' '确认清空'
Wait '19-self-submitted' 'chat-pin-notice' '^历史操作请求已提交'
Step 'Click' '20-open-cleared' 'chat-row-4'
Wait '21-empty-history' '' '^还没有消息$'
Check 'Confirmed clear removes messages but keeps the chat and text draft' '21-empty-history' {param($n) @($n|Where-Object {$_.id -like 'message-text-4-*'}).Count -eq 0 -and @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'History_draft_keep'}).Count -eq 1}
Step 'Click' '22-send-retained-draft' '' '发送'
Wait '23-new-after-clear' '' '^History_draft_keep$'
Step 'Dump' '24-new-message'
Check 'A cleared conversation can send again and clears the accepted draft normally' '24-new-message' {param($n) @($n|Where-Object {$_.id -like 'message-text-4-*' -and $_.text -eq 'History_draft_keep'}).Count -eq 1 -and @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq ''}).Count -eq 1}
Step 'Click' '25-back' 'chat-back'
Open-HistoryMenu '26-all-options'
Step 'Click' '27-all-choice' '' '清空历史（所有人）'
Wait '28-all-preview' '' '^确认清空所有人的历史$'
Check 'Clear for everyone has an explicit separate confirmation scope' '28-all-preview' {param($n) @($n|Where-Object {$_.text -match '^“周末计划 · 演示”' -and $_.text -match '清空所有成员的聊天历史'}).Count -eq 1}
Step 'Back' '29-all-cancel-back'
Check 'System Back cancels the everyone scope without removing the chat' '29-all-cancel-back' {param($n) @($n|Where-Object {$_.id -eq 'chat-row-4'}).Count -eq 1}
Open-HistoryMenu '30-all-again'
Step 'Click' '31-all-choice' '' '清空历史（所有人）'
Step 'Click' '32-all-confirmed' '' '确认清空'
Wait '33-all-submitted' 'chat-pin-notice' '^历史操作请求已提交'
Step 'Click' '34-all-chat' 'chat-row-4'
Wait '35-all-empty' '' '^还没有消息$'
Check 'The explicitly confirmed everyone scope clears the new synthetic message' '35-all-empty' {param($n) @($n|Where-Object {$_.id -like 'message-text-4-*'}).Count -eq 0}
Step 'Click' '36-back' 'chat-back'
Step 'LongClick' '37-no-permission-menu' 'chat-row-3'
Step 'Click' '38-no-permission' '' '历史与会话管理'
Wait '39-permission-refusal' 'chat-pin-notice' '^Telegram 当前不允许清空此聊天历史$'
Check 'A chat with neither server capability does not expose destructive choices' '39-permission-refusal' {param($n) @($n|Where-Object {$_.id -eq 'chat-row-3'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq '清空历史（仅自己）'}).Count -eq 0}
Step 'LongClick' '40-group-menu' 'chat-row-2'
Step 'Click' '41-archive-group' '' '移入归档'
Step 'Click' '42-archive' 'chat-list-archive'
Wait '43-archived-group' 'chat-row-2'
Open-HistoryMenu '44-group-options' 2
Check 'A self-only group does not offer clearing other members history' '44-group-options' {param($n) @($n|Where-Object {$_.text -eq '清空历史（所有人）'}).Count -eq 0 -and @($n|Where-Object {$_.text -eq '移除会话（仅自己）'}).Count -eq 1}
Step 'Click' '45-remove-group-choice' '' '移除会话（仅自己）'
Wait '46-remove-confirm' '' '^确认移除会话$'
Check 'Remove confirmation names the target and only personal list/history scope' '46-remove-confirm' {param($n) @($n|Where-Object {$_.text -match '^“鸿蒙开发交流 · 演示”' -and $_.text -match '从我的所有会话列表移除并清空仅自己的历史'}).Count -eq 1}
Step 'Click' '47-remove-cancel' '' '取消'
Check 'Canceling removal preserves the archived group and unread count' '47-remove-cancel' {param($n) @($n|Where-Object {$_.id -eq 'chat-row-2'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq '3'}).Count -eq 1}
Open-HistoryMenu '48-remove-again' 2
Step 'Click' '49-remove-choice' '' '移除会话（仅自己）'
Step 'Click' '50-remove-confirmed' '' '确认移除'
Wait '51-remove-submitted' 'chat-pin-notice' '^历史操作请求已提交'
Check 'Confirmed removal follows server positions and empties its Archive list' '51-remove-submitted' {param($n) @($n|Where-Object {$_.id -eq 'chat-row-2'}).Count -eq 0 -and @($n|Where-Object {$_.text -eq '暂无匹配会话'}).Count -eq 1}
Capture 'archive-after-removal'
Step 'Click' '52-main' 'chat-list-main'
Wait '53-other-chats' 'chat-row-4'
Check 'Removal leaves other chats and the original Main pin intact' '53-other-chats' {param($n) @($n|Where-Object {$_.id -eq 'chat-row-2'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'chat-row-3'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'chat-pin-1'}).Count -eq 1}
Finish-Report 'Native history fresh permissions, self/everyone scope, cancel/Back, draft-protected removal, clear with text retention and send again, capability refusal, Archive removal and other-chat isolation. All Telegram history/membership data synthetic.'
