#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/links-draft-0.11.0-20261015-final-run3',[string]$Device='127.0.0.1:5557')
$ErrorActionPreference='Stop'
$workspacePath=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$outputPath=[IO.Path]::GetFullPath((Join-Path $workspacePath $OutputDirectory))
$hdcPath='E:\DevEco Studio\sdk\default\openharmony\toolchains\hdc.exe'
New-Item -ItemType Directory -Force $outputPath|Out-Null
$checks=[Collections.Generic.List[object]]::new()
function Walk($node){$node.attributes;foreach($child in $node.children){Walk $child}}
function Nodes([string]$label){@(Walk (Get-Content "$outputPath/$label.json" -Raw|ConvertFrom-Json))}
function Step([string]$action,[string]$label,[string]$id='',[string]$text=''){
  & "$PSScriptRoot/emulator-ui.ps1" -Device $Device -Action $action -Label $label -NodeId $id -Text $text -OutputDirectory $OutputDirectory|Out-Null
  if($action -eq 'Dump'){Copy-Item "$outputPath/$label-before.json" "$outputPath/$label.json"};Write-Host $label
}
function Wait([string]$label,[string]$text){
  for($i=0;$i -lt 12;$i++){Step 'Dump' "$label-$i";if((Nodes "$label-$i")|Where-Object {$_.text -ceq $text -and $_.visible -eq 'true'}){
    Copy-Item "$outputPath/$label-$i.json" "$outputPath/$label.json";return
  }};throw "UI not ready: $label"
}
function Check([string]$name,[string]$label,[scriptblock]$predicate){
  if(!(& $predicate @(Nodes $label))){throw "Check failed: $name"};$checks.Add(@{name=$name;passed=$true;evidence="$label.json"})
}
& $hdcPath -t $Device shell aa force-stop com.example.harmogram|Out-Null
& $hdcPath -t $Device shell aa start -b com.example.harmogram -a EntryAbility|Out-Null
Wait '00-welcome' '体验离线演示'
Step 'Click' '01-connect' '' '体验离线演示'
Wait '02-list' '断开'
Step 'Click' '03-disconnect' '' '断开'
Wait '04-welcome' '体验离线演示'
Step 'Click' '05-reconnect' '' '体验离线演示'
Wait '06-reconnected' '收藏夹 · 演示'
Check 'Same page reconnect retains usable platform attachment/settings services' '06-reconnected' {param($n) @($n|Where-Object {$_.id -eq 'open-settings'}).Count -eq 1 -and @($n|Where-Object {$_.text -match '设置尚未就绪'}).Count -eq 0}
Step 'Click' '07-chat' '' '收藏夹 · 演示'
Step 'Dump' '08-field'
$field=(Nodes '08-field')|Where-Object {$_.type -eq 'TextArea' -and $_.visible -eq 'true'}|Select-Object -First 1
if(!$field -or $field.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw 'Composer not visible'}
$cx=[int](([int]$Matches[1]+[int]$Matches[3])/2);$cy=[int](([int]$Matches[2]+[int]$Matches[4])/2)
$draft='External_link_draft_stays'
& $hdcPath -t $Device shell uitest uiInput inputText $cx $cy $draft|Out-Null
Step 'Dump' '09-draft'
Check 'Actual composer input establishes the unsent draft' '09-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -ceq $draft}).Count -eq 1}
& $hdcPath -t $Device shell "aa start -A ohos.want.action.viewData -U 'tg://contact?token=demo-alice'"|Set-Content "$outputPath/warm-start.log"
Step 'Dump' '10-arrival'
Check 'External want retains the selected chat and unsent composer' '10-arrival' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -ceq $draft}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'incoming-count'}).Count -eq 1}
Step 'Click' '11-preview' 'incoming-open'
Wait '12-profile' '确认添加联系人'
Check 'Draft can be left temporarily for a contact preview' '12-profile' {param($n) @($n|Where-Object {$_.text -ceq '@alice_demo'}).Count -eq 1}
Step 'Back' '13-return'
Check 'Closing external preview restores the original unsent draft' '13-return' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -ceq $draft}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'incoming-count'}).Count -eq 0}
& $hdcPath -t $Device shell "aa start -A ohos.want.action.viewData -U 'tg://oauth?token=unsupported-fixture'"|Out-Null
Step 'Dump' '14-rejected'
Check 'Rejected external authorization leaves draft untouched' '14-rejected' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -ceq $draft}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'incoming-notice'}).Count -eq 1}
@('x86_64-demo','arm64')|ForEach-Object {Get-Content "$workspacePath/dist/Harmogram-0.11.0-$_-unsigned.manifest.json" -Raw|ConvertFrom-Json}|
  Select-Object artifact,sha256,bytes,tdlibIncluded|ConvertTo-Json -Depth 6|Set-Content -Encoding utf8 "$outputPath/tested-artifacts.json"
Set-Content -Encoding utf8 "$outputPath/app-errors.log" -Value '' -NoNewline
& $hdcPath -t $Device shell 'hilog -x -L E -T Harmogram'|Add-Content -Encoding utf8 "$outputPath/app-errors.log"
& $hdcPath -t $Device shell 'hilog -x -L F -T Harmogram'|Add-Content -Encoding utf8 "$outputPath/app-errors.log"
@{version='0.11.0';testedAtUtc=[DateTime]::UtcNow.ToString('o');passed=$true;device=$Device;checks=$checks;total=$checks.Count;
  realTelegramAccountTested=$false;realProxyNetworkTested=$false;scope='Offline reconnect and actual draft input across external link arrival and preview'}|
  ConvertTo-Json -Depth 8|Set-Content -Encoding utf8 "$outputPath/ui-checks.json"
Write-Host "Passed $($checks.Count) draft/link checks"
