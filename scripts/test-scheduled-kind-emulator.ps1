#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/scheduled-kind-0.122.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.122.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Reveal([string]$label,[string]$id,[bool]$up=$false){
 for($attempt=0;$attempt -lt 16;$attempt++){
  Step 'Dump' "$label-$attempt";$n=Nodes "$label-$attempt";if($n|Where-Object {$_.id -eq $id -and $_.visible -eq 'true'}){return}
  $list=$n|Where-Object {$_.type -in @('List','Scroll') -and $_.visible -eq 'true' -and $_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'}|Sort-Object -Property @{Expression={if($_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){[int]$Matches[4]-[int]$Matches[2]}else{0}}} -Descending|Select-Object -First 1
  if(!$list -or $list.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw 'Observed scroll missing'}
  $x=[int](([int]$Matches[1]+[int]$Matches[3])/2);$top=[int]$Matches[2];$height=[int]$Matches[4]-$top;$high=[int]($top+$height*0.23);$low=[int]($top+$height*0.74)
  if($up){& $hdcPath -t $Device shell uitest uiInput swipe $x $high $x $low 600|Out-Null}else{& $hdcPath -t $Device shell uitest uiInput swipe $x $low $x $high 600|Out-Null}
 };throw "Unavailable: $id"
}
function Click-Visible([string]$label,[string]$id,[bool]$up=$false){Reveal "$label-visible" $id $up;Step 'Click' $label $id}
function Wait-Enabled([string]$label,[string]$id){
 for($i=0;$i -lt 15;$i++){Step 'Dump' "$label-$i";if((Nodes "$label-$i")|Where-Object {$_.id -eq $id -and $_.enabled -eq 'true' -and $_.visible -eq 'true'}){Copy-Item "$outputPath/$label-$i.json" "$outputPath/$label.json";return}}
 throw "Not enabled: $id"
}
function Choose([string]$label,[int]$minutes){Click-Visible "$label-click" "reschedule-preset-$minutes";Reveal "$label-review-visible" 'reschedule-review';Wait-Enabled $label 'reschedule-review'}
function Open-Reschedule([string]$label,[int64]$id){Click-Visible "$label-click" "scheduled-reschedule-open-$id";Wait $label 'reschedule-text'}
function Back-Queue([string]$label,[int]$count=2){Step 'Click' "$label-click" 'reschedule-back';Wait $label 'scheduled-count' "^本次读取 $count 条$"}
function Select-Kind([string]$label,[string]$kind){
 $id="scheduled-kind-$kind"
 for($i=0;$i -lt 6;$i++){
  Step 'Dump' "$label-visible-$i";$nodes=Nodes "$label-visible-$i"
  if($nodes|Where-Object {$_.id -eq $id -and $_.visible -eq 'true'}){Step 'Click' "$label-click" $id;Wait $label $id '✓';return}
  $scroll=$nodes|Where-Object {$_.type -eq 'Scroll' -and $_.visible -eq 'true' -and $_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$' -and ([int]$Matches[3]-[int]$Matches[1]) -gt 3*([int]$Matches[4]-[int]$Matches[2])}|Select-Object -First 1
  if(!$scroll -or $scroll.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw 'Observed horizontal kind strip missing'}
  $left=[int]$Matches[1];$width=[int]$Matches[3]-$left;$y=[int](([int]$Matches[2]+[int]$Matches[4])/2);$a=[int]($left+$width*0.85);$b=[int]($left+$width*0.15)
  if($kind -in @('all','atDate')){& $hdcPath -t $Device shell uitest uiInput swipe $b $y $a $y 600|Out-Null}else{& $hdcPath -t $Device shell uitest uiInput swipe $a $y $b $y 600|Out-Null}
 };throw "Kind unavailable: $kind"
}
function Finish-Input([string]$label){& $hdcPath -t $Device shell uitest uiInput keyEvent 2054|Out-Null;Step 'Dump' $label}
$publicId=([int64](1800000000-1073741824)*2097152+900*8+4)
Start-App
Step 'Click' '03-other' 'chat-row-1';Input-Field '04-other-draft' '' 'Kind_native_other' 'TextArea';Step 'Click' '05-main' 'chat-back';Reveal '06-source-row' 'chat-row-8';Step 'Click' '07-source' 'chat-row-8';Input-Field '08-source-draft' '' 'Kind_native_source' 'TextArea';Step 'Click' '09-queue' 'open-scheduled-messages';Wait '10-all' 'scheduled-filter-count' '^显示 4 / 本次预览 4 条$'
Check 'New local state strip starts in all without changing complete queue count' '10-all' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-kind-all' -and $_.text -eq '全部 ✓'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-count' -and $_.text -eq '本次读取 4 条'}).Count -eq 1}
Select-Kind '11-date' 'atDate';Wait '12-date' 'scheduled-filter-count' '^显示 1 / 本次预览 4 条$'
Check 'Date filter retains only the exact known dated message and its target-specific cancel entry' '12-date' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-text-943718400'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-cancel-open-943718400'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-text-942669824'}).Count -eq 0}
Capture 'kind-date';Input-Field '13-query' 'scheduled-query' '上线';Finish-Input '14-query-done';Wait '15-intersection' 'scheduled-filter-empty'
Check 'Text query intersects the chosen state and filtered empty differs from actual empty queue' '15-intersection' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-filter-count' -and $_.text -eq '显示 0 / 本次预览 4 条'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-empty'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'scheduled-kind-atDate' -and $_.text -match '✓'}).Count -eq 1}
Capture 'kind-intersection-empty';Select-Kind '16-online' 'whenOnline';Wait '17-online' 'scheduled-filter-count' '^显示 1 / 本次预览 4 条$'
Check 'Changing state preserves query and reveals the exact matching online message' '17-online' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-text-942669824' -and $_.text -eq '合成上线提醒 · 仅演示服务器状态'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-query' -and $_.text -eq '上线'}).Count -eq 1}
Step 'Click' '18-refresh' 'scheduled-refresh';Wait '19-refreshed' 'scheduled-filter-count' '^显示 1 / 本次预览 4 条$'
Check 'Explicit read refresh preserves both local query and selected state without mutation' '19-refreshed' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-kind-whenOnline' -and $_.text -eq '上线时 ✓'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-query' -and $_.text -eq '上线'}).Count -eq 1}
Step 'Click' '20-clear-query' 'scheduled-query-clear';Wait '21-query-cleared' 'scheduled-filter-count' '^显示 1 / 本次预览 4 条$'
Check 'Clearing query alone leaves the selected online state intact' '21-query-cleared' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-kind-whenOnline' -and $_.text -match '✓'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-query' -and !$_.text}).Count -eq 1}
Capture 'kind-online';Select-Kind '22-video' 'videoProcessing';Wait '23-video' 'scheduled-filter-count' '^显示 1 / 本次预览 4 条$'
Check 'Video processing classification uses scheduling state rather than the displayed message content type' '23-video' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-text-941621248' -and $_.text -eq '合成视频处理状态 · 不下载媒体'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-state-941621248' -and $_.text -match '^视频处理完成后发送'}).Count -eq 1}
Capture 'kind-video';Select-Kind '24-unknown' 'unknown';Wait '25-unknown' 'scheduled-filter-count' '^显示 1 / 本次预览 4 条$'
Check 'Unknown-state filter remains explicitly read-only and grants no scheduling actions' '25-unknown' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-text-940572672'}).Count -eq 1 -and @($n|Where-Object {$_.id -match '^scheduled-(cancel|reschedule)-open-'}).Count -eq 0}
Capture 'kind-unknown';Select-Kind '26-date' 'atDate';Step 'Click' '27-cancel-review' 'scheduled-cancel-open-943718400';Wait '28-review' 'scheduled-cancel-confirm';Step 'Click' '29-abandon' 'scheduled-cancel-back';Wait '30-kept' 'scheduled-filter-count' '^显示 1 / 本次预览 4 条$'
Check 'Returning from an abandoned cancel keeps the same state and original target' '30-kept' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-kind-atDate' -and $_.text -match '✓'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-text-943718400'}).Count -eq 1}
Step 'Click' '31-cancel-review' 'scheduled-cancel-open-943718400';Wait '32-review' 'scheduled-cancel-confirm';Step 'Click' '33-cancel-confirm' 'scheduled-cancel-confirm';Wait '34-removed' 'scheduled-cancel-removed';Step 'Click' '35-back' 'scheduled-cancel-back';Wait '36-filtered-empty' 'scheduled-filter-empty'
Check 'Explicitly cancelling the only dated match preserves three other queued states without clearing local selection' '36-filtered-empty' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-count' -and $_.text -eq '本次读取 3 条'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-kind-atDate' -and $_.text -match '✓'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-empty'}).Count -eq 0}
Capture 'kind-after-cancel';Select-Kind '37-all' 'all';Wait '38-three' 'scheduled-filter-count' '^显示 3 / 本次预览 3 条$';Step 'Click' '39-source' 'scheduled-back';Wait '40-source' '' '^Kind_native_source$'
Check 'State filtering and cancellation preserve the ordinary source draft' '40-source' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Kind_native_source'}).Count -eq 1}
Step 'Click' '41-main' 'chat-back';Reveal '42-mixed' 'chat-row-3' $true;Step 'Click' '43-mixed' 'chat-row-3';Step 'Click' '44-mixed-queue' 'open-scheduled-messages';Wait '45-mixed' 'scheduled-filter-count' '^显示 2 / 本次预览 2 条$';Select-Kind '46-hidden' 'whenOnline';Wait '47-hidden' 'scheduled-filter-empty'
Check 'Hiding every mixed queue row by state retains all-loaded-source protection and true queue count' '47-hidden' {param($n) @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-count' -and $_.text -eq '本次读取 2 条'}).Count -eq 1 -and @($n|Where-Object {$_.id -match '^scheduled-text-'}).Count -eq 0}
Capture 'kind-hidden-protected';Select-Kind '48-public-date' 'atDate';Input-Field '49-public-query' 'scheduled-query' '公开';Finish-Input '50-public-query';Wait '51-public' 'scheduled-filter-count' '^显示 1 / 本次预览 2 条$'
Check 'Combined state and public text filter does not release hidden protected source privacy' '51-public' {param($n) @($n|Where-Object {$_.id -eq "scheduled-text-$publicId"}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 1}
Capture 'kind-public-protected';Open-Reschedule '52-child' $publicId
Check 'Independent public reschedule child releases only the hidden parent queue source and retains custom-date access' '52-child' {param($n) @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'reschedule-custom-open'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'reschedule-text' -and $_.text -eq '合成公开摘要 · 筛选来源保护样例'}).Count -eq 1}
Capture 'kind-child-public';Back-Queue '53-child-return'
Check 'Returning from child retains state and text query while restoring complete mixed-source protection' '53-child-return' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-kind-atDate' -and $_.text -match '✓'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-query' -and $_.text -eq '公开'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 1}
Step 'Click' '54-chat' 'scheduled-back';Step 'Click' '55-main' 'chat-back';Wait '56-main' 'open-global-search'
Check 'Ordinary Main releases state-filtered mixed queue privacy and previews' '56-main' {param($n) @($n|Where-Object {$_.id -eq 'screen-privacy-automatic' -or $_.id -match '^scheduled-kind-'}).Count -eq 0}
Capture 'kind-released';Reveal '57-other' 'chat-row-1' $true;Step 'Click' '58-other' 'chat-row-1';Wait '59-other' '' '^Kind_native_other$'
Check 'Unrelated Saved Messages draft remains intact' '59-other' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Kind_native_other'}).Count -eq 1}
Step 'Click' '60-main' 'chat-back';Reveal '61-reopen' 'chat-row-8';Step 'Click' '62-source' 'chat-row-8';Step 'Click' '63-reopened-queue' 'open-scheduled-messages';Wait '64-reopened' 'scheduled-filter-count' '^显示 3 / 本次预览 3 条$'
Check 'Reopened queue clears local state and query while retaining the explicit previous cancellation' '64-reopened' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-kind-all' -and $_.text -eq '全部 ✓'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-query' -and !$_.text}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-text-943718400'}).Count -eq 0}
Finish-Report 'Synthetic local scheduled-state filter intersects preview text without new RPC or permissions: all/date/online/video-processing/unknown, unknown read-only, no-match distinct from queue empty, selection/query retention on explicit refresh and cancel/child return, explicit one-item cancel preserves other states, close/reopen resets local filter. Mixed loaded-source privacy stays bound when all/protected rows hidden; independent public child scope and back reacquisition. Two ordinary drafts retained. No real account/server/ARM runtime, microphone or clipboard.'
