#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/proxy-paste-0.10.0-20261014-final', [string]$Device='127.0.0.1:5557')
$ErrorActionPreference='Stop'
$hdcPath='E:\DevEco Studio\sdk\default\openharmony\toolchains\hdc.exe'
$workspacePath=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$outputPath=[IO.Path]::GetFullPath((Join-Path $workspacePath $OutputDirectory))
$manifest=Get-Content -LiteralPath "$workspacePath/dist/Harmogram-0.10.0-x86_64-demo-unsigned.manifest.json" -Raw|ConvertFrom-Json
if($manifest.tdlibIncluded -or $manifest.abi -ne 'x86_64'){throw 'Offline emulator package required'}
New-Item -ItemType Directory -Force $outputPath | Out-Null
$checks=[Collections.Generic.List[object]]::new()
function Walk($node){$node.attributes;foreach($child in $node.children){Walk $child}}
function Nodes([string]$label){@(Walk (Get-Content -LiteralPath "$outputPath/$label.json" -Raw|ConvertFrom-Json))}
function Step([string]$action,[string]$label,[string]$id='',[string]$text=''){
 & "$PSScriptRoot/emulator-ui.ps1" -Device $Device -Action $action -Label $label -NodeId $id -Text $text -OutputDirectory $OutputDirectory|Out-Null
 if($action -eq 'Dump'){Copy-Item -LiteralPath "$outputPath/$label-before.json" -Destination "$outputPath/$label.json"}
 Write-Host $label
}
function Check([string]$name,[string]$label,[scriptblock]$predicate){
 if(!(& $predicate @(Nodes $label))){throw "UI check failed: $name ($label)"}
 $checks.Add(@{name=$name;passed=$true;evidence="$label.json"})
}
function Input([string]$value,[string]$label){
 Step 'Dump' "$label-field"
 $field=(Nodes "$label-field")|Where-Object {$_.id -eq 'proxy-link-input' -and $_.visible -eq 'true'}|Select-Object -First 1
 if(!$field -or $field.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw 'Masked link input unavailable'}
 $x=[int](([int]$Matches[1]+[int]$Matches[3])/2);$y=[int](([int]$Matches[2]+[int]$Matches[4])/2)
 # hdc shell assembles a remote shell command. Quote '&', percent data and apostrophes as data.
 $sq=[string][char]39;$dq=[string][char]34;$quoted=$sq+$value.Replace($sq,$sq+$dq+$sq+$dq+$sq)+$sq
 & $hdcPath -t $Device shell uitest uiInput inputText $x $y $quoted|Out-Null
 Step 'Dump' $label
}
& $hdcPath -t $Device shell aa force-stop com.example.harmogram|Out-Null
& $hdcPath -t $Device install -r "$workspacePath/dist/$($manifest.artifact)"|Out-Null
& $hdcPath -t $Device shell aa start -a EntryAbility -b com.example.harmogram|Out-Null
for($attempt=0;$attempt -lt 12;$attempt++){
 Step 'Dump' "00-welcome-$attempt"
 if((Nodes "00-welcome-$attempt")|Where-Object {$_.text -ceq '体验离线演示'}){break}
}
Step 'Click' '01-list' '' '体验离线演示'
Step 'Click' '02-settings' 'open-settings'
Step 'Click' '03-proxies' 'settings-proxies'
Step 'Click' '04-import' 'proxy-import-open'
Input 'https://t.me.evil.test/socks?server=a&port=1' '05-spoof-input'
Step 'Click' '06-end-input' 'proxy-import-end-input'
Step 'Click' '07-spoof-rejected' 'proxy-import-preview'
Check 'Pasted forged host is rejected with no proxy preview' '07-spoof-rejected' {param($n) @($n|Where-Object {$_.id -eq 'proxy-import-error' -and $_.text -like '*仅支持*'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'proxy-import-confirm'}).Count -eq 0}
Step 'Click' '08-list-after-spoof' 'proxy-import-back'
Check 'Rejected pasted link leaves the actual proxy list empty' '08-list-after-spoof' {param($n) @($n|Where-Object {$_.text -ceq '暂无代理'}).Count -eq 1}
Step 'Click' '09-import-again' 'proxy-import-open'
Input 'tg://socks?server=auth.example.com&port=2080&user=%E5%B0%8F%E9%9B%A8&pass=private-demo%2Bpassword%3Dx' '10-valid-input'
Step 'Click' '11-end-input' 'proxy-import-end-input'
Step 'Click' '12-valid-preview' 'proxy-import-preview'
Check 'Actual pasted query previews the decoded endpoint while hiding authentication' '12-valid-preview' {param($n) @($n|Where-Object {$_.id -eq 'proxy-import-endpoint' -and $_.text -ceq 'auth.example.com:2080'}).Count -eq 1 -and @($n|Where-Object {$_.text -ceq '认证信息：已提供，内容隐藏'}).Count -eq 1 -and @($n|Where-Object {$_.text -like '*private-demo*' -or $_.text -ceq '小雨'}).Count -eq 0}
Step 'Click' '13-save-only' 'proxy-import-save-only'
for($attempt=0;$attempt -lt 12;$attempt++){
 Step 'Dump' "14-imported-$attempt"
 if((Nodes "14-imported-$attempt")|Where-Object {$_.text -ceq '未启用 · SOCKS5'}){
  Copy-Item -LiteralPath "$outputPath/14-imported-$attempt.json" -Destination "$outputPath/14-imported.json";break
 }
}
Check 'The pasted proxy is saved disabled only after explicit confirmation' '14-imported' {param($n) @($n|Where-Object {$_.id -eq 'proxy-endpoint-1' -and $_.text -ceq 'auth.example.com:2080'}).Count -eq 1 -and @($n|Where-Object {$_.text -ceq '未启用 · SOCKS5'}).Count -eq 1}
Step 'Click' '15-edit-imported' 'proxy-edit-1'
Check 'Imported percent-encoded UTF8 username survives into the edit form' '15-edit-imported' {param($n) @($n|Where-Object {$_.id -eq 'proxy-username' -and $_.text -ceq '小雨'}).Count -eq 1}
& $hdcPath -t $Device shell uitest screenCap -p /data/local/tmp/harmogram-proxy-paste.png|Out-Null
& $hdcPath -t $Device file recv /data/local/tmp/harmogram-proxy-paste.png "$outputPath/imported-proxy-edit.png"|Out-Null
@($manifest,(Get-Content -LiteralPath "$workspacePath/dist/Harmogram-0.10.0-arm64-unsigned.manifest.json" -Raw|ConvertFrom-Json))|
 Select-Object artifact,sha256,bytes,tdlibIncluded|ConvertTo-Json -Depth 6|Set-Content -Encoding utf8 "$outputPath/tested-artifacts.json"
Set-Content -Encoding utf8 -LiteralPath "$outputPath/app-errors.log" -Value '' -NoNewline
& $hdcPath -t $Device shell 'hilog -x -L E -T Harmogram'|Add-Content -Encoding utf8 "$outputPath/app-errors.log"
& $hdcPath -t $Device shell 'hilog -x -L F -T Harmogram'|Add-Content -Encoding utf8 "$outputPath/app-errors.log"
@{testedAtUtc=[DateTime]::UtcNow.ToString('o');version='0.10.0';passed=$true;total=$checks.Count;checks=$checks;realProxyTested=$false;physicalQrRecognitionTested=$false;
 scope='Actual SDK text input of labelled synthetic URLs into the masked link field; no real credentials or network'}|
 ConvertTo-Json -Depth 10|Set-Content -Encoding utf8 "$outputPath/ui-checks.json"
Write-Host "Passed $($checks.Count) actual proxy paste UI checks"
