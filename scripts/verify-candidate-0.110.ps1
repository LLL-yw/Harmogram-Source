#requires -Version 7.0
param([int]$TimeoutMinutes=30)
$ErrorActionPreference='Stop'
Set-Location ([IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..')))
$deadline=[DateTime]::UtcNow.AddMinutes($TimeoutMinutes);$previous='dist/runtime-tests/verify-candidate-0.109-result.json';$resultFile='dist/runtime-tests/verify-candidate-0.110-result.json';$version='0.110.0'
try {
 while($true){if([DateTime]::UtcNow -ge $deadline){throw 'Bounded wait for prior HDC timed out'};if(Test-Path -LiteralPath $previous){$r=Get-Content $previous -Raw|ConvertFrom-Json;if(!$r.passed){throw "Previous QA failed: $($r.error)"};break};Start-Sleep -Seconds 3}
 ./scripts/test-folder-rename-emulator.ps1 *> dist/runtime-tests/folder-rename-0.110.0-driver.log
 ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/folder-rename-0.110.0-final -BlackLabels @() -OrdinaryLabels @('folder-rename-invalid','folder-rename-review','folder-rename-accepted','folder-rename-members','folder-rename-own-metadata','folder-rename-released')
 ./scripts/test-folder-return-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/folder-return-0.110.0-final *> dist/runtime-tests/folder-return-0.110.0-driver.log
 ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/folder-return-0.110.0-final -BlackLabels @('folder-return-protected-chat','folder-return-protected-restored') -OrdinaryLabels @('folder-return-entry','folder-return-filter-restored','folder-return-work-restored','folder-return-released-directory')
 ./scripts/test-scheduled-cancel-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/scheduled-cancel-0.110.0-final *> dist/runtime-tests/scheduled-cancel-0.110.0-driver.log
 ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/scheduled-cancel-0.110.0-final -BlackLabels @('scheduled-cancel-protected') -OrdinaryLabels @('scheduled-cancel-review','scheduled-cancel-removed','scheduled-cancel-remaining','scheduled-cancel-released')
 ./scripts/test-music-privacy-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/music-privacy-0.110.0-final *> dist/runtime-tests/music-privacy-0.110.0-driver.log
 ./scripts/test-native-tdlib-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/native-tdlib-0.110.0-final *> dist/runtime-tests/native-tdlib-0.110.0-driver.log
 & node scripts/validate-release-0.110.mjs *> dist/runtime-tests/verify-candidate-0.110-validation.log
 if($LASTEXITCODE -ne 0){throw '0.110 evidence validation failed'}
 @{version=$version;passed=$true;recorded=$false;status='78 native checks complete; inspect six new rename captures before promotion';finishedAtUtc=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json|Set-Content -Encoding utf8 $resultFile
}catch{
 @{version=$version;passed=$false;recorded=$false;error=$_.Exception.Message;finishedAtUtc=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json|Set-Content -Encoding utf8 $resultFile
 throw
}
