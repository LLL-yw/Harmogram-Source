#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/ordinary-receipt-0.105.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.105.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Reveal([string]$label,[string]$id,[bool]$up=$false){
 for($attempt=0;$attempt -lt 14;$attempt++){
  Step 'Dump' "$label-$attempt";$n=Nodes "$label-$attempt";if($n|Where-Object {$_.id -eq $id -and $_.visible -eq 'true'}){return}
  $list=$n|Where-Object {$_.type -in @('List','Scroll') -and $_.visible -eq 'true' -and $_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'}|Sort-Object -Property @{Expression={if($_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){[int]$Matches[4]-[int]$Matches[2]}else{0}}} -Descending|Select-Object -First 1
  if(!$list -or $list.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw 'Observed scroll container missing'}
  $x=[int](([int]$Matches[1]+[int]$Matches[3])/2);$top=[int]$Matches[2];$height=[int]$Matches[4]-$top;$high=[int]($top+$height*0.25);$low=[int]($top+$height*0.72)
  if($up){& $hdcPath -t $Device shell uitest uiInput swipe $x $high $x $low 600|Out-Null}else{& $hdcPath -t $Device shell uitest uiInput swipe $x $low $x $high 600|Out-Null}
 };throw "Unavailable: $id"
}
function Dismiss([string]$label){Step 'Dump' "$label-keyboard";if((Nodes "$label-keyboard")|Where-Object {$_.bundleName -eq 'com.huawei.hmos.inputmethod' -and $_.visible -eq 'true'}){Step 'Back' "$label-dismiss"}}
function Open-Folders([string]$label){Step 'Click' "$label-open" 'open-chat-folders';Wait $label 'folder-open-1'}
function Query([string]$label,[string]$text){Input-Field $label 'folders-query' $text 'TextInput';Dismiss $label}
function Clear-Query([string]$label){Step 'Click' "$label-click" 'folders-query-clear';Wait $label 'folders-query';Step 'Dump' $label}
Start-App
Step 'Click' '03-other' 'chat-row-1';Input-Field '04-other-draft' '' 'Receipt_native_other' 'TextArea';Dismiss '04';Step 'Click' '05-main' 'chat-back';Reveal '06-source-row' 'chat-row-8';Step 'Click' '07-source' 'chat-row-8';Input-Field '08-source-draft' '' 'Receipt_native_source' 'TextArea';Dismiss '08';Step 'Click' '09-main' 'chat-back';Reveal '10-fixture-row' 'chat-row-16';Step 'Click' '11-fixture' 'chat-row-16';Wait '12-fixture' 'message-actions-104857600'
Check 'The malformed-receipt fixture explains its synthetic response and absence of real messages' '12-fixture' {param($n) @($n|Where-Object {$_.id -eq 'chat-title' -and $_.text -eq '回执核对 · 演示'}).Count -eq 1 -and @($n|Where-Object {$_.text -match '异常回执合成样例' -and $_.text -match '不会创建真实消息'}).Count -eq 1}
Step 'Click' '13-reply-menu' 'message-actions-104857600';Wait '14-reply-menu' '' '^回复$';Step 'Click' '15-reply' '' '回复';Wait '16-reply-compose' '' '^取消回复$'
Check 'Ordinary reply selection is available before the explicitly requested test send' '16-reply-compose' {param($n) @($n|Where-Object {$_.text -eq '回复消息'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq '取消回复'}).Count -eq 1}
Input-Field '17-test-draft' '' 'Receipt_native_keep' 'TextArea';Dismiss '17';Step 'Click' '18-submit' 'composer-send';Wait '19-unconfirmed' '' '^发送结果暂未确认';Step 'Dump' '20-kept'
Check 'Scheduled send receipt produces an unconfirmed error instead of a success notice' '20-kept' {param($n) @($n|Where-Object {$_.text -match '^发送结果暂未确认.*避免重复发送'}).Count -ge 1 -and @($n|Where-Object {$_.text -eq '发送请求已提交'}).Count -eq 0}
Check 'The source text and reply remain in the composer after the invalid receipt' '20-kept' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Receipt_native_keep'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq '取消回复'}).Count -eq 1}
Check 'No ordinary message bubble is fabricated from the scheduled receipt ID' '20-kept' {param($n) @($n|Where-Object {$_.id -eq 'message-actions-209715200' -or $_.id -eq 'message-text-16-209715200'}).Count -eq 0 -and @($n|Where-Object {$_.id -match '^message-actions-\d+$'}).Count -eq 1}
if ([version]$Version -ge [version]'0.111.0') { Check 'The same send error appears once while the retained composer still shows its draft and reply' '20-kept' {param($n) @($n|Where-Object {$_.text -match '^发送结果暂未确认.*避免重复发送'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'app-error-message'}).Count -eq 1 -and @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Receipt_native_keep'}).Count -eq 1} }
Capture 'ordinary-receipt-kept';Step 'Click' '21-main' 'chat-back';Reveal '22-reopen-row' 'chat-row-16';Step 'Click' '23-reopen' 'chat-row-16';Wait '24-reopened' '' '^Receipt_native_keep$';Step 'Dump' '25-reopened'
Check 'Reopening the synthetic source retains the text and reply without replaying a normal message' '25-reopened' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Receipt_native_keep'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq '取消回复'}).Count -eq 1 -and @($n|Where-Object {$_.id -match '^message-actions-\d+$'}).Count -eq 1}
Capture 'ordinary-receipt-reopened';Step 'Click' '26-main' 'chat-back';Reveal '27-normal-row' 'chat-row-4' $true;Step 'Click' '28-normal' 'chat-row-4';Input-Field '29-normal-text' '' 'Receipt_native_normal' 'TextArea';Dismiss '29';Step 'Click' '30-normal-submit' 'composer-send';Wait '31-normal-result' 'message-text-4-1049624576' '^Receipt_native_normal$'
Check 'A genuine ordinary send still creates its expected normal message' '31-normal-result' {param($n) @($n|Where-Object {$_.id -eq 'message-text-4-1049624576' -and $_.text -eq 'Receipt_native_normal'}).Count -eq 1}
Check 'The accepted ordinary send clears only its own composer' '31-normal-result' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and !$_.text}).Count -eq 1}
Capture 'ordinary-receipt-normal';Step 'Click' '32-main' 'chat-back';Reveal '33-fixture-row' 'chat-row-16';Step 'Click' '34-fixture' 'chat-row-16';Wait '35-fixture-retained' '' '^Receipt_native_keep$'
Check 'An accepted send in a different chat cannot clear the failed source draft or reply' '35-fixture-retained' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Receipt_native_keep'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq '取消回复'}).Count -eq 1}
Step 'Click' '36-main' 'chat-back';Reveal '37-source-row' 'chat-row-8';Step 'Click' '38-source' 'chat-row-8';Wait '39-source-draft' '' '^Receipt_native_source$'
Check 'The independent source-group draft remains unchanged' '39-source-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Receipt_native_source'}).Count -eq 1}
Step 'Click' '40-main' 'chat-back';Reveal '41-other-row' 'chat-row-1' $true;Step 'Click' '42-other' 'chat-row-1';Wait '43-other-draft' '' '^Receipt_native_other$'
Check 'The independent Saved Messages draft also remains unchanged' '43-other-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Receipt_native_other'}).Count -eq 1}
Finish-Report 'Explicit synthetic group16 returns a scheduled ordinary-text receipt without normal message creation. Actual UI retains draft/reply, reports unconfirmed not accepted, creates no receipt bubble, reopens without replay; ordinary chat4 send still merges/clears its own input, other drafts remain. Attachment/format/edit/retry/forward malformed receipts and forum uncertainty covered in core only; normal forward/topic regression separate. No real account/server, microphone/clipboard or ARM/device runtime.'
