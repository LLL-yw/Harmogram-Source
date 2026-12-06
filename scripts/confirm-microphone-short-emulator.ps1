#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/microphone-short-0.75.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.75.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
$authorizationPath=Join-Path $workspacePath 'dist/runtime-tests/microphone-capture-authorization-20261019.json'
if(Test-Path -LiteralPath $authorizationPath){throw 'The authorized capture has already been attempted; never repeat it.'}
Step 'Dump' '07-confirm-preflight'
$n=Nodes '07-confirm-preflight'
if(@($n|Where-Object {$_.id -eq 'voice-record-short-confirm' -and $_.visible -eq 'true' -and $_.enabled -eq 'true'}).Count -ne 1 -or @($n|Where-Object {$_.id -eq 'voice-record-status' -and $_.text -eq '短录已就绪，尚未采集'}).Count -ne 1){throw 'Prepared-but-not-started short recorder required'}
$appPid=((& $hdcPath -t $Device shell 'pidof com.example.harmogram') -join '').Trim()
if($appPid -notmatch '^\d+$'){throw 'One app process required'}
& $hdcPath -t $Device shell 'hidumper -s PlayerDistributedService -a recorder'|Set-Content -Encoding utf8 "$outputPath/07-native-cap-confirmed.log"
$dump=Get-Content "$outputPath/07-native-cap-confirmed.log" -Raw
if(([regex]::Matches($dump,'In RecorderServer::DumpInfo')).Count -ne 1 -or $dump -notmatch "#0: pid = $appPid\b" -or $dump -notmatch 'RecorderServer current state is: 2\b' -or $dump -notmatch 'RecorderServer maxDuration is: 2\b' -or $dump -notmatch 'RecorderServer audioSampleRate is: 48000\b' -or $dump -notmatch 'RecorderServer audioChannel is: 1\b'){throw 'Actual owned native recorder cap/state/audio parameters do not match'}
$record=@{attemptedAtUtc=[DateTime]::UtcNow.ToString('o');version=$Version;packageSha256=$manifest.sha256;authorization='User explicitly allowed at most three seconds locally, no sending.';nativeCapSeconds=2;nativeServerReadbackBeforeStart=$true;nativeServerPid=$appPid;nativeServerEvidenceSha256=(Get-FileHash "$outputPath/07-native-cap-confirmed.log" -Algorithm SHA256).Hash.ToLowerInvariant();automaticRetryAllowed=$false;directory=$OutputDirectory}|ConvertTo-Json -Depth 4
$stream=[IO.File]::Open($authorizationPath,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write)
try{$bytes=[Text.Encoding]::UTF8.GetBytes($record);$stream.Write($bytes,0,$bytes.Length)}finally{$stream.Dispose()}
Copy-Item -LiteralPath $authorizationPath -Destination "$outputPath/capture-attempt.json"
Step 'Click' '07-single-capture-confirm' 'voice-record-short-confirm'
Step 'Dump' '07-capture-result'
Write-Host 'The sole authorized two-second native capture was confirmed. Never click any microphone start control again.'
