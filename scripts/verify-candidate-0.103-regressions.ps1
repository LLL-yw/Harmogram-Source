#requires -Version 7.0
$ErrorActionPreference='Stop'
Set-Location ([IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..')))
$version='0.103.0';$resultFile='dist/runtime-tests/verify-candidate-0.103-result.json'
try {
 ./scripts/test-chat-folders-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/chat-folders-0.103.0-final *> dist/runtime-tests/chat-folders-0.103.0-driver.log
 ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/chat-folders-0.103.0-final -BlackLabels @('folders-protected') -OrdinaryLabels @('folders-directory','folders-work','folders-empty','folders-released-directory','folders-restored-work')
 ./scripts/test-music-privacy-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/music-privacy-0.103.0-final *> dist/runtime-tests/music-privacy-0.103.0-driver.log
 ./scripts/test-native-tdlib-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/native-tdlib-0.103.0-final *> dist/runtime-tests/native-tdlib-0.103.0-driver.log
 & node scripts/validate-release-0.103.mjs *> dist/runtime-tests/verify-candidate-0.103-validation.log
 if($LASTEXITCODE -ne 0){throw '0.103 evidence validation failed'}
 @{version=$version;passed=$true;recorded=$false;status='55 native checks complete; actual rule card review required';finishedAtUtc=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json|Set-Content -Encoding utf8 $resultFile
}catch{
 @{version=$version;passed=$false;recorded=$false;error=$_.Exception.Message;finishedAtUtc=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json|Set-Content -Encoding utf8 $resultFile
 throw
}
