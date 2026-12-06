#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/microphone-short-0.75.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.75.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
$authorizationPath=Join-Path $workspacePath 'dist/runtime-tests/microphone-capture-authorization-20261019.json'
if(Test-Path -LiteralPath $authorizationPath){throw 'This one-shot microphone authorization already has an attempt. Do not capture again.'}
Start-App
Step 'Click' '03-source' 'chat-row-1';Input-Field '04-caption' '' 'Microphone_local_only' 'TextArea'
Step 'Dump' '04a-keyboard' '' '' '';if((Nodes '04a-keyboard')|Where-Object {$_.bundleName -eq 'com.huawei.hmos.inputmethod' -and $_.visible -eq 'true'}){Step 'Back' '04b-dismiss-keyboard'}
Step 'Click' '05-menu' '' '+';Step 'Click' '05-recorder' 'open-voice-recorder';Wait '05-idle' 'voice-record-short' '^本地短录测试（2 秒）$'
$before=@((& $hdcPath -t $Device shell 'ls /data/app/el2/100/base/com.example.harmogram/haps/entry/files/outgoing')|ForEach-Object {$_.Trim()}|Where-Object {$_ -match '^\d+-\d+-voice-note\.m4a$'})
$cacheBefore=@((& $hdcPath -t $Device shell 'ls /data/app/el2/100/base/com.example.harmogram/haps/entry/cache')|ForEach-Object {$_.Trim()}|Where-Object {$_ -match '^harmogram-voice-\d+-\d+\.m4a$'})
@{outgoing=$before;cache=$cacheBefore}|ConvertTo-Json -Depth 4|Set-Content -Encoding utf8 "$outputPath/05-file-baseline.json"
# Preparing does not call native start. Actual capture requires a second explicit
# action after inspecting the native server, and a separate one-shot record.
@{preparedAtUtc=[DateTime]::UtcNow.ToString('o');version=$Version;packageSha256=$manifest.sha256;nativeCapSeconds=2;captureStarted=$false;authorization='User allowed at most three seconds locally, never send.';nativeServerReadbackRequired=$true}|ConvertTo-Json|Set-Content -Encoding utf8 "$outputPath/capture-preparation.json"
Step 'Click' '06-short-prepare' 'voice-record-short'
Wait '07-prepared-no-capture' 'voice-record-short-confirm' '^开始 2 秒短录$'
& $hdcPath -t $Device shell 'pidof com.example.harmogram'|Set-Content -Encoding utf8 "$outputPath/07-app-pid.log"
& $hdcPath -t $Device shell 'hidumper -s PlayerDistributedService'|Set-Content -Encoding utf8 "$outputPath/07-native-prepared.log"
Write-Host 'Prepared only, no native start. Inspect actual RecorderServer cap and state before the separate capture confirmation.'
