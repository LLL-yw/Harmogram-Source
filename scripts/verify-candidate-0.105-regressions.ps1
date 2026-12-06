#requires -Version 7.0
param([switch]$SkipCompletedForward)
$ErrorActionPreference='Stop'
Set-Location ([IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..')))
$version='0.105.0';$resultFile='dist/runtime-tests/verify-candidate-0.105-result.json'
try {
 ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/ordinary-receipt-0.105.0-final -BlackLabels @() -OrdinaryLabels @('ordinary-receipt-kept','ordinary-receipt-reopened','ordinary-receipt-normal')
 if (!$SkipCompletedForward) {
 ./scripts/test-forward-options-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/forward-options-0.105.0-final *> dist/runtime-tests/forward-options-0.105.0-driver.log
 ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/forward-options-0.105.0-final -BlackLabels @() -OrdinaryLabels @('forward-copy-confirmation','forward-caption-removed','forward-bulk-copies')
 }
 ./scripts/test-topic-sending-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/topic-sending-0.105.0-final *> dist/runtime-tests/topic-sending-0.105.0-driver.log
 ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/topic-sending-0.105.0-final -BlackLabels @() -OrdinaryLabels @('topic-text-submitted','topic-closed-read-only')
 ./scripts/test-music-privacy-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/music-privacy-0.105.0-final *> dist/runtime-tests/music-privacy-0.105.0-driver.log
 ./scripts/test-native-tdlib-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/native-tdlib-0.105.0-final *> dist/runtime-tests/native-tdlib-0.105.0-driver.log
 & node scripts/validate-release-0.105.mjs *> dist/runtime-tests/verify-candidate-0.105-validation.log
 if($LASTEXITCODE -ne 0){throw '0.105 evidence validation failed'}
 @{version=$version;passed=$true;recorded=$false;status='66 native checks complete; new receipt captures still require actual visual review';finishedAtUtc=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json|Set-Content -Encoding utf8 $resultFile
}catch{
 @{version=$version;passed=$false;recorded=$false;error=$_.Exception.Message;finishedAtUtc=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json|Set-Content -Encoding utf8 $resultFile
 throw
}
