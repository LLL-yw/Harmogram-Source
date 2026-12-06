#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/native-unavailable-0.42.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.42.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
& $hdcPath -t $Device shell uitest uiInput keyEvent Home|Out-Null
& $hdcPath -t $Device shell aa force-stop com.example.harmogram|Out-Null
$result=& $hdcPath -t $Device install -r (Join-Path "$workspacePath/dist" $manifest.artifact)
if(($result -join "`n") -notmatch 'install bundle successfully'){throw 'Demo install failed'}
& $hdcPath -t $Device shell aa start -b com.example.harmogram -a EntryAbility|Set-Content -Encoding utf8 "$outputPath/start.log"
Wait '00-welcome' '' '^体验离线演示$'
Wait '01-probe-entry' 'native-probe-run'
Step 'Click' '02-probe-missing' 'native-probe-run'
Wait '03-unavailable' 'native-probe-error' '^此安装包没有可加载的 TDLib'
Check 'A demo-only package reports unavailable TDLib without claiming a successful probe' '03-unavailable' {param($n) @($n|Where-Object {$_.id -eq 'native-probe-error' -and $_.text -match '^此安装包没有可加载的 TDLib'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'native-probe-success'}).Count -eq 0}
Check 'A missing library releases the check button and leaves credentials empty' '03-unavailable' {param($n) @($n|Where-Object {$_.id -eq 'native-probe-run' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.type -eq 'TextInput' -and $_.text}).Count -eq 0}
Capture 'missing-library-fallback'
Step 'Click' '04-probe-retry' 'native-probe-run'
Wait '05-still-unavailable' 'native-probe-error' '^此安装包没有可加载的 TDLib'
Check 'Retrying an unavailable library never fabricates provenance or success' '05-still-unavailable' {param($n) @($n|Where-Object {$_.id -in @('native-probe-success','native-probe-commit')}).Count -eq 0}
Step 'Click' '06-demo' '' '体验离线演示'
Wait '07-demo-list' 'open-global-search'
Check 'Offline demo remains usable after the unavailable native check' '07-demo-list' {param($n) @($n|Where-Object {$_.id -eq 'chat-row-1'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'native-probe-error'}).Count -eq 0}
Finish-Report 'Demo-only x86_64 package refuses native probe as unavailable without false success/provenance, keeps API inputs empty, releases retry and opens offline demo. No real TDLib or Telegram account used by this package.'
