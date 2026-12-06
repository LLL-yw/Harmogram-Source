#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/scheduled-filter-0.111.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.111.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
$mixedPublicId=943718400;$mixedPrivateId=942669824
if([version]$Version -ge [version]'0.118.0'){$mixedPublicId=([int64](1800000000-1073741824)*2097152+900*8+4);$mixedPrivateId=([int64](1800003600-1073741824)*2097152+899*8+4)}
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
function Done-Query([string]$label){& $hdcPath -t $Device shell uitest uiInput keyEvent 2054|Out-Null;Step 'Dump' $label}
function Clear-Filter([string]$label){Step 'Click' "$label-click" 'scheduled-query-clear';Wait $label 'scheduled-query';Step 'Dump' $label}
Start-App
Step 'Click' '03-other' 'chat-row-1';Input-Field '04-other-draft' '' 'Filter_native_other' 'TextArea';Step 'Click' '05-main' 'chat-back';Reveal '06-source-row' 'chat-row-8';Step 'Click' '07-source' 'chat-row-8';Input-Field '08-source-draft' '' 'Filter_native_source' 'TextArea';Step 'Click' '09-queue' 'open-scheduled-messages';Wait '10-all' 'scheduled-filter-count' '^显示 4 / 本次预览 4 条$'
Check 'Local filtering starts from the complete current four-row preview without changing server count' '10-all' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-count' -and $_.text -eq '本次读取 4 条'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-query' -and !$_.text}).Count -eq 1}
Input-Field '11-unknown-query' 'scheduled-query' '未知';Done-Query '12-unknown-done';Wait '13-unknown-match' 'scheduled-filter-count' '^显示 1 / 本次预览 4 条$'
Check 'Filtering the displayed text narrows to the exact unknown scheduling row' '13-unknown-match' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-text-940572672' -and $_.text -eq '合成未知状态 · 不能视为已发送'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-text-943718400'}).Count -eq 0}
Check 'Unknown filtered results remain read-only and do not gain cancellation controls' '13-unknown-match' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-state-940572672' -and $_.text -eq '未知定时状态 · 等待刷新'}).Count -eq 1 -and @($n|Where-Object {$_.id -match '^scheduled-cancel-open-'}).Count -eq 0}
Capture 'scheduled-filter-unknown';Clear-Filter '14-clear';Input-Field '15-no-match' 'scheduled-query' 'no_scheduled_match';Done-Query '16-no-match-done';Wait '17-filter-empty' 'scheduled-filter-empty'
Check 'A filtered empty result reports zero of four while the true queue remains nonempty' '17-filter-empty' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-filter-count' -and $_.text -eq '显示 0 / 本次预览 4 条'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-count' -and $_.text -eq '本次读取 4 条'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-empty'}).Count -eq 0}
Capture 'scheduled-filter-empty';Step 'Click' '18-refresh' 'scheduled-refresh';Wait '19-refreshed-filter' 'scheduled-filter-empty'
Check 'Explicit refresh retains the local query and does not claim the filtered queue was deleted' '19-refreshed-filter' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-query' -and $_.text -eq 'no_scheduled_match'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-count' -and $_.text -eq '本次读取 4 条'}).Count -eq 1}
Clear-Filter '20-clear';Input-Field '21-known-query' 'scheduled-query' '合成定时';Done-Query '22-known-done';Wait '23-known-match' 'scheduled-filter-count' '^显示 1 / 本次预览 4 条$'
Check 'A known filtered item keeps its exact target-specific review entry' '23-known-match' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-text-943718400'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-cancel-open-943718400'}).Count -eq 1}
Step 'Click' '24-review' 'scheduled-cancel-open-943718400';Wait '25-review' 'scheduled-cancel-text' '^合成定时文字 · 此队列不会真实发送$';Step 'Click' '26-abandon' 'scheduled-cancel-back';Wait '27-retained-filter' 'scheduled-filter-count' '^显示 1 / 本次预览 4 条$'
Check 'Abandoning cancellation returns to the same local filter and unchanged four-item queue' '27-retained-filter' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-query' -and $_.text -eq '合成定时'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-count' -and $_.text -eq '本次读取 4 条'}).Count -eq 1}
Step 'Click' '28-review-again' 'scheduled-cancel-open-943718400';Wait '29-review-again' 'scheduled-cancel-confirm';Step 'Click' '30-explicit-cancel' 'scheduled-cancel-confirm';Wait '31-removed' 'scheduled-cancel-removed';Step 'Click' '32-back' 'scheduled-cancel-back';Wait '33-after-cancel-filter' 'scheduled-filter-empty'
Check 'After cancelling the matching item the local filter remains, with three other queued messages retained' '33-after-cancel-filter' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-query' -and $_.text -eq '合成定时'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-filter-count' -and $_.text -eq '显示 0 / 本次预览 3 条'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-count' -and $_.text -eq '本次读取 3 条'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-empty'}).Count -eq 0}
Capture 'scheduled-filter-after-cancel';Clear-Filter '34-clear';Wait '35-restored' 'scheduled-filter-count' '^显示 3 / 本次预览 3 条$'
Check 'Clearing restores the other three previews without reviving the cancelled target' '35-restored' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-text-943718400'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'scheduled-text-942669824'}).Count -eq 1}
Capture 'scheduled-filter-restored';Step 'Click' '36-source-chat' 'scheduled-back';Wait '37-source' '' '^Filter_native_source$'
Check 'Filtering and explicit one-item cancellation preserve the ordinary source draft' '37-source' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Filter_native_source'}).Count -eq 1}
Step 'Click' '38-main' 'chat-back';Reveal '39-mixed-row' 'chat-row-3';Step 'Click' '40-mixed-chat' 'chat-row-3';Wait '41-mixed-chat' 'chat-title'
Check 'The mixed privacy fixture belongs to an otherwise unprotected ordinary chat' '41-mixed-chat' {param($n) @($n|Where-Object {$_.id -eq 'chat-title' -and $_.text -eq 'Telegram X 研究 · 演示'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'chat-content-protected' -or $_.id -eq 'screen-privacy-automatic'}).Count -eq 0}
Step 'Click' '42-mixed-queue' 'open-scheduled-messages';Wait '43-mixed-all' 'scheduled-filter-count' '^显示 2 / 本次预览 2 条$'
Check 'Loading a message-specific protected preview requires privacy despite ordinary chat metadata' '43-mixed-all' {param($n) @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq "scheduled-text-$mixedPrivateId" -and $_.text -eq '合成受保护摘要 · 仅演示'}).Count -eq 1}
Input-Field '44-public-filter' 'scheduled-query' '公开';Done-Query '45-public-done';Wait '46-public-visible' 'scheduled-filter-count' '^显示 1 / 本次预览 2 条$'
Check 'Hiding the protected row by a public-text filter keeps privacy bound to all loaded sources' '46-public-visible' {param($n) @($n|Where-Object {$_.id -eq "scheduled-text-$mixedPublicId" -and $_.text -eq '合成公开摘要 · 筛选来源保护样例'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq "scheduled-text-$mixedPrivateId"}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 1}
Capture 'scheduled-filter-protected';Step 'Click' '47-mixed-refresh' 'scheduled-refresh';Wait '48-mixed-refreshed' 'scheduled-filter-count' '^显示 1 / 本次预览 2 条$'
Check 'Refreshing the mixed filtered page retains query and message-specific protection' '48-mixed-refreshed' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-query' -and $_.text -eq '公开'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 1}
Step 'Click' '49-close-mixed' 'scheduled-back';Wait '50-mixed-chat-return' 'chat-title'
Check 'Closing the mixed queue releases only its message-specific scope on ordinary chat return' '50-mixed-chat-return' {param($n) @($n|Where-Object {$_.id -eq 'chat-title'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 0}
Step 'Click' '51-main' 'chat-back';Wait '52-main' 'open-global-search'
Check 'Returning to Main leaves no queued text or filter input on the ordinary directory' '52-main' {param($n) @($n|Where-Object {$_.id -eq 'screen-privacy-automatic' -or $_.id -eq 'scheduled-query' -or $_.id -match '^scheduled-text-'}).Count -eq 0}
Capture 'scheduled-filter-released';Reveal '53-other-row' 'chat-row-1' $true;Step 'Click' '54-other' 'chat-row-1';Wait '55-other' '' '^Filter_native_other$'
Check 'The unrelated Saved Messages draft survives the complete local-filter and privacy workflow' '55-other' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Filter_native_other'}).Count -eq 1}
Step 'Click' '56-main' 'chat-back';Reveal '57-source-row' 'chat-row-8';Step 'Click' '58-source' 'chat-row-8';Step 'Click' '59-reopened-queue' 'open-scheduled-messages';Wait '60-reopened' 'scheduled-filter-count' '^显示 3 / 本次预览 3 条$'
Check 'A reopened queue starts with an empty local query while keeping the prior explicit cancellation' '60-reopened' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-query' -and !$_.text}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-count' -and $_.text -eq '本次读取 3 条'}).Count -eq 1}
Finish-Report 'Synthetic local preview filtering: exact unknown row/read-only, no-match distinct from true empty, refresh query retention, clear, known-item cancel review/abandon, explicit one-item deletion leaving filtered empty but three queued items, restoration/reopen and two drafts. Independent public chat3 mixed can-save true/false queue demonstrates filtering out protected row still keeps all loaded-source privacy; refresh and ordinary chat/Main scope release. No new search RPC or complete-body/server search, microphone/clipboard, real account/scheduling or physical/ARM runtime.'
