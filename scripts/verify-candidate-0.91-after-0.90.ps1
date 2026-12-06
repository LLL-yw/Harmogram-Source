#requires -Version 7.0
# Bounded one-time serial continuation; never installs while the prior HDC sequence is active.
param([int]$TimeoutMinutes=45)
$ErrorActionPreference='Stop'
Set-Location ([IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..')))
$deadline=[DateTime]::UtcNow.AddMinutes($TimeoutMinutes);$version='0.91.0';$resultFile='dist/runtime-tests/verify-candidate-0.91-result.json'
try {
  while($true){
    if([DateTime]::UtcNow -ge $deadline){throw 'Prior 0.90 evidence was not ready before bounded timeout'}
    if(Test-Path -LiteralPath 'dist/runtime-tests/verify-candidate-0.90-result.json'){
      $prior=Get-Content dist/runtime-tests/verify-candidate-0.90-result.json -Raw|ConvertFrom-Json
      if($prior.passed -eq $false){throw 'Prior 0.90 validation failed; do not overlap HDC operations'}
      if($prior.passed -eq $true){break}
    }
    Start-Sleep -Seconds 3
  }
  foreach($target in @('x86_64-demo','x86_64-tdlib','arm64')){
    $m=Get-Content "dist/Harmogram-$version-$target-unsigned.manifest.json" -Raw|ConvertFrom-Json
    if($m.moduleJson.app.versionName -ne $version -or $m.moduleJson.app.versionCode -ne 92){throw 'Final version92 package missing'}
  }
  ./scripts/test-poll-voters-emulator.ps1 *> dist/runtime-tests/poll-voters-0.91.0-driver.log
  ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/poll-voters-0.91.0-final -BlackLabels @() -OrdinaryLabels @('voters-first-page','voters-chat-identity','voters-refreshed')
  ./scripts/test-expandable-authoring-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/expandable-authoring-0.91.0-final *> dist/runtime-tests/expandable-authoring-0.91.0-driver.log
  ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/expandable-authoring-0.91.0-final -BlackLabels @() -OrdinaryLabels @('fold-author-preview','fold-author-sent','fold-author-edited')
  ./scripts/test-poll-voting-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/poll-voting-0.91.0-final *> dist/runtime-tests/poll-voting-0.91.0-driver.log
  ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/poll-voting-0.91.0-final -BlackLabels @() -OrdinaryLabels @('poll-vote-local-preview','poll-vote-single-accepted','poll-vote-public-confirmation')
  ./scripts/test-poll-quiz-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/poll-quiz-0.91.0-final *> dist/runtime-tests/poll-quiz-0.91.0-driver.log
  ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/poll-quiz-0.91.0-final -BlackLabels @() -OrdinaryLabels @('poll-quiz-hidden','poll-quiz-confirmation','poll-quiz-results')
  ./scripts/test-poll-creation-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/poll-creation-0.91.0-final *> dist/runtime-tests/poll-creation-0.91.0-driver.log
  ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/poll-creation-0.91.0-final -BlackLabels @() -OrdinaryLabels @('poll-create-review','poll-create-generated','poll-create-chat')
  ./scripts/test-music-privacy-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/music-privacy-0.91.0-final *> dist/runtime-tests/music-privacy-0.91.0-driver.log
  ./scripts/test-native-tdlib-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/native-tdlib-0.91.0-final *> dist/runtime-tests/native-tdlib-0.91.0-driver.log
  & node scripts/validate-release-0.91.mjs *> dist/runtime-tests/verify-candidate-0.91-validation.log
  if($LASTEXITCODE -ne 0){throw '0.91 release evidence failed validation'}
  @{version=$version;passed=$true;recorded=$false;status='96 native checks complete; inspect voter/authoring screenshots before --reviewed and record';finishedAtUtc=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json|Set-Content -Encoding utf8 $resultFile
}catch{
  @{version=$version;passed=$false;recorded=$false;error=$_.Exception.Message;finishedAtUtc=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json|Set-Content -Encoding utf8 $resultFile
  throw
}
