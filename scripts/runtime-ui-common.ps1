# Shared native UITest helpers. Callers set Device, OutputDirectory, Version before dot sourcing.
$ErrorActionPreference='Stop'
$hdcPath='E:\DevEco Studio\sdk\default\openharmony\toolchains\hdc.exe'
$workspacePath=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$outputPath=[IO.Path]::GetFullPath((Join-Path $workspacePath $OutputDirectory))
New-Item -ItemType Directory -Force $outputPath|Out-Null
$manifest=Get-Content "$workspacePath/dist/Harmogram-$Version-x86_64-demo-unsigned.manifest.json" -Raw|ConvertFrom-Json
if($manifest.abi -ne 'x86_64' -or $manifest.tdlibIncluded){throw 'Offline x86_64 package required'}
if((Get-FileHash (Join-Path "$workspacePath/dist" $manifest.artifact) -Algorithm SHA256).Hash.ToLowerInvariant() -ne $manifest.sha256){throw 'Package hash mismatch'}
$checks=[Collections.Generic.List[object]]::new()
function Walk($node){$node.attributes;foreach($child in $node.children){Walk $child}}
function Nodes([string]$label){@(Walk (Get-Content "$outputPath/$label.json" -Raw|ConvertFrom-Json))}
function Step([string]$action,[string]$label,[string]$id='',[string]$text='',[string]$bundle='com.example.harmogram'){
  & "$PSScriptRoot/emulator-ui.ps1" -Device $Device -Action $action -Label $label -NodeId $id -Text $text -Bundle $bundle -OutputDirectory $OutputDirectory|Out-Null
  if($action -eq 'Dump'){Copy-Item "$outputPath/$label-before.json" "$outputPath/$label.json"};Write-Host $label
}
function Wait([string]$label,[string]$id,[string]$text='',[string]$bundle='com.example.harmogram'){
  for($attempt=0;$attempt -lt 12;$attempt++){
    if($label -eq '00-welcome' -and $attempt -eq 3){
      & $hdcPath -t $Device shell aa start -b com.example.harmogram -a EntryAbility|Set-Content -Encoding utf8 "$outputPath/start-retry.log"
    }
    Step 'Dump' "$label-$attempt" '' '' $bundle
    if((Nodes "$label-$attempt")|Where-Object {$_.visible -eq 'true' -and (!$id -or $_.id -eq $id) -and (!$text -or $_.text -match $text)}){
      Copy-Item "$outputPath/$label-$attempt.json" "$outputPath/$label.json";return
    }
  };throw "UI not ready: $label"
}
function Check([string]$name,[string]$label,[scriptblock]$predicate){
  $taskCheckResult=@(& $predicate @(Nodes $label))
  if($taskCheckResult.Count -ne 1 -or $taskCheckResult[0] -isnot [bool]){throw "Check must return one Boolean: $name ($label)"}
  if(!$taskCheckResult[0]){throw "Check failed: $name ($label)"}
  $checks.Add(@{name=$name;passed=$true;evidence="$label.json"})
}
function Capture([string]$label){
  $captureRemote="/data/local/tmp/harmogram-$([Guid]::NewGuid().ToString('N')).png"
  $captureLocal=[IO.Path]::GetFullPath((Join-Path $outputPath "$label.png"))
  if(!$captureLocal.StartsWith("$workspacePath\",[StringComparison]::OrdinalIgnoreCase)){throw 'Capture target outside workspace'}
  [IO.File]::WriteAllBytes($captureLocal,[byte[]]@())
  & $hdcPath -t $Device shell uitest screenCap -p $captureRemote|Set-Content -Encoding utf8 "$outputPath/$label-capture.log"
  & $hdcPath -t $Device file recv $captureRemote $captureLocal|Set-Content -Encoding utf8 "$outputPath/$label-recv.log"
  if((Get-Item -LiteralPath $captureLocal).Length -lt 8){throw "Capture failed: $label"}
}
function Input-Field([string]$label,[string]$id,[string]$value,[string]$type=''){
  Step 'Dump' "$label-field"
  $field=(Nodes "$label-field")|Where-Object {$_.visible -eq 'true' -and $(if($id){$_.id -eq $id}else{$_.type -eq $type})}|Select-Object -First 1
  if(!$field -or $field.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw "Input not visible: $label"}
  if($field.text){throw "Input is not empty: $label"}
  $cx=[int](([int]$Matches[1]+[int]$Matches[3])/2);$cy=[int](([int]$Matches[2]+[int]$Matches[4])/2)
  & $hdcPath -t $Device shell uitest uiInput inputText $cx $cy $value|Out-Null
  Step 'Dump' $label
  if(!(Nodes $label|Where-Object {$_.text -ceq $value -and $(if($id){$_.id -eq $id}else{$_.type -eq $type})})){throw "Input did not match: $label"}
}
function Start-App {
  # A previous interrupted system-control test may leave Control Center covering the app.
  & $hdcPath -t $Device shell uitest uiInput keyEvent Home|Out-Null
  & $hdcPath -t $Device shell aa force-stop com.example.harmogram|Out-Null
  $result=& $hdcPath -t $Device install -r (Join-Path "$workspacePath/dist" $manifest.artifact)
  if(($result -join "`n") -notmatch 'install bundle successfully'){throw 'Install failed'}
  & $hdcPath -t $Device shell aa start -b com.example.harmogram -a EntryAbility|Set-Content -Encoding utf8 "$outputPath/start.log"
  Wait '00-welcome' '' '^体验离线演示$'
  Step 'Click' '01-offline-list' '' '体验离线演示'
  Wait '02-list-ready' 'open-global-search'
}
function Finish-Report([string]$scope){
  @($manifest,(Get-Content "$workspacePath/dist/Harmogram-$Version-arm64-unsigned.manifest.json" -Raw|ConvertFrom-Json))|
    Select-Object artifact,sha256,bytes,tdlibIncluded|ConvertTo-Json -Depth 6|Set-Content -Encoding utf8 "$outputPath/tested-artifacts.json"
  Set-Content -Encoding utf8 "$outputPath/app-errors.log" -Value '' -NoNewline
  & $hdcPath -t $Device shell 'hilog -x -L E -T Harmogram'|Add-Content -Encoding utf8 "$outputPath/app-errors.log"
  & $hdcPath -t $Device shell 'hilog -x -L F -T Harmogram'|Add-Content -Encoding utf8 "$outputPath/app-errors.log"
  @{version=$Version;testedAtUtc=[DateTime]::UtcNow.ToString('o');device=$Device;passed=$true;checks=$checks;total=$checks.Count;
    scope=$scope;realTelegramAccountTested=$false;arm64RuntimeTested=$false}|
    ConvertTo-Json -Depth 10|Set-Content -Encoding utf8 "$outputPath/ui-checks.json"
  Write-Host "Passed $($checks.Count) native checks"
}
