#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/login-codes-0.44.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.44.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Reveal-Auth([string]$label,[string]$id){
  for($attempt=0;$attempt -lt 7;$attempt++){
    Step 'Dump' "$label-$attempt"
    if(Nodes "$label-$attempt"|Where-Object {$_.id -eq $id -and $_.visible -eq 'true'}){Copy-Item "$outputPath/$label-$attempt.json" "$outputPath/$label.json";return}
    & $hdcPath -t $Device shell uitest uiInput swipe 700 2200 700 800 600|Out-Null
  };throw "Auth node not visible: $id"
}
function Replace-Code([string]$label,[string]$value){
  Step 'Click' "$label-focus" 'auth-code-input'
  & $hdcPath -t $Device shell uitest uiInput keyEvent 2072 2017|Out-Null
  & $hdcPath -t $Device shell uitest uiInput keyEvent 2055|Out-Null
  Input-Field $label 'auth-code-input' $value
}
& $hdcPath -t $Device shell uitest uiInput keyEvent Home|Out-Null
& $hdcPath -t $Device shell aa force-stop com.example.harmogram|Out-Null
$result=& $hdcPath -t $Device install -r (Join-Path "$workspacePath/dist" $manifest.artifact)
if(($result -join "`n") -notmatch 'install bundle successfully'){throw 'Login demo install failed'}
& $hdcPath -t $Device shell aa start -b com.example.harmogram -a EntryAbility|Set-Content -Encoding utf8 "$outputPath/start.log"
Wait '00-welcome' '' '^体验离线演示$'
Reveal-Auth '01-login-demo-entry' 'start-login-demo'
Step 'Click' '02-login-demo' 'start-login-demo'
Wait '03-phone-entry' 'auth-input'
Check 'Login simulation explicitly identifies itself and never claims a real SMS or call' '03-phone-entry' {param($n) @($n|Where-Object {$_.id -eq 'auth-title' -and $_.text -eq '离线登录演示'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'auth-demo-scope' -and $_.text -eq '仅使用合成验证流程，不发送短信或电话。演示验证码：24680'}).Count -eq 1}
Input-Field '04-phone' 'auth-input' '+12025550123'
Step 'Click' '05-request-demo-code' 'auth-submit'
Wait '06-code-info' 'auth-code-delivery' '^当前方式：Telegram 已登录设备中的消息$'
Check 'Code info masks the submitted synthetic phone number' '06-code-info' {param($n) @($n|Where-Object {$_.id -eq 'auth-code-phone' -and $_.text -eq '号码：••••0123'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'auth-code-phone' -and $_.text -match '\+12025550123'}).Count -eq 0}
Check 'Initial delivery and next SMS method are shown separately' '06-code-info' {param($n) @($n|Where-Object {$_.id -eq 'auth-code-next' -and $_.text -eq '下一种方式：短信验证码'}).Count -eq 1}
Check 'Server countdown disables resend while still allowing code entry' '06-code-info' {param($n) @($n|Where-Object {$_.id -eq 'auth-code-countdown' -and $_.text -match '^重新请求还需等待 [1-9]\d* 秒$'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'auth-code-resend' -and $_.enabled -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'auth-code-input' -and $_.enabled -eq 'true'}).Count -eq 1}
Capture 'code-info-countdown'
Input-Field '07-short-code' 'auth-code-input' '1234'
Step 'Click' '08-submit-short-code' 'auth-code-submit'
Reveal-Auth '09-local-validation' 'app-error-message'
Check 'Wrong length is rejected locally while retaining the entered value' '09-local-validation' {param($n) @($n|Where-Object {$_.id -eq 'app-error-message' -and $_.text -eq '请输入 5 位数字验证码'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'auth-code-input' -and $_.text -eq '1234'}).Count -eq 1}
Reveal-Auth '10-refresh-control' 'auth-code-refresh'
Step 'Click' '11-refresh-same-challenge' 'auth-code-refresh'
Wait '12-preserved-input' 'auth-code-input' '^1234$'
Check 'Refreshing the same challenge preserves input instead of clearing it every tick or read' '12-preserved-input' {param($n) @($n|Where-Object {$_.id -eq 'auth-code-delivery' -and $_.text -eq '当前方式：Telegram 已登录设备中的消息'}).Count -eq 1}
Wait '13-resend-ready' 'auth-code-countdown' '^可重新请求验证码$'
Check 'Countdown expiry enables an explicit resend without changing delivery automatically' '13-resend-ready' {param($n) @($n|Where-Object {$_.id -eq 'auth-code-resend' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'auth-code-delivery' -and $_.text -eq '当前方式：Telegram 已登录设备中的消息'}).Count -eq 1}
Step 'Click' '14-resend-sms' 'auth-code-resend'
Wait '15-sms-method' 'auth-code-delivery' '^当前方式：短信验证码$'
Check 'Confirmed resend advances to SMS, clears old input and identifies the next call method' '15-sms-method' {param($n) @($n|Where-Object {$_.id -eq 'auth-code-input' -and $_.text -eq ''}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'auth-code-next' -and $_.text -eq '下一种方式：语音来电验证码'}).Count -eq 1}
Check 'Acknowledged resend is displayed with a new countdown rather than another automatic request' '15-sms-method' {param($n) @($n|Where-Object {$_.id -eq 'auth-code-notice' -and $_.text -match '重发请求已确认'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'auth-code-resend' -and $_.enabled -eq 'false'}).Count -eq 1}
Capture 'code-resend-sms'
Input-Field '16-wrong-code' 'auth-code-input' '11111'
Step 'Click' '17-check-wrong-code' 'auth-code-submit'
Reveal-Auth '18-safe-check-error' 'auth-code-error'
Check 'Rejected code stays editable and remote diagnostic text is not shown' '18-safe-check-error' {param($n) @($n|Where-Object {$_.id -eq 'auth-code-error' -and $_.text -eq '验证码未通过，请核对当前方式并使用最新验证码'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'auth-code-input' -and $_.text -eq '11111'}).Count -eq 1 -and @($n|Where-Object {$_.text -match 'PHONE_CODE_INVALID'}).Count -eq 0}
Step 'Click' '19-refresh-after-error' 'auth-code-refresh'
Wait '20-input-after-refresh' 'auth-code-input' '^11111$'
Check 'A same-challenge refresh clears the check error while retaining its input' '20-input-after-refresh' {param($n) @($n|Where-Object {$_.id -eq 'auth-code-error'}).Count -eq 0}
Wait '21-call-ready' 'auth-code-countdown' '^可重新请求验证码$'
Step 'Click' '22-resend-call' 'auth-code-resend'
Wait '23-call-method' 'auth-code-delivery' '^当前方式：语音来电验证码$'
Check 'A second explicit resend advances to call without retaining the failed SMS code' '23-call-method' {param($n) @($n|Where-Object {$_.id -eq 'auth-code-input' -and $_.text -eq ''}).Count -eq 1}
Check 'An absent next method never offers another resend or a misleading countdown' '23-call-method' {param($n) @($n|Where-Object {$_.id -eq 'auth-code-next' -and $_.text -eq '暂无其他验证码方式'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'auth-code-countdown' -and $_.text -eq '暂无可重发方式'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'auth-code-resend' -and $_.enabled -eq 'false'}).Count -eq 1}
Capture 'code-resend-call'
Input-Field '24-correct-code' 'auth-code-input' '24680'
Step 'Click' '25-complete-demo-login' 'auth-code-submit'
Wait '26-offline-list' 'open-global-search'
Check 'Correct synthetic code opens the offline chat list and removes challenge inputs' '26-offline-list' {param($n) @($n|Where-Object {$_.text -eq '离线演示'}).Count -ge 1 -and @($n|Where-Object {$_.id -eq 'auth-code-input'}).Count -eq 0}
Step 'Click' '27-disconnect-demo' '' '断开'
Wait '28-welcome-returned' '' '^体验离线演示$'
Reveal-Auth '29-restart-demo-entry' 'start-login-demo'
Step 'Click' '30-restart-demo' 'start-login-demo'
Wait '31-empty-phone' 'auth-input'
Check 'A new login simulation starts at an empty phone input without the old code challenge' '31-empty-phone' {param($n) @($n|Where-Object {$_.id -eq 'auth-input' -and $_.text -eq ''}).Count -eq 1 -and @($n|Where-Object {$_.id -in @('auth-code-input','auth-code-phone','auth-code-notice')}).Count -eq 0}
Step 'Click' '32-cancel-login' 'auth-back'
Wait '33-final-welcome' '' '^体验离线演示$'
Check 'Canceling login simulation returns to the main entry without sending real authentication requests' '33-final-welcome' {param($n) @($n|Where-Object {$_.id -eq 'auth-input'}).Count -eq 0}
Finish-Report 'Explicit synthetic login only: delivery/next method, masked reserved phone, countdown/local validation, refresh/input retention, explicit SMS/call resends and old-code clearing, sanitized rejection, no-next restriction, demo authorization and restart/cancel isolation. No real Telegram authorization, SMS, call or account tested.'
