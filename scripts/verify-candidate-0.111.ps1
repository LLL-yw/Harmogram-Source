#requires -Version 7.0
param([int]$TimeoutMinutes=40)
$ErrorActionPreference='Stop'
Set-Location ([IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..')))
$started=[DateTime]::UtcNow;$deadline=$started.AddMinutes($TimeoutMinutes);$previous='dist/runtime-tests/verify-candidate-0.110-result.json';$ready='dist/runtime-tests/ready-0.111.0.json';$resultFile='dist/runtime-tests/verify-candidate-0.111-result.json';$version='0.111.0'
try {
 while($true){
  if([DateTime]::UtcNow -ge $deadline){throw 'Bounded wait for prior HDC and final SDK timed out'}
  $nativeReady=$false
  if(Test-Path -LiteralPath $previous){$r=Get-Content $previous -Raw|ConvertFrom-Json;if($r.passed){$nativeReady=$true}elseif((Get-Item -LiteralPath $previous).LastWriteTimeUtc -gt $started){throw "Previous QA failed: $($r.error)"}}
  if($nativeReady -and (Test-Path -LiteralPath $ready)){break}
  Start-Sleep -Seconds 3
 }
 ./scripts/test-scheduled-filter-emulator.ps1 *> dist/runtime-tests/scheduled-filter-0.111.0-driver.log
 ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/scheduled-filter-0.111.0-final -BlackLabels @('scheduled-filter-protected') -OrdinaryLabels @('scheduled-filter-unknown','scheduled-filter-empty','scheduled-filter-after-cancel','scheduled-filter-restored','scheduled-filter-released')
 ./scripts/test-ordinary-receipt-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/ordinary-receipt-0.111.0-final *> dist/runtime-tests/ordinary-receipt-0.111.0-driver.log
 ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/ordinary-receipt-0.111.0-final -BlackLabels @() -OrdinaryLabels @('ordinary-receipt-kept','ordinary-receipt-reopened','ordinary-receipt-normal')
 ./scripts/test-scheduled-cancel-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/scheduled-cancel-0.111.0-final *> dist/runtime-tests/scheduled-cancel-0.111.0-driver.log
 ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/scheduled-cancel-0.111.0-final -BlackLabels @('scheduled-cancel-protected') -OrdinaryLabels @('scheduled-cancel-review','scheduled-cancel-removed','scheduled-cancel-remaining','scheduled-cancel-released')
 ./scripts/test-music-privacy-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/music-privacy-0.111.0-final *> dist/runtime-tests/music-privacy-0.111.0-driver.log
 ./scripts/test-native-tdlib-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/native-tdlib-0.111.0-final *> dist/runtime-tests/native-tdlib-0.111.0-driver.log
 & node scripts/validate-release-0.111.mjs *> dist/runtime-tests/verify-candidate-0.111-validation.log
 if($LASTEXITCODE -ne 0){throw '0.111 evidence validation failed'}
 @{version=$version;passed=$true;recorded=$false;status='72 native checks complete; inspect nine new filter/receipt captures before promotion';finishedAtUtc=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json|Set-Content -Encoding utf8 $resultFile
}catch{
 @{version=$version;passed=$false;recorded=$false;error=$_.Exception.Message;finishedAtUtc=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json|Set-Content -Encoding utf8 $resultFile
 throw
}
