#requires -Version 7.0
param([string]$OutputDirectory = 'dist/runtime-tests/attachments-0.8.0-20261013', [string]$Device = '127.0.0.1:5555',
  [ValidatePattern('^\d+\.\d+\.\d+$')][string]$Version = '0.8.0')
$ErrorActionPreference = 'Stop'
$hdcPath = 'E:\DevEco Studio\sdk\default\openharmony\toolchains\hdc.exe'
$workspacePath = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$outputPath = [IO.Path]::GetFullPath((Join-Path $workspacePath $OutputDirectory))
$manifest = Get-Content -LiteralPath "$workspacePath/dist/Harmogram-$Version-x86_64-demo-unsigned.manifest.json" -Raw | ConvertFrom-Json
if ($manifest.tdlibIncluded -or $manifest.abi -ne 'x86_64') { throw 'Only the offline emulator package is permitted' }
New-Item -ItemType Directory -Force $outputPath | Out-Null
function Step([string]$action,[string]$text,[string]$label,[string]$nodeId='') {
  & "$PSScriptRoot/emulator-ui.ps1" -Action $action -Text $text -Label $label -NodeId $nodeId -Device $Device -OutputDirectory $OutputDirectory | Out-Null
  Write-Host $label
}
function Walk($node) { $node.attributes; foreach ($child in $node.children) { Walk $child } }
function ElementNodes($node) { $node; foreach ($child in $node.children) { ElementNodes $child } }
function GlobalNodes([string]$label) {
  & "$PSScriptRoot/emulator-ui.ps1" -Action Dump -Bundle '' -Label $label -Device $Device -OutputDirectory $OutputDirectory | Out-Null
  return @(Walk (Get-Content -LiteralPath "$outputPath/$label-before.json" -Raw | ConvertFrom-Json))
}
function WaitDocumentPicker([string]$label) {
  for ($attempt=0; $attempt -lt 12; $attempt++) {
    $nodes = GlobalNodes "$label-$attempt"
    if (($nodes | Where-Object { $_.text -ceq '最近' }) -and ($nodes | Where-Object { $_.text -ceq '浏览' }) -and
        ($nodes | Where-Object { $_.text -ceq '完成' }) -and ($nodes | Where-Object { $_.text -match '^已选 \(' })) {
      Copy-Item -LiteralPath "$outputPath/$label-$attempt-before.json" -Destination "$outputPath/$label-before.json"
      return
    }
  }
  throw 'Native document picker did not appear'
}
function GlobalClick([string]$text,[string]$label) {
  & "$PSScriptRoot/emulator-ui.ps1" -Action Click -Bundle '' -Text $text -Label $label -Device $Device -OutputDirectory $OutputDirectory | Out-Null
}
function ConfirmExport {
  $nodes = GlobalNodes '54-export-dialog'
  $field = $nodes | Where-Object { $_.type -eq 'TextInput' -and $_.text -match '^\d+-demo-document\.txt$' } | Select-Object -First 1
  if (!$field) { throw 'Export filename unavailable' }
  $script:exportedName = $field.text
  $root = Get-Content -LiteralPath "$outputPath/54-export-dialog-before.json" -Raw | ConvertFrom-Json
  $sheet = @(ElementNodes $root) | Where-Object { $_.attributes.type -eq 'SheetPage' } | Select-Object -First 1
  if (!$sheet -or $sheet.attributes.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$') { throw 'Export sheet unavailable' }
  $sheetTop = [int]$Matches[2]
  $buttons = @(Walk $sheet | Where-Object { $_.type -eq 'Column' -and $_.clickable -eq 'true' -and $_.visible -eq 'true' } | Where-Object {
    $_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$' -and [int]$Matches[2] -lt ($sheetTop + 200) -and ([int]$Matches[3]-[int]$Matches[1]) -lt 200
  } | Sort-Object { if ($_.bounds -match '^\[(\d+),') { [int]$Matches[1] } })
  # The observed sheet header has close, new-folder and rightmost checkmark controls.
  if ($buttons.Count -ne 3 -or $buttons[2].bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$') { throw 'Export header layout changed' }
  & $hdcPath -t $Device shell uitest uiInput click ([int](([int]$Matches[1]+[int]$Matches[3])/2)) ([int](([int]$Matches[2]+[int]$Matches[4])/2)) | Out-Null
}
function WaitImportedUpload {
  for ($attempt=0; $attempt -lt 12; $attempt++) {
    Step 'Dump' '' "67-import-uploaded-$attempt"
    $root = Get-Content -LiteralPath "$outputPath/67-import-uploaded-$attempt-before.json" -Raw | ConvertFrom-Json
    $bubbles = @(ElementNodes $root | Where-Object { $_.attributes.id -like 'message-bubble-1-*' })
    foreach ($bubble in $bubbles) {
      $items = @(Walk $bubble)
      if (($items | Where-Object { $_.text -ceq $script:exportedName }) -and ($items | Where-Object { $_.text -like '已上传*' }) -and ($items | Where-Object { $_.text -ceq '已发送' })) {
        Copy-Item -LiteralPath "$outputPath/67-import-uploaded-$attempt-before.json" -Destination "$outputPath/67-import-uploaded.json"
        return
      }
    }
  }
  throw 'Imported document did not finish its simulated upload'
}
function WaitText([string]$pattern,[string]$label) {
  for ($attempt=0; $attempt -lt 12; $attempt++) {
    Step 'Dump' '' "$label-$attempt"
    $nodes = @(Walk (Get-Content -LiteralPath "$outputPath/$label-$attempt-before.json" -Raw | ConvertFrom-Json))
    if ($nodes | Where-Object { $_.visible -eq 'true' -and $_.text -match $pattern }) {
      Copy-Item -LiteralPath "$outputPath/$label-$attempt-before.json" -Destination "$outputPath/$label.json"
      return
    }
  }
  throw "UI not ready: $pattern"
}
function InputCaption([string]$text,[string]$label) {
  Step 'Dump' '' "$label-field"
  $nodes = @(Walk (Get-Content -LiteralPath "$outputPath/$label-field-before.json" -Raw | ConvertFrom-Json))
  $field = $nodes | Where-Object { $_.type -eq 'TextArea' -and $_.visible -eq 'true' -and $_.hint -like '添加说明*' } | Select-Object -First 1
  if (!$field -or $field.text -ne '' -or $field.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$') { throw 'Caption field not ready' }
  & $hdcPath -t $Device shell uitest uiInput inputText ([int](([int]$Matches[1]+[int]$Matches[3])/2)) ([int](([int]$Matches[2]+[int]$Matches[4])/2)) $text | Out-Null
  Step 'Dump' '' $label
  $nodes = @(Walk (Get-Content -LiteralPath "$outputPath/$label-before.json" -Raw | ConvertFrom-Json))
  if (!($nodes | Where-Object { $_.type -eq 'TextArea' -and $_.text -ceq $text })) { throw 'Caption input mismatch' }
}
function Capture([string]$label) {
  & $hdcPath -t $Device shell uitest screenCap -p /data/local/tmp/harmogram-attachments.png | Out-Null
  & $hdcPath -t $Device file recv /data/local/tmp/harmogram-attachments.png "$outputPath/$label.png" | Out-Null
}
& $hdcPath -t $Device shell aa force-stop com.example.harmogram | Out-Null
& $hdcPath -t $Device install -r "$workspacePath/dist/$($manifest.artifact)" | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Install failed' }
& $hdcPath -t $Device shell aa start -a EntryAbility -b com.example.harmogram | Out-Null
for ($attempt = 0; $attempt -lt 12; $attempt++) {
  if ($attempt -eq 3) { & $hdcPath -t $Device shell aa start -a EntryAbility -b com.example.harmogram | Out-Null }
  Step 'Dump' '' "00-welcome-$attempt"
  $nodes = @(Walk (Get-Content -LiteralPath "$outputPath/00-welcome-$attempt-before.json" -Raw | ConvertFrom-Json))
  if ($nodes | Where-Object { $_.text -ceq '体验离线演示' }) { break }
}
Step 'Click' '体验离线演示' '01-list'
Step 'Click' '收藏夹 · 演示' '02-chat'
Step 'Click' '' '03-reply-menu' 'message-actions-104857600'
Step 'Click' '回复' '04-reply'
Step 'Click' '+' '05-picker'
Step 'Click' '演示图片' '06-photo-preparing'
WaitText '^demo-photo\.jpg$' '07-photo-ready'
InputCaption '图片说明测试' '08-caption'
Step 'Click' '+' '09-end-editing'
Step 'Click' '收起附件' '10-picker-closed'
Step 'Click' '‹' '11-draft-list'
Step 'Click' '周末计划 · 演示' '12-other-chat'
Step 'Click' '‹' '13-other-return'
Step 'Click' '收藏夹 · 演示' '14-attachment-restored'
Capture 'attachment-draft'
Step 'Click' '发送' '15-photo-submitted'
WaitText '^已上传' '16-photo-uploaded'
Step 'Click' '查看图片' '17-photo-viewer'
WaitText '^图片已加载$' '18-photo-decoded'
Capture 'sent-photo'
Step 'Click' '返回聊天' '19-photo-return'
Step 'Click' '+' '20-video-picker'
Step 'Click' '演示视频' '21-video-preparing'
WaitText '^demo-video\.mp4$' '22-video-ready'
Capture 'video-draft'
Step 'Click' '发送' '23-video-submitted'
WaitText '^播放视频$' '24-video-visible'
Step 'Click' '播放视频' '25-video-player'
WaitText '已暂停 · 0.0 / 8.0 秒' '26-video-prepared'
Capture 'sent-video'
Step 'Click' '播放' '26-play'
WaitText '播放中 · [1-7]\.' '26-progressed'
Capture 'video-playing'
Step 'Click' '暂停' '26-pause'
WaitText '已暂停 · [1-7]\.' '26-paused'
Step 'Click' '返回聊天' '27-video-return'
Step 'Click' '+' '28-document-picker'
Step 'Click' '演示文件' '29-document-preparing'
WaitText '^demo-document\.txt$' '30-document-ready'
Step 'Click' '移除附件' '31-removed'
Step 'Click' '+' '32-document-again'
Step 'Click' '演示文件' '33-document-selected'
WaitText '^demo-document\.txt$' '34-document-ready-again'
Step 'Click' '发送' '35-document-submitted'
WaitText '^保存文件$' '36-document-visible'
Capture 'sent-document'
Step 'Click' '保存文件' '37-save-picker'
& "$PSScriptRoot/emulator-ui.ps1" -Action Dump -Bundle '' -Label '38-save-system' -Device $Device -OutputDirectory $OutputDirectory | Out-Null
Step 'Back' '' '39-save-canceled'
Step 'Click' '+' '40-system-picker'
Step 'Click' '选图片' '41-photo-picker'
& "$PSScriptRoot/emulator-ui.ps1" -Action Dump -Bundle '' -Label '42-photo-system' -Device $Device -OutputDirectory $OutputDirectory | Out-Null
Step 'Back' '' '43-photo-canceled'
Step 'Click' '+' '44-system-video-menu'
Step 'Click' '选视频' '45-system-video'
& "$PSScriptRoot/emulator-ui.ps1" -Action Dump -Bundle '' -Label '46-video-system' -Device $Device -OutputDirectory $OutputDirectory | Out-Null
Step 'Back' '' '47-video-canceled'
Step 'Click' '+' '48-system-document-menu'
Step 'Click' '选文件' '49-system-document'
WaitDocumentPicker '50-document-system'
Step 'Back' '' '51-document-canceled'
Step 'Click' '保存文件' '52-export-open'
GlobalClick 'Documents' '53-export-documents'
ConfirmExport
WaitText '^文件已保存到所选位置$' '55-export-saved'
Step 'Click' '+' '56-import-menu'
Step 'Click' '选文件' '57-import-picker'
$nodes = GlobalNodes '58-import-system'
if ($nodes | Where-Object { $_.text -ceq '知道了' }) { GlobalClick '知道了' '59-import-tip' }
GlobalClick '浏览' '60-import-browse'
GlobalClick '我的手机' '61-import-phone'
GlobalClick 'Documents' '62-import-documents'
$nodes = GlobalNodes '63-import-files'
if (!($nodes | Where-Object { $_.text -ceq $script:exportedName })) { throw 'Exported fixture missing from system picker' }
GlobalClick $script:exportedName '64-import-selected'
WaitText ([regex]::Escape($script:exportedName)) '65-import-ready'
Capture 'imported-document'
$remoteDirectory = '/data/app/el2/100/base/com.example.harmogram/haps/entry/files/outgoing'
$listing = & $hdcPath -t $Device shell "ls -lt $remoteDirectory"
$namePattern = '(\d+-\d+-' + [regex]::Escape($script:exportedName) + ')$'
$line = $listing | Where-Object { $_ -match $namePattern } | Select-Object -First 1
if (!$line -or $line -notmatch $namePattern) { throw 'Imported sandbox fixture missing' }
$importName = $Matches[1]
& $hdcPath -t $Device file recv "$remoteDirectory/$importName" "$outputPath/imported-document.txt" | Out-Null
$originalHash = (Get-FileHash -LiteralPath "$workspacePath/entry/src/main/resources/rawfile/media-demo/document.txt" -Algorithm SHA256).Hash.ToLowerInvariant()
$importedHash = (Get-FileHash -LiteralPath "$outputPath/imported-document.txt" -Algorithm SHA256).Hash.ToLowerInvariant()
if ($originalHash -cne $importedHash) { throw 'Export/import fixture hash mismatch' }
[ordered]@{ exportedName=$script:exportedName; importedSandboxName=$importName; bytes=(Get-Item -LiteralPath "$outputPath/imported-document.txt").Length;
  originalSha256=$originalHash; importedSha256=$importedHash; matched=$true } | ConvertTo-Json | Set-Content -LiteralPath "$outputPath/file-round-trip.json" -Encoding utf8
Step 'Click' '发送' '66-import-sent'
WaitImportedUpload
Capture 'imported-file-sent'
@($manifest, (Get-Content -LiteralPath "$workspacePath/dist/Harmogram-$Version-arm64-unsigned.manifest.json" -Raw | ConvertFrom-Json)) |
  Select-Object artifact,sha256,bytes,tdlibIncluded | ConvertTo-Json -Depth 6 | Set-Content -Encoding utf8 -LiteralPath "$outputPath/tested-artifacts.json"
Set-Content -Encoding utf8 -LiteralPath "$outputPath/app-errors.log" -Value '' -NoNewline
& $hdcPath -t $Device shell 'hilog -x -L E -T Harmogram' | Add-Content -Encoding utf8 -LiteralPath "$outputPath/app-errors.log"
& $hdcPath -t $Device shell 'hilog -x -L F -T Harmogram' | Add-Content -Encoding utf8 -LiteralPath "$outputPath/app-errors.log"
Write-Host "Attachment evidence: $outputPath"
