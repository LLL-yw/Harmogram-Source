#requires -Version 7.0
# Bounded one-time QA continuation. Waits for the prior local validation helper, never schedules a task.
param([int]$TimeoutMinutes=45)
$ErrorActionPreference='Stop'
Set-Location ([IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..')))
$deadline=[DateTime]::UtcNow.AddMinutes($TimeoutMinutes)
$resultFile='dist/runtime-tests/verify-candidate-0.89-result.json'
try {
  while($true){
    if([DateTime]::UtcNow -ge $deadline){throw 'Prior 0.88 completion evidence was not ready before bounded timeout'}
    if(Test-Path -LiteralPath 'dist/runtime-tests/finish-candidate-0.88-result.json'){
      $prior=Get-Content dist/runtime-tests/finish-candidate-0.88-result.json -Raw|ConvertFrom-Json
      if(!$prior.passed){throw 'Prior 0.88 validation failed or timed out; do not start another HDC sequence'}
      break
    }
    Start-Sleep -Seconds 3
  }
  foreach($target in @('x86_64-demo','x86_64-tdlib','arm64')){
    $manifest=Get-Content "dist/Harmogram-0.89.0-$target-unsigned.manifest.json" -Raw|ConvertFrom-Json
    if($manifest.moduleJson.app.versionName -ne '0.89.0' -or $manifest.moduleJson.app.versionCode -ne 90){throw 'Final 0.89 target is missing'}
  }
  Start-Sleep -Seconds 2
  $glyphPython='C:\Users\30977\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe'
  ./scripts/test-expandable-quote-emulator.ps1 *> dist/runtime-tests/expandable-quote-0.89.0-driver.log
  ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/expandable-quote-0.89.0-final -BlackLabels @() -OrdinaryLabels @('expandable-collapsed','expandable-first','expandable-both')
  ./scripts/test-block-quote-emulator.ps1 -Version 0.89.0 -OutputDirectory dist/runtime-tests/block-quote-0.89.0-final *> dist/runtime-tests/block-quote-0.89.0-driver.log
  ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/block-quote-0.89.0-final -BlackLabels @() -OrdinaryLabels @('block-quote-preview','block-quote-bold','block-quote-sent','block-quote-code')
  & $glyphPython scripts/inspect-quote-screenshots.py dist/runtime-tests/block-quote-0.89.0-final
  if($LASTEXITCODE -ne 0){throw 'Quote glyph comparison failed'}
  ./scripts/test-inline-code-emulator.ps1 -Version 0.89.0 -OutputDirectory dist/runtime-tests/inline-code-0.89.0-final *> dist/runtime-tests/inline-code-0.89.0-driver.log
  ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/inline-code-0.89.0-final -BlackLabels @() -OrdinaryLabels @('inline-plain-preview','inline-code-preview')
  & $glyphPython scripts/inspect-inline-code-screenshots.py dist/runtime-tests/inline-code-0.89.0-final
  if($LASTEXITCODE -ne 0){throw 'Inline glyph comparison failed'}
  ./scripts/test-poll-creation-emulator.ps1 -Version 0.89.0 -OutputDirectory dist/runtime-tests/poll-creation-0.89.0-final *> dist/runtime-tests/poll-creation-0.89.0-driver.log
  ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/poll-creation-0.89.0-final -BlackLabels @() -OrdinaryLabels @('poll-create-review','poll-create-generated','poll-create-chat')
  ./scripts/test-music-privacy-emulator.ps1 -Version 0.89.0 -OutputDirectory dist/runtime-tests/music-privacy-0.89.0-final *> dist/runtime-tests/music-privacy-0.89.0-driver.log
  ./scripts/test-native-tdlib-emulator.ps1 -Version 0.89.0 -OutputDirectory dist/runtime-tests/native-tdlib-0.89.0-final *> dist/runtime-tests/native-tdlib-0.89.0-driver.log
  & node scripts/validate-release-0.89.mjs *> dist/runtime-tests/verify-candidate-0.89-validation.log
  if($LASTEXITCODE -ne 0){throw '0.89 release evidence failed validation'}
  @{version='0.89.0';passed=$true;recorded=$false;status='70 native checks complete; visually inspect folding screenshots, then validate --reviewed and record';finishedAtUtc=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json|Set-Content -Encoding utf8 $resultFile
}catch{
  @{version='0.89.0';passed=$false;recorded=$false;error=$_.Exception.Message;finishedAtUtc=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json|Set-Content -Encoding utf8 $resultFile
  throw
}
