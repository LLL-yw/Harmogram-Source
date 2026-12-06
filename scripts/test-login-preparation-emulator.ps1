#requires -Version 7.0
param(
  [string]$OutputDirectory='dist/runtime-tests/login-preparation-demo-0.132.0-final',
  [string]$Device='127.0.0.1:5555', [string]$Version='0.132.0',
  [ValidateSet('demo','tdlib')][string]$Package='demo'
)
. "$PSScriptRoot/runtime-ui-common.ps1"
if($Package -eq 'tdlib'){
  $manifest=Get-Content "$workspacePath/dist/Harmogram-$Version-x86_64-tdlib-unsigned.manifest.json" -Raw|ConvertFrom-Json
  if($manifest.abi -ne 'x86_64' -or !$manifest.tdlibIncluded){throw 'Audited x86_64 TDLib package required'}
  if((Get-FileHash (Join-Path "$workspacePath/dist" $manifest.artifact) -Algorithm SHA256).Hash.ToLowerInvariant() -ne $manifest.sha256){throw 'TDLib package hash mismatch'}
}
function Reveal-Login([string]$label,[string]$id,[bool]$down=$true){
  for($attempt=0;$attempt -lt 8;$attempt++){
    Step 'Dump' "$label-$attempt"
    if(Nodes "$label-$attempt"|Where-Object {$_.id -eq $id -and $_.visible -eq 'true'}){Copy-Item "$outputPath/$label-$attempt.json" "$outputPath/$label.json";return}
    if($down){& $hdcPath -t $Device shell uitest uiInput swipe 700 2200 700 1000 600|Out-Null}
    else{& $hdcPath -t $Device shell uitest uiInput swipe 700 1000 700 2200 600|Out-Null}
  };throw "Login control not visible: $id"
}
function Set-SyntheticField([string]$label,[string]$id,[string]$value,[bool]$replace=$false){
  Reveal-Login "$label-visible" $id $false
  Step 'Click' "$label-focus" $id
  if($replace){
    & $hdcPath -t $Device shell uitest uiInput keyEvent 2072 2017|Out-Null
    & $hdcPath -t $Device shell uitest uiInput keyEvent 2055|Out-Null
  }
  Step 'Text' "$label-input" '' $value
  # Input-method startup is asynchronous. Wait for the observed system window before
  # dismissing it; otherwise a premature Back races keyboard startup and leaves it covering the scroll area.
  $keyboardReady=$false
  for($attempt=0;$attempt -lt 12;$attempt++){
    Step 'Dump' "$label-keyboard-$attempt" '' '' ''
    if(Nodes "$label-keyboard-$attempt"|Where-Object {$_.bundleName -eq 'com.huawei.hmos.inputmethod' -and $_.visible -eq 'true'}){$keyboardReady=$true;break}
  }
  if(!$keyboardReady){throw "Input method did not become visible: $label"}
  Step 'Back' "$label-dismiss-keyboard" '' '' ''
  Wait "$label-finished" $id
}
function Local-Check([string]$label){
  Reveal-Login "$label-control" 'login-preflight-run'
  Step 'Click' "$label-check" 'login-preflight-run'
  Reveal-Login "$label-result" 'login-preflight-scope'
  Step 'Dump' $label
}
function Restart-Login([string]$label){
  & $hdcPath -t $Device shell uitest uiInput keyEvent Home|Out-Null
  & $hdcPath -t $Device shell aa force-stop com.example.harmogram|Out-Null
  & $hdcPath -t $Device shell aa start -b com.example.harmogram -a EntryAbility|Set-Content -Encoding utf8 "$outputPath/$label-start.log"
  Wait $label 'login-api-id'
}
& $hdcPath -t $Device shell uitest uiInput keyEvent Home|Out-Null
& $hdcPath -t $Device shell aa force-stop com.example.harmogram|Out-Null
$result=& $hdcPath -t $Device install -r (Join-Path "$workspacePath/dist" $manifest.artifact)
if(($result -join "`n") -notmatch 'install bundle successfully'){throw 'Login preparation install failed'}
Restart-Login '00-welcome'
Local-Check '01-empty'
Check 'Empty local check reports both fields without opening authorization' '01-empty' {param($n) @($n|Where-Object {$_.id -eq 'login-preflight-api-id' -and $_.text -match '^API ID 应为'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'login-preflight-api-hash' -and $_.text -match '^API Hash 应为'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'auth-input'}).Count -eq 0}
Check 'Package availability is shown separately from credential format' '01-empty' {param($n) @($n|Where-Object {$_.id -eq 'login-preflight-library' -and $(if($Package -eq 'tdlib'){$_.text -eq '已检测到 TDLib，可单独检查本地回调与关闭'}else{$_.text -eq '此包未包含 TDLib；仍可体验离线演示'})}).Count -eq 1}
Check 'Inspection explicitly excludes credential storage and account or network verification' '01-empty' {param($n) @($n|Where-Object {$_.id -eq 'login-preflight-scope' -and $_.text -eq '只检查本地格式与库是否存在，不保存凭据或发起登录。凭据有效性、网络与账号仍待验证。'}).Count -eq 1}
Set-SyntheticField '02-overflow-id' 'login-api-id' '2147483648'
Set-SyntheticField '03-synthetic-hash' 'login-api-hash' '00000000000000000000000000000000'
Step 'Dump' '04-edited'
Check 'Editing credentials invalidates a previous result' '04-edited' {param($n) @($n|Where-Object {$_.id -in @('login-preflight-api-id','login-preflight-api-hash','login-preflight-scope')}).Count -eq 0}
Local-Check '05-overflow'
Check 'An int32 overflow is rejected while the synthetic hash format is independently valid' '05-overflow' {param($n) @($n|Where-Object {$_.id -eq 'login-preflight-api-id' -and $_.text -eq 'API ID 应为 1 至 2147483647 的十进制整数'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'login-preflight-api-hash' -and $_.text -eq 'API Hash 格式正确'}).Count -eq 1}
Capture 'login-preparation-overflow'
# Only the package without TDLib is allowed to exercise Connect. The live package never submits parameters.
if($Package -eq 'demo'){
  Reveal-Login '06-connect-visible' 'login-connect'
  Step 'Click' '07-invalid-connect' 'login-connect'
  Reveal-Login '08-error-visible' 'app-error-message'
  Step 'Dump' '08-invalid-connect-error'
  Check 'Connect validates credentials before checking the missing native library' '08-invalid-connect-error' {param($n) @($n|Where-Object {$_.id -eq 'app-error-message' -and $_.text -eq 'API ID 应为 1 至 2147483647 的十进制整数'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'auth-input'}).Count -eq 0}
}
Set-SyntheticField '09-valid-id' 'login-api-id' '2147483647' $true
Local-Check '10-valid-format'
Check 'Both fields accept their synthetic valid formats without starting authorization' '10-valid-format' {param($n) @($n|Where-Object {$_.id -eq 'login-preflight-api-id' -and $_.text -eq 'API ID 格式正确'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'login-preflight-api-hash' -and $_.text -eq 'API Hash 格式正确'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'auth-input'}).Count -eq 0}
Check 'A format result never claims a successful native callback or account login' '10-valid-format' {param($n) @($n|Where-Object {$_.id -in @('native-probe-success','native-probe-commit','open-global-search')}).Count -eq 0}
Capture 'login-preparation-valid-format'
Set-SyntheticField '11-invalid-hash' 'login-api-hash' 'xyz' $true
Local-Check '12-invalid-hash'
Check 'A changed hash is rechecked independently of the valid API ID' '12-invalid-hash' {param($n) @($n|Where-Object {$_.id -eq 'login-preflight-api-id' -and $_.text -eq 'API ID 格式正确'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'login-preflight-api-hash' -and $_.text -eq 'API Hash 应为 32 位十六进制字符'}).Count -eq 1}
Restart-Login '13-restarted'
Check 'Cold launch keeps synthetic credentials empty and does not restore a stale inspection or connect automatically' '13-restarted' {param($n) @($n|Where-Object {$_.id -in @('login-api-id','login-api-hash') -and $_.text}).Count -eq 0 -and @($n|Where-Object {$_.id -in @('login-preflight-scope','auth-input','open-global-search')}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'login-connect' -and $_.enabled -eq 'false'}).Count -eq 1}
Reveal-Login '14-demo-visible' 'start-offline-demo' $false
Step 'Click' '15-offline-demo' '' '体验离线演示'
Wait '16-demo-list' 'open-global-search'
Step 'Click' '17-demo-chat' 'chat-row-1'
Input-Field '18-demo-message' '' 'Login_preparation_synthetic_message' 'TextArea'
Step 'Click' '19-demo-send' '' '发送'
Wait '20-demo-sent' '' '^Login_preparation_synthetic_message$'
Check 'Offline synthetic messaging remains usable after local credential inspection' '20-demo-sent' {param($n) @($n|Where-Object {$_.type -eq 'Text' -and $_.text -eq 'Login_preparation_synthetic_message'}).Count -eq 1 -and @($n|Where-Object {$_.type -eq 'TextArea' -and !$_.text}).Count -eq 1}
Step 'Click' '21-chat-back' 'chat-back'
Step 'Click' '22-disconnect' '' '断开'
Wait '23-returned' 'login-api-id'
Check 'Disconnect returns to the welcome page without a retained inspection result' '23-returned' {param($n) @($n|Where-Object {$_.id -eq 'login-preflight-scope'}).Count -eq 0}
Finish-Report "Local preparation only, package $Package; all API values synthetic. Field format/int32 overflow, independent library availability, stale-result invalidation, blank cold launch and offline synthetic messaging verified. Only demo-without-TDLib exercises an invalid Connect; the TDLib package never calls Connect, sets login parameters or starts real authentication. No real account, network, signing, ARM runtime, microphone or clipboard access."
