#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/scheduled-queue-0.107.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.107.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
$scheduledDemoText=if([version]$Version -ge [version]'0.118.0'){'合成演示 · 不会按时发送；取消与改期需单独确认'}else{'合成演示 · 不会按时发送；取消需单独确认'}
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
Step 'Click' '03-other' 'chat-row-1';Input-Field '04-other-draft' '' 'Queue_native_other' 'TextArea';Dismiss '04';Step 'Click' '05-main' 'chat-back';Reveal '06-source-row' 'chat-row-8';Step 'Click' '07-source' 'chat-row-8';Input-Field '08-source-draft' '' 'Queue_native_source' 'TextArea';Dismiss '08';Step 'Dump' '09-source-before'
$sourceIds=@(Nodes '09-source-before'|Where-Object {$_.id -match '^message-actions-\d+$'}|ForEach-Object id)
Step 'Click' '10-queue-open' 'open-scheduled-messages';Wait '11-queue' 'scheduled-count' '^本次读取 4 条$'
Check 'The explicit synthetic queue discloses no timed delivery and separate cancellation confirmation' '11-queue' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-demo' -and $_.text -eq $scheduledDemoText}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-title' -and $_.text -eq '定时消息'}).Count -eq 1}
Check 'The scheduled queue reports four loaded messages independent of ordinary history' '11-queue' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-count' -and $_.text -eq '本次读取 4 条'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-error'}).Count -eq 0}
Check 'Scheduled date and repeating interval remain descriptive' '11-queue' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-state-943718400' -and $_.text -match '^计划于 '}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-repeat-943718400' -and $_.text -eq '重复：每天'}).Count -eq 1}
Check 'Online and video-processing states are distinct from sent status' '11-queue' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-state-942669824' -and $_.text -eq '对方上线时发送'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-state-941621248' -and $_.text -match '^视频处理完成后发送'}).Count -eq 1}
if ([version]$Version -ge [version]'0.108.0') { Check 'Scheduled dates use numeric local 24-hour presentation with an explicit timezone explanation' '11-queue' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-state-943718400' -and $_.text -match '^计划于 [0-9]{4}-[0-9]{2}-[0-9]{2} [0-9]{2}:[0-9]{2}$'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-time-zone' -and $_.text -eq '计划时间为设备本地时间 · 24小时制'}).Count -eq 1} }
Capture 'scheduled-queue-known';Reveal '12-unknown-row' 'scheduled-state-940572672';Step 'Dump' '13-unknown'
Check 'Unknown scheduling state stays visible as unknown instead of ordinary accepted' '13-unknown' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-state-940572672' -and $_.text -eq '未知定时状态 · 等待刷新'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-text-940572672' -and $_.text -eq '合成未知状态 · 不能视为已发送'}).Count -eq 1}
Check 'The queue exposes no ordinary send, reply, read or media download actions' '13-unknown' {param($n) @($n|Where-Object {$_.id -match '^message-actions-|^composer-send$|^forum-send-|^media-download-' -or $_.text -in @('立即发送','改期','取消定时','发送请求已提交')}).Count -eq 0}
Capture 'scheduled-queue-unknown';Step 'Click' '14-refresh' 'scheduled-refresh';Wait '15-refreshed' 'scheduled-count' '^本次读取 4 条$'
Check 'Explicit refresh reads the same synthetic queue without a duplicate ordinary send' '15-refreshed' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-count' -and $_.text -eq '本次读取 4 条'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'composer-send'}).Count -eq 0}
Step 'Click' '16-close' 'scheduled-back';Wait '17-source-return' '' '^Queue_native_source$'
Check 'Closing the queue preserves the source draft and ordinary visible messages' '17-source-return' {param($n) $after=@($n|Where-Object {$_.id -match '^message-actions-\d+$'}|ForEach-Object id);@($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Queue_native_source'}).Count -eq 1 -and @($sourceIds|Where-Object {$_ -notin $after}).Count -eq 0 -and @($n|Where-Object {$_.id -match '^message-actions-(943718400|942669824|941621248|940572672)$'}).Count -eq 0}
$checks[$checks.Count-1].comparedWith='09-source-before.json'
Step 'Click' '18-main' 'chat-back';Reveal '19-empty-row' 'chat-row-4';Step 'Click' '20-empty-chat' 'chat-row-4';Step 'Click' '21-empty-queue' 'open-scheduled-messages';Wait '22-empty' 'scheduled-empty'
Check 'A genuinely empty queue differs from loading and read failure' '22-empty' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-empty' -and $_.text -eq '暂无定时消息'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-count' -and $_.text -eq '本次读取 0 条'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-error'}).Count -eq 0}
Capture 'scheduled-queue-empty';Step 'Click' '23-empty-refresh' 'scheduled-refresh';Wait '24-empty-refreshed' 'scheduled-empty'
Check 'Refreshing an empty queue remains a successful empty read' '24-empty-refreshed' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-count' -and $_.text -eq '本次读取 0 条'}).Count -eq 1}
Step 'Click' '25-empty-close' 'scheduled-back';Step 'Click' '26-main' 'chat-back';Reveal '27-protected-row' 'chat-row-5';Step 'Click' '28-protected-chat' 'chat-row-5';Step 'Click' '29-protected-queue' 'open-scheduled-messages';Wait '30-protected' 'scheduled-text-943718400' '^合成受保护定时内容$'
Check 'Protected scheduled content remains in its protected chat and marked as protected' '30-protected' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-text-943718400' -and $_.text -eq '合成受保护定时内容'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq '此消息内容受保护'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 1}
Capture 'scheduled-queue-protected'
Check 'The protected queue exposes no export or scheduling mutation controls' '30-protected' {param($n) @($n|Where-Object {$_.text -in @('保存','复制','转发','立即发送','改期','取消定时') -or $_.id -match '^message-actions-'}).Count -eq 0}
Step 'Click' '31-protected-close' 'scheduled-back';Wait '32-protected-chat-return' 'chat-title'
Check 'Returning from protected queue retains automatic source protection in its chat' '32-protected-chat-return' {param($n) @($n|Where-Object {$_.id -eq 'chat-content-protected'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 1}
Step 'Click' '33-main' 'chat-back';Wait '34-main' 'open-global-search'
Check 'Leaving the protected chat releases only its automatic content scope' '34-main' {param($n) @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'open-global-search'}).Count -eq 1}
Capture 'scheduled-queue-released';Reveal '35-other-row' 'chat-row-1' $true;Step 'Click' '36-other' 'chat-row-1';Wait '37-other-draft' '' '^Queue_native_other$'
Check 'The unrelated Saved Messages draft remains unchanged after ordinary, empty and protected queues' '37-other-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Queue_native_other'}).Count -eq 1}
Finish-Report 'Synthetic read-only independent scheduled queue: four known/unknown states, repeat label, explicit refresh, no normal menus or mutation controls, ordinary history/draft preserved; separate empty queue; protected scheduled content screenshot black and scope release; unrelated draft retained. Whole-vector bound, malformed source/order/identity/update/background races core only. No real scheduling/delivery, server/account, microphone/clipboard or ARM/physical runtime.'
