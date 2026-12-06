#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/chat-unread-0.20.0-final',[string]$Device='127.0.0.1:5557',[string]$Version='0.20.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
Start-App
Step 'LongClick' '03-group-menu' 'chat-row-2'
Wait '04-manual-action' '' '^手动标为未读$'
Check 'Native chat menu offers manual unread alongside pin without reading messages' '04-manual-action' {param($n) @($n|Where-Object {$_.text -eq '置顶会话'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq '手动标为未读'}).Count -eq 1}
Step 'Click' '05-mark-group' '' '手动标为未读'
Wait '06-group-marked' 'chat-unread-2'
Check 'Manual group flag is shown while the real unread count remains three' '06-group-marked' {param($n) @($n|Where-Object {$_.text -eq '3'}).Count -eq 1}
Step 'LongClick' '07-marked-menu' 'chat-row-2'
Step 'Click' '08-clear-group-flag' '' '取消未读标记'
Step 'Dump' '09-group-flag-cleared'
Check 'Canceling the manual flag does not clear three actual unread messages' '09-group-flag-cleared' {param($n) @($n|Where-Object {$_.id -eq 'chat-unread-2'}).Count -eq 0 -and @($n|Where-Object {$_.text -eq '3'}).Count -eq 1}
Step 'LongClick' '10-other-menu' 'chat-row-3'
Step 'Back' '11-cancel-menu'
Check 'Canceling the native menu does not add an unread flag' '11-cancel-menu' {param($n) @($n|Where-Object {$_.id -eq 'chat-unread-3'}).Count -eq 0}
Step 'LongClick' '12-four-menu' 'chat-row-4'
Step 'Click' '13-mark-four' '' '手动标为未读'
Wait '14-four-marked' 'chat-unread-4'
Check 'A chat with zero unread messages can have an independent manual flag' '14-four-marked' {param($n) @($n|Where-Object {$_.id -eq 'chat-unread-4' -and $_.text -eq '未读标记'}).Count -eq 1}
Step 'LongClick' '15-four-pin-menu' 'chat-row-4'
Step 'Click' '16-pin-four' '' '置顶会话'
Wait '17-both-flags' 'chat-pin-4'
Check 'Pin and manual unread flags coexist after their respective updates' '17-both-flags' {param($n) @($n|Where-Object {$_.id -eq 'chat-unread-4'}).Count -eq 1}
Check 'Pin action still moves its chat to the top with an unread flag' '17-both-flags' {param($n) @($n|Where-Object {$_.id -like 'chat-row-*'}|Select-Object -First 1).id -eq 'chat-row-4'}
Step 'Click' '18-open-four' 'chat-row-4'
Input-Field '19-draft' '' 'Unread_draft_stays' 'TextArea'
Step 'LongClick' '20-unpin-menu' 'chat-row-4'
Step 'Click' '21-unpin-only' '' '取消置顶会话'
Step 'Dump' '22-unread-remains'
Check 'Removing a pin preserves the independent manual unread flag' '22-unread-remains' {param($n) @($n|Where-Object {$_.id -eq 'chat-pin-4'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'chat-unread-4'}).Count -eq 1}
Step 'LongClick' '23-clear-menu' 'chat-row-4'
Step 'Click' '24-clear-manual' '' '取消未读标记'
Step 'Dump' '25-draft-kept'
Check 'Clearing a manual flag keeps the current conversation draft intact' '25-draft-kept' {param($n) @($n|Where-Object {$_.id -eq 'chat-unread-4'}).Count -eq 0 -and @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Unread_draft_stays'}).Count -eq 1}
Capture 'manual-unread-and-draft'
Finish-Report 'Native manual unread menu/cancel/set/clear, independent real unread count, pin coexistence/order, unpin independence and draft preservation. Telegram flags/counts/positions are offline synthetic.'
