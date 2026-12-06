#requires -Version 7.0
$ErrorActionPreference='Stop'
Set-Location ([IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..')))
$resultFile='dist/runtime-tests/verify-candidate-0.109-result.json';$version='0.109.0'
try {
 ./scripts/test-scheduled-queue-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/scheduled-queue-0.109.0-final *> dist/runtime-tests/scheduled-queue-0.109.0-driver.log
 ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/scheduled-queue-0.109.0-final -BlackLabels @('scheduled-queue-protected') -OrdinaryLabels @('scheduled-queue-known','scheduled-queue-unknown','scheduled-queue-empty','scheduled-queue-released')
 ./scripts/test-scheduled-cancel-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/scheduled-cancel-0.109.0-final *> dist/runtime-tests/scheduled-cancel-0.109.0-driver.log
 ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/scheduled-cancel-0.109.0-final -BlackLabels @('scheduled-cancel-protected') -OrdinaryLabels @('scheduled-cancel-review','scheduled-cancel-removed','scheduled-cancel-remaining','scheduled-cancel-released')
 ./scripts/test-topic-sending-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/topic-sending-0.109.0-final *> dist/runtime-tests/topic-sending-0.109.0-driver.log
 ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/topic-sending-0.109.0-final -BlackLabels @() -OrdinaryLabels @('topic-text-submitted','topic-closed-read-only')
 ./scripts/test-music-privacy-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/music-privacy-0.109.0-final *> dist/runtime-tests/music-privacy-0.109.0-driver.log
 ./scripts/test-native-tdlib-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/native-tdlib-0.109.0-final *> dist/runtime-tests/native-tdlib-0.109.0-driver.log
 & node scripts/validate-release-0.109.mjs *> dist/runtime-tests/verify-candidate-0.109-validation.log
 if($LASTEXITCODE -ne 0){throw '0.109 evidence validation failed'}
 @{version=$version;passed=$true;recorded=$false;status='73 native checks complete; inspect ten new queue and cancellation captures before promotion';finishedAtUtc=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json|Set-Content -Encoding utf8 $resultFile
}catch{
 @{version=$version;passed=$false;recorded=$false;error=$_.Exception.Message;finishedAtUtc=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json|Set-Content -Encoding utf8 $resultFile
 throw
}
