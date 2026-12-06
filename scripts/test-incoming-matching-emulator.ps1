#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/links-matching-0.11.0-20261015-final',[string]$Device='127.0.0.1:5557')
$ErrorActionPreference='Stop'
$hdcPath='E:\DevEco Studio\sdk\default\openharmony\toolchains\hdc.exe'
$workspacePath=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$outputPath=[IO.Path]::GetFullPath((Join-Path $workspacePath $OutputDirectory))
New-Item -ItemType Directory -Force $outputPath|Out-Null
function Walk($node){$node.attributes;foreach($child in $node.children){Walk $child}}
foreach($testCase in @(@{name='forged-host';uri='https://t.me.evil.test/alice'},@{name='unknown-scheme';uri='harmogram-unknown://alice'})){
  $name=$testCase.name
  $result=& $hdcPath -t $Device shell "aa start -b com.example.harmogram -A ohos.want.action.viewData -U '$($testCase.uri)'"
  $result|Set-Content -Encoding utf8 "$outputPath/$name.log"
  if(($result -join "`n") -notmatch '10103101'){throw "Unexpected system URI match: $name"}
  # Negative matching can open a system information dialog even when aa reports an error.
  & "$PSScriptRoot/emulator-ui.ps1" -Device $Device -Action Dump -Bundle '' -OutputDirectory $OutputDirectory -Label "$name-window"|Out-Null
  $nodes=@(Walk (Get-Content "$outputPath/$name-window-before.json" -Raw|ConvertFrom-Json))
  if($nodes|Where-Object {$_.text -ceq '暂无可用打开方式' -and $_.visible -eq 'true'}){
    & "$PSScriptRoot/emulator-ui.ps1" -Device $Device -Action Click -Bundle '' -Text 知道了 -OutputDirectory $OutputDirectory -Label "$name-info-closed"|Out-Null
  }
  Write-Host "Rejected system match: $name"
}
