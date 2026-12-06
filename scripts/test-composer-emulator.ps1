#requires -Version 7.0
param([string]$OutputDirectory = 'dist/runtime-tests/composer-0.7.0-20261013', [string]$Device = '127.0.0.1:5555',
  [ValidatePattern('^\d+\.\d+\.\d+$')][string]$Version = '0.7.0')
$ErrorActionPreference = 'Stop'
$hdcPath = 'E:\DevEco Studio\sdk\default\openharmony\toolchains\hdc.exe'
$workspacePath = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$outputPath = [IO.Path]::GetFullPath((Join-Path $workspacePath $OutputDirectory))
$manifest = Get-Content -LiteralPath (Join-Path $workspacePath "dist/Harmogram-$Version-x86_64-demo-unsigned.manifest.json") -Raw | ConvertFrom-Json
if ($manifest.tdlibIncluded -or $manifest.abi -ne 'x86_64') { throw 'Only the offline emulator artifact is permitted.' }
New-Item -ItemType Directory -Force $outputPath | Out-Null
function Step([string]$action,[string]$text,[string]$label,[string]$nodeId='') {
  & "$PSScriptRoot/emulator-ui.ps1" -Action $action -Text $text -Label $label -NodeId $nodeId -Device $Device -OutputDirectory $OutputDirectory | Out-Null
  Write-Host $label
}
function Walk($node) { $node.attributes; foreach ($child in $node.children) { Walk $child } }
function InputField([string]$value,[string]$label) {
  Step 'Dump' '' "$label-field"
  $fields = @(Walk (Get-Content -LiteralPath "$outputPath/$label-field-before.json" -Raw | ConvertFrom-Json))
  $field = $fields | Where-Object { $_.hint -ceq '发送一条演示消息' -and $_.visible -eq 'true' } | Select-Object -First 1
  if (!$field -or $field.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$') { throw 'Input not visible' }
  if ($field.text -ne '') { throw 'Expected empty composer before input' }
  $cx = [int](([int]$Matches[1]+[int]$Matches[3])/2); $cy = [int](([int]$Matches[2]+[int]$Matches[4])/2)
  & $hdcPath -t $Device shell uitest uiInput inputText $cx $cy $value | Out-Null
  Step 'Dump' '' $label
  $fields = @(Walk (Get-Content -LiteralPath "$outputPath/$label-before.json" -Raw | ConvertFrom-Json))
  if (!($fields | Where-Object { $_.hint -ceq '发送一条演示消息' -and $_.text -ceq $value })) { throw 'Input did not match requested draft' }
}
function Capture([string]$name) {
  & $hdcPath -t $Device shell uitest screenCap -p /data/local/tmp/harmogram-composer.png | Out-Null
  & $hdcPath -t $Device file recv /data/local/tmp/harmogram-composer.png "$outputPath/$name.png" | Out-Null
}
& $hdcPath -t $Device shell aa force-stop com.example.harmogram | Out-Null
& $hdcPath -t $Device install -r (Join-Path $workspacePath "dist/$($manifest.artifact)") | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Install failed' }
& $hdcPath -t $Device shell aa start -a EntryAbility -b com.example.harmogram | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Ability start failed' }
for ($readyAttempt = 0; $readyAttempt -lt 12; $readyAttempt++) {
  if ($readyAttempt -eq 3) { & $hdcPath -t $Device shell aa start -a EntryAbility -b com.example.harmogram | Out-Null }
  Step 'Dump' '' "00-welcome-$readyAttempt"
  $readyNodes = @(Walk (Get-Content -LiteralPath "$outputPath/00-welcome-$readyAttempt-before.json" -Raw | ConvertFrom-Json))
  if ($readyNodes | Where-Object { $_.text -ceq '体验离线演示' }) { break }
}
if (!($readyNodes | Where-Object { $_.text -ceq '体验离线演示' })) { throw 'Welcome page did not become ready.' }
Step 'Click' '体验离线演示' '01-list'
Step 'Click' '收藏夹 · 演示' '02-chat'
InputField '未发送的草稿测试' '03-draft-input'
Step 'Click' '‹' '04-draft-list'
Capture 'draft-list'
Step 'Click' '周末计划 · 演示' '05-retry-chat'
Step 'Click' '' '06-failed-menu' 'message-actions-629145600'
Capture 'failed-menu'
Step 'Click' '重试发送' '07-retried'
Step 'Dump' '' '08-retry-settled'
Capture 'retried'
Step 'Click' '‹' '09-retry-return'
Step 'Click' '收藏夹 · 演示' '10-draft-restored'
Step 'Click' '' '11-reply-menu' 'message-actions-104857600'
Step 'Click' '回复' '12-reply-with-draft'
Step 'Click' '‹' '13-reply-list'
Step 'Click' '周末计划 · 演示' '14-other-chat'
Step 'Click' '‹' '15-other-return'
Step 'Click' '收藏夹 · 演示' '16-reply-restored'
Capture 'reply-draft'
Step 'Click' '取消回复' '17-reply-canceled'
Step 'Click' '发送' '18-draft-sent'
Step 'Dump' '' '19-sent-settled'
Step 'Click' '‹' '20-no-draft-list'
Capture 'no-draft-list'
@($manifest, (Get-Content -LiteralPath (Join-Path $workspacePath "dist/Harmogram-$Version-arm64-unsigned.manifest.json") -Raw | ConvertFrom-Json)) |
  Select-Object artifact,sha256,bytes,tdlibIncluded | ConvertTo-Json -Depth 6 | Set-Content -Encoding utf8 -LiteralPath "$outputPath/tested-artifacts.json"
Set-Content -Encoding utf8 -LiteralPath "$outputPath/app-errors.log" -Value '' -NoNewline
& $hdcPath -t $Device shell 'hilog -x -L E -T Harmogram' | Add-Content -Encoding utf8 -LiteralPath "$outputPath/app-errors.log"
& $hdcPath -t $Device shell 'hilog -x -L F -T Harmogram' | Add-Content -Encoding utf8 -LiteralPath "$outputPath/app-errors.log"
Write-Host "Offline composer evidence: $outputPath"
