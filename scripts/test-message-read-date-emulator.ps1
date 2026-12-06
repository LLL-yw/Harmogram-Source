#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/message-read-date-0.81.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.81.0')
if(Test-Path -LiteralPath (Join-Path $PSScriptRoot '../dist/runtime-tests/build-0.81.0-in-progress.json')){throw 'Final 0.81 build is still guarded; do not install an intermediate package'}
. "$PSScriptRoot/runtime-ui-common.ps1"
function Open-Date([string]$label){Step 'Click' "$label-menu" 'message-actions-314572800';Wait "$label-menu-ready" 'message-read-date-open';Step 'Click' "$label-open" 'message-read-date-open';Wait $label 'message-read-date-result' '本地时间$'}
Start-App
Step 'Click' '03-private-chat' 'chat-row-4';Input-Field '04-private-draft' '' 'Read_date_private_draft' 'TextArea';Step 'Dump' '04-keyboard';if((Nodes '04-keyboard')|Where-Object {$_.bundleName -eq 'com.huawei.hmos.inputmethod' -and $_.visible -eq 'true'}){Step 'Back' '04-dismiss-keyboard'}
Open-Date '05-read-result'
Check 'A permitted recent outgoing private message exposes a precise local read timestamp' '05-read-result' {param($n) @($n|Where-Object {$_.id -eq 'message-read-date-result' -and $_.text -match '^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} · 本地时间$'}).Count -eq 1}
Check 'The detail explicitly identifies its offline read date as synthetic data' '05-read-result' {param($n) @($n|Where-Object {$_.id -eq 'message-read-date-scope' -and $_.text -eq '离线演示 · 已读时间为合成数据'}).Count -eq 1}
Capture 'message-read-date-detail'
Step 'Click' '06-refresh' 'message-read-date-refresh';Wait '07-refreshed' 'message-read-date-result' '本地时间$'
Check 'Refreshing remains attached to the same exact message body and timestamp' '07-refreshed' {param($n) $before=(Nodes '05-read-result')|Where-Object {$_.id -eq 'message-read-date-result'};@($n|Where-Object {$_.id -eq 'message-read-date-result' -and $_.text -eq $before.text}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'message-action-preview' -and $_.text -eq '离线演示使用模拟消息。真实连接请在登录入口填写自己的 API 配置。'}).Count -eq 1}
Step 'Click' '08-menu-back' 'message-read-date-back';Wait '09-menu-returned' 'message-read-date-open'
Check 'Returning to actions removes the old result and leaves the date entry available' '09-menu-returned' {param($n) @($n|Where-Object {$_.id -eq 'message-read-date-result'}).Count -eq 0}
Step 'Click' '10-close' 'message-actions-close';Wait '11-private-draft' '' '^Read_date_private_draft$'
Check 'The private chat draft is unchanged after query, refresh, return and close' '11-private-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Read_date_private_draft'}).Count -eq 1}
Step 'Click' '12-incoming-menu' 'message-actions-209715200';Wait '13-incoming-menu' 'message-select-start'
Check 'An incoming private message has no read-date query entry' '13-incoming-menu' {param($n) @($n|Where-Object {$_.id -eq 'message-read-date-open'}).Count -eq 0}
Step 'Click' '14-incoming-close' 'message-actions-close';Step 'Click' '15-private-list' 'chat-back';Step 'Click' '16-saved' 'chat-row-1';Input-Field '17-saved-draft' '' 'Read_date_saved_draft' 'TextArea';Step 'Dump' '17-keyboard';if((Nodes '17-keyboard')|Where-Object {$_.bundleName -eq 'com.huawei.hmos.inputmethod' -and $_.visible -eq 'true'}){Step 'Back' '17-dismiss-keyboard'}
Step 'Click' '18-self-menu' 'message-actions-314572800';Wait '19-self-menu' 'message-select-start'
Check 'Saved Messages does not invent a recipient read-date entry' '19-self-menu' {param($n) @($n|Where-Object {$_.id -eq 'message-read-date-open'}).Count -eq 0}
Step 'Click' '20-self-close' 'message-actions-close';Step 'Click' '21-self-list' 'chat-back';Step 'Click' '22-private-return' 'chat-row-4';Wait '23-private-preserved' '' '^Read_date_private_draft$';Open-Date '24-second-query';Step 'Click' '25-second-close' 'message-actions-close';Step 'Click' '26-list' 'chat-back';Step 'Click' '27-saved-return' 'chat-row-1';Wait '28-saved-preserved' '' '^Read_date_saved_draft$'
Check 'Reopening the detail in another visit preserves both independent drafts' '28-saved-preserved' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Read_date_saved_draft'}).Count -eq 1}
Finish-Report 'Native private outgoing synthetic read timestamp, explicit demo scope, exact-message refresh, action return/close/reopen and two drafts. Incoming and Saved Messages hide capability. Privacy/too-old/unread variants, invalid dates, fresh chat/capability rechecks, background/delete/stop races core-tested only. No real server read receipt, microphone/clipboard, ARM64 or physical device.'
