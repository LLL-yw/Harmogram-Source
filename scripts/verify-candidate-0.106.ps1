#requires -Version 7.0
param([int]$TimeoutMinutes=30)
$ErrorActionPreference='Stop'
Set-Location ([IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..')))
$started=[DateTime]::UtcNow;$deadline=$started.AddMinutes($TimeoutMinutes);$previous='dist/runtime-tests/verify-candidate-0.105-result.json';$resultFile='dist/runtime-tests/verify-candidate-0.106-result.json';$version='0.106.0'
try {
 while($true){
  if([DateTime]::UtcNow -ge $deadline){throw 'Bounded wait for prior native QA timed out'}
  if((Test-Path -LiteralPath $previous) -and (Get-Item -LiteralPath $previous).LastWriteTimeUtc -gt $started){$r=Get-Content $previous -Raw|ConvertFrom-Json;if(!$r.passed){throw "Previous QA failed: $($r.error)"};break}
  Start-Sleep -Seconds 3
 }
 ./scripts/test-scheduled-queue-emulator.ps1 -Version $version *> dist/runtime-tests/scheduled-queue-0.106.0-driver.log
 ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/scheduled-queue-0.106.0-final -BlackLabels @('scheduled-queue-protected') -OrdinaryLabels @('scheduled-queue-known','scheduled-queue-unknown','scheduled-queue-empty','scheduled-queue-released')
 ./scripts/test-ordinary-receipt-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/ordinary-receipt-0.106.0-final *> dist/runtime-tests/ordinary-receipt-0.106.0-driver.log
 ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/ordinary-receipt-0.106.0-final -BlackLabels @() -OrdinaryLabels @('ordinary-receipt-kept','ordinary-receipt-reopened','ordinary-receipt-normal')
 ./scripts/test-topic-search-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/topic-search-0.106.0-final *> dist/runtime-tests/topic-search-0.106.0-driver.log
 ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/topic-search-0.106.0-final -BlackLabels @() -OrdinaryLabels @('topic-search-results','topic-search-focused')
 ./scripts/test-music-privacy-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/music-privacy-0.106.0-final *> dist/runtime-tests/music-privacy-0.106.0-driver.log
 ./scripts/test-native-tdlib-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/native-tdlib-0.106.0-final *> dist/runtime-tests/native-tdlib-0.106.0-driver.log
 & node scripts/validate-release-0.106.mjs *> dist/runtime-tests/verify-candidate-0.106-validation.log
 if($LASTEXITCODE -ne 0){throw '0.106 evidence validation failed'}
 @{version=$version;passed=$true;recorded=$false;status='61 native checks complete; inspect five new queue captures before promotion';finishedAtUtc=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json|Set-Content -Encoding utf8 $resultFile
}catch{
 @{version=$version;passed=$false;recorded=$false;error=$_.Exception.Message;finishedAtUtc=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json|Set-Content -Encoding utf8 $resultFile
 throw
}
