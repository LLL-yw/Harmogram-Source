#requires -Version 7.0
$ErrorActionPreference='Stop'
Set-Location ([IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..')))
$version='0.104.0';$resultFile='dist/runtime-tests/verify-candidate-0.104-result.json'
try {
 ./scripts/test-search-read-emulator.ps1 -Version $version -Device '127.0.0.1:5555' -OutputDirectory dist/runtime-tests/search-read-0.104.0-final *> dist/runtime-tests/search-read-0.104.0-driver.log
 ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/search-read-0.104.0-final -BlackLabels @() -OrdinaryLabels @('global-search-pagination','old-message-focused','private-read-receipts')
 ./scripts/test-topic-search-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/topic-search-0.104.0-final *> dist/runtime-tests/topic-search-0.104.0-driver.log
 ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/topic-search-0.104.0-final -BlackLabels @() -OrdinaryLabels @('topic-search-results','topic-search-focused')
 ./scripts/test-music-privacy-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/music-privacy-0.104.0-final *> dist/runtime-tests/music-privacy-0.104.0-driver.log
 ./scripts/test-native-tdlib-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/native-tdlib-0.104.0-final *> dist/runtime-tests/native-tdlib-0.104.0-driver.log
 & node scripts/validate-release-0.104.mjs *> dist/runtime-tests/verify-candidate-0.104-validation.log
 if($LASTEXITCODE -ne 0){throw '0.104 evidence validation failed'}
 @{version=$version;passed=$true;recorded=$false;status='63 native checks complete; inspect synthetic isolation history/repeat/preview captures';finishedAtUtc=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json|Set-Content -Encoding utf8 $resultFile
}catch{
 @{version=$version;passed=$false;recorded=$false;error=$_.Exception.Message;finishedAtUtc=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json|Set-Content -Encoding utf8 $resultFile
 throw
}
