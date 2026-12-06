#requires -Version 7.0
param([Parameter(Mandatory=$true)][int]$PriorProcessId)
$ErrorActionPreference='Stop'
$PSNativeCommandUseErrorActionPreference=$false
Set-Location ([IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..')))
function Require-Exit([string]$step){if($LASTEXITCODE -ne 0){throw "$step failed ($LASTEXITCODE)"}}
function Note-Complete([string]$version,[int]$code,[int]$core,[int]$sites,[int]$native,[int]$pixels,[string]$scope){
  $path=Join-Path 'docs' $scope;$text=[IO.File]::ReadAllText($path)
  $paragraph="$version/code$code 完整交付：$core 核心/$sites TL/严格类型项目/最终三包SDK-HAP-ELF、$native 本包原生/$pixels 普通像素通过，validate/record/索引完成。实际范围见 [总报告](../dist/runtime-tests/Harmogram-$version-validation.json)，完整交付以 [索引](../dist/LATEST_VALIDATED.json) 为准。"
  $text=[regex]::Replace($text,'(?m)^0\.'+($version.Split('.')[1])+'\.0/code[^\r\n]*',[System.Text.RegularExpressions.MatchEvaluator]{param($m) $paragraph})
  [IO.File]::WriteAllText($path,$text)
  [IO.File]::AppendAllText('docs/HANDOFF.md',"`n已完成：$version 全部$core/$sites/三包/$native 原生/$pixels 普通像素，validate/record/index成功。以报告和索引为准；真实账号/ARM64/真机未验，未录音。`n")
}
# This is a one-off continuation, not a scheduled task. Never operate HDC until
# the prior serial driver has exited and its complete package validation passes.
$prior=Get-CimInstance Win32_Process -Filter "ProcessId=$PriorProcessId"
if($prior){
  $expected='./scripts/test-text-styles-emulator.ps1 -Version 0.80.0 -OutputDirectory dist/runtime-tests/text-styles-0.80.0-final-run2'
  if(!$prior.CommandLine.Contains($expected)){throw 'Prior process identity changed'}
  Wait-Process -Id $PriorProcessId -Timeout 1800
}
node scripts/validate-release-0.80.mjs;Require-Exit '0.80 validation'
node scripts/record-local-release.mjs 0.80.0;Require-Exit '0.80 recording'
Note-Complete '0.80.0' 81 914 287 61 5 'INLINE_CODE.md'
./scripts/test-message-read-date-emulator.ps1 *> dist/runtime-tests/message-read-date-0.81.0-driver.log;Require-Exit 'read date'
./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/message-read-date-0.81.0-final -BlackLabels @() -OrdinaryLabels @('message-read-date-detail');Require-Exit 'date pixels'
./scripts/test-inline-code-emulator.ps1 -Version 0.81.0 -OutputDirectory dist/runtime-tests/inline-code-0.81.0-final *> dist/runtime-tests/inline-code-0.81.0-driver.log;Require-Exit 'inline code'
./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/inline-code-0.81.0-final -BlackLabels @() -OrdinaryLabels @('inline-plain-preview','inline-code-preview');Require-Exit 'code pixels'
& 'C:\Users\30977\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe' scripts/inspect-inline-code-screenshots.py dist/runtime-tests/inline-code-0.81.0-final;Require-Exit 'code glyph comparison'
./scripts/test-forward-options-emulator.ps1 -Version 0.81.0 -OutputDirectory dist/runtime-tests/forward-options-0.81.0-final *> dist/runtime-tests/forward-options-0.81.0-driver.log;Require-Exit 'forward options'
./scripts/check-screen-privacy-captures.ps1 -Directory dist/runtime-tests/forward-options-0.81.0-final -BlackLabels @() -OrdinaryLabels @('forward-copy-confirmation','forward-caption-removed','forward-bulk-copies');Require-Exit 'forward pixels'
./scripts/test-music-privacy-emulator.ps1 -Version 0.81.0 -OutputDirectory dist/runtime-tests/music-privacy-0.81.0-final *> dist/runtime-tests/music-privacy-0.81.0-driver.log;Require-Exit 'music privacy'
./scripts/test-native-tdlib-emulator.ps1 -Version 0.81.0 -OutputDirectory dist/runtime-tests/native-tdlib-0.81.0-final *> dist/runtime-tests/native-tdlib-0.81.0-driver.log;Require-Exit 'local TDLib'
node scripts/validate-release-0.81.mjs;Require-Exit '0.81 validation'
node scripts/record-local-release.mjs 0.81.0;Require-Exit '0.81 recording'
Note-Complete '0.81.0' 82 931 289 57 6 'MESSAGE_READ_DATE.md'
node scripts/check-release-links.mjs;Require-Exit 'documentation links'
Write-Host 'Both candidates fully validated and recorded; no microphone capture or real account access.'
