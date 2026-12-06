#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/proxy-import-0.10.0-20261014-final', [string]$Device='127.0.0.1:5557')
$ErrorActionPreference='Stop'
$hdcPath='E:\DevEco Studio\sdk\default\openharmony\toolchains\hdc.exe'
$workspacePath=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$outputPath=[IO.Path]::GetFullPath((Join-Path $workspacePath $OutputDirectory))
$manifest=Get-Content -LiteralPath "$workspacePath/dist/Harmogram-0.10.0-x86_64-demo-unsigned.manifest.json" -Raw | ConvertFrom-Json
if($manifest.tdlibIncluded -or $manifest.abi -ne 'x86_64'){throw 'Offline emulator package required'}
New-Item -ItemType Directory -Force $outputPath | Out-Null
$checks=[Collections.Generic.List[object]]::new()
function Walk($node){$node.attributes;foreach($child in $node.children){Walk $child}}
function Nodes([string]$label){@(Walk (Get-Content -LiteralPath "$outputPath/$label.json" -Raw | ConvertFrom-Json))}
function Step([string]$action,[string]$label,[string]$id='',[string]$text=''){
  & "$PSScriptRoot/emulator-ui.ps1" -Device $Device -Action $action -Label $label -NodeId $id -Text $text -OutputDirectory $OutputDirectory | Out-Null
  if($action -eq 'Dump'){Copy-Item -LiteralPath "$outputPath/$label-before.json" -Destination "$outputPath/$label.json"}
  Write-Host $label
}
function Wait([string]$label,[string]$id,[string]$text=''){
  for($attempt=0;$attempt -lt 12;$attempt++){
    Step 'Dump' "$label-$attempt"
    if((Nodes "$label-$attempt") | Where-Object {$_.visible -eq 'true' -and (!$id -or $_.id -eq $id) -and (!$text -or $_.text -match $text)}){
      Copy-Item -LiteralPath "$outputPath/$label-$attempt.json" -Destination "$outputPath/$label.json";return
    }
  }
  throw "UI not ready: $label"
}
function Check([string]$name,[string]$label,[scriptblock]$predicate){
  if(!(& $predicate @(Nodes $label))){throw "UI check failed: $name ($label)"}
  $checks.Add(@{name=$name;passed=$true;evidence="$label.json"})
}
function Capture([string]$label){
  & $hdcPath -t $Device shell uitest screenCap -p /data/local/tmp/harmogram-proxy-import.png | Out-Null
  & $hdcPath -t $Device file recv /data/local/tmp/harmogram-proxy-import.png "$outputPath/$label.png" | Out-Null
}
& $hdcPath -t $Device shell aa force-stop com.example.harmogram | Out-Null
& $hdcPath -t $Device install -r "$workspacePath/dist/$($manifest.artifact)" | Out-Null
& $hdcPath -t $Device shell aa start -a EntryAbility -b com.example.harmogram | Out-Null
Wait '00-welcome' 'open-settings-welcome'
Step 'Click' '01-list' '' '体验离线演示'
Step 'Click' '02-settings' 'open-settings'
Step 'Click' '03-proxies' 'settings-proxies'
Wait '04-list-ready' 'proxy-import-open'
Step 'Click' '05-import' 'proxy-import-open'
Check 'Import entry exposes system scanner and masked link input' '05-import' {param($n) @($n|Where-Object {$_.id -eq 'proxy-import-scan'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'proxy-link-input'}).Count -eq 1}
Step 'Click' '06-socks-preview' 'proxy-import-demo-socks'
Check 'SOCKS5 preview shows the intended endpoint before saving' '06-socks-preview' {param($n) @($n|Where-Object {$_.id -eq 'proxy-import-endpoint' -and $_.text -ceq 'proxy.example.com:1080'}).Count -eq 1 -and @($n|Where-Object {$_.text -ceq 'SOCKS5'}).Count -eq 1}
Check 'Preview says no proxy was saved or enabled' '06-socks-preview' {param($n) @($n|Where-Object {$_.text -ceq '尚未保存或启用。确认后才改变代理配置。'}).Count -eq 1}
Step 'Click' '07-canceled-preview' 'proxy-import-cancel'
Check 'Cancel returns to import input without confirmation controls' '07-canceled-preview' {param($n) @($n|Where-Object {$_.id -eq 'proxy-link-input'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'proxy-import-confirm'}).Count -eq 0}
Step 'Click' '08-return-list' 'proxy-import-back'
Check 'Canceled preview does not add a proxy to the actual list' '08-return-list' {param($n) @($n|Where-Object {$_.text -ceq '暂无代理'}).Count -eq 1 -and @($n|Where-Object {$_.id -like 'proxy-endpoint-*'}).Count -eq 0}
Step 'Click' '09-import-again' 'proxy-import-open'
Step 'Click' '10-socks-preview' 'proxy-import-demo-socks'
Step 'Click' '11-confirmed' 'proxy-import-confirm'
Wait '12-socks-enabled' 'settings-notice' '已导入'
Check 'Explicit confirmation adds and enables SOCKS5' '12-socks-enabled' {param($n) @($n|Where-Object {$_.text -ceq '已启用 · SOCKS5'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'proxy-endpoint-1'}).Count -eq 1}
Step 'Click' '13-reimport' 'proxy-import-open'
Step 'Click' '14-repeat-preview' 'proxy-import-demo-socks'
Step 'Click' '15-repeat-save-only' 'proxy-import-save-only'
Wait '16-deduplicated' 'settings-notice' '已导入'
Check 'Reimport reuses the same proxy ID and keeps an existing active configuration' '16-deduplicated' {param($n) @($n|Where-Object {$_.id -like 'proxy-endpoint-*'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'proxy-endpoint-1'}).Count -eq 1 -and @($n|Where-Object {$_.text -ceq '已启用 · SOCKS5'}).Count -eq 1}
Step 'Click' '17-mt-import' 'proxy-import-open'
Step 'Click' '18-mt-preview' 'proxy-import-demo-mtproto'
Check 'MTProto preview hides the actual secret' '18-mt-preview' {param($n) @($n|Where-Object {$_.text -ceq 'MTPROTO'}).Count -eq 1 -and @($n|Where-Object {$_.text -ceq '认证信息：已提供，内容隐藏'}).Count -eq 1 -and @($n|Where-Object {$_.text -like '*0123456789abcdef*'}).Count -eq 0}
Capture 'mtproto-preview'
Step 'Click' '19-mt-save-only' 'proxy-import-save-only'
Wait '20-mt-saved' 'settings-notice' '已导入'
Check 'Save-only keeps the new MTProto proxy disabled' '20-mt-saved' {param($n) @($n|Where-Object {$_.text -ceq '未启用 · MTPROTO'}).Count -eq 1 -and @($n|Where-Object {$_.text -ceq '已启用 · SOCKS5'}).Count -eq 1}
Capture 'proxy-import-list'
Step 'Click' '21-settings-return' 'settings-back'
Step 'Click' '22-list-return' 'settings-back'
Step 'Click' '23-social' '' '扫码加好友'
Step 'Click' '24-social-proxy' 'social-demo-proxy'
Check 'General scanner entry routes proxy links to the shared preview' '24-social-proxy' {param($n) @($n|Where-Object {$_.id -eq 'proxy-import-title'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'proxy-import-endpoint' -and $_.text -ceq 'proxy.example.com:443'}).Count -eq 1}
Step 'Click' '25-social-cancel' 'proxy-import-back'
Check 'Canceling proxy routing returns to the contact scanner' '25-social-cancel' {param($n) @($n|Where-Object {$_.text -ceq '扫码加好友'}).Count -eq 1 -and @($n|Where-Object {$_.text -ceq '演示联系人码'}).Count -eq 1}
Step 'Click' '26-social-proxy-again' 'social-demo-proxy'
Step 'Click' '27-social-confirm' 'proxy-import-confirm'
Wait '28-social-imported' '' '^代理已导入，可到设置查看状态$'
Check 'Confirmed scanner import returns with an explicit acknowledgement' '28-social-imported' {param($n) @($n|Where-Object {$_.text -ceq '代理已导入，可到设置查看状态'}).Count -eq 1}
Step 'Click' '29-social-close' '' '返回'
Step 'Click' '30-settings' 'open-settings'
Step 'Click' '31-proxies' 'settings-proxies'
Wait '32-final-list' 'proxy-import-open'
Check 'Scanner confirmation activates the existing MTProto entry and disables SOCKS5' '32-final-list' {param($n) @($n|Where-Object {$_.id -like 'proxy-endpoint-*'}).Count -eq 2 -and @($n|Where-Object {$_.text -ceq '已启用 · MTPROTO'}).Count -eq 1 -and @($n|Where-Object {$_.text -ceq '未启用 · SOCKS5'}).Count -eq 1}
Capture 'scanner-import-result'
@($manifest,(Get-Content -LiteralPath "$workspacePath/dist/Harmogram-0.10.0-arm64-unsigned.manifest.json" -Raw|ConvertFrom-Json))|
  Select-Object artifact,sha256,bytes,tdlibIncluded|ConvertTo-Json -Depth 6|Set-Content -Encoding utf8 "$outputPath/tested-artifacts.json"
Set-Content -Encoding utf8 -LiteralPath "$outputPath/app-errors.log" -Value '' -NoNewline
& $hdcPath -t $Device shell 'hilog -x -L E -T Harmogram'|Add-Content -Encoding utf8 "$outputPath/app-errors.log"
& $hdcPath -t $Device shell 'hilog -x -L F -T Harmogram'|Add-Content -Encoding utf8 "$outputPath/app-errors.log"
@{testedAtUtc=[DateTime]::UtcNow.ToString('o');version='0.10.0';passed=$true;device=$Device;checks=$checks;total=$checks.Count;
  realProxyTested=$false;physicalQrRecognitionTested=$false;scope='Offline proxy links and explicit confirmation; shared scanner route using a labelled demo fixture'}|
  ConvertTo-Json -Depth 10|Set-Content -Encoding utf8 "$outputPath/ui-checks.json"
Write-Host "Passed $($checks.Count) proxy import UI checks"
