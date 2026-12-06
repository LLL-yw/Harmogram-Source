#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/scheduled-isolation-0.104.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.104.0')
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
Step 'Click' '03-other' 'chat-row-1';Input-Field '04-other-draft' '' 'Schedule_native_other' 'TextArea';Dismiss '04';Step 'Click' '05-main' 'chat-back';Reveal '06-source-row' 'chat-row-8';Step 'Click' '07-source' 'chat-row-8';Input-Field '08-source-draft' '' 'Schedule_native_source' 'TextArea';Dismiss '08';Step 'Click' '09-main' 'chat-back';Reveal '10-fixture-row' 'chat-row-15';Step 'Click' '11-fixture-open' 'chat-row-15';Wait '12-fixture-ready' '' '^Schedule_normal_visible$';Step 'Dump' '13-fixture'
Check 'The explicit synthetic scheduled-stream fixture opens as an ordinary readable chat' '13-fixture' {param($n) @($n|Where-Object {$_.id -eq 'chat-title' -and $_.text -eq '定时流隔离 · 演示'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq 'Schedule_normal_visible'}).Count -eq 1}
Check 'Fixture explanation clearly says scheduling and queue management are not implemented here' '13-fixture' {param($n) @($n|Where-Object {$_.text -match '合成定时流隔离样例' -and $_.text -match '不提供定时发送或队列管理'}).Count -eq 1}
Check 'Known and unknown scheduled event content never appears as sent message text or action rows' '13-fixture' {param($n) @($n|Where-Object {$_.text -match 'Schedule_hidden_(at_date|unknown)' -or $_.id -in @('message-actions-209715200','message-actions-210763776')}).Count -eq 0}
Check 'The ordinary source message is retained despite a scheduled saved event naming its old ID' '13-fixture' {param($n) @($n|Where-Object {$_.id -eq 'message-actions-105906176'}).Count -eq 1 -and @($n|Where-Object {$_.id -match '^message-actions-\d+$'}).Count -eq 2}
Capture 'scheduled-isolation-history';Step 'Click' '14-older' '' '加载更早消息';Wait '15-older-ended' '' '^没有更早消息$';Step 'Dump' '16-after-repeat'
Check 'Re-reading with the compiled scheduled stream still preserves both normal messages and excludes scheduled IDs' '16-after-repeat' {param($n) @($n|Where-Object {$_.id -match '^message-actions-\d+$'}).Count -eq 2 -and @($n|Where-Object {$_.text -eq 'Schedule_normal_visible'}).Count -eq 1 -and @($n|Where-Object {$_.text -match 'Schedule_hidden_(at_date|unknown)'}).Count -eq 0}
Capture 'scheduled-isolation-repeat';Step 'Click' '17-main' 'chat-back';Reveal '18-fixture-preview-visible' 'chat-row-15';Step 'Dump' '19-main-preview'
Check 'Scheduled last-message metadata does not replace the ordinary Main preview' '19-main-preview' {param($n) @($n|Where-Object {$_.id -eq 'chat-preview-15' -and $_.text -eq 'Schedule_normal_visible'}).Count -eq 1 -and @($n|Where-Object {$_.text -match 'Schedule_hidden_(at_date|unknown)'}).Count -eq 0}
Capture 'scheduled-isolation-preview';Step 'Click' '20-reopen' 'chat-row-15';Wait '21-reopened' '' '^Schedule_normal_visible$';Step 'Dump' '22-reopened'
Check 'Reopening the fixture repeats isolation without deleting or duplicating ordinary history' '22-reopened' {param($n) @($n|Where-Object {$_.id -match '^message-actions-\d+$'}).Count -eq 2 -and @($n|Where-Object {$_.id -eq 'message-actions-105906176'}).Count -eq 1}
Step 'Click' '23-main' 'chat-back';Reveal '24-source-row' 'chat-row-8';Step 'Click' '25-source' 'chat-row-8';Wait '26-source-draft' '' '^Schedule_native_source$'
Check 'Scheduled-stream isolation leaves the source chat draft untouched' '26-source-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Schedule_native_source'}).Count -eq 1}
Step 'Click' '27-main' 'chat-back';Reveal '28-other-row' 'chat-row-1' $true;Step 'Click' '29-other' 'chat-row-1';Wait '30-other-draft' '' '^Schedule_native_other$'
Check 'The independent other-chat draft also survives scheduled fixture events' '30-other-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Schedule_native_other'}).Count -eq 1}
Finish-Report 'Compiled synthetic chat15 emits known/unknown scheduled new-message states, a scheduled saved event naming an ordinary old ID and scheduled last-message metadata on history reads. Ordinary native UI keeps two normal messages, repeat/reopen preserves them, hides scheduled text/IDs, keeps Main preview and two drafts. This tests local stream isolation only: typed schedule parsing, mixed history/search/forum response rejection and media cache protection core-tested. No scheduled queue page/create/edit/send/cancel, real account/server, microphone/clipboard or physical/ARM runtime.'
