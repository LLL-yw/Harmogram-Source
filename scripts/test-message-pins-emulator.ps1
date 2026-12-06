#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/message-pins-0.27.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.27.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Open-MessageActions([string]$label,[long]$messageId){Step 'Click' "$label-open" "message-actions-$messageId";Wait $label '' '^消息操作$'}
Start-App
Step 'Click' '03-permission-chat' 'chat-row-3'
Wait '04-existing-bar' 'pinned-bar-preview' '^深层搜索样例 20'
Check 'Chat can read an existing pinned bar outside its initial history window' '04-existing-bar' {param($n) @($n|Where-Object {$_.id -eq 'pinned-bar-open'}).Count -eq 1}
Input-Field '05-draft' '' 'Pin_draft_stays' 'TextArea'
Step 'Click' '06-list' 'open-pinned-list'
Wait '07-short-page' 'pinned-list-count' '^已加载 2 条 · 上次查询共 3 条$'
Check 'Pinned list loads its own server short page and count' '07-short-page' {param($n) @($n|Where-Object {$_.id -like 'pinned-result-*'}).Count -eq 2}
Step 'Click' '08-more' 'pinned-list-more'
Wait '09-three-pins' 'pinned-list-count' '^已加载 3 条'
Check 'Pinned cursor adds the third distinct older message' '09-three-pins' {param($n) @($n|Where-Object {$_.id -eq 'pinned-result-10485760'}).Count -eq 1 -and @($n|Where-Object {$_.id -like 'pinned-result-*'}).Count -eq 3}
Capture 'pinned-list-pagination'
Step 'Click' '10-old-original' 'pinned-result-10485760'
Wait '11-old-focused' 'message-text-3-10485760'
Check 'Pinned result opens its exact old original with a pin badge' '11-old-focused' {param($n) @($n|Where-Object {$_.id -eq 'message-pinned-10485760'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'search-focused-message'}).Count -eq 1}
Check 'Original-message jump preserves the conversation draft' '11-old-focused' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Pin_draft_stays'}).Count -eq 1}
Open-MessageActions '12-no-pin-right' 10485760
Check 'Message properties without pin rights omit the mutation action' '12-no-pin-right' {param($n) @($n|Where-Object {$_.id -eq 'message-pin-action'}).Count -eq 0}
Step 'Click' '13-close' '' '关闭'
Step 'Click' '14-bar-jump' 'pinned-bar-open'
Wait '15-latest-pin-origin' 'message-text-3-31457280'
Check 'Pinned bar jumps to the newest pinned message rather than latest history' '15-latest-pin-origin' {param($n) @($n|Where-Object {$_.id -eq 'message-text-3-31457280' -and $_.visible -eq 'true'}).Count -eq 1}
Step 'Click' '16-return-latest' 'return-latest-messages'
Wait '17-latest-normal' 'message-text-3-314572800'
Check 'Pinned navigation can return to latest while preserving text draft' '17-latest-normal' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Pin_draft_stays'}).Count -eq 1}
Step 'Click' '18-back-list' 'chat-back'
Step 'Click' '19-owner-group' 'chat-row-2'
Wait '20-group-bar' 'pinned-bar-preview' '^离线演示使用模拟消息'
Check 'Another chat gets its own existing pinned bar' '20-group-bar' {param($n) @($n|Where-Object {$_.id -eq 'pinned-bar-preview' -and $_.text -notmatch '^深层搜索'}).Count -eq 1}
Input-Field '21-group-draft' '' 'Pin_group_draft' 'TextArea'
Step 'Click' '22-group-pin-origin' 'pinned-bar-open'
Wait '23-group-message' 'message-text-2-314572800'
Open-MessageActions '24-unpin-menu' 314572800
Wait '25-unpin-action' 'message-pin-action' '^取消置顶消息$'
Step 'Click' '26-unpin' 'message-pin-action'
Wait '27-fallback-bar' 'pinned-bar-preview' '^这里可以查看会话'
Check 'Unpin update advances the bar to the next existing pin' '27-fallback-bar' {param($n) @($n|Where-Object {$_.id -eq 'message-pinned-314572800'}).Count -eq 0}
Step 'Click' '28-newest-history' 'return-latest-messages'
Wait '29-new-link' 'message-text-2-742391808'
Open-MessageActions '30-pin-menu' 742391808
Step 'Click' '31-pin-options' 'message-pin-action'
Wait '32-silent-default' 'message-pin-notify' '^通知成员：关$'
Check 'Group pin defaults to silent and has no private self-only selector' '32-silent-default' {param($n) @($n|Where-Object {$_.id -eq 'message-pin-scope'}).Count -eq 0}
Step 'Click' '33-cancel-pin' '' '关闭'
Check 'Closing pin options does not create a pin badge' '33-cancel-pin' {param($n) @($n|Where-Object {$_.id -eq 'message-pinned-742391808'}).Count -eq 0}
Open-MessageActions '34-pin-again' 742391808
Step 'Click' '35-options-again' 'message-pin-action'
Step 'Click' '36-notify-on' 'message-pin-notify'
Check 'Notifying group members is an explicit choice' '36-notify-on' {param($n) @($n|Where-Object {$_.id -eq 'message-pin-notify' -and $_.text -eq '通知成员：开'}).Count -eq 1}
Step 'Click' '37-confirm-pin' 'message-pin-confirm'
Wait '38-link-pinned' 'pinned-bar-preview' '^共享链接 https://t.me/telegram'
Check 'Confirmed new pin updates bar and message badge from events' '38-link-pinned' {param($n) @($n|Where-Object {$_.id -eq 'message-pinned-742391808'}).Count -eq 1}
Capture 'group-pin-bar-and-badge'
Step 'Click' '39-updated-list' 'open-pinned-list'
Wait '40-updated-page' 'pinned-result-742391808'
Step 'Click' '41-updated-more' 'pinned-list-more'
Wait '42-updated-all' 'pinned-list-count' '^已加载 3 条'
Check 'Refreshed list contains the new pin and omits the unpinned message' '42-updated-all' {param($n) @($n|Where-Object {$_.id -eq 'pinned-result-742391808'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'pinned-result-314572800'}).Count -eq 0}
Step 'Click' '43-list-back' 'pinned-list-back'
Wait '44-group-draft-retained' '' '^Pin_group_draft$'
Check 'Pin/list actions retain the group draft' '44-group-draft-retained' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Pin_group_draft'}).Count -eq 1}
Step 'Click' '45-main' 'chat-back'
Step 'Click' '46-private-chat' 'chat-row-4'
Wait '47-private-ready' 'message-actions-314572800'
Open-MessageActions '48-private-menu' 314572800
Step 'Click' '49-private-options' 'message-pin-action'
Wait '50-self-default' 'message-pin-scope' '^范围：仅自己$'
Check 'Private pin defaults to self-only and omits member notifications' '50-self-default' {param($n) @($n|Where-Object {$_.id -eq 'message-pin-notify'}).Count -eq 0}
Step 'Click' '51-self-pin' 'message-pin-confirm'
Wait '52-private-pinned' 'pinned-bar-preview'
Check 'Self-only private confirmation creates a local pin badge' '52-private-pinned' {param($n) @($n|Where-Object {$_.id -eq 'message-pinned-314572800'}).Count -eq 1}
Open-MessageActions '53-private-unpin-menu' 314572800
Step 'Click' '54-private-unpin' 'message-pin-action'
Step 'Dump' '55-private-unpinned'
Check 'Removing the final private pin clears its bar and badge' '55-private-unpinned' {param($n) @($n|Where-Object {$_.id -eq 'pinned-bar-preview'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'message-pinned-314572800'}).Count -eq 0}
Open-MessageActions '56-both-menu' 314572800
Step 'Click' '57-both-options' 'message-pin-action'
Step 'Click' '58-both-choice' 'message-pin-scope'
Check 'Pinning for both sides is a separate explicit private choice' '58-both-choice' {param($n) @($n|Where-Object {$_.id -eq 'message-pin-scope' -and $_.text -eq '范围：双方'}).Count -eq 1}
Step 'Click' '59-both-confirm' 'message-pin-confirm'
Wait '60-private-both-pinned' 'pinned-bar-preview'
Finish-Report 'Native pinned bar/list paging, exact old original jump, permissions, cancel, group notification choice, unpin fallback, new pin events, private self/both scopes and draft isolation. Telegram scopes/notifications synthetic; no real member notification delivery.'
