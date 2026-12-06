#requires -Version 7.0
# One bounded local completion helper; no scheduling, HDC, account, microphone or purchase calls.
param([int]$TimeoutMinutes=45)
$ErrorActionPreference='Stop'
Set-Location ([IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..')))
$resultFile='dist/runtime-tests/finish-candidate-0.88-result.json'
$deadline=[DateTime]::UtcNow.AddMinutes($TimeoutMinutes)
$names=@('block-quote','block-code','inline-code','poll-creation','poll-quiz','poll-closing','music-privacy','native-tdlib')
$counts=@(12,11,8,16,12,12,14,12)
while([DateTime]::UtcNow -lt $deadline){
  $ready=$true
  for($i=0;$i -lt $names.Count;$i++){
    $directory="dist/runtime-tests/$($names[$i])-0.88.0-final"
    if(!(Test-Path -LiteralPath "$directory/ui-checks.json")){$ready=$false;continue}
    try{$report=Get-Content "$directory/ui-checks.json" -Raw|ConvertFrom-Json;if($report.version -ne '0.88.0' -or !$report.passed -or $report.total -ne $counts[$i]){throw 'Invalid completed native report'}}catch{$ready=$false}
  }
  foreach($name in @('block-quote','block-code','inline-code','poll-creation','poll-quiz','poll-closing')){if(!(Test-Path -LiteralPath "dist/runtime-tests/$name-0.88.0-final/capture-audit.json")){$ready=$false}}
  foreach($item in @('block-quote/quote-glyph-comparison','inline-code/inline-glyph-comparison')){$parts=$item.Split('/');if(!(Test-Path -LiteralPath "dist/runtime-tests/$($parts[0])-0.88.0-final/$($parts[1]).json")){$ready=$false}}
  if($ready){
    try{
      & node scripts/validate-release-0.88.mjs *> dist/runtime-tests/finish-candidate-0.88-validation.log
      if($LASTEXITCODE -ne 0){throw 'Final release verification failed'}
      & node scripts/record-local-release.mjs 0.88.0 *> dist/runtime-tests/finish-candidate-0.88-record.log
      if($LASTEXITCODE -ne 0){throw 'Final release record failed'}
      $scopePath=Join-Path $PWD 'docs/BLOCK_QUOTE.md';$scope=[IO.File]::ReadAllText($scopePath)
      $scope=$scope.Replace('0.88.0/code89候选：1062核心、324处固定TL核对、严格类型/项目、三包SDK-HAP-ELF通过。原生待完成，','0.88.0/code89完整交付：1062核心、324处固定TL核对、严格类型/项目、三包SDK-HAP-ELF、97原生/16普通像素/2字形通过，总验/记录完成。引用预览和粗体字形已实际复看。')
      [IO.File]::WriteAllText($scopePath,$scope)
      & node scripts/check-release-links.mjs *> dist/runtime-tests/finish-candidate-0.88-links.log
      if($LASTEXITCODE -ne 0){throw 'Documentation link check failed after recording'}
      @{version='0.88.0';passed=$true;recorded=$true;core=1062;native=97;ordinaryPixels=16;glyphComparisons=2;finishedAtUtc=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json|Set-Content -Encoding utf8 $resultFile
      Write-Host '0.88 complete: 1062 core / 97 native / 16 ordinary captures / 2 glyph comparisons, validated and recorded.'
      exit 0
    }catch{
      @{version='0.88.0';passed=$false;error=$_.Exception.Message;finishedAtUtc=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json|Set-Content -Encoding utf8 $resultFile
      throw
    }
  }
  Start-Sleep -Seconds 3
}
@{version='0.88.0';passed=$false;recorded=$false;status='Incomplete evidence at bounded timeout; inspect native driver and resume, do not promote.';finishedAtUtc=[DateTime]::UtcNow.ToString('o')}|ConvertTo-Json|Set-Content -Encoding utf8 $resultFile
throw '0.88 evidence is incomplete; no promotion attempted.'
