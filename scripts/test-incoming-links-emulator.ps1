#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/links-0.11.0-20261015-final', [string]$Device='127.0.0.1:5557')
$ErrorActionPreference='Stop'
$hdcPath='E:\DevEco Studio\sdk\default\openharmony\toolchains\hdc.exe'
$workspacePath=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$outputPath=[IO.Path]::GetFullPath((Join-Path $workspacePath $OutputDirectory))
New-Item -ItemType Directory -Force $outputPath | Out-Null
$checks=[Collections.Generic.List[object]]::new()
function Walk($node){$node.attributes;foreach($child in $node.children){Walk $child}}
function Nodes([string]$label){@(Walk (Get-Content -LiteralPath "$outputPath/$label.json" -Raw|ConvertFrom-Json))}
function Step([string]$action,[string]$label,[string]$id='',[string]$text=''){
  & "$PSScriptRoot/emulator-ui.ps1" -Device $Device -Action $action -Label $label -NodeId $id -Text $text -OutputDirectory $OutputDirectory | Out-Null
  if($action -eq 'Dump'){Copy-Item -LiteralPath "$outputPath/$label-before.json" -Destination "$outputPath/$label.json"}
  Write-Host $label
}
function Wait([string]$label,[string]$id,[string]$text=''){
  for($attempt=0;$attempt -lt 12;$attempt++){
    Step 'Dump' "$label-$attempt"
    if((Nodes "$label-$attempt")|Where-Object {$_.visible -eq 'true' -and (!$id -or $_.id -eq $id) -and (!$text -or $_.text -match $text)}){
      Copy-Item -LiteralPath "$outputPath/$label-$attempt.json" -Destination "$outputPath/$label.json"; return
    }
  };throw "UI not ready: $label"
}
function Check([string]$name,[string]$label,[scriptblock]$predicate){
  if(!(& $predicate @(Nodes $label))){throw "UI check failed: $name ($label)"}
  $checks.Add(@{name=$name;passed=$true;evidence="$label.json"})
}
function Send-Link([string]$uri,[string]$label,[switch]$Constrained,[switch]$Explicit){
  $sq=[string][char]39; $dq=[string][char]34
  $quoted=$sq+$uri.Replace($sq,$sq+$dq+$sq+$dq+$sq)+$sq
  $target=if($Explicit){'-b com.example.harmogram -a EntryAbility '}elseif($Constrained){'-b com.example.harmogram '}else{''}
  $result=& $hdcPath -t $Device shell "aa start $target-A ohos.want.action.viewData -U $quoted"
  $result|Set-Content -Encoding utf8 "$outputPath/$label-start.log"
  if(($result -join "`n") -notmatch 'start ability successfully'){throw "URI start failed: $label"}
  Step 'Dump' $label
}
function Capture([string]$label){
  & $hdcPath -t $Device shell uitest screenCap -p /data/local/tmp/harmogram-links.png | Out-Null
  & $hdcPath -t $Device file recv /data/local/tmp/harmogram-links.png "$outputPath/$label.png" | Out-Null
}
$manifest=Get-Content -LiteralPath "$workspacePath/dist/Harmogram-0.11.0-x86_64-demo-unsigned.manifest.json" -Raw|ConvertFrom-Json
if($manifest.tdlibIncluded -or $manifest.abi -ne 'x86_64'){throw 'Offline emulator package required'}
& $hdcPath -t $Device shell aa force-stop com.example.harmogram | Out-Null
$install=& $hdcPath -t $Device install -r (Join-Path "$workspacePath/dist" $manifest.artifact)
if(($install -join "`n") -notmatch 'install bundle successfully'){throw 'Installation failed'}
Send-Link 'tg://contact?token=demo-alice' '00-cold'
Wait '01-pending-welcome' 'open-settings-welcome'
Check 'Cold implicit tg URI launch retains a link on welcome' '01-pending-welcome' {param($n) @($n|Where-Object {$_.id -eq 'incoming-count' -and $_.text -ceq '收到 1 个外部链接'}).Count -eq 1}
Check 'Contact preview is disabled before a client is started' '01-pending-welcome' {param($n) @($n|Where-Object {$_.id -eq 'incoming-open' -and $_.enabled -eq 'false'}).Count -eq 1}
& $hdcPath -t $Device shell pidof com.example.harmogram|Set-Content -Encoding utf8 "$outputPath/cold-pid.txt"
Send-Link 'tg://contact?token=demo-alice' '02-duplicate'
Check 'Repeated warm want is deduplicated while pending' '02-duplicate' {param($n) @($n|Where-Object {$_.id -eq 'incoming-count' -and $_.text -ceq '收到 1 个外部链接'}).Count -eq 1}
Send-Link 'tg://login?token=unsupported-fixture' '03-login-rejected'
Check 'Unsupported login is rejected without consuming pending contact' '03-login-rejected' {param($n) @($n|Where-Object {$_.id -eq 'incoming-notice' -and $_.text -match '暂不支持'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'incoming-count' -and $_.text -ceq '收到 1 个外部链接'}).Count -eq 1}
Step 'Click' '04-dismiss-notice' 'incoming-dismiss-notice'
Step 'Click' '05-connected' '' '体验离线演示'
Wait '06-connected-ready' 'open-settings'
Check 'Pending contact survives connecting to the offline session' '06-connected-ready' {param($n) @($n|Where-Object {$_.id -eq 'incoming-open' -and $_.enabled -eq 'true'}).Count -eq 1}
Step 'Click' '07-contact' 'incoming-open'
Wait '08-profile' '' '^确认添加联系人$'
Check 'External contact opens preview and waits for add confirmation' '08-profile' {param($n) @($n|Where-Object {$_.text -ceq '@alice_demo'}).Count -eq 1 -and @($n|Where-Object {$_.text -ceq '已在 Telegram 联系人中'}).Count -eq 0}
Send-Link 'tg://socks?server=proxy.example.com&port=1080&user=external-fixture&pass=hidden-fixture' '09-warm-proxy'
Check 'Warm proxy cannot replace the active contact preview' '09-warm-proxy' {param($n) @($n|Where-Object {$_.text -ceq '@alice_demo'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'incoming-open' -and $_.enabled -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'proxy-import-title'}).Count -eq 0}
Send-Link 'tg://socks?server=proxy.example.com&port=1080&user=external-fixture&pass=hidden-fixture' '10-proxy-duplicate'
Check 'Duplicate warm proxy preserves a single pending item' '10-proxy-duplicate' {param($n) @($n|Where-Object {$_.id -eq 'incoming-count' -and $_.text -ceq '收到 1 个外部链接'}).Count -eq 1}
Step 'Back' '11-close-contact'
Step 'Click' '12-proxy' 'incoming-open'
Wait '13-proxy-preview' 'proxy-import-title'
Check 'Proxy URI opens shared preview with the intended endpoint' '13-proxy-preview' {param($n) @($n|Where-Object {$_.id -eq 'proxy-import-endpoint' -and $_.text -ceq 'proxy.example.com:1080'}).Count -eq 1}
Check 'Proxy credentials are absent from UI text' '13-proxy-preview' {param($n) @($n|Where-Object {$_.text -match 'external-fixture|hidden-fixture'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'proxy-import-auth' -and $_.text -match '内容隐藏'}).Count -eq 1}
Send-Link 'tg://join?invite=harmogram-demo' '14-warm-invite'
Check 'New invitation does not overwrite proxy confirmation' '14-warm-invite' {param($n) @($n|Where-Object {$_.id -eq 'proxy-import-title'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'incoming-open' -and $_.enabled -eq 'false'}).Count -eq 1}
Capture 'external-proxy-preview'
Step 'Click' '15-save-only' 'proxy-import-save-only'
Wait '16-main-with-invite' 'open-settings'
Check 'Explicit proxy save returns to the current session and retains invitation' '16-main-with-invite' {param($n) @($n|Where-Object {$_.id -eq 'incoming-count' -and $_.text -ceq '收到 1 个外部链接'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'proxy-import-title'}).Count -eq 0}
Step 'Click' '17-settings' 'open-settings'
Check 'Settings cannot be interrupted by a queued external link' '17-settings' {param($n) @($n|Where-Object {$_.id -eq 'incoming-open' -and $_.enabled -eq 'false'}).Count -eq 1}
Step 'Click' '18-proxy-list' 'settings-proxies'
Wait '19-proxy-list-ready' 'proxy-import-open'
Check 'Save-only URI import reads back as disabled' '19-proxy-list-ready' {param($n) @($n|Where-Object {$_.text -ceq '未启用 · SOCKS5'}).Count -eq 1 -and @($n|Where-Object {$_.id -like 'proxy-endpoint-*'}).Count -eq 1}
Step 'Click' '20-settings-root' 'settings-back'
Step 'Click' '21-main' 'settings-back'
Step 'Click' '22-invite' 'incoming-open'
Wait '23-invite-preview' '' '^确认加入群$'
Check 'External invitation awaits join confirmation' '23-invite-preview' {param($n) @($n|Where-Object {$_.text -ceq '群邀请'}).Count -eq 1 -and @($n|Where-Object {$_.text -ceq '确认加入群'}).Count -eq 1}
Step 'Back' '24-invite-canceled'
Check 'Canceling invite returns without opening a chat' '24-invite-canceled' {param($n) @($n|Where-Object {$_.id -eq 'open-settings'}).Count -eq 1 -and @($n|Where-Object {$_.text -ceq '确认加入群'}).Count -eq 0}
Send-Link 'https://telegram.me/contact/demo-alice' '25-https-constrained' -Constrained
Check 'Bundle constrained implicit HTTPS URI reaches the inbox' '25-https-constrained' {param($n) @($n|Where-Object {$_.id -eq 'incoming-count' -and $_.text -ceq '收到 1 个外部链接'}).Count -eq 1}
Step 'Click' '26-https-profile' 'incoming-open'
Wait '27-https-profile-ready' '' '^确认添加联系人$'
Check 'HTTPS alias resolves through the existing contact preview' '27-https-profile-ready' {param($n) @($n|Where-Object {$_.text -ceq '@alice_demo'}).Count -eq 1}
Step 'Back' '28-https-close'
Send-Link 'https://t.me.evil.test/alice' '29-forged-explicit' -Explicit
Check 'Even explicit caller cannot bypass authority validation' '29-forged-explicit' {param($n) @($n|Where-Object {$_.id -eq 'incoming-notice' -and $_.text -match '暂不支持'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'incoming-count'}).Count -eq 0}
Step 'Click' '30-dismiss' 'incoming-dismiss-notice'
Step 'Home' '31-background'
Send-Link 'tg://contact?token=demo-alice' '32-background-warm'
Wait '33-resumed' 'incoming-count'
Check 'Background warm URI resumes the existing connected session' '33-resumed' {param($n) @($n|Where-Object {$_.id -eq 'open-settings'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'open-settings-welcome'}).Count -eq 0}
& $hdcPath -t $Device shell pidof com.example.harmogram|Set-Content -Encoding utf8 "$outputPath/warm-pid.txt"
if((Get-Content "$outputPath/cold-pid.txt" -Raw).Trim() -ne (Get-Content "$outputPath/warm-pid.txt" -Raw).Trim()){throw 'Warm URI replaced process'}
$checks.Add(@{name='Warm URI preserves the original process';passed=$true;evidence='warm-pid.txt';comparedWith='cold-pid.txt'})
Step 'Click' '34-ignore' 'incoming-discard'
Check 'Ignore clears the pending link without opening preview' '34-ignore' {param($n) @($n|Where-Object {$_.id -eq 'incoming-count'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'open-settings'}).Count -eq 1}
Send-Link 'tg://contact?token=demo-alice' '35-to-clear'
& $hdcPath -t $Device shell aa force-stop com.example.harmogram | Out-Null
& $hdcPath -t $Device shell aa start -a EntryAbility -b com.example.harmogram | Out-Null
Wait '36-restart' 'open-settings-welcome'
Check 'Process restart does not persist raw external links' '36-restart' {param($n) @($n|Where-Object {$_.id -eq 'incoming-count'}).Count -eq 0}
Capture 'links-cleared-on-restart'
@($manifest,(Get-Content -LiteralPath "$workspacePath/dist/Harmogram-0.11.0-arm64-unsigned.manifest.json" -Raw|ConvertFrom-Json))|
  Select-Object artifact,sha256,bytes,tdlibIncluded|ConvertTo-Json -Depth 6|Set-Content -Encoding utf8 "$outputPath/tested-artifacts.json"
Set-Content -Encoding utf8 -LiteralPath "$outputPath/app-errors.log" -Value '' -NoNewline
& $hdcPath -t $Device shell 'hilog -x -L E -T Harmogram'|Add-Content -Encoding utf8 "$outputPath/app-errors.log"
& $hdcPath -t $Device shell 'hilog -x -L F -T Harmogram'|Add-Content -Encoding utf8 "$outputPath/app-errors.log"
@{testedAtUtc=[DateTime]::UtcNow.ToString('o');version='0.11.0';passed=$true;device=$Device;checks=$checks;total=$checks.Count;
  realTelegramAccountTested=$false;realProxyNetworkTested=$false;httpsDefaultHandlerTested=$false;
  scope='Implicit tg cold/warm launch and bundle constrained implicit HTTPS; offline contact/invite/proxy preview; no real account'}|
  ConvertTo-Json -Depth 10|Set-Content -Encoding utf8 "$outputPath/ui-checks.json"
Write-Host "Passed $($checks.Count) incoming link checks"
