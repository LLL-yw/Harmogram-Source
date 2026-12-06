#requires -Version 7.0
param([int]$TimeoutMinutes=30)
$ErrorActionPreference='Stop'
Set-Location ([IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..')))
$started=[DateTime]::UtcNow;$deadline=$started.AddMinutes($TimeoutMinutes);$previous='dist/runtime-tests/verify-candidate-0.105-result.json';$ready='dist/runtime-tests/ready-0.107.0.json';$resultFile='dist/runtime-tests/verify-candidate-0.107-result.json';$version='0.107.0'
try {
 while($true){
  if([DateTime]::UtcNow -ge $deadline){throw 'Bounded wait for prior HDC and final SDK timed out'}
  $nativeReady=$false
  if((Test-Path -LiteralPath $previous) -and (Get-Item -LiteralPath $previous).LastWriteTimeUtc -gt $started){$r=Get-Content $previous -Raw|ConvertFrom-Json;if(!$r.passed){throw "Previous QA failed: $($r.error)"};$nativeReady=$true}
  if($nativeReady -and (Test-Path -LiteralPath $ready)){break}
  Start-Sleep -Seconds 3
 }
 ./scripts/test-scheduled-queue-emulator.ps1 -Version $version *> dist/runtime-tests/scheduled-queue-0.107.0-driver.log
 ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/scheduled-queue-0.107.0-final -BlackLabels @('scheduled-queue-protected') -OrdinaryLabels @('scheduled-queue-known','scheduled-queue-unknown','scheduled-queue-empty','scheduled-queue-released')
 ./scripts/test-scheduled-cancel-emulator.ps1 -Version $version *> dist/runtime-tests/scheduled-cancel-0.107.0-driver.log
 ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/scheduled-cancel-0.107.0-final -BlackLabels @('scheduled-cancel-protected') -OrdinaryLabels @('scheduled-cancel-review','scheduled-cancel-removed','scheduled-cancel-remaining','scheduled-cancel-released')
 ./scripts/test-topic-sending-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/topic-sending-0.107.0-final *> dist/runtime-tests/topic-sending-0.107.0-driver.log
 ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/topic-sending-0.107.0-final -BlackLabels @() -OrdinaryLabels @('topic-text-submitted','topic-closed-read-only')
 ./scripts/test-music-privacy-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/music-privacy-0.107.0-final *> dist/runtime-tests/music-privacy-0.107.0-driver.log
 ./scripts/test-native-tdlib-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/native-tdlib-0.107.0-final *> dist/runtime-tests/native-tdlib-0.107.0-driver.log
 & node scripts/validate-release-0.107.mjs *> dist/runtime-tests/verify-candidate-0.107-validation.log
 if($LASTEXITCODE -ne 0){throw '0.107 evidence validation failed'}
 @{version=$version;passed=$true;recorded=$false;status='71 native checks complete; inspect ten new queue and cancellation captures before promotion';finishedAtUtc=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json|Set-Content -Encoding utf8 $resultFile
}catch{
 @{version=$version;passed=$false;recorded=$false;error=$_.Exception.Message;finishedAtUtc=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json|Set-Content -Encoding utf8 $resultFile
 throw
}
