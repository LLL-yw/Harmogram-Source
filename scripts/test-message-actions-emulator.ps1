#requires -Version 7.0
param([string]$OutputDirectory = 'dist/runtime-tests/messages-20261013-run3', [string]$Device = '127.0.0.1:5555',
  [ValidatePattern('^\d+\.\d+\.\d+$')][string]$Version = '0.6.0')
$ErrorActionPreference = 'Stop'
$hdcPath = 'E:\DevEco Studio\sdk\default\openharmony\toolchains\hdc.exe'
$workspacePath = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$outputPath = [IO.Path]::GetFullPath((Join-Path $workspacePath $OutputDirectory))
$manifest = Get-Content -LiteralPath (Join-Path $workspacePath "dist/Harmogram-$Version-x86_64-demo-unsigned.manifest.json") -Raw | ConvertFrom-Json
if ($manifest.tdlibIncluded -or $manifest.abi -ne 'x86_64') { throw 'Only the offline emulator artifact is permitted in this regression.' }
New-Item -ItemType Directory -Force $outputPath | Out-Null
function Step([string]$action,[string]$text,[string]$label,[string]$nodeId='') {
  & "$PSScriptRoot/emulator-ui.ps1" -Action $action -Text $text -Label $label -NodeId $nodeId -Device $Device -OutputDirectory $OutputDirectory | Out-Null
  Write-Host $label
}
function Walk($node) { $node.attributes; foreach ($child in $node.children) { Walk $child } }
function InputField([string]$hint,[string]$value,[string]$label,[bool]$clear=$false) {
  Step 'Dump' '' "$label-field"
  $fields = @(Walk (Get-Content -LiteralPath "$outputPath/$label-field-before.json" -Raw | ConvertFrom-Json))
  $field = $fields | Where-Object { $_.hint -ceq $hint -and $_.visible -eq 'true' } | Select-Object -First 1
  if (!$field -or $field.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$') { throw "Input not visible: $hint" }
  $cx = [int](([int]$Matches[1]+[int]$Matches[3])/2); $cy = [int](([int]$Matches[2]+[int]$Matches[4])/2)
  if ($clear) {
    for ($clearAttempt = 0; $clearAttempt -lt 3; $clearAttempt++) {
      & $hdcPath -t $Device shell uitest uiInput click $cx $cy | Out-Null
      & $hdcPath -t $Device shell uitest uiInput keyEvent 2072 2017 | Out-Null
      & $hdcPath -t $Device shell uitest uiInput keyEvent 2055 | Out-Null
      Step 'Dump' '' "$label-clear-$clearAttempt"
      $fields = @(Walk (Get-Content -LiteralPath "$outputPath/$label-clear-$clearAttempt-before.json" -Raw | ConvertFrom-Json))
      $field = $fields | Where-Object { $_.hint -ceq $hint -and $_.visible -eq 'true' } | Select-Object -First 1
      if ($field.text -eq '') { break }
    }
    if (!$field -or $field.text -ne '') { throw "Input not completely cleared: $hint" }
    if ($field.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$') { throw 'Input bounds unavailable after clear' }
    $cx = [int](([int]$Matches[1]+[int]$Matches[3])/2); $cy = [int](([int]$Matches[2]+[int]$Matches[4])/2)
  }
  & $hdcPath -t $Device shell uitest uiInput inputText $cx $cy $value | Out-Null
  Step 'Dump' '' $label
  $fields = @(Walk (Get-Content -LiteralPath "$outputPath/$label-before.json" -Raw | ConvertFrom-Json))
  $field = $fields | Where-Object { $_.hint -ceq $hint -and $_.visible -eq 'true' } | Select-Object -First 1
  if (!$field -or $field.text -cne $value) { throw "Input did not match requested text: $hint" }
}
function Capture([string]$name) {
  & $hdcPath -t $Device shell uitest screenCap -p /data/local/tmp/harmogram-messages.png | Out-Null
  & $hdcPath -t $Device file recv /data/local/tmp/harmogram-messages.png "$outputPath/$name.png" | Out-Null
}
function ScrollForwardTargets {
  Step 'Dump' '' '42-target-scroll'
  $nodes = @(Walk (Get-Content -LiteralPath "$outputPath/42-target-scroll-before.json" -Raw | ConvertFrom-Json))
  $scroll = $nodes | Where-Object { $_.type -eq 'Scroll' -and $_.visible -eq 'true' } | Select-Object -First 1
  if (!$scroll -or $scroll.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$') { throw 'Forward list scroll area unavailable' }
  $cx = [int](([int]$Matches[1] + [int]$Matches[3]) / 2)
  $top = [int]$Matches[2]; $bottom = [int]$Matches[4]
  & $hdcPath -t $Device shell uitest uiInput swipe $cx ([int]($top + ($bottom-$top)*0.8)) $cx ([int]($top + ($bottom-$top)*0.2)) 600 | Out-Null
  Step 'Dump' '' '42-target-scrolled'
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
Step 'LongClick' '' '03-incoming-menu' 'message-bubble-1-104857600'
Capture 'menu'
Step 'Click' '回复' '04-reply-compose'
InputField '发送一条演示消息' '回复功能测试' '05-reply-input'
Step 'Click' '发送' '06-reply-sent'
Step 'Dump' '' '07-reply-settled'
Capture 'reply'
Step 'Click' '' '08-outgoing-menu' 'message-actions-314572800'
Step 'Click' '编辑文字' '09-edit-compose'
InputField '编辑消息文字' '编辑完成的测试文字' '10-edited-input' $true
Step 'Click' '保存修改' '11-edit-saved'
Step 'Dump' '' '12-edit-settled'
Capture 'edited'
InputField '发送一条演示消息' '保留的未发送草稿' '13-draft-input'
Step 'Dump' '' '14-draft-settled'
if ([version]$Version -ge [version]'0.8.0') {
  Step 'Click' '+' '14-end-input'
  Step 'Click' '收起附件' '14-attachment-menu-closed'
}
Step 'LongClick' '' '15-edit-again-menu' 'message-bubble-1-314572800'
Step 'Click' '编辑文字' '16-edit-again'
Step 'Click' '取消编辑' '17-draft-restored'
Step 'Click' '' '18-forward-menu' 'message-actions-314572800'
Step 'Click' '转发' '19-forward-picker'
Step 'Click' 'Telegram X 研究 · 演示' '20-forward-target'
Step 'Click' '确认转发' '21-forward-submitted'
Step 'Click' '‹' '22-list-after-forward'
Step 'Click' 'Telegram X 研究 · 演示' '23-forwarded-chat'
Capture 'forwarded'
Step 'Click' '‹' '24-forwarded-return'
Step 'Click' '收藏夹 · 演示' '25-source-return'
Step 'Click' '' '26-delete-menu' 'message-actions-104857600'
Step 'Click' '删除…' '27-delete-confirm'
Step 'Click' '关闭' '28-delete-canceled'
Step 'Click' '' '29-delete-again' 'message-actions-104857600'
Step 'Click' '删除…' '30-delete-self-scope'
Capture 'delete-confirm'
Step 'Click' '确认删除消息' '31-deleted-self'
Step 'Click' '' '32-delete-outgoing' 'message-actions-314572800'
Step 'Click' '删除…' '33-delete-outgoing-confirm'
Step 'Click' '切换为所有成员删除' '34-delete-all-scope'
Step 'Click' '确认删除消息' '35-deleted-all'
Step 'Click' '‹' '36-delete-return'
Step 'Click' '收藏夹 · 演示' '37-delete-persisted'
Capture 'deleted'
Step 'Click' '' '38-copy-menu' 'message-actions-209715200'
Step 'Click' '复制文字' '39-copied'
Step 'Click' '' '40-readonly-forward-menu' 'message-actions-209715200'
Step 'Click' '转发' '41-readonly-picker'
ScrollForwardTargets
Step 'Click' '只读频道 · 演示' '42-readonly-target'
Step 'Click' '确认转发' '43-readonly-forward-rejected'
Step 'Click' '关闭' '44-readonly-error-closed'
@($manifest, (Get-Content -LiteralPath (Join-Path $workspacePath "dist/Harmogram-$Version-arm64-unsigned.manifest.json") -Raw | ConvertFrom-Json)) |
  Select-Object artifact,sha256,bytes,tdlibIncluded | ConvertTo-Json -Depth 6 | Set-Content -Encoding utf8 -LiteralPath "$outputPath/tested-artifacts.json"
Set-Content -Encoding utf8 -LiteralPath "$outputPath/app-errors.log" -Value '' -NoNewline
& $hdcPath -t $Device shell 'hilog -x -L E -T Harmogram' | Add-Content -Encoding utf8 -LiteralPath "$outputPath/app-errors.log"
& $hdcPath -t $Device shell 'hilog -x -L F -T Harmogram' | Add-Content -Encoding utf8 -LiteralPath "$outputPath/app-errors.log"
Write-Host "Offline UI evidence: $outputPath"
