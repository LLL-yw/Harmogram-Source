#requires -Version 7.0
# One sequential native QA run. Does not schedule, record a release, or capture microphone/clipboard.
$ErrorActionPreference='Stop'
Set-Location ([IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..')))
$version='0.90.0';$resultFile='dist/runtime-tests/verify-candidate-0.90-result.json'
try {
  foreach($target in @('x86_64-demo','x86_64-tdlib','arm64')){
    $m=Get-Content "dist/Harmogram-$version-$target-unsigned.manifest.json" -Raw|ConvertFrom-Json
    if($m.moduleJson.app.versionName -ne $version -or $m.moduleJson.app.versionCode -ne 91){throw 'Final version 91 package missing'}
  }
  $glyphPython='C:\Users\30977\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe'
  ./scripts/test-expandable-authoring-emulator.ps1 *> dist/runtime-tests/expandable-authoring-0.90.0-driver.log
  ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/expandable-authoring-0.90.0-final-run2 -BlackLabels @() -OrdinaryLabels @('fold-author-preview','fold-author-sent','fold-author-edited')
  ./scripts/test-expandable-quote-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/expandable-quote-0.90.0-final *> dist/runtime-tests/expandable-quote-0.90.0-driver.log
  ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/expandable-quote-0.90.0-final -BlackLabels @() -OrdinaryLabels @('expandable-collapsed','expandable-first','expandable-both')
  ./scripts/test-block-quote-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/block-quote-0.90.0-final *> dist/runtime-tests/block-quote-0.90.0-driver.log
  ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/block-quote-0.90.0-final -BlackLabels @() -OrdinaryLabels @('block-quote-preview','block-quote-bold','block-quote-sent','block-quote-code')
  & $glyphPython scripts/inspect-quote-screenshots.py dist/runtime-tests/block-quote-0.90.0-final
  if($LASTEXITCODE -ne 0){throw 'Quote glyph comparison failed'}
  ./scripts/test-inline-code-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/inline-code-0.90.0-final *> dist/runtime-tests/inline-code-0.90.0-driver.log
  ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/inline-code-0.90.0-final -BlackLabels @() -OrdinaryLabels @('inline-plain-preview','inline-code-preview')
  & $glyphPython scripts/inspect-inline-code-screenshots.py dist/runtime-tests/inline-code-0.90.0-final
  if($LASTEXITCODE -ne 0){throw 'Inline glyph comparison failed'}
  ./scripts/test-poll-creation-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/poll-creation-0.90.0-final *> dist/runtime-tests/poll-creation-0.90.0-driver.log
  ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/poll-creation-0.90.0-final -BlackLabels @() -OrdinaryLabels @('poll-create-review','poll-create-generated','poll-create-chat')
  ./scripts/test-music-privacy-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/music-privacy-0.90.0-final *> dist/runtime-tests/music-privacy-0.90.0-driver.log
  ./scripts/test-native-tdlib-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/native-tdlib-0.90.0-final *> dist/runtime-tests/native-tdlib-0.90.0-driver.log
  & node scripts/validate-release-0.90.mjs *> dist/runtime-tests/verify-candidate-0.90-validation.log
  if($LASTEXITCODE -ne 0){throw 'Release evidence validation failed'}
  @{version=$version;passed=$true;recorded=$false;status='84 native checks complete; review screenshots before validate --reviewed and record';finishedAtUtc=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json|Set-Content -Encoding utf8 $resultFile
}catch{
  @{version=$version;passed=$false;recorded=$false;error=$_.Exception.Message;finishedAtUtc=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json|Set-Content -Encoding utf8 $resultFile
  throw
}
