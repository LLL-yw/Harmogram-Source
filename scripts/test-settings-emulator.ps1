#requires -Version 7.0
param([string]$OutputDirectory = 'dist/runtime-tests/settings-0.9.0-20261014-final-run3', [string]$Device = '127.0.0.1:5555',
  [ValidatePattern('^\d+\.\d+\.\d+$')][string]$Version = '0.9.0')
$ErrorActionPreference = 'Stop'
$hdcPath = 'E:\DevEco Studio\sdk\default\openharmony\toolchains\hdc.exe'
$workspacePath = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$outputPath = [IO.Path]::GetFullPath((Join-Path $workspacePath $OutputDirectory))
$manifest = Get-Content -LiteralPath "$workspacePath/dist/Harmogram-$Version-x86_64-demo-unsigned.manifest.json" -Raw | ConvertFrom-Json
if ($manifest.tdlibIncluded -or $manifest.abi -ne 'x86_64') { throw 'Only the offline emulator package is permitted' }
New-Item -ItemType Directory -Force $outputPath | Out-Null
$checks = [Collections.Generic.List[object]]::new()
$outgoing = '/data/app/el2/100/base/com.example.harmogram/haps/entry/files/outgoing'
function Walk($node) { $node.attributes; foreach ($child in $node.children) { Walk $child } }
function Nodes([string]$label) { @(Walk (Get-Content -LiteralPath "$outputPath/$label.json" -Raw | ConvertFrom-Json)) }
function Step([string]$action,[string]$label,[string]$id='',[string]$text='') {
  & "$PSScriptRoot/emulator-ui.ps1" -Action $action -Label $label -NodeId $id -Text $text -Device $Device -OutputDirectory $OutputDirectory | Out-Null
  if ($Action -eq 'Dump') { Copy-Item -LiteralPath "$outputPath/$label-before.json" -Destination "$outputPath/$label.json" }
  Write-Host $label
}
function AssertUI([string]$name,[string]$label,[scriptblock]$predicate) {
  if (!(& $predicate @(Nodes $label))) { throw "UI assertion failed: $name ($label)" }
  $checks.Add(@{name=$name;passed=$true;evidence="$label.json"})
}
function Wait([string]$label,[string]$id,[string]$text='') {
  for ($attempt=0;$attempt -lt 12;$attempt++) {
    Step 'Dump' "$label-$attempt"
    if ((Nodes "$label-$attempt") | Where-Object { $_.visible -eq 'true' -and ((!$id -or $_.id -eq $id) -and (!$text -or $_.text -match $text)) }) {
      Copy-Item -LiteralPath "$outputPath/$label-$attempt.json" -Destination "$outputPath/$label.json"; return
    }
  }
  throw "UI not ready: $label"
}
function StartWelcome([string]$label) {
  & $hdcPath -t $Device shell aa force-stop com.example.harmogram | Out-Null
  & $hdcPath -t $Device shell aa start -a EntryAbility -b com.example.harmogram | Out-Null
  Wait $label 'open-settings-welcome'
}
function Input([string]$id,[string]$value,[string]$label) {
  Step 'Dump' "$label-field"
  $field = (Nodes "$label-field") | Where-Object { $_.id -eq $id -and $_.visible -eq 'true' } | Select-Object -First 1
  if (!$field -or $field.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$') { throw "Input unavailable: $id" }
  & $hdcPath -t $Device shell uitest uiInput inputText ([int](([int]$Matches[1]+[int]$Matches[3])/2)) ([int](([int]$Matches[2]+[int]$Matches[4])/2)) $value | Out-Null
  Step 'Dump' $label
  if (!((Nodes $label) | Where-Object { $_.id -eq $id -and $_.text -ceq $value })) { throw "Input mismatch: $id" }
}
function Files([string]$label) {
  $listCommand = "if [ -d '$outgoing' ]; then ls -1 '$outgoing'; fi"
  $names = @(& $hdcPath -t $Device shell $listCommand) | ForEach-Object { $_.Trim() } | Where-Object { $_ }
  ConvertTo-Json -InputObject @($names) | Set-Content -Encoding utf8 -LiteralPath "$outputPath/$label.json"
  return @($names)
}
function Capture([string]$name) {
  & $hdcPath -t $Device shell uitest screenCap -p /data/local/tmp/harmogram-settings.png | Out-Null
  & $hdcPath -t $Device file recv /data/local/tmp/harmogram-settings.png "$outputPath/$name.png" | Out-Null
}
& $hdcPath -t $Device shell aa force-stop com.example.harmogram | Out-Null
& $hdcPath -t $Device install -r "$workspacePath/dist/$($manifest.artifact)" | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Install failed' }
StartWelcome '00-welcome'
Step 'Click' '01-offline-settings' 'open-settings-welcome'
Wait '02-settings-ready' 'settings-cleanup'
AssertUI 'Settings work without a connection; proxy mutations are disabled' '02-settings-ready' { param($n) @($n | Where-Object { $_.id -eq 'settings-proxies' -and $_.enabled -eq 'false' }).Count -eq 1 }
if ((Nodes '02-settings-ready') | Where-Object { $_.text -ceq '新消息自动滚动：开' }) { Step 'Click' '03-setting-off' 'settings-autoscroll' }
Wait '04-off-saved' 'settings-autoscroll' '：关$'
AssertUI 'Auto-scroll can be disabled' '04-off-saved' { param($n) @($n | Where-Object { $_.text -ceq '新消息自动滚动：关' }).Count -eq 1 }
StartWelcome '05-restarted'
Step 'Click' '06-settings-restarted' 'open-settings-welcome'
Wait '07-preference-persisted' 'settings-autoscroll' '：关$'
AssertUI 'Preference survives a process restart' '07-preference-persisted' { param($n) @($n | Where-Object { $_.text -ceq '新消息自动滚动：关' }).Count -eq 1 }
Step 'Click' '08-setting-restored' 'settings-autoscroll'
Wait '09-on-saved' 'settings-autoscroll' '：开$'
Step 'Click' '10-welcome-return' 'settings-back'
Step 'Click' '11-demo-list' '' '体验离线演示'
Step 'Click' '12-demo-settings' 'open-settings'
Step 'Click' '13-proxies' 'settings-proxies'
Wait '14-proxies-ready' 'proxy-add'
AssertUI 'Proxy demo is explicitly offline and simulated' '14-proxies-ready' { param($n) @($n | Where-Object { $_.text -like '*测速为模拟数值*' }).Count -eq 1 }
Step 'Click' '15-add' 'proxy-add'
Step 'Click' '16-invalid-empty' 'proxy-save'
Wait '17-invalid-feedback' 'settings-error' '有效'
AssertUI 'Invalid proxy server is rejected in the form' '17-invalid-feedback' { param($n) @($n | Where-Object { $_.text -like '*有效的域名*' }).Count -eq 1 }
Input 'proxy-server' 'proxy.example.com' '18-server'
Step 'Click' '19-keyboard-closed' 'proxy-end-input'
Step 'Click' '20-saved' 'proxy-save'
Wait '21-socks-saved' 'proxy-endpoint-1' '^proxy.example.com:1080$'
AssertUI 'SOCKS5 is saved and enabled' '21-socks-saved' { param($n) @($n | Where-Object { $_.text -ceq '已启用 · SOCKS5' }).Count -eq 1 }
Step 'Click' '22-ping' 'proxy-ping-1'
Wait '23-ping-ready' 'settings-notice' '^模拟延迟：123 ms$'
AssertUI 'Synthetic ping is labelled instead of claiming real connectivity' '23-ping-ready' { param($n) @($n | Where-Object { $_.text -ceq '模拟延迟：123 ms' }).Count -eq 1 }
Step 'Click' '24-edit' 'proxy-edit-1'
AssertUI 'Editing restores existing server' '24-edit' { param($n) @($n | Where-Object { $_.id -eq 'proxy-server' -and $_.text -ceq 'proxy.example.com' }).Count -eq 1 }
Step 'Click' '25-http' 'proxy-type-http'
Step 'Click' '26-http-only' 'proxy-http-only'
Step 'Click' '27-edited' 'proxy-save'
Wait '28-http-saved' 'proxy-endpoint-1'
AssertUI 'Existing proxy can change to HTTP without duplicating the entry' '28-http-saved' { param($n) @($n | Where-Object { $_.id -like 'proxy-endpoint-*' }).Count -eq 1 -and @($n | Where-Object { $_.text -ceq '已启用 · HTTP' }).Count -eq 1 }
Step 'Click' '29-disabled' 'proxy-disable'
Wait '30-disable-ready' 'settings-notice' '已关闭'
AssertUI 'Disabling proxy updates the list state' '30-disable-ready' { param($n) @($n | Where-Object { $_.text -ceq '未启用 · HTTP' }).Count -eq 1 }
Step 'Click' '31-enabled' 'proxy-enable-1'
Wait '32-enable-ready' '' '^已启用 · HTTP$'
AssertUI 'An existing proxy can be enabled again' '32-enable-ready' { param($n) @($n | Where-Object { $_.text -ceq '已启用 · HTTP' }).Count -eq 1 }
Capture 'proxy-list'
Step 'Click' '33-remove-prompt' 'proxy-remove-1'
AssertUI 'Removal asks which proxy to confirm' '33-remove-prompt' { param($n) @($n | Where-Object { $_.id -eq 'proxy-confirm-remove' }).Count -eq 1 }
Step 'Click' '34-remove-confirm' 'proxy-confirm-remove'
Wait '35-empty-proxies' '' '^暂无代理$'
AssertUI 'Confirmed removal empties the list' '35-empty-proxies' { param($n) @($n | Where-Object { $_.id -like 'proxy-endpoint-*' }).Count -eq 0 }
Step 'Click' '36-settings-return' 'settings-back'
Step 'Click' '37-list-return' 'settings-back'
$baseline = @(Files '38-baseline-files')
Step 'Click' '39-chat' '' '收藏夹 · 演示'
Step 'Click' '40-attachments' '' '+'
Step 'Click' '41-document' '' '演示文件'
Wait '42-document-ready' '' '^demo-document.txt$'
Step 'Click' '43-list-with-draft' '' '‹'
Step 'Click' '44-held-settings' 'open-settings'
Wait '45-held-ready' 'settings-storage-reclaimable' '^可回收 0 个'
AssertUI 'Current attachment draft is not reclaimable' '45-held-ready' { param($n) @($n | Where-Object { $_.id -eq 'settings-storage-reclaimable' -and $_.text -ceq '可回收 0 个 · 0 B' }).Count -eq 1 }
$held = @(Files '46-held-files')
$orphan = @($held | Where-Object { $_ -notin $baseline })
if ($orphan.Count -ne 1) { throw 'Expected one staged document file' }
StartWelcome '47-orphan-restart'
Step 'Click' '48-orphan-settings' 'open-settings-welcome'
Wait '49-orphan-ready' 'settings-storage-reclaimable' '^可回收 1 个'
AssertUI 'Interrupted never-submitted attachment becomes reclaimable after restart' '49-orphan-ready' { param($n) @($n | Where-Object { $_.id -eq 'settings-storage-reclaimable' -and $_.text -like '可回收 1 个*' }).Count -eq 1 }
Step 'Click' '50-cleaned' 'settings-cleanup'
Wait '51-cleanup-complete' 'settings-notice' '^已清理 1 个未提交附件$'
AssertUI 'Cleanup reports the actual reclaimed file' '51-cleanup-complete' { param($n) @($n | Where-Object { $_.id -eq 'settings-storage-reclaimable' -and $_.text -ceq '可回收 0 个 · 0 B' }).Count -eq 1 }
$after = @(Files '52-after-cleanup-files')
if ($orphan[0] -in $after -or @($baseline | Where-Object { $_ -notin $after }).Count) { throw 'Cleanup did not preserve unknown historical files' }
$checks.Add(@{name='Cleanup deletes the orphan on disk and preserves every historical file';passed=$true;evidence=@('38-baseline-files.json','46-held-files.json','52-after-cleanup-files.json')})
Capture 'attachment-cleanup'
Step 'Click' '53-welcome' 'settings-back'
Step 'Click' '54-demo' '' '体验离线演示'
Step 'Click' '55-chat' '' '收藏夹 · 演示'
Step 'Click' '56-picker' '' '+'
Step 'Click' '57-document' '' '演示文件'
Wait '58-document-ready' '' '^demo-document.txt$'
Step 'Click' '59-submitted' '' '发送'
Wait '60-uploaded' '' '^已上传'
$sent = @(Files '61-sent-files')
$protected = @($sent | Where-Object { $_ -notin $after })
if ($protected.Count -ne 1 -or $protected[0] -notmatch '^\d+-\d+-[^/\\]+$') { throw 'Expected one submitted source file' }
& $hdcPath -t $Device file recv "$outgoing/$($protected[0])" "$outputPath/protected-before.txt" | Out-Null
$beforeHash = (Get-FileHash -Algorithm SHA256 -LiteralPath "$outputPath/protected-before.txt").Hash.ToLowerInvariant()
StartWelcome '62-protected-restart'
Step 'Click' '63-protected-settings' 'open-settings-welcome'
Wait '64-protected-ready' 'settings-storage-reclaimable' '^可回收 0 个'
AssertUI 'Submitted attachment is protected across a process restart' '64-protected-ready' { param($n) @($n | Where-Object { $_.id -eq 'settings-storage-reclaimable' -and $_.text -ceq '可回收 0 个 · 0 B' }).Count -eq 1 }
Step 'Click' '65-protected-cleanup' 'settings-cleanup'
Wait '66-protected-preserved' 'settings-notice' '^已清理 0 个未提交附件$'
$final = @(Files '67-protected-files')
if ($protected[0] -notin $final) { throw 'Submitted source was removed' }
& $hdcPath -t $Device file recv "$outgoing/$($protected[0])" "$outputPath/protected-after.txt" | Out-Null
$afterHash = (Get-FileHash -Algorithm SHA256 -LiteralPath "$outputPath/protected-after.txt").Hash.ToLowerInvariant()
if ($beforeHash -ne $afterHash) { throw 'Submitted source changed during cleanup' }
$checks.Add(@{name='Submitted source survives restart and cleanup with identical SHA256';passed=$true;evidence=@('protected-before.txt','protected-after.txt');sha256=$afterHash})
Capture 'final-settings'
@($manifest, (Get-Content -LiteralPath "$workspacePath/dist/Harmogram-$Version-arm64-unsigned.manifest.json" -Raw | ConvertFrom-Json)) |
  Select-Object artifact,sha256,bytes,tdlibIncluded | ConvertTo-Json -Depth 6 | Set-Content -Encoding utf8 -LiteralPath "$outputPath/tested-artifacts.json"
Set-Content -Encoding utf8 -LiteralPath "$outputPath/app-errors.log" -Value '' -NoNewline
& $hdcPath -t $Device shell 'hilog -x -L E -T Harmogram' | Add-Content -Encoding utf8 -LiteralPath "$outputPath/app-errors.log"
& $hdcPath -t $Device shell 'hilog -x -L F -T Harmogram' | Add-Content -Encoding utf8 -LiteralPath "$outputPath/app-errors.log"
@{testedAtUtc=[DateTime]::UtcNow.ToString('o');passed=$true;total=$checks.Count;checks=$checks;version=$Version;device=$Device;
  runtime='HarmonyOS 7 / API 26 / x86_64 offline demo';realProxyTested=$false;realAccountTested=$false;arm64RuntimeTested=$false} |
  ConvertTo-Json -Depth 10 | Set-Content -Encoding utf8 -LiteralPath "$outputPath/ui-checks.json"
Write-Host "Passed $($checks.Count) settings UI/file checks: $outputPath"
