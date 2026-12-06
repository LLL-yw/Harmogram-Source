#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/automatic-privacy-0.51.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.51.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Reveal([string]$label,[string]$id,[bool]$up=$false){
  for($i=0;$i -lt 7;$i++){
    Step 'Dump' "$label-$i"
    if((Nodes "$label-$i")|Where-Object {$_.id -eq $id -and $_.visible -eq 'true'}){return}
    if($up){& $hdcPath -t $Device shell uitest uiInput swipe 700 900 700 2250 600|Out-Null}
    else {& $hdcPath -t $Device shell uitest uiInput swipe 700 2200 700 800 600|Out-Null}
  };throw "Not visible: $id"
}
function Capture-Fresh([string]$label){
  Capture $label
}
function Verify-Ordinary([string]$label){
  Step 'Click' "$label-settings" 'open-settings'
  Wait $label 'settings-screen-privacy-status' '^窗口保护未开启$'
  Step 'Click' "$label-back" 'settings-back'
}
Start-App
Step 'Click' '03-source' 'chat-row-1'
Input-Field '04-draft' '' 'Automatic_privacy_draft' 'TextArea'
Step 'Back' '05-keyboard'
Step 'Click' '06-list' 'chat-back'
Reveal '07-protected-row' 'chat-preview-5'
Step 'Dump' '08-redacted'
Check 'The unprotected list redacts protected message preview text' '08-redacted' {param($n) @($n|Where-Object {$_.id -eq 'chat-preview-5' -and $_.text -eq '受保护的消息'}).Count -eq 1 -and @($n|Where-Object {$_.text -match 'Protected_screen_sample'}).Count -eq 0}
Capture-Fresh 'automatic-list'
Step 'Click' '09-protected-chat' 'chat-row-5'
Wait '10-auto-chat' 'screen-privacy-automatic'
Wait '11-protected-text' '' '^Protected_screen_sample:'
Check 'A protected conversation automatically requires confirmed window privacy' '11-protected-text' {param($n) @($n|Where-Object {$_.id -eq 'screen-privacy-automatic' -and $_.visible -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'screen-privacy-gate' -and $_.visible -eq 'true'}).Count -eq 0}
Capture-Fresh 'automatic-chat'
Step 'Click' '12-privacy-settings' 'screen-privacy-settings'
Wait '13-auto-settings' 'settings-screen-privacy-status' '^当前内容已自动保护$'
Check 'Automatic protection is distinct from the optional manual setting' '13-auto-settings' {param($n) @($n|Where-Object {$_.id -eq 'settings-screen-privacy' -and $_.text -eq '开启屏幕保护'}).Count -eq 1}
Step 'Click' '14-manual-enable' 'settings-screen-privacy'
Wait '15-manual-enabled' 'settings-screen-privacy-status' '^系统已确认窗口保护开启$'
Step 'Click' '16-manual-disable' 'settings-screen-privacy'
Wait '17-auto-retained' 'settings-screen-privacy-status' '^当前内容已自动保护$'
Check 'Disabling manual protection cannot remove the active content requirement' '17-auto-retained' {param($n) @($n|Where-Object {$_.id -eq 'settings-screen-privacy' -and $_.text -eq '开启屏幕保护'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'screen-privacy-automatic' -and $_.visible -eq 'true'}).Count -eq 1}
Capture-Fresh 'automatic-after-manual-off'
Step 'Click' '18-settings-back' 'settings-back'
Step 'Click' '19-list' 'chat-back'
Verify-Ordinary '20-ordinary'
Check 'Leaving the protected source releases its automatic requirement' '20-ordinary' {param($n) @($n|Where-Object {$_.id -eq 'settings-screen-privacy-status' -and $_.text -eq '窗口保护未开启'}).Count -eq 1}
Capture-Fresh 'automatic-list-restored'
Step 'Click' '21-search' 'open-global-search'
Wait '22-search-ready' 'message-search-input'
Input-Field '23-query' 'message-search-input' 'Protected_screen_sample'
Step 'Back' '24-keyboard'
Step 'Click' '25-search-submit' 'message-search-submit'
Wait '26-search-result' 'search-result-5-10485760'
Wait '27-search-auto' 'screen-privacy-automatic'
Check 'Global search results register their own protected chat source' '27-search-auto' {param($n) @($n|Where-Object {$_.id -eq 'search-result-5-10485760' -and $_.visible -eq 'true'}).Count -eq 1}
Capture-Fresh 'automatic-search'
Step 'Click' '28-search-back' 'search-back'
Verify-Ordinary '29-search-released'
Check 'Closing search releases its separate scope' '29-search-released' {param($n) @($n|Where-Object {$_.id -eq 'settings-screen-privacy-status' -and $_.text -eq '窗口保护未开启'}).Count -eq 1}
Step 'Click' '30-scan' '' '扫码加好友'
Wait '31-scanner' 'social-link-input'
Input-Field '32-link' 'social-link-input' 'https://t.me/c/50/10'
Step 'Back' '33-keyboard'
Step 'Click' '34-preview' 'social-preview-link'
Wait '35-link-text' 'deep-link-text' '^Protected_screen_sample:'
Wait '36-link-auto' 'screen-privacy-automatic'
Check 'A standalone message preview protects its source before displaying the body' '36-link-auto' {param($n) @($n|Where-Object {$_.id -eq 'deep-link-title' -and $_.text -eq '只读频道 · 演示'}).Count -eq 1}
Capture-Fresh 'automatic-link'
Step 'Click' '37-preview-back' 'deep-link-back'
Step 'Back' '38-list'
Verify-Ordinary '39-link-released'
Check 'Cancelling the preview releases only its own automatic requirement' '39-link-released' {param($n) @($n|Where-Object {$_.id -eq 'settings-screen-privacy-status' -and $_.text -eq '窗口保护未开启'}).Count -eq 1}
Reveal '40-source-visible' 'chat-row-1' $true
Step 'Click' '41-source-return' 'chat-row-1'
Wait '42-draft' '' '^Automatic_privacy_draft$'
Check 'Protected chat, search and preview transitions preserve the original draft' '42-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Automatic_privacy_draft'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'screen-privacy-automatic' -and $_.visible -eq 'true'}).Count -eq 0}
Capture-Fresh 'automatic-source-restored'
Finish-Report 'Synthetic protected chat, global search and private message-link scopes trigger actual window privacy; manual disable cannot override automatic requirements, source close releases its own requirement, list text is redacted and source draft retained. Media and music scopes compiled but not separately exercised here; no real account, recording, recents or physical device tested.'
