#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/account-logout-0.47.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.47.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Open-Account([string]$label){
  Step 'Click' "$label-settings" 'open-settings'
  Wait "$label-settings-ready" 'settings-account'
  Step 'Click' "$label-account" 'settings-account'
  Wait "$label-ready" 'account-prepare-logout'
}
function Reveal-Login {
  for($attempt=0;$attempt -lt 7;$attempt++){
    Step 'Dump' "reveal-login-$attempt"
    if(Nodes "reveal-login-$attempt"|Where-Object {$_.id -eq 'start-login-demo' -and $_.visible -eq 'true'}){return}
    & $hdcPath -t $Device shell uitest uiInput swipe 700 2200 700 800 600|Out-Null
  };throw 'Login demo not visible'
}
Start-App
Step 'Click' '03-source' 'chat-row-1'
Wait '04-source-ready' 'open-shared-media'
Input-Field '05-draft' '' 'Logout_cancel_draft' 'TextArea'
Step 'Back' '06-keyboard'
Step 'Click' '07-list' 'chat-back'
Open-Account '08-first'
Check 'Account management is explicitly synthetic and separates disconnect from logout' '08-first-ready' {param($n) @($n|Where-Object {$_.id -eq 'account-demo-scope'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'account-disconnect' -and $_.text -eq '仅断开连接'}).Count -eq 1}
Step 'Click' '09-prepare' 'account-prepare-logout'
Wait '10-confirmation' 'account-confirm-name' '^退出 我？$'
Check 'Confirmation names the freshly read demo account before logout' '10-confirmation' {param($n) @($n|Where-Object {$_.id -eq 'account-confirm-logout' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'account-cancel-logout'}).Count -eq 1}
Capture 'account-confirmation'
Step 'Click' '11-cancel' 'account-cancel-logout'
Wait '12-cancelled' 'account-prepare-logout'
Check 'Cancelling removes confirmation and never reports logout success' '12-cancelled' {param($n) @($n|Where-Object {$_.id -eq 'account-confirm-name' -or $_.text -eq '已退出账号'}).Count -eq 0}
Step 'Click' '13-account-back' 'account-back'
Wait '14-settings' 'settings-back'
Step 'Click' '15-settings-back' 'settings-back'
Step 'Click' '16-source' 'chat-row-1'
Wait '17-kept-draft' '' '^Logout_cancel_draft$'
Check 'Cancel and return preserve the original private draft' '17-kept-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Logout_cancel_draft'}).Count -eq 1}
Step 'Click' '18-list' 'chat-back'
Open-Account '19-second'
Step 'Click' '20-prepare' 'account-prepare-logout'
Wait '21-confirmation' 'account-confirm-logout'
Step 'Click' '22-submit' 'account-confirm-logout'
Wait '23-logged-out' 'account-notice' '^账号已退出，可返回登录页$'
Check 'Synthetic LoggingOut and Closed display confirmed completion' '23-logged-out' {param($n) @($n|Where-Object {$_.text -eq '已退出账号'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'account-disconnect' -and $_.text -eq '返回登录页'}).Count -eq 1}
Check 'Completed logout cannot be resubmitted or navigated back into account data' '23-logged-out' {param($n) @($n|Where-Object {$_.id -eq 'account-back' -and $_.enabled -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.id -in @('account-prepare-logout','account-confirm-logout')}).Count -eq 0}
Check 'Logged-out account page no longer renders message input or the old draft' '23-logged-out' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -or $_.text -eq 'Logout_cancel_draft'}).Count -eq 0}
Capture 'account-logout-complete'
Step 'Click' '24-return-login' 'account-disconnect'
Wait '25-welcome' '' '^体验离线演示$'
Check 'Returning after logout reaches a clean welcome page' '25-welcome' {param($n) @($n|Where-Object {$_.id -like 'account-*'}).Count -eq 0}
Step 'Click' '26-new-demo' '' '体验离线演示'
Wait '27-new-list' 'chat-row-1'
Step 'Click' '28-new-source' 'chat-row-1'
Wait '29-new-chat' 'open-shared-media'
Check 'A new demo connection never restores the discarded logout draft' '29-new-chat' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq ''}).Count -eq 1 -and @($n|Where-Object {$_.text -eq 'Logout_cancel_draft'}).Count -eq 0}
Step 'Click' '30-list' 'chat-back'
Open-Account '31-disconnect'
Check 'A normal connection still offers disconnect without confirmation of account removal' '31-disconnect-ready' {param($n) @($n|Where-Object {$_.id -eq 'account-disconnect' -and $_.text -eq '仅断开连接'}).Count -eq 1}
Step 'Click' '32-disconnect' 'account-disconnect'
Wait '33-disconnected-welcome' '' '^体验离线演示$'
Check 'Disconnect returns to welcome without falsely claiming account logout' '33-disconnected-welcome' {param($n) @($n|Where-Object {$_.text -eq '已退出账号'}).Count -eq 0}
Reveal-Login
Step 'Click' '34-login-demo' 'start-login-demo'
Wait '35-phone' 'auth-refresh'
Check 'Authorization recovery control is present in the explicit offline login flow' '35-phone' {param($n) @($n|Where-Object {$_.id -eq 'auth-title' -and $_.text -eq '离线登录演示'}).Count -eq 1}
Input-Field '36-phone-input' 'auth-input' '+12025550123'
Step 'Click' '37-refresh' 'auth-refresh'
Wait '38-kept-phone' 'auth-input' '^\+12025550123$'
Check 'Refreshing an unchanged authorization state preserves the current input' '38-kept-phone' {param($n) @($n|Where-Object {$_.id -eq 'auth-code-input'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'auth-refresh' -and $_.enabled -eq 'true'}).Count -eq 1}
Capture 'authorization-state-refresh'
Step 'Click' '39-cancel-auth' 'auth-back'
Wait '40-final-welcome' '' '^体验离线演示$'
Check 'Cancelling recovery returns to welcome and removes the temporary auth input' '40-final-welcome' {param($n) @($n|Where-Object {$_.id -eq 'auth-input'}).Count -eq 0}
Finish-Report 'Explicit synthetic account confirmation/cancel, draft retention, logOut LoggingOut/Closed completion, locked account data cleanup, clean reconnect, ordinary disconnect and manual authorization refresh/cancel. Real account logout and cold-launch authorization recovery remain untested.'
