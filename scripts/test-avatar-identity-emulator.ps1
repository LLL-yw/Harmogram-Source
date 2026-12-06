#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/avatar-identity-0.41.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.41.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
Start-App
Wait '03-list-warning' 'user-avatar-badge-1002' '^!$'
Check 'Private chat list shows the marked users warning' '03-list-warning' {param($n) @($n|Where-Object {$_.id -eq 'user-avatar-badge-1002' -and $_.text -eq '!'}).Count -ge 1}
Capture 'private-chat-list-warning'
Step 'Click' '04-marked-chat' 'chat-row-4'
Wait '05-chat-warning' 'user-avatar-badge-1002' '^!$'
Check 'Private chat header preserves the warning without a verified check' '05-chat-warning' {param($n) @($n|Where-Object {$_.id -eq 'user-avatar-badge-1002' -and $_.text -eq '!'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'user-avatar-badge-1002' -and $_.text -eq '✓'}).Count -eq 0}
Input-Field '06-source-draft' '' 'Avatar_draft_stays' 'TextArea'
Step 'Back' '07-keyboard'
Step 'Click' '08-profile' 'open-user-profile'
Wait '09-profile-warning' 'peer-scam'
Check 'Peer profile avatar and detailed warnings agree' '09-profile-warning' {param($n) @($n|Where-Object {$_.id -eq 'user-avatar-badge-1002' -and $_.text -eq '!'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'peer-fake'}).Count -eq 1}
Capture 'profile-avatar-warning'
Step 'Back' '10-chat-return'
Step 'Click' '11-chat-list' 'chat-back'
Step 'Click' '12-contacts' 'open-contacts'
Wait '13-contact-warnings' 'contacts-user-1002'
Check 'Contact rows display a warning only on the marked peer' '13-contact-warnings' {param($n) @($n|Where-Object {$_.id -eq 'user-avatar-badge-1002' -and $_.text -eq '!'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'user-avatar-badge-1003'}).Count -eq 0}
Step 'Click' '14-ordinary-contact' 'contacts-user-1003'
Wait '15-ordinary-profile' 'social-start-chat'
Check 'An ordinary peer profile does not retain the previous warning or check' '15-ordinary-profile' {param($n) @($n|Where-Object {$_.id -like 'user-avatar-badge-*'}).Count -eq 0}
Step 'Back' '16-contacts-return'
Step 'Back' '17-list-return'
Wait '18-list-ready' 'open-global-search'
Step 'Click' '19-scan' '' '扫码加好友'
Wait '20-scan-ready' 'social-link-input'
Step 'Click' '21-verified-code' '' '演示联系人码'
Wait '22-verified-profile' 'peer-verified'
Check 'Verified profile avatar uses the blue check and has no inherited warning' '22-verified-profile' {param($n) @($n|Where-Object {$_.id -eq 'user-avatar-badge-1001' -and $_.text -eq '✓'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'user-avatar-badge-1002'}).Count -eq 0}
Capture 'profile-avatar-verified'
Step 'Back' '23-scan-return'
Step 'Back' '24-list-return'
Wait '25-list-ready' 'open-global-search'
Step 'Click' '26-group' 'chat-row-2'
Wait '27-group-ready' 'open-shared-media'
Check 'Visible group message senders carry their own verified avatars' '27-group-ready' {param($n) @($n|Where-Object {$_.id -eq 'user-avatar-badge-1001' -and $_.text -eq '✓'}).Count -ge 1}
Capture 'group-sender-avatar-identities'
for($attempt=0;$attempt -lt 10;$attempt++){
  Step 'Dump' "27-older-senders-$attempt"
  if(Nodes "27-older-senders-$attempt"|Where-Object {$_.id -eq 'user-avatar-badge-1002' -and $_.visible -eq 'true'}){Copy-Item "$outputPath/27-older-senders-$attempt.json" "$outputPath/27-group-warning.json";break}
  & $hdcPath -t $Device shell uitest uiInput swipe 700 900 700 2250 600|Out-Null
}
if(!(Test-Path "$outputPath/27-group-warning.json")){throw 'Older marked sender not visible'}
Check 'An older marked group sender keeps its warning as the list scrolls' '27-group-warning' {param($n) @($n|Where-Object {$_.id -eq 'user-avatar-badge-1002' -and $_.text -eq '!'}).Count -ge 1 -and @($n|Where-Object {$_.id -eq 'user-avatar-badge-1002' -and $_.text -eq '✓'}).Count -eq 0}
Capture 'group-sender-avatar-warning'
Step 'Click' '28-group-list' 'chat-back'
Step 'Click' '29-source' 'chat-row-4'
Wait '30-final-draft' '' '^Avatar_draft_stays$'
Check 'Avatar and profile navigation preserve the source chat draft' '30-final-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Avatar_draft_stays'}).Count -eq 1}
Step 'Click' '31-list-again' 'chat-back'
Step 'Click' '32-self-chat' 'chat-row-1'
Wait '33-self-chat' 'open-user-profile'
Check 'Changing private chat identity clears the marked peers avatar badge' '33-self-chat' {param($n) @($n|Where-Object {$_.id -like 'user-avatar-badge-*'}).Count -eq 0}
Finish-Report 'Native synthetic avatar warning/check in private lists and headers, profiles, contacts and group message senders; ordinary peer isolation, changing private chat and draft preservation. Revocation, unavailable users and spoofed Premium/name fields core-tested only. No real identity verified.'
