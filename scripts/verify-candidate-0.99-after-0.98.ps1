#requires -Version 7.0
param([int]$TimeoutMinutes=75)
$ErrorActionPreference='Stop'
Set-Location ([IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..')))
$version='0.99.0';$resultFile='dist/runtime-tests/verify-candidate-0.99-result.json';$deadline=[DateTime]::UtcNow.AddMinutes($TimeoutMinutes)
try {
 while($true){
  if([DateTime]::UtcNow -ge $deadline){throw 'Prior 0.98 did not complete before bounded timeout'}
  if(Test-Path -LiteralPath 'dist/runtime-tests/verify-candidate-0.98-result.json'){$prior=Get-Content dist/runtime-tests/verify-candidate-0.98-result.json -Raw|ConvertFrom-Json;if($prior.passed -eq $false){throw 'Prior 0.98 failed; do not overlap HDC'};if($prior.passed -eq $true){break}}
  Start-Sleep -Seconds 3
 }
 ./scripts/test-poll-revotable-quiz-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/poll-revotable-quiz-0.99.0-final *> dist/runtime-tests/poll-revotable-quiz-0.99.0-driver.log
 ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/poll-revotable-quiz-0.99.0-final -BlackLabels @() -OrdinaryLabels @('revotable-quiz-review','revotable-quiz-warning','revotable-quiz-first-result','revotable-quiz-withdrawn','revotable-quiz-reanswered')
 ./scripts/test-poll-multiple-quiz-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/poll-multiple-quiz-0.99.0-final *> dist/runtime-tests/poll-multiple-quiz-0.99.0-driver.log
 ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/poll-multiple-quiz-0.99.0-final -BlackLabels @() -OrdinaryLabels @('multiple-quiz-review','multiple-quiz-generated','multiple-quiz-hidden','multiple-quiz-results')
 ./scripts/test-poll-quiz-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/poll-quiz-0.99.0-final *> dist/runtime-tests/poll-quiz-0.99.0-driver.log
 ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/poll-quiz-0.99.0-final -BlackLabels @() -OrdinaryLabels @('poll-quiz-hidden','poll-quiz-confirmation','poll-quiz-results','poll-quiz-ended')
 ./scripts/test-music-privacy-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/music-privacy-0.99.0-final *> dist/runtime-tests/music-privacy-0.99.0-driver.log
 ./scripts/test-native-tdlib-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/native-tdlib-0.99.0-final *> dist/runtime-tests/native-tdlib-0.99.0-driver.log
 & node scripts/validate-release-0.99.mjs *> dist/runtime-tests/verify-candidate-0.99-validation.log
 if($LASTEXITCODE -ne 0){throw '0.99 evidence validation failed'}
 @{version=$version;passed=$true;recorded=$false;status='71 native checks complete; inspect revotable quiz screenshots before --reviewed and record';finishedAtUtc=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json|Set-Content -Encoding utf8 $resultFile
}catch{
 @{version=$version;passed=$false;recorded=$false;error=$_.Exception.Message;finishedAtUtc=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json|Set-Content -Encoding utf8 $resultFile
 throw
}
