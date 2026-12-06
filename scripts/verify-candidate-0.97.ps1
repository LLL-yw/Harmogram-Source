#requires -Version 7.0
$ErrorActionPreference='Stop'
Set-Location ([IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..')))
$version='0.97.0';$resultFile='dist/runtime-tests/verify-candidate-0.97-result.json'
try {
 $recovery=Get-Content dist/runtime-tests/poll-recovery-0.97.0-final/ui-checks.json -Raw|ConvertFrom-Json
 if(!$recovery.passed -or $recovery.total -ne 16){throw 'Actual native production recovery16 must finish before serial regressions'}
 ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/poll-recovery-0.97.0-final -BlackLabels @() -OrdinaryLabels @('poll-recovery-unconfirmed','poll-recovery-restored','poll-recovery-acknowledged')
 ./scripts/test-poll-multiple-quiz-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/poll-multiple-quiz-0.97.0-final *> dist/runtime-tests/poll-multiple-quiz-0.97.0-driver.log
 ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/poll-multiple-quiz-0.97.0-final -BlackLabels @() -OrdinaryLabels @('multiple-quiz-review','multiple-quiz-generated','multiple-quiz-hidden','multiple-quiz-results')
 ./scripts/test-poll-quiz-creation-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/poll-quiz-creation-0.97.0-final *> dist/runtime-tests/poll-quiz-creation-0.97.0-driver.log
 ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/poll-quiz-creation-0.97.0-final -BlackLabels @() -OrdinaryLabels @('quiz-create-review','quiz-create-generated','quiz-create-hidden','quiz-create-results')
 ./scripts/test-poll-creation-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/poll-creation-0.97.0-final *> dist/runtime-tests/poll-creation-0.97.0-driver.log
 ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/poll-creation-0.97.0-final -BlackLabels @() -OrdinaryLabels @('poll-create-review','poll-create-generated','poll-create-chat')
 ./scripts/test-music-privacy-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/music-privacy-0.97.0-final *> dist/runtime-tests/music-privacy-0.97.0-driver.log
 ./scripts/test-native-tdlib-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/native-tdlib-0.97.0-final *> dist/runtime-tests/native-tdlib-0.97.0-driver.log
 & node scripts/validate-release-0.97.mjs *> dist/runtime-tests/verify-candidate-0.97-validation.log
 if($LASTEXITCODE -ne 0){throw '0.97 evidence validation failed'}
 @{version=$version;passed=$true;recorded=$false;status='88 native checks complete; inspect recovery screenshots before --reviewed and record';finishedAtUtc=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json|Set-Content -Encoding utf8 $resultFile
}catch{
 @{version=$version;passed=$false;recorded=$false;error=$_.Exception.Message;finishedAtUtc=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json|Set-Content -Encoding utf8 $resultFile
 throw
}
