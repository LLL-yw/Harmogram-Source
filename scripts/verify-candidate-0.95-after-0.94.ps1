#requires -Version 7.0
param([int]$TimeoutMinutes=75)
$ErrorActionPreference='Stop'
Set-Location ([IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..')))
$deadline=[DateTime]::UtcNow.AddMinutes($TimeoutMinutes);$version='0.95.0';$resultFile='dist/runtime-tests/verify-candidate-0.95-result.json'
try {
  while($true){
    if([DateTime]::UtcNow -ge $deadline){throw 'Prior 0.94 evidence was not ready before bounded timeout'}
    if(Test-Path -LiteralPath 'dist/runtime-tests/verify-candidate-0.94-result.json'){
      $prior=Get-Content dist/runtime-tests/verify-candidate-0.94-result.json -Raw|ConvertFrom-Json
      if($prior.passed -eq $false){throw 'Prior 0.94 validation failed; stop without overlapping HDC'}
      if($prior.passed -eq $true){break}
    }
    Start-Sleep -Seconds 3
  }
  foreach($target in @('x86_64-demo','x86_64-tdlib','arm64')){
    $m=Get-Content "dist/Harmogram-$version-$target-unsigned.manifest.json" -Raw|ConvertFrom-Json
    if($m.moduleJson.app.versionName -ne $version -or $m.moduleJson.app.versionCode -ne 96){throw 'Final version96 package missing'}
  }
  ./scripts/test-poll-multiple-quiz-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/poll-multiple-quiz-0.95.0-final *> dist/runtime-tests/poll-multiple-quiz-0.95.0-driver.log
  ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/poll-multiple-quiz-0.95.0-final -BlackLabels @() -OrdinaryLabels @('multiple-quiz-review','multiple-quiz-generated','multiple-quiz-hidden','multiple-quiz-results')
  ./scripts/test-poll-quiz-creation-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/poll-quiz-creation-0.95.0-final *> dist/runtime-tests/poll-quiz-creation-0.95.0-driver.log
  ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/poll-quiz-creation-0.95.0-final -BlackLabels @() -OrdinaryLabels @('quiz-create-review','quiz-create-generated','quiz-create-hidden','quiz-create-results')
  ./scripts/test-poll-creation-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/poll-creation-0.95.0-final *> dist/runtime-tests/poll-creation-0.95.0-driver.log
  ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/poll-creation-0.95.0-final -BlackLabels @() -OrdinaryLabels @('poll-create-review','poll-create-generated','poll-create-chat')
  ./scripts/test-poll-voter-profile-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/poll-voter-profile-0.95.0-final *> dist/runtime-tests/poll-voter-profile-0.95.0-driver.log
  ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/poll-voter-profile-0.95.0-final -BlackLabels @() -OrdinaryLabels @('voter-profile-list','voter-profile-verified','voter-profile-warnings')
  ./scripts/test-composer-format-layout-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/composer-format-layout-0.95.0-final *> dist/runtime-tests/composer-format-layout-0.95.0-driver.log
  ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/composer-format-layout-0.95.0-final -BlackLabels @() -OrdinaryLabels @('format-long-plain','format-long-bold','format-long-folded','format-long-expanded')
  ./scripts/test-poll-quiz-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/poll-quiz-0.95.0-final *> dist/runtime-tests/poll-quiz-0.95.0-driver.log
  ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/poll-quiz-0.95.0-final -BlackLabels @() -OrdinaryLabels @('poll-quiz-hidden','poll-quiz-confirmation','poll-quiz-results')
  ./scripts/test-music-privacy-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/music-privacy-0.95.0-final *> dist/runtime-tests/music-privacy-0.95.0-driver.log
  ./scripts/test-native-tdlib-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/native-tdlib-0.95.0-final *> dist/runtime-tests/native-tdlib-0.95.0-driver.log
  & node scripts/validate-release-0.95.mjs *> dist/runtime-tests/verify-candidate-0.95-validation.log
  if($LASTEXITCODE -ne 0){throw '0.95 release evidence failed validation'}
  @{version=$version;passed=$true;recorded=$false;status='99 native checks complete; inspect multi-quiz creation/hidden/results screenshots before --reviewed and record';finishedAtUtc=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json|Set-Content -Encoding utf8 $resultFile
}catch{
  @{version=$version;passed=$false;recorded=$false;error=$_.Exception.Message;finishedAtUtc=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json|Set-Content -Encoding utf8 $resultFile
  throw
}
