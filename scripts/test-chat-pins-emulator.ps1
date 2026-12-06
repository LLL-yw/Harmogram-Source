#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/chat-pins-0.18.0-final',[string]$Device='127.0.0.1:5557',[string]$Version='0.18.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
Start-App
Check 'Existing server pin badge remains visible on startup' '02-list-ready' {param($n) @($n|Where-Object {$_.id -eq 'chat-pin-1'}).Count -eq 1}
Step 'Click' '03-chat-four' 'chat-row-4'
Input-Field '04-draft' '' 'Pin_draft_stays' 'TextArea'
Step 'LongClick' '05-open-other-chat-menu' 'chat-row-3'
Wait '06-native-menu' '' '^置顶会话$'
Check 'Long press exposes a native chat action without changing the active draft' '06-native-menu' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Pin_draft_stays'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq '主会话列表'}).Count -eq 1}
Step 'Back' '07-cancel-menu'
Check 'Canceling the action sheet does not pin its target chat' '07-cancel-menu' {param($n) @($n|Where-Object {$_.id -eq 'chat-pin-3'}).Count -eq 0}
Step 'LongClick' '08-open-four-menu' 'chat-row-4'
Step 'Click' '09-pin-four' '' '置顶会话'
Wait '10-four-pinned' 'chat-pin-4'
Check 'Choosing pin waits for a position update and displays its badge' '10-four-pinned' {param($n) @($n|Where-Object {$_.id -eq 'chat-pin-1'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'chat-pin-notice'}).Count -eq 1}
Check 'Authoritative pinned order moves the target to the top of the actual list' '10-four-pinned' {param($n) @($n|Where-Object {$_.id -like 'chat-row-*'}|Select-Object -First 1).id -eq 'chat-row-4'}
Capture 'four-pinned-and-draft'
Step 'LongClick' '11-pinned-menu' 'chat-row-4'
Wait '12-unpin-action' '' '^取消置顶会话$'
Check 'Pinned chat offers the inverse action' '12-unpin-action' {param($n) @($n|Where-Object {$_.text -eq '取消置顶会话'}).Count -eq 1}
Step 'Click' '13-unpin-four' '' '取消置顶会话'
Step 'Dump' '14-four-restored'
Check 'Unpin removes the badge and restores server list order' '14-four-restored' {param($n) @($n|Where-Object {$_.id -eq 'chat-pin-4'}).Count -eq 0 -and @($n|Where-Object {$_.id -like 'chat-row-*'}|Select-Object -First 1).id -eq 'chat-row-1'}
Step 'LongClick' '15-existing-pin-menu' 'chat-row-1'
Step 'Click' '16-unpin-existing' '' '取消置顶会话'
Step 'Dump' '17-existing-unpinned'
Check 'A pin that existed before this process can be removed' '17-existing-unpinned' {param($n) @($n|Where-Object {$_.id -eq 'chat-pin-1'}).Count -eq 0}
Step 'LongClick' '18-repin-menu' 'chat-row-1'
Step 'Click' '19-repin' '' '置顶会话'
Wait '20-first-restored' 'chat-pin-1'
Check 'Re-pinning restores a synchronized badge without disturbing the conversation draft' '20-first-restored' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Pin_draft_stays'}).Count -eq 1}
Step 'Click' '21-normal-chat-tap' 'chat-row-3'
Step 'Click' '22-return-chat' 'chat-row-4'
Wait '23-draft-restored' '' '^Pin_draft_stays$'
Check 'Normal chat selection and per-chat draft restoration still work after long-press pin actions' '23-draft-restored' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Pin_draft_stays'}).Count -eq 1}
Finish-Report 'Native long-press action sheet, cancel, pin/unpin existing and new pins, server-driven badge/order, normal tap and per-chat draft preservation. Telegram positions/RPC responses are offline synthetic.'
