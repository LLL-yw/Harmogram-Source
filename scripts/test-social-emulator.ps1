#requires -Version 7.0
param([string]$OutputDirectory = 'dist/runtime-tests/social-20261013-final', [string]$Device = '127.0.0.1:5555',
  [ValidatePattern('^\d+\.\d+\.\d+$')][string]$Version = '0.5.0', [switch]$ResumeAfterScanner, [switch]$ResumeAfterCreateInput)
$ErrorActionPreference = 'Stop'
$hdcPath = 'E:\DevEco Studio\sdk\default\openharmony\toolchains\hdc.exe'
$workspacePath = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$outputPath = [IO.Path]::GetFullPath((Join-Path $workspacePath $OutputDirectory))
$manifest = Get-Content (Join-Path $workspacePath "dist/Harmogram-$Version-x86_64-demo-unsigned.manifest.json") -Raw | ConvertFrom-Json
if ($manifest.tdlibIncluded -or $manifest.abi -ne 'x86_64') { throw 'This regression only supports the offline emulator artifact.' }
New-Item -ItemType Directory -Force $outputPath | Out-Null
function Step([string]$action,[string]$text,[string]$label,[int]$index=0,[string]$bundle='com.example.harmogram') {
  & "$PSScriptRoot/emulator-ui.ps1" -Action $action -Text $text -Label $label -Index $index -Bundle $bundle -Device $Device -OutputDirectory $OutputDirectory | Out-Null
  Write-Host $label
}
function Walk($node) { $node.attributes; foreach ($child in $node.children) { Walk $child } }
function InputField([string]$hint,[string]$value,[string]$label,[bool]$clear=$false) {
  Step 'Dump' '' "$label-field"
  $fields = @(Walk (Get-Content "$outputPath/$label-field-before.json" -Raw | ConvertFrom-Json))
  $field = $fields | Where-Object { $_.hint -ceq $hint -and $_.visible -eq 'true' } | Select-Object -First 1
  if (!$field -or $field.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$') { throw "Input not visible: $hint" }
  $cx = [int](([int]$Matches[1]+[int]$Matches[3])/2); $cy = [int](([int]$Matches[2]+[int]$Matches[4])/2)
  if ($clear) {
    & $hdcPath -t $Device shell uitest uiInput click $cx $cy | Out-Null
    & $hdcPath -t $Device shell uitest uiInput keyEvent 2072 2017 | Out-Null
    & $hdcPath -t $Device shell uitest uiInput keyEvent 2055 | Out-Null
    Step 'Dump' '' "$label-cleared"
    $fields = @(Walk (Get-Content "$outputPath/$label-cleared-before.json" -Raw | ConvertFrom-Json))
    $field = $fields | Where-Object { $_.hint -ceq $hint -and $_.visible -eq 'true' } | Select-Object -First 1
    if (!$field -or $field.text -ne '' -or $field.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$') { throw "Input was not cleared: $hint" }
    $cx = [int](([int]$Matches[1]+[int]$Matches[3])/2); $cy = [int](([int]$Matches[2]+[int]$Matches[4])/2)
  }
  & $hdcPath -t $Device shell uitest uiInput inputText $cx $cy $value | Out-Null
  Step 'Dump' '' $label
}
function Capture([string]$name) {
  & $hdcPath -t $Device shell uitest screenCap -p /data/local/tmp/harmogram-social.png | Out-Null
  & $hdcPath -t $Device file recv /data/local/tmp/harmogram-social.png "$outputPath/$name.png" | Out-Null
}
function CloseKeyboard([string]$label) {
  Step 'Dump' '' "$label-global" 0 ''
  $globalLayout = Get-Content -LiteralPath "$outputPath/$label-global-before.json" -Raw | ConvertFrom-Json
  function WalkKeyboard($node) { $node.attributes; foreach ($child in $node.children) { WalkKeyboard $child } }
  $keyboard = @(WalkKeyboard $globalLayout | Where-Object { $_.visible -eq 'true' -and $_.bundleName -match 'inputmethod' })
  if ($keyboard.Count) { Step 'Back' '' $label }
  else { Step 'Dump' '' $label; Copy-Item -LiteralPath "$outputPath/$label-before.json" -Destination "$outputPath/$label.json" }
}
if (!$ResumeAfterCreateInput) {
if (!$ResumeAfterScanner) {
& $hdcPath -t $Device shell aa force-stop com.example.harmogram | Out-Null
& $hdcPath -t $Device install -r (Join-Path $workspacePath "dist/$($manifest.artifact)") | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Install failed' }
& $hdcPath -t $Device shell aa start -a EntryAbility -b com.example.harmogram | Out-Null
Step 'Dump' '' '40-final-welcome'
Step 'Click' '体验离线演示' '41-final-demo'
Step 'Click' '扫码加好友' '42-final-scan'
Step 'Click' '打开相机 / 相册扫码' '43-final-camera' 0 ''
Step 'Click' '图库' '44-final-album' 0 ''
Step 'Dump' '' '45-final-album-settled' 0 ''
Step 'Back' '' '46-final-album-cancel' 0 ''
$returned = Get-Content -LiteralPath "$outputPath/46-final-album-cancel.json" -Raw | ConvertFrom-Json
function WalkScan($node) { $node.attributes; foreach ($child in $node.children) { WalkScan $child } }
if (@(WalkScan $returned | Where-Object { $_.visible -eq 'true' -and $_.text -ceq '演示联系人码' }).Count) {
  Copy-Item -LiteralPath "$outputPath/46-final-album-cancel.json" -Destination "$outputPath/47-final-scan-cancel.json"
} else { Step 'Back' '' '47-final-scan-cancel' 0 '' }
}
Step 'Click' '演示联系人码' '48-final-user-preview'
Step 'Click' '确认添加联系人' '49-final-added'
Capture 'contact'
Step 'Click' '返回' '50-final-scan-return'
Step 'Click' '我的二维码' '51-final-my-qr'
Capture 'my-qr'
Step 'Click' '返回' '52-final-qr-return'
Step 'Click' '演示群邀请' '53-final-invite-preview'
Step 'Click' '确认加入群' '54-final-group-joined'
Step 'Click' '群资料' '55-final-group-info'
Step 'Click' '查看群成员' '56-final-members'
Step 'Click' '@' '57-final-mention-draft' 1
Step 'Dump' '' '58-final-mention-restored'
Step 'Click' '发送' '59-final-mention-sent'
Capture 'group'
Step 'Click' '群资料' '60-final-edit-info'
InputField '群名' 'Harmogram 测试群' '63-final-title-ready' $true
CloseKeyboard '64-final-title-keyboard-closed'
Step 'Click' '保存群资料' '65-final-title-saved'
Step 'Swipe' '' '66-final-permission-scroll'
Step 'Click' '禁止普通成员发送文本' '67-final-permission-disabled'
Step 'Click' '允许普通成员发送文本' '68-final-permission-restored'
Step 'Click' '生成邀请二维码' '69-final-invite-code'
Step 'Click' '邀请联系人' '70-final-invite-contacts'
Step 'Click' '小陈' '71-final-invite-selected'
Step 'Click' '确认邀请' '72-final-invite-failure'
Step 'Click' '返回' '73-final-invite-return'
Step 'Click' '查看群成员' '74-final-remove-members'
Step 'Click' '移出' '75-final-remove-confirm'
Step 'Click' '确认移出' '76-final-member-removed'
Step 'Click' '返回' '77-final-count-updated'
Step 'Click' '返回' '78-final-group-return'
Step 'Click' '‹' '79-final-list'
Step 'Click' '只读频道 · 演示' '80-final-readonly'
Step 'Click' '‹' '81-final-readonly-return'
Step 'Click' '创建群聊' '82-final-create-picker'
InputField '群名称' '我的测试群' '83-final-create-title'
}
CloseKeyboard '84-final-create-keyboard-closed'
Step 'Click' '小雨 林' '85-final-create-contact-one'
Step 'Click' '小陈' '86-final-create-contact-two'
Step 'Click' '确认创建群聊' '87-final-created'
InputField '发送一条演示消息' '新群消息测试' '88-final-new-group-input'
Step 'Click' '发送' '89-final-new-group-sent'
CloseKeyboard '90-final-keyboard-closed'
Step 'Click' '‹' '91-final-created-return'
Step 'Click' 'Harmogram 测试群' '92-final-anonymous-chat'
& $hdcPath -t $Device shell uitest uiInput swipe 700 900 700 2250 600 | Out-Null
Step 'Dump' '' '93-final-anonymous-sender'
& $hdcPath -t $Device shell uitest uiInput swipe 700 900 700 2250 600 | Out-Null
Step 'Dump' '' '94-final-anonymous-visible'
Capture 'anonymous'
Write-Host "UI evidence recorded for $($manifest.sha256) in $outputPath"
