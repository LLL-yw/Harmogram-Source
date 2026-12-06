#requires -Version 7.0
$ErrorActionPreference='Stop'
Set-Location ([IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..')))
$version='0.102.0';$resultFile='dist/runtime-tests/verify-candidate-0.102-result.json'
try {
 ./scripts/test-folder-filter-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/folder-filter-0.102.0-final *> dist/runtime-tests/folder-filter-0.102.0-driver.log
 ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/folder-filter-0.102.0-final -BlackLabels @('filter-protected-empty') -OrdinaryLabels @('filter-directory-empty','filter-directory-rounded','filter-work-match','filter-released-directory')
 ./scripts/test-music-privacy-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/music-privacy-0.102.0-final *> dist/runtime-tests/music-privacy-0.102.0-driver.log
 ./scripts/test-native-tdlib-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/native-tdlib-0.102.0-final *> dist/runtime-tests/native-tdlib-0.102.0-driver.log
 & node scripts/validate-release-0.102.mjs *> dist/runtime-tests/verify-candidate-0.102-validation.log
 if($LASTEXITCODE -ne 0){throw '0.102 evidence validation failed'}
 @{version=$version;passed=$true;recorded=$false;status='58 native checks complete; actual return screenshots/keyboard release review required';finishedAtUtc=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json|Set-Content -Encoding utf8 $resultFile
}catch{
 @{version=$version;passed=$false;recorded=$false;error=$_.Exception.Message;finishedAtUtc=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json|Set-Content -Encoding utf8 $resultFile
 throw
}
