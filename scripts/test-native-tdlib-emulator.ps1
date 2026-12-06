#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/native-tdlib-0.42.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.42.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
$manifest=Get-Content "$workspacePath/dist/Harmogram-$Version-x86_64-tdlib-unsigned.manifest.json" -Raw|ConvertFrom-Json
if($manifest.abi -ne 'x86_64' -or !$manifest.tdlibIncluded){throw 'Audited x86_64 TDLib package required'}
if((Get-FileHash (Join-Path "$workspacePath/dist" $manifest.artifact) -Algorithm SHA256).Hash.ToLowerInvariant() -ne $manifest.sha256){throw 'TDLib package hash mismatch'}
function Reveal-Probe([string]$label,[string]$id,[bool]$up=$true){
  for($attempt=0;$attempt -lt 6;$attempt++){
    Step 'Dump' "$label-$attempt"
    if(Nodes "$label-$attempt"|Where-Object {$_.id -eq $id -and $_.visible -eq 'true'}){Copy-Item "$outputPath/$label-$attempt.json" "$outputPath/$label.json";return}
    if($up){& $hdcPath -t $Device shell uitest uiInput swipe 700 2200 700 800 600|Out-Null}
    else{& $hdcPath -t $Device shell uitest uiInput swipe 700 900 700 2250 600|Out-Null}
  };throw "Probe control not visible: $id"
}
& $hdcPath -t $Device shell uitest uiInput keyEvent Home|Out-Null
& $hdcPath -t $Device shell aa force-stop com.example.harmogram|Out-Null
$result=& $hdcPath -t $Device install -r (Join-Path "$workspacePath/dist" $manifest.artifact)
if(($result -join "`n") -notmatch 'install bundle successfully'){throw 'TDLib install failed'}
& $hdcPath -t $Device shell aa start -b com.example.harmogram -a EntryAbility|Set-Content -Encoding utf8 "$outputPath/start.log"
Wait '00-welcome' '' '^体验离线演示$'
Reveal-Probe '01-probe-control' 'native-probe-run'
Step 'Click' '02-first-probe' 'native-probe-run'
Reveal-Probe '03-result-visible' 'native-probe-success'
Wait '03-first-result' 'native-probe-success' '^TDLib 1\.8\.68 · 本地回调与关闭通过$'
Reveal-Probe '03-scope-visible' 'native-probe-scope'
Step 'Dump' '03-first-result'
Check 'Real x86_64 TDLib replies through the native bridge and closes before success' '03-first-result' {param($n) @($n|Where-Object {$_.id -eq 'native-probe-success' -and $_.text -eq 'TDLib 1.8.68 · 本地回调与关闭通过'}).Count -eq 1}
Check 'Runtime commit matches the pinned source used by this application' '03-first-result' {param($n) @($n|Where-Object {$_.id -eq 'native-probe-commit' -and $_.text -eq 'c15d3f5a5de6e3ba5839822c451152e5e18bb700'}).Count -eq 1}
Check 'A local probe explicitly leaves login and network unverified' '03-first-result' {param($n) @($n|Where-Object {$_.id -eq 'native-probe-scope' -and $_.text -eq '尚未设置登录参数；真实账号与网络收发仍待验证。'}).Count -eq 1}
Check 'No API credentials are entered for the native library probe' '03-first-result' {param($n) @($n|Where-Object {$_.type -eq 'TextInput' -and $_.text}).Count -eq 0}
Capture 'native-tdlib-first-probe'
Reveal-Probe '04-run-visible' 'native-probe-run' $false
Step 'Click' '04-second-probe' 'native-probe-run'
Reveal-Probe '05-result-visible' 'native-probe-success'
Wait '05-second-result' 'native-probe-success' '^TDLib 1\.8\.68 · 本地回调与关闭通过$'
Check 'A second native client starts after the first close completes' '05-second-result' {param($n) @($n|Where-Object {$_.id -eq 'native-probe-success'}).Count -eq 1}
Check 'Successful cleanup enables another check with no retained error' '05-second-result' {param($n) @($n|Where-Object {$_.id -eq 'native-probe-run' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'native-probe-error'}).Count -eq 0}
for($attempt=0;$attempt -lt 6;$attempt++){
  Step 'Dump' "06-demo-entry-$attempt"
  if(Nodes "06-demo-entry-$attempt"|Where-Object {$_.text -eq '体验离线演示' -and $_.visible -eq 'true'}){break}
  & $hdcPath -t $Device shell uitest uiInput swipe 700 900 700 2250 600|Out-Null
}
Step 'Click' '07-demo' '' '体验离线演示'
Wait '08-demo-list' 'open-global-search'
Check 'Offline demo remains available in the TDLib package after repeated probes' '08-demo-list' {param($n) @($n|Where-Object {$_.text -eq '离线演示'}).Count -ge 1 -and @($n|Where-Object {$_.id -eq 'native-probe-success'}).Count -eq 0}
Step 'Click' '09-demo-chat' 'chat-row-1'
Input-Field '10-demo-input' '' 'Native_probe_demo_text' 'TextArea'
Step 'Click' '11-demo-send' '' '发送'
Wait '13-demo-sent' '' '^Native_probe_demo_text$'
Check 'Offline demo still sends its synthetic message exactly once after native cleanup' '13-demo-sent' {param($n) @($n|Where-Object {$_.type -eq 'Text' -and $_.text -eq 'Native_probe_demo_text'}).Count -eq 1 -and @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq ''}).Count -eq 1}
Step 'Click' '14-demo-list' 'chat-back'
Step 'Click' '15-disconnect' '' '断开'
Wait '16-welcome-returned' '' '^体验离线演示$'
Check 'Disconnecting the synthetic service returns to the login entry' '16-welcome-returned' {param($n) @($n|Where-Object {$_.id -eq 'open-global-search'}).Count -eq 0}
Reveal-Probe '17-probe-after-demo' 'native-probe-run'
Step 'Click' '18-third-probe' 'native-probe-run'
Reveal-Probe '19-result-visible' 'native-probe-success'
Wait '19-final-result' 'native-probe-success' '^TDLib 1\.8\.68 · 本地回调与关闭通过$'
Reveal-Probe '19-scope-visible' 'native-probe-scope'
Step 'Dump' '19-final-result'
Check 'A real native client can be recreated after leaving the offline service' '19-final-result' {param($n) @($n|Where-Object {$_.id -eq 'native-probe-success'}).Count -eq 1}
Check 'Final runtime provenance stays pinned with no probe error' '19-final-result' {param($n) @($n|Where-Object {$_.id -eq 'native-probe-commit' -and $_.text -eq 'c15d3f5a5de6e3ba5839822c451152e5e18bb700'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'native-probe-error'}).Count -eq 0}
Check 'Credentials remain empty through repeated native and synthetic client transitions' '19-final-result' {param($n) @($n|Where-Object {$_.type -eq 'TextInput' -and $_.text}).Count -eq 0}
Capture 'native-tdlib-after-demo'
Finish-Report 'Actual OHOS x86_64 TDLib 1.8.68 loaded, sent metadata requests, returned callbacks with exact pinned commit and closed; three fresh clients and transitions through synthetic demo/send/disconnect verified. No API credentials or TDLib parameters sent. Real Telegram authentication, network and messaging are untested; demo messages are synthetic.'
