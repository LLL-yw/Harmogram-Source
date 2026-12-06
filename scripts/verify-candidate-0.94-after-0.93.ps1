#requires -Version 7.0
param([int]$TimeoutMinutes=60)
$ErrorActionPreference='Stop'
Set-Location ([IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..')))
$deadline=[DateTime]::UtcNow.AddMinutes($TimeoutMinutes);$version='0.94.0';$resultFile='dist/runtime-tests/verify-candidate-0.94-result.json'
try {
  while($true){
    if([DateTime]::UtcNow -ge $deadline){throw 'Prior 0.93 evidence was not ready before bounded timeout'}
    if(Test-Path -LiteralPath 'dist/runtime-tests/verify-candidate-0.93-result.json'){
      $prior=Get-Content dist/runtime-tests/verify-candidate-0.93-result.json -Raw|ConvertFrom-Json
      if($prior.passed -eq $false){throw 'Prior 0.93 validation failed; stop without overlapping HDC'}
      if($prior.passed -eq $true){break}
    }
    Start-Sleep -Seconds 3
  }
  foreach($target in @('x86_64-demo','x86_64-tdlib','arm64')){
    $m=Get-Content "dist/Harmogram-$version-$target-unsigned.manifest.json" -Raw|ConvertFrom-Json
    if($m.moduleJson.app.versionName -ne $version -or $m.moduleJson.app.versionCode -ne 95){throw 'Final version95 package missing'}
  }
  ./scripts/test-poll-voter-profile-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/poll-voter-profile-0.94.0-final *> dist/runtime-tests/poll-voter-profile-0.94.0-driver.log
  ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/poll-voter-profile-0.94.0-final -BlackLabels @() -OrdinaryLabels @('voter-profile-list','voter-profile-verified','voter-profile-warnings')
  ./scripts/test-poll-voters-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/poll-voters-0.94.0-final *> dist/runtime-tests/poll-voters-0.94.0-driver.log
  ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/poll-voters-0.94.0-final -BlackLabels @() -OrdinaryLabels @('voters-first-page','voters-chat-identity','voters-refreshed')
  ./scripts/test-poll-quiz-creation-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/poll-quiz-creation-0.94.0-final *> dist/runtime-tests/poll-quiz-creation-0.94.0-driver.log
  ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/poll-quiz-creation-0.94.0-final -BlackLabels @() -OrdinaryLabels @('quiz-create-review','quiz-create-generated','quiz-create-hidden','quiz-create-results')
  ./scripts/test-poll-creation-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/poll-creation-0.94.0-final *> dist/runtime-tests/poll-creation-0.94.0-driver.log
  ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/poll-creation-0.94.0-final -BlackLabels @() -OrdinaryLabels @('poll-create-review','poll-create-generated','poll-create-chat')
  ./scripts/test-composer-format-layout-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/composer-format-layout-0.94.0-final *> dist/runtime-tests/composer-format-layout-0.94.0-driver.log
  ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/composer-format-layout-0.94.0-final -BlackLabels @() -OrdinaryLabels @('format-long-plain','format-long-bold','format-long-folded','format-long-expanded')
  ./scripts/test-music-privacy-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/music-privacy-0.94.0-final *> dist/runtime-tests/music-privacy-0.94.0-driver.log
  ./scripts/test-native-tdlib-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/native-tdlib-0.94.0-final *> dist/runtime-tests/native-tdlib-0.94.0-driver.log
  & node scripts/validate-release-0.94.mjs *> dist/runtime-tests/verify-candidate-0.94-validation.log
  if($LASTEXITCODE -ne 0){throw '0.94 release evidence failed validation'}
  @{version=$version;passed=$true;recorded=$false;status='83 native checks complete; inspect voter profile/warning and quiz screenshots before --reviewed and record';finishedAtUtc=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json|Set-Content -Encoding utf8 $resultFile
}catch{
  @{version=$version;passed=$false;recorded=$false;error=$_.Exception.Message;finishedAtUtc=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json|Set-Content -Encoding utf8 $resultFile
  throw
}
