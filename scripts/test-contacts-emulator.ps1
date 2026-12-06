#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/contacts-0.19.0-final',[string]$Device='127.0.0.1:5557',[string]$Version='0.19.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
Start-App
Step 'Click' '03-chat-four' 'chat-row-4'
Input-Field '04-draft' '' 'Contacts_draft_stays' 'TextArea'
Step 'Click' '05-open-contacts' 'open-contacts'
Wait '06-directory' 'contacts-user-1002'
Check 'Independent Telegram directory shows contacts and omits self' '06-directory' {param($n) @($n|Where-Object {$_.id -like 'contacts-user-*'}).Count -eq 2 -and @($n|Where-Object {$_.id -eq 'contacts-user-1000'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'contacts-count' -and $_.text -match '^已加载 2 位'}).Count -eq 1}
Capture 'contacts-directory'
Step 'Click' '07-contact-profile' 'contacts-user-1002'
Wait '08-known-profile' 'social-start-chat'
Check 'Known contact opens its profile without an add-contact action' '08-known-profile' {param($n) @($n|Where-Object {$_.text -eq '@bob_demo'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'social-add-contact'}).Count -eq 0}
Step 'Click' '09-profile-back' 'social-back'
Input-Field '10-name-filter' 'contacts-query' 'BOB'
Check 'Loaded contact filtering matches an uppercase username' '10-name-filter' {param($n) @($n|Where-Object {$_.id -like 'contacts-user-*'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'contacts-user-1002'}).Count -eq 1}
Step 'Click' '11-filtered-profile' 'contacts-user-1002'
Step 'Click' '12-filtered-back' 'social-back'
Wait '13-filter-preserved' 'contacts-query' '^BOB$'
Check 'Returning from a profile preserves the contact filter and its result' '13-filter-preserved' {param($n) @($n|Where-Object {$_.id -like 'contacts-user-*'}).Count -eq 1}
Step 'Click' '14-clear' 'contacts-clear'
Input-Field '15-no-match' 'contacts-query' 'No_match_contact'
Wait '16-no-match-state' 'contacts-empty'
Check 'A missing loaded contact has an explicit empty state' '16-no-match-state' {param($n) @($n|Where-Object {$_.id -like 'contacts-user-*'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'contacts-empty' -and $_.text -eq '已加载联系人中没有匹配项'}).Count -eq 1}
Step 'Click' '17-refresh' 'contacts-refresh'
Wait '18-refreshed' 'contacts-count' '^已加载 2 位'
Check 'Refreshing does not discard the current loaded-contact filter' '18-refreshed' {param($n) @($n|Where-Object {$_.id -eq 'contacts-query' -and $_.text -eq 'No_match_contact'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'contacts-empty'}).Count -eq 1}
Step 'Click' '19-clear-again' 'contacts-clear'
Wait '20-two-again' 'contacts-user-1003'
Check 'Clear restores both contacts and distinguishes checked IDs from visible users' '20-two-again' {param($n) @($n|Where-Object {$_.id -eq 'contacts-count' -and $_.text -eq '已加载 2 位 · 已检查 3/3 条记录'}).Count -eq 1}
Step 'Click' '21-directory-back' 'social-back'
Wait '22-original-draft' '' '^Contacts_draft_stays$'
Check 'Closing the directory preserves the conversation draft' '22-original-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Contacts_draft_stays'}).Count -eq 1}
Step 'Click' '23-open-again' 'open-contacts'
Wait '24-ready-again' 'contacts-user-1002'
Step 'Click' '25-profile-again' 'contacts-user-1002'
Step 'Click' '26-explicit-chat' 'social-start-chat'
Wait '27-chat-ready' '' '^Contacts_draft_stays$'
Check 'Only explicit Start chat opens the contact conversation and restores its draft' '27-chat-ready' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Contacts_draft_stays'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'contacts-query'}).Count -eq 0}
Finish-Report 'Native independent Telegram contacts, profile, loaded name/username filter, return preservation, empty/refresh/clear and explicit Start chat with draft preservation. Telegram contact data synthetic; no device address-book access.'
