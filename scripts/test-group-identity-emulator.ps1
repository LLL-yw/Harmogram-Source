#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/group-identity-0.45.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.45.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Reveal-Chat([int]$id,[bool]$up=$false){
  for($attempt=0;$attempt -lt 8;$attempt++){
    Step 'Dump' "find-$id-$attempt"
    if(Nodes "find-$id-$attempt"|Where-Object {$_.id -eq "chat-row-$id" -and $_.visible -eq 'true'}){Step 'Click' "open-$id" "chat-row-$id";return}
    if($up){& $hdcPath -t $Device shell uitest uiInput swipe 700 900 700 2250 600|Out-Null}
    else{& $hdcPath -t $Device shell uitest uiInput swipe 700 2200 700 800 600|Out-Null}
  };throw "Chat $id not visible"
}
Start-App
Reveal-Chat 1
Wait '03-source' 'open-shared-media'
Input-Field '04-draft' '' 'Group_identity_draft' 'TextArea'
Step 'Back' '05-keyboard'
Step 'Click' '06-list' 'chat-back'
Reveal-Chat 5
Step 'Click' '07-channel-profile' '' '群资料'
Wait '08-channel' 'group-verified' '^✓ Telegram 已认证频道$'
Check 'Channel profile uses its own verified identity' '08-channel' {param($n) @($n|Where-Object {$_.id -eq 'group-title' -and $_.text -eq '只读频道 · 演示'}).Count -eq 1}
Check 'Verified channel has no inherited warnings' '08-channel' {param($n) @($n|Where-Object {$_.id -in @('group-scam','group-fake')}).Count -eq 0}
Capture 'channel-verified'
Step 'Back' '09-channel-return'
Step 'Click' '10-list' 'chat-back'
Reveal-Chat 10
Step 'Click' '11-warning-profile' '' '群资料'
Wait '12-warning' 'group-scam' '^Telegram 标记：诈骗$'
Check 'Synthetic supergroup owns the warning profile' '12-warning' {param($n) @($n|Where-Object {$_.id -eq 'group-title' -and $_.text -eq '身份标记 · 演示'}).Count -eq 1}
Check 'Scam and fake warnings coexist' '12-warning' {param($n) @($n|Where-Object {$_.id -in @('group-scam','group-fake')}).Count -eq 2}
Check 'Warnings suppress a contradictory verified flag' '12-warning' {param($n) @($n|Where-Object {$_.id -eq 'group-verified'}).Count -eq 0}
Check 'Warning profile preserves member navigation' '12-warning' {param($n) @($n|Where-Object {$_.text -eq '查看群成员' -and $_.enabled -eq 'true'}).Count -eq 1}
Capture 'group-warnings'
Step 'Back' '13-warning-return'
Step 'Click' '14-list' 'chat-back'
Reveal-Chat 2 $true
Step 'Click' '15-basic-profile' '' '群资料'
Wait '16-basic' 'group-title'
Check 'Basic group does not retain the previous identity badges' '16-basic' {param($n) @($n|Where-Object {$_.id -in @('group-verified','group-scam','group-fake')}).Count -eq 0}
Check 'Ordinary group member navigation stays available' '16-basic' {param($n) @($n|Where-Object {$_.text -eq '查看群成员' -and $_.enabled -eq 'true'}).Count -eq 1}
Step 'Back' '17-basic-return'
Step 'Click' '18-list' 'chat-back'
Reveal-Chat 1 $true
Wait '19-final-draft' '' '^Group_identity_draft$'
Check 'Group profile changes preserve the original private draft' '19-final-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Group_identity_draft'}).Count -eq 1}
Finish-Report 'Synthetic channel verification and supergroup scam/fake profile warnings, warning precedence, basic-group isolation, member navigation and original draft. No real group identity verified; list/header/avatar group badges remain outside scope.'
