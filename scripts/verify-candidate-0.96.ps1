#requires -Version 7.0
$ErrorActionPreference='Stop'
Set-Location ([IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..')))
$version='0.96.0';$resultFile='dist/runtime-tests/verify-candidate-0.96-result.json'
try {
 $storage=Get-Content dist/runtime-tests/poll-storage-0.96.0-final/ui-checks.json -Raw|ConvertFrom-Json
 if(!$storage.passed -or $storage.total -ne 14){throw 'Completed native storage diagnostic is required before serial regressions'}
 ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/poll-storage-0.96.0-final -BlackLabels @() -OrdinaryLabels @('poll-storage-written','poll-storage-restored','poll-storage-cleared')
 ./scripts/test-poll-multiple-quiz-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/poll-multiple-quiz-0.96.0-final *> dist/runtime-tests/poll-multiple-quiz-0.96.0-driver.log
 ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/poll-multiple-quiz-0.96.0-final -BlackLabels @() -OrdinaryLabels @('multiple-quiz-review','multiple-quiz-generated','multiple-quiz-hidden','multiple-quiz-results')
 ./scripts/test-poll-creation-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/poll-creation-0.96.0-final *> dist/runtime-tests/poll-creation-0.96.0-driver.log
 ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/poll-creation-0.96.0-final -BlackLabels @() -OrdinaryLabels @('poll-create-review','poll-create-generated','poll-create-chat')
 ./scripts/test-composer-format-layout-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/composer-format-layout-0.96.0-final *> dist/runtime-tests/composer-format-layout-0.96.0-driver.log
 ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/composer-format-layout-0.96.0-final -BlackLabels @() -OrdinaryLabels @('format-long-plain','format-long-bold','format-long-folded','format-long-expanded')
 ./scripts/test-music-privacy-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/music-privacy-0.96.0-final *> dist/runtime-tests/music-privacy-0.96.0-driver.log
 ./scripts/test-native-tdlib-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/native-tdlib-0.96.0-final *> dist/runtime-tests/native-tdlib-0.96.0-driver.log
 & node scripts/validate-release-0.96.mjs *> dist/runtime-tests/verify-candidate-0.96-validation.log
 if($LASTEXITCODE -ne 0){throw '0.96 evidence validation failed'}
 @{version=$version;passed=$true;recorded=$false;status='79 native checks complete; inspect independent storage screenshots before --reviewed and record';finishedAtUtc=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json|Set-Content -Encoding utf8 $resultFile
}catch{
 @{version=$version;passed=$false;recorded=$false;error=$_.Exception.Message;finishedAtUtc=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json|Set-Content -Encoding utf8 $resultFile
 throw
}
