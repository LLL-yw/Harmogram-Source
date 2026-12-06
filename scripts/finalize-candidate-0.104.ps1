#requires -Version 7.0
param([int]$TimeoutMinutes=40,[switch]$AcceptCompleted)
$ErrorActionPreference='Stop'
Set-Location ([IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..')))
$started=[DateTime]::UtcNow;$deadline=$started.AddMinutes($TimeoutMinutes);$file='dist/runtime-tests/verify-candidate-0.104-result.json';$final='dist/runtime-tests/finalize-candidate-0.104-result.json'
try {
 while($true){
  if([DateTime]::UtcNow -ge $deadline){throw 'Bounded wait for current QA timed out; delivery remains unchanged'}
  if(Test-Path -LiteralPath $file){
   $report=Get-Content -LiteralPath $file -Raw|ConvertFrom-Json
   # ConvertFrom-Json may already deserialize ISO strings to DateTime. Parsing
   # them again loses Kind and can subtract the host timezone twice.
   if($AcceptCompleted -or (Get-Item -LiteralPath $file).LastWriteTimeUtc -gt $started){if($report.passed -ne $true){throw "Current QA failed: $($report.error)"};break}
  }
  Start-Sleep -Seconds 3
 }
 # The three new captures have already been inspected in the current conversation;
 # reviewed validation rechecks every proof/capture/HAP SHA before local recording.
 & node scripts/validate-release-0.104.mjs --reviewed *> dist/runtime-tests/finalize-candidate-0.104-validation.log
 if($LASTEXITCODE -ne 0){throw 'Reviewed evidence did not validate; do not promote'}
 & node scripts/record-local-release.mjs 0.104.0 *> dist/runtime-tests/finalize-candidate-0.104-record.log
 if($LASTEXITCODE -ne 0){throw 'Local release recording failed'}
 & node scripts/check-release-links.mjs *> dist/runtime-tests/finalize-candidate-0.104-links.log
 if($LASTEXITCODE -ne 0){throw 'Documentation link audit failed'}
 @{version='0.104.0';passed=$true;recorded=$true;finishedAtUtc=[DateTime]::UtcNow.ToString('o');scope='Local unsigned delivery only; native QA completed, actual visual proof was reviewed before this bounded finalizer started.'}|ConvertTo-Json|Set-Content -Encoding utf8 $final
}catch{
 @{version='0.104.0';passed=$false;recorded=$false;error=$_.Exception.Message;finishedAtUtc=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json|Set-Content -Encoding utf8 $final
 throw
}
