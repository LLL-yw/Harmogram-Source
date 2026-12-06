#requires -Version 7.0
$ErrorActionPreference='Stop'
Set-Location ([IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..')))
$version='0.100.0';$resultFile='dist/runtime-tests/verify-candidate-0.100-result.json'
try {
 ./scripts/test-poll-recovery-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/poll-recovery-0.100.0-final *> dist/runtime-tests/poll-recovery-0.100.0-driver.log
 ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/poll-recovery-0.100.0-final -BlackLabels @() -OrdinaryLabels @('poll-recovery-unconfirmed','poll-recovery-restored','poll-recovery-acknowledged')
 ./scripts/test-music-privacy-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/music-privacy-0.100.0-final *> dist/runtime-tests/music-privacy-0.100.0-driver.log
 ./scripts/test-native-tdlib-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/native-tdlib-0.100.0-final *> dist/runtime-tests/native-tdlib-0.100.0-driver.log
 & node scripts/validate-release-0.100.mjs *> dist/runtime-tests/verify-candidate-0.100-validation.log
 if($LASTEXITCODE -ne 0){throw '0.100 evidence validation failed'}
 @{version=$version;passed=$true;recorded=$false;status='59 native checks complete; actual folder screenshot review required before promotion';finishedAtUtc=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json|Set-Content -Encoding utf8 $resultFile
}catch{
 @{version=$version;passed=$false;recorded=$false;error=$_.Exception.Message;finishedAtUtc=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json|Set-Content -Encoding utf8 $resultFile
 throw
}
