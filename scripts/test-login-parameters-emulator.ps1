#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/login-parameters-0.133.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.133.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Reveal-Parameters([string]$label,[string]$id){
  for($attempt=0;$attempt -lt 8;$attempt++){
    Step 'Dump' "$label-$attempt"
    if(Nodes "$label-$attempt"|Where-Object {$_.id -eq $id -and $_.visible -eq 'true'}){Copy-Item "$outputPath/$label-$attempt.json" "$outputPath/$label.json";return}
    & $hdcPath -t $Device shell uitest uiInput swipe 700 2200 700 900 600|Out-Null
  };throw "Parameter demo control not visible: $id"
}
& $hdcPath -t $Device shell uitest uiInput keyEvent Home|Out-Null
& $hdcPath -t $Device shell aa force-stop com.example.harmogram|Out-Null
$result=& $hdcPath -t $Device install -r (Join-Path "$workspacePath/dist" $manifest.artifact)
if(($result -join "`n") -notmatch 'install bundle successfully'){throw 'Parameter demo install failed'}
& $hdcPath -t $Device shell aa start -b com.example.harmogram -a EntryAbility|Set-Content -Encoding utf8 "$outputPath/start.log"
Wait '00-welcome' '' '^体验离线演示$'
Reveal-Parameters '01-demo-entry' 'start-parameters-demo'
Step 'Click' '02-demo-open' 'start-parameters-demo'
Wait '03-rejected' 'auth-parameters-error' '^初始化参数被拒绝。'
Check 'Initialization recovery is an explicitly labeled offline simulation' '03-rejected' {param($n) @($n|Where-Object {$_.id -eq 'auth-title' -and $_.text -eq '离线初始化演示'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'auth-parameters-demo-scope' -and $_.text -eq '仅模拟一次初始化拒绝及重试，不使用真实凭据或联网。'}).Count -eq 1}
Check 'A rejected initialization shows a generic error without raw diagnostics' '03-rejected' {param($n) @($n|Where-Object {$_.id -eq 'auth-parameters-error' -and $_.text -eq '初始化参数被拒绝。请检查设置后重试，或返回修改 API 凭据。'}).Count -eq 1 -and @($n|Where-Object {$_.text -match 'PRIVATE_SYNTHETIC_PARAMETER_FAILURE'}).Count -eq 0}
Check 'Definitive rejection enables explicit retry and state refresh without exposing phone entry' '03-rejected' {param($n) @($n|Where-Object {$_.id -eq 'auth-parameters-retry' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'auth-refresh' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'auth-input'}).Count -eq 0}
Capture 'parameters-rejected'
Step 'Click' '04-state-refresh' 'auth-refresh'
Wait '05-error-preserved' 'auth-parameters-error' '^初始化参数被拒绝。'
Check 'Refreshing the same authorization preserves the error and does not silently retry' '05-error-preserved' {param($n) @($n|Where-Object {$_.id -eq 'auth-parameters-error'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'auth-parameters-retry' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'auth-input'}).Count -eq 0}
Step 'Click' '06-explicit-retry' 'auth-parameters-retry'
Check 'A pending retry disables repeated submission and competing refresh' '06-explicit-retry' {param($n) @($n|Where-Object {$_.id -eq 'auth-parameters-retry' -and $_.enabled -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'auth-refresh' -and $_.enabled -eq 'false'}).Count -eq 1}
Wait '07-phone-ready' 'auth-input'
Check 'Successful retry advances only when the synthetic authorization state actually changes' '07-phone-ready' {param($n) @($n|Where-Object {$_.id -eq 'auth-input' -and $_.text -eq ''}).Count -eq 1 -and @($n|Where-Object {$_.id -in @('auth-parameters-retry','auth-parameters-error')}).Count -eq 0}
Capture 'parameters-recovered-phone'
Input-Field '08-synthetic-phone' 'auth-input' '+12025550123'
Step 'Click' '09-synthetic-code-request' 'auth-submit'
Wait '10-code-entry' 'auth-code-input'
Check 'The recovered flow retains the explicit synthetic-code disclaimer and masked phone' '10-code-entry' {param($n) @($n|Where-Object {$_.id -eq 'auth-code-phone' -and $_.text -eq '号码：••••0123'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'auth-demo-scope'}).Count -eq 1}
Input-Field '11-synthetic-code' 'auth-code-input' '24680'
Step 'Click' '12-synthetic-authorize' 'auth-code-submit'
Wait '13-offline-list' 'open-global-search'
Check 'Completing the recovered synthetic login opens offline chats without stale parameter errors' '13-offline-list' {param($n) @($n|Where-Object {$_.text -eq '离线演示'}).Count -ge 1 -and @($n|Where-Object {$_.id -eq 'auth-parameters-error'}).Count -eq 0}
Step 'Click' '14-chat' 'chat-row-1'
Input-Field '15-message' '' 'Recovered_login_synthetic_message' 'TextArea'
Step 'Click' '16-send' '' '发送'
Wait '17-sent' '' '^Recovered_login_synthetic_message$'
Check 'Offline messaging works after initialization recovery and clears the input' '17-sent' {param($n) @($n|Where-Object {$_.type -eq 'Text' -and $_.text -eq 'Recovered_login_synthetic_message'}).Count -eq 1 -and @($n|Where-Object {$_.type -eq 'TextArea' -and !$_.text}).Count -eq 1}
Step 'Click' '18-chat-back' 'chat-back'
Step 'Click' '19-disconnect' '' '断开'
Wait '20-welcome' 'start-offline-demo'
Reveal-Parameters '21-demo-reenter' 'start-parameters-demo'
Step 'Click' '22-fresh-attempt' 'start-parameters-demo'
# Cancel the pending five-second synthetic attempt immediately; exact dispatch races are core-only.
Step 'Click' '23-cancel' 'auth-back'
Wait '24-canceled' 'start-offline-demo'
Check 'Returning from initialization closes the old page and restores the welcome controls' '24-canceled' {param($n) @($n|Where-Object {$_.id -eq 'start-offline-demo' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'auth-title'}).Count -eq 0}
Step 'Click' '25-ordinary-demo' 'start-offline-demo'
Wait '26-ordinary-list' 'open-global-search'
Step 'Click' '27-ordinary-chat' 'chat-row-1'
Input-Field '28-independent-message' '' 'Independent_demo_after_cancel' 'TextArea'
Step 'Click' '29-independent-send' '' '发送'
Wait '30-independent-sent' '' '^Independent_demo_after_cancel$'
Check 'A new offline connection stays independent of the canceled initialization timer' '30-independent-sent' {param($n) @($n|Where-Object {$_.type -eq 'Text' -and $_.text -eq 'Independent_demo_after_cancel'}).Count -eq 1 -and @($n|Where-Object {$_.id -in @('auth-parameters-error','auth-title')}).Count -eq 0}
Step 'Click' '31-independent-back' 'chat-back'
Step 'Click' '32-final-disconnect' '' '断开'
Wait '33-final-welcome' 'start-offline-demo'
Check 'Final disconnect leaves API credentials blank and no initialization page' '33-final-welcome' {param($n) @($n|Where-Object {$_.id -in @('login-api-id','login-api-hash') -and $_.text}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'auth-title'}).Count -eq 0}
Capture 'parameters-final-welcome'
Finish-Report 'Explicit synthetic initialization refusal/recovery only: stable redacted failure, same-state refresh without replay, explicit fresh-state retry, pending-action controls, phone/code/Ready and synthetic messages, cancellation and independent new demo. Precise races and unknown/timeouts are core-only. No native configured client, real credentials, real account/network, microphone/clipboard, signing or ARM/physical runtime.'
