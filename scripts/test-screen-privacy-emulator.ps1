#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/screen-privacy-0.50.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.50.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Capture-Fresh([string]$label){
  Capture $label
}
function Reveal-Node([string]$label,[string]$id){
  for($i=0;$i -lt 7;$i++){
    Step 'Dump' "$label-$i"
    if((Nodes "$label-$i")|Where-Object {$_.id -eq $id -and $_.visible -eq 'true'}){return}
    & $hdcPath -t $Device shell uitest uiInput swipe 700 2200 700 800 600|Out-Null
  };throw "Entry is not visible: $id"
}
Start-App
Step 'Click' '03-chat' 'chat-row-1'
Input-Field '04-draft' '' 'Screen_privacy_draft' 'TextArea'
Step 'Back' '05-keyboard'
Step 'Click' '06-list' 'chat-back'
Step 'Click' '07-settings' 'open-settings'
Wait '08-default' 'settings-screen-privacy-status' '^窗口保护未开启$'
Check 'Screen privacy defaults off for an ordinary offline session' '08-default' {param($n) @($n|Where-Object {$_.id -eq 'settings-screen-privacy' -and $_.text -eq '开启屏幕保护'}).Count -eq 1}
Capture-Fresh 'privacy-before'
Step 'Click' '09-enable' 'settings-screen-privacy'
Wait '10-enabled' 'settings-screen-privacy-status' '^系统已确认窗口保护开启$'
Check 'The platform callback and window-property readback confirm privacy mode' '10-enabled' {param($n) @($n|Where-Object {$_.id -eq 'settings-screen-privacy' -and $_.text -eq '关闭屏幕保护' -and $_.enabled -eq 'true'}).Count -eq 1}
Check 'Enabling privacy retains the settings screen and removes the pending gate' '10-enabled' {param($n) @($n|Where-Object {$_.id -eq 'settings-back' -and $_.visible -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'screen-privacy-gate' -and $_.visible -eq 'true'}).Count -eq 0}
Capture-Fresh 'privacy-enabled'
& $hdcPath -t $Device shell uitest uiInput keyEvent 2210|Set-Content -Encoding utf8 "$outputPath/recent-tasks.log"
Step 'Dump' '10-recent-tasks' '' '' ''
Capture-Fresh 'privacy-recent-tasks'
& $hdcPath -t $Device shell aa start -b com.example.harmogram -a EntryAbility|Set-Content -Encoding utf8 "$outputPath/resume-after-recents.log"
Wait '10-resumed' 'settings-screen-privacy-status' '^系统已确认窗口保护开启$'
Step 'Click' '11-settings-back' 'settings-back'
Step 'Click' '12-chat-return' 'chat-row-1'
Wait '13-draft' '' '^Screen_privacy_draft$'
Check 'Privacy activation preserves the exact source-chat draft' '13-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Screen_privacy_draft'}).Count -eq 1}
Step 'Click' '14-list' 'chat-back'
Step 'Click' '15-scan' '' '扫码加好友'
Wait '16-scanner' 'social-link-input'
Reveal-Node '17-reveal' 'social-demo-forum-link'
Step 'Click' '18-forum-link' 'social-demo-forum-link'
Wait '19-preview' 'deep-link-topic-open'
Step 'Click' '20-forum' 'deep-link-topic-open'
Wait '21-forum' 'forum-title' '^界面设计$'
Check 'Independent topic navigation remains usable with window privacy enabled' '21-forum' {param($n) @($n|Where-Object {$_.id -eq 'forum-title' -and $_.text -eq '界面设计'}).Count -eq 1}
Wait '22-original' 'forum-message-20971520' '话题设计样例 00'
Check 'The forum linked original remains positioned under privacy mode' '22-original' {param($n) @($n|Where-Object {$_.id -eq 'forum-focused' -and $_.visible -eq 'true'}).Count -eq 1}
Capture-Fresh 'privacy-forum'
Step 'Click' '23-forum-back' 'forum-back'
Step 'Click' '24-preview-back' 'deep-link-back'
Step 'Back' '25-list'
Step 'Click' '26-disconnect' '' '断开'
Wait '27-welcome' '' '^体验离线演示$'
Reveal-Node '27-welcome-settings-visible' 'open-settings-welcome'
Step 'Click' '28-welcome-settings' 'open-settings-welcome'
Wait '29-retained' 'settings-screen-privacy-status' '^系统已确认窗口保护开启$'
Check 'Ordinary Telegram disconnect does not disable the app-wide privacy preference' '29-retained' {param($n) @($n|Where-Object {$_.id -eq 'settings-screen-privacy' -and $_.text -eq '关闭屏幕保护'}).Count -eq 1}
Step 'Click' '30-disable' 'settings-screen-privacy'
Wait '31-disabled' 'settings-screen-privacy-status' '^窗口保护未开启$'
Check 'Explicit disable is confirmed before the settled off state is displayed' '31-disabled' {param($n) @($n|Where-Object {$_.id -eq 'settings-screen-privacy' -and $_.text -eq '开启屏幕保护' -and $_.enabled -eq 'true'}).Count -eq 1}
Capture-Fresh 'privacy-disabled'
Step 'Click' '32-reenable' 'settings-screen-privacy'
Wait '33-reenabled' 'settings-screen-privacy-status' '^系统已确认窗口保护开启$'
Check 'Privacy mode can be re-enabled without an account session' '33-reenabled' {param($n) @($n|Where-Object {$_.id -eq 'settings-screen-privacy' -and $_.text -eq '关闭屏幕保护'}).Count -eq 1}
& $hdcPath -t $Device shell aa force-stop com.example.harmogram|Out-Null
& $hdcPath -t $Device shell aa start -b com.example.harmogram -a EntryAbility|Set-Content -Encoding utf8 "$outputPath/restart.log"
Wait '34-restart' '' '^体验离线演示$'
Reveal-Node '34-restart-settings-visible' 'open-settings-welcome'
Step 'Click' '35-restart-settings' 'open-settings-welcome'
Wait '36-restart-off' 'settings-screen-privacy-status' '^窗口保护未开启$'
Check 'A fresh application process restores the documented default-off setting' '36-restart-off' {param($n) @($n|Where-Object {$_.id -eq 'settings-screen-privacy' -and $_.text -eq '开启屏幕保护'}).Count -eq 1}
Capture-Fresh 'privacy-restarted'
Finish-Report 'Manual whole-window privacy on actual HarmonyOS emulator, API success plus WindowProperties readback, retained settings/draft/forum, disconnect retention, explicit disable and fresh-process default off. Screenshot captures are separately inspected; screen recording, physical devices and automatic Telegram protected-chat policy untested.'
