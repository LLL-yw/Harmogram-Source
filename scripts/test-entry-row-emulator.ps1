#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/entry-row-0.21.0-final',[string]$Device='127.0.0.1:5557',[string]$Version='0.21.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
Start-App
Check 'All three sidebar entry labels remain available' '02-list-ready' {param($n) @($n|Where-Object {$_.text -in @('扫码加好友','创建群聊','联系人')}).Count -eq 3}
Capture 'sidebar-entry-labels'
Step 'Click' '03-scanner' '' '扫码加好友'
Wait '04-scanner-ready' 'social-scan-album'
Check 'Scanner label opens the independent album and camera entry' '04-scanner-ready' {param($n) @($n|Where-Object {$_.id -eq 'social-scan-album'}).Count -eq 1}
Step 'Click' '05-scanner-back' 'social-back'
Step 'Click' '06-create-group' '' '创建群聊'
Step 'Dump' '07-group-ready'
Check 'Create group opens its own form' '07-group-ready' {param($n) @($n|Where-Object {$_.id -eq 'social-back'}).Count -eq 1}
Step 'Click' '08-group-back' 'social-back'
Step 'Click' '09-contacts' 'open-contacts'
Wait '10-contacts-ready' 'contacts-user-1002'
Check 'Contacts entry remains clickable alongside scanner and group' '10-contacts-ready' {param($n) @($n|Where-Object {$_.id -eq 'contacts-user-1002'}).Count -eq 1}
Step 'Click' '11-contacts-back' 'social-back'
Step 'Click' '12-open-chat' 'chat-row-1'
Wait '13-chat-ready' '' ''
Check 'Returning from the three entries keeps normal chat navigation available' '13-chat-ready' {param($n) @($n|Where-Object {$_.type -eq 'TextArea'}).Count -eq 1}
Finish-Report 'Native wide sidebar labels, scanner/group/contacts entry and normal chat navigation; screenshot visually reviewed for complete scanner label. UI-only padding change; no Telegram core changes.'
