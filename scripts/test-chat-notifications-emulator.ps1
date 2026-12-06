#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/chat-notifications-0.22.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.22.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Notifications([string]$label,[int]$chatId=2) {
  Step 'LongClick' "$label-menu" "chat-row-$chatId"
  Step 'Click' "$label-open" '' '通知与静音'
  Wait $label '' '^选择静音时长$'
}
function Duration([string]$label,[string]$text) {
  Notifications "$label-settings"
  Step 'Click' "$label-choices" '' '选择静音时长'
  Step 'Click' "$label-set" '' $text
  Wait "$label-muted" 'chat-muted-2'
}
Start-App
Notifications '03-default'
Check 'Default settings distinguish inherited mute and preview from explicit values' '03-default' {param($n) @($n|Where-Object {$_.text -eq '跟随默认通知 · 内容预览跟随默认'}).Count -eq 1}
Step 'Back' '04-cancel'
Check 'Cancel leaves the chat unmodified' '04-cancel' {param($n) @($n|Where-Object {$_.id -eq 'chat-muted-2'}).Count -eq 0}
Duration '05-hour' '静音 1 小时'
Check 'One-hour mute displays only its target badge and retains the unread count' '05-hour-muted' {param($n) @($n|Where-Object {$_.id -like 'chat-muted-*'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq '3'}).Count -eq 1}
Notifications '06-hour-state'
Check 'One-hour choice is reflected in the authoritative menu state' '06-hour-state' {param($n) @($n|Where-Object {$_.text -match '^静音中 · 约 (1 小时|60 分钟) ·'}).Count -eq 1}
Step 'Click' '07-preview-menu' '' '内容预览设置'
Step 'Click' '08-hide-preview' '' '隐藏内容预览'
Notifications '09-preview-off'
Check 'Hiding preview retains the running mute duration' '09-preview-off' {param($n) @($n|Where-Object {$_.text -match '^静音中 · 约 (1 小时|60 分钟) · 隐藏内容预览$'}).Count -eq 1}
Step 'Click' '10-preview-choices' '' '内容预览设置'
Step 'Click' '11-preview-on' '' '显示内容预览'
Notifications '12-preview-on-state'
Check 'Preview can be explicitly enabled without unmuting' '12-preview-on-state' {param($n) @($n|Where-Object {$_.text -match '^静音中 .*显示内容预览$'}).Count -eq 1}
Step 'Back' '13-back'
Duration '14-eight' '静音 8 小时'
Notifications '15-eight-state'
Check 'Eight-hour mute uses its independent duration' '15-eight-state' {param($n) @($n|Where-Object {$_.text -match '^静音中 · 约 8 小时'}).Count -eq 1}
Step 'Back' '16-back'
Duration '17-days' '静音 2 天'
Notifications '18-days-state'
Check 'Two-day mute is shown independently' '18-days-state' {param($n) @($n|Where-Object {$_.text -match '^静音中 · 约 2 天'}).Count -eq 1}
Step 'Back' '19-back'
Duration '20-forever' '长期静音'
Notifications '21-forever-state'
Check 'Long-term mute is explicit rather than a default scope assumption' '21-forever-state' {param($n) @($n|Where-Object {$_.text -eq '长期静音 · 显示内容预览'}).Count -eq 1}
Capture 'notification-settings'
Step 'Click' '22-unmute' '' '开启此聊天通知'
Step 'Dump' '23-unmuted'
Check 'Explicit unmute clears the badge without clearing unread messages' '23-unmuted' {param($n) @($n|Where-Object {$_.id -eq 'chat-muted-2'}).Count -eq 0 -and @($n|Where-Object {$_.text -eq '3'}).Count -eq 1}
Notifications '24-unmuted-state'
Check 'Explicit notifications on is distinct from following a scope default' '24-unmuted-state' {param($n) @($n|Where-Object {$_.text -eq '通知已开启 · 显示内容预览'}).Count -eq 1}
Step 'Click' '25-default-mute' '' '静音跟随默认'
Notifications '26-default-mute-state'
Step 'Click' '27-preview-options' '' '内容预览设置'
Step 'Click' '28-default-preview' '' '内容预览跟随默认'
Notifications '29-default-restored'
Check 'Mute and preview can each return to their inherited defaults' '29-default-restored' {param($n) @($n|Where-Object {$_.text -eq '跟随默认通知 · 内容预览跟随默认'}).Count -eq 1}
Step 'Back' '30-final-back'
Step 'Click' '31-chat-four' 'chat-row-4'
Input-Field '32-draft' '' 'Notification_draft_stays' 'TextArea'
# The native portrait layout has a back button; wide layout keeps the sidebar visible.
Step 'Dump' '33-chat-layout'
if((Nodes '33-chat-layout')|Where-Object {$_.text -eq '‹' -and $_.visible -eq 'true'}){Step 'Click' '34-back-list' '' '‹'}
Notifications '35-other-chat' 4
Step 'Click' '36-other-options' '' '选择静音时长'
Step 'Click' '37-other-mute' '' '静音 1 小时'
Wait '38-other-muted' 'chat-muted-4'
Step 'Click' '39-open-four' 'chat-row-4'
Wait '40-draft-kept' '' '^Notification_draft_stays$'
Check 'Mute changes preserve the conversation draft and other chat state' '40-draft-kept' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Notification_draft_stays'}).Count -eq 1}
Finish-Report 'Native per-chat mute durations, cancel, explicit enable, inherited defaults, preview visibility and unread/draft independence. Telegram settings synthetic; no notification delivery/push acceptance.'
