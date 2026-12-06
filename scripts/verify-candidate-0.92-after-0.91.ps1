#requires -Version 7.0
param([int]$TimeoutMinutes=45)
$ErrorActionPreference='Stop'
Set-Location ([IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..')))
$deadline=[DateTime]::UtcNow.AddMinutes($TimeoutMinutes);$version='0.92.0';$resultFile='dist/runtime-tests/verify-candidate-0.92-result.json'
try {
  while($true){
    if([DateTime]::UtcNow -ge $deadline){throw 'Prior 0.91 evidence was not ready before bounded timeout'}
    if(Test-Path -LiteralPath 'dist/runtime-tests/verify-candidate-0.91-result.json'){
      $prior=Get-Content dist/runtime-tests/verify-candidate-0.91-result.json -Raw|ConvertFrom-Json
      if($prior.passed -eq $false){throw 'Prior 0.91 validation failed; stop without overlapping HDC'}
      if($prior.passed -eq $true){break}
    }
    Start-Sleep -Seconds 3
  }
  foreach($target in @('x86_64-demo','x86_64-tdlib','arm64')){
    $m=Get-Content "dist/Harmogram-$version-$target-unsigned.manifest.json" -Raw|ConvertFrom-Json
    if($m.moduleJson.app.versionName -ne $version -or $m.moduleJson.app.versionCode -ne 93){throw 'Final version93 package missing'}
  }
  $glyphPython='C:\Users\30977\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe'
  ./scripts/test-composer-format-layout-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/composer-format-layout-0.92.0-final *> dist/runtime-tests/composer-format-layout-0.92.0-driver.log
  ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/composer-format-layout-0.92.0-final -BlackLabels @() -OrdinaryLabels @('format-long-plain','format-long-bold','format-long-folded','format-long-expanded')
  ./scripts/test-expandable-authoring-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/expandable-authoring-0.92.0-final *> dist/runtime-tests/expandable-authoring-0.92.0-driver.log
  ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/expandable-authoring-0.92.0-final -BlackLabels @() -OrdinaryLabels @('fold-author-preview','fold-author-sent','fold-author-edited')
  ./scripts/test-block-quote-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/block-quote-0.92.0-final *> dist/runtime-tests/block-quote-0.92.0-driver.log
  ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/block-quote-0.92.0-final -BlackLabels @() -OrdinaryLabels @('block-quote-preview','block-quote-bold','block-quote-sent','block-quote-code')
  & $glyphPython scripts/inspect-quote-screenshots.py dist/runtime-tests/block-quote-0.92.0-final
  if($LASTEXITCODE -ne 0){throw 'block-quote glyph comparison failed'}
  ./scripts/test-block-code-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/block-code-0.92.0-final *> dist/runtime-tests/block-code-0.92.0-driver.log
  ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/block-code-0.92.0-final -BlackLabels @() -OrdinaryLabels @('block-code-preview','block-code-sent')
  ./scripts/test-inline-code-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/inline-code-0.92.0-final *> dist/runtime-tests/inline-code-0.92.0-driver.log
  ./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/inline-code-0.92.0-final -BlackLabels @() -OrdinaryLabels @('inline-plain-preview','inline-code-preview')
  & $glyphPython scripts/inspect-inline-code-screenshots.py dist/runtime-tests/inline-code-0.92.0-final
  if($LASTEXITCODE -ne 0){throw 'inline-code glyph comparison failed'}
  ./scripts/test-music-privacy-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/music-privacy-0.92.0-final *> dist/runtime-tests/music-privacy-0.92.0-driver.log
  ./scripts/test-native-tdlib-emulator.ps1 -Version $version -OutputDirectory dist/runtime-tests/native-tdlib-0.92.0-final *> dist/runtime-tests/native-tdlib-0.92.0-driver.log
  & node scripts/validate-release-0.92.mjs *> dist/runtime-tests/verify-candidate-0.92-validation.log
  if($LASTEXITCODE -ne 0){throw '0.92 release evidence failed validation'}
  @{version=$version;passed=$true;recorded=$false;status='78 native checks complete; inspect long layout and glyph screenshots before --reviewed and record';finishedAtUtc=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json|Set-Content -Encoding utf8 $resultFile
}catch{
  @{version=$version;passed=$false;recorded=$false;error=$_.Exception.Message;finishedAtUtc=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json|Set-Content -Encoding utf8 $resultFile
  throw
}
