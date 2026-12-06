#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/poll-readonly-0.83.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.83.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Reveal([string]$label,[string]$id,[bool]$up=$false){
 for($attempt=0;$attempt -lt 16;$attempt++){
  Step 'Dump' "$label-$attempt";$n=Nodes "$label-$attempt";if($n|Where-Object {$_.id -eq $id -and $_.visible -eq 'true'}){return}
  if($n|Where-Object {$_.text -eq '加载更多会话' -and $_.visible -eq 'true' -and $_.enabled -eq 'true'}){Step 'Click' "$label-more-$attempt" '' '加载更多会话';continue}
  $list=$n|Where-Object {$_.type -in @('List','Scroll') -and $_.visible -eq 'true' -and $_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'}|Sort-Object -Property @{Expression={if($_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){[int]$Matches[4]-[int]$Matches[2]}else{0}}} -Descending|Select-Object -First 1
  if(!$list -or $list.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw 'Observed scroll list missing'}
  $x=[int](([int]$Matches[1]+[int]$Matches[3])/2);$top=[int]$Matches[2];$h=[int]$Matches[4]-$top;$high=[int]($top+$h*0.25);$low=[int]($top+$h*0.72)
  if($up){& $hdcPath -t $Device shell uitest uiInput swipe $x $high $x $low 600|Out-Null}else{& $hdcPath -t $Device shell uitest uiInput swipe $x $low $x $high 600|Out-Null}
 };throw "Unavailable: $id"
}
function Card($nodes,[long]$id){$root=$nodes|Where-Object {$_.id -eq "poll-card-12-$id"}|Select-Object -First 1;if(!$root -or !$root.hierarchy){throw 'Exact poll card missing'};@($nodes|Where-Object {$_.hierarchy -and ($_.hierarchy -eq $root.hierarchy -or $_.hierarchy.StartsWith("$($root.hierarchy),"))})}
function Show-Poll([string]$label,[long]$id){$last=if($id -eq 209715200){1}else{2};Reveal "$label-top" "poll-question-12-$id" $true;Reveal "$label-bottom" "poll-option-12-$id-$last";Step 'Dump' $label}
function Y($node){if($node.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw 'Observed option bounds missing'};[int]$Matches[2]}
Start-App
Step 'Click' '03-source' 'chat-row-1';Input-Field '04-source-draft' '' 'Poll_readonly_source' 'TextArea';Step 'Dump' '04-keyboard';if((Nodes '04-keyboard')|Where-Object {$_.bundleName -eq 'com.huawei.hmos.inputmethod' -and $_.visible -eq 'true'}){Step 'Back' '04-dismiss-keyboard'};Step 'Click' '05-list' 'chat-back';Reveal '06-poll-chat' 'chat-row-12';Step 'Click' '07-polls' 'chat-row-12';Show-Poll '08-quiz' 314572800
Check 'The dedicated demo chat renders an explicitly closed quiz rather than a generic poll placeholder' '08-quiz' {param($n) @($n|Where-Object {$_.id -eq 'poll-status-12-314572800' -and $_.text -eq '匿名测验 · 已结束'}).Count -eq 1}
Check 'A visible closed quiz shows exactly the returned correct answer and its synthetic explanation' '08-quiz' {param($n) $c=Card $n 314572800;@($c|Where-Object {$_.text -eq '正确'}).Count -eq 1 -and @($c|Where-Object {$_.id -eq 'poll-explanation-12-314572800' -and $_.text -match '所有票数为合成'}).Count -eq 1}
Capture 'poll-closed-quiz';Show-Poll '09-multiple' 209715200
Check 'Public multiple-choice results show authoritative 67/50/50 percentages without normalization' '09-multiple' {param($n) @($n|Where-Object {$_.id -eq 'poll-percent-12-209715200-0' -and $_.text -eq '67%'}).Count -eq 1 -and @($n|Where-Object {$_.id -in @('poll-percent-12-209715200-1','poll-percent-12-209715200-2') -and $_.text -eq '50%'}).Count -eq 2}
Check 'The explicit server option order is preserved as computer, phone, tablet' '09-multiple' {param($n) $a=$n|Where-Object {$_.id -eq 'poll-option-12-209715200-2'};$b=$n|Where-Object {$_.id -eq 'poll-option-12-209715200-0'};$c=$n|Where-Object {$_.id -eq 'poll-option-12-209715200-1'};$a.text -eq '电脑' -and $b.text -eq '手机' -and $c.text -eq '平板' -and (Y $a) -lt (Y $b) -and (Y $b) -lt (Y $c)}
Check 'Multiple-choice participant count is not the sum of option votes' '09-multiple' {param($n) @($n|Where-Object {$_.id -eq 'poll-total-12-209715200' -and $_.text -eq '6 人参与'}).Count -eq 1}
Capture 'poll-public-multiple';Show-Poll '10-hidden' 104857600
Check 'An unvoted anonymous poll explicitly hides all result percentages and correct-answer badges' '10-hidden' {param($n) $c=Card $n 104857600;@($c|Where-Object {$_.id -eq 'poll-results-hidden-12-104857600' -and $_.text -eq '结果尚未公开'}).Count -eq 1 -and @($c|Where-Object {$_.id -like 'poll-percent-*' -or $_.text -eq '正确'}).Count -eq 0}
Check 'Read-only cards do not contain vote or retract buttons' '10-hidden' {param($n) $c=Card $n 104857600;@($c|Where-Object {$_.id -eq 'poll-readonly-12-104857600' -and $_.text -eq '只读投票'}).Count -eq 1 -and @($c|Where-Object {$_.type -in @('Button','Toggle')}).Count -eq 0}
Capture 'poll-hidden-results';Step 'Click' '11-readonly-tap' 'poll-option-12-104857600-0';Step 'Dump' '12-still-hidden'
Check 'Tapping a read-only option leaves its result visibility and participant count unchanged' '12-still-hidden' {param($n) @($n|Where-Object {$_.id -eq 'poll-results-hidden-12-104857600'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-total-12-104857600' -and $_.text -eq '10 人参与'}).Count -eq 1}
Input-Field '13-poll-draft' '' 'Poll_readonly_group' 'TextArea';Step 'Dump' '13-keyboard';if((Nodes '13-keyboard')|Where-Object {$_.bundleName -eq 'com.huawei.hmos.inputmethod' -and $_.visible -eq 'true'}){Step 'Back' '13-dismiss-keyboard'}
Step 'Click' '14-search' 'open-chat-search';Input-Field '15-query' 'message-search-input' '离线投票';Step 'Click' '16-submit' 'message-search-submit';Wait '17-search-page' 'message-search-count' '^2 条已加载.*3 条';Step 'Click' '18-more' 'search-more';Wait '19-search-all' 'message-search-count' '^3 条已加载.*3 条'
Check 'Poll questions participate in server-shaped search and pagination independently of history' '19-search-all' {param($n) @($n|Where-Object {$_.id -like 'search-result-12-*'}).Count -eq 3}
Reveal '20-poll-result' 'search-result-12-104857600';Step 'Click' '21-jump' 'search-result-12-104857600';Wait '22-poll-focused' 'poll-question-12-104857600' '^离线投票'
Check 'Selecting the poll search hit restores its exact poll card and leaves the group draft untouched' '22-poll-focused' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Poll_readonly_group'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-results-hidden-12-104857600'}).Count -eq 1}
Step 'Click' '23-list' 'chat-back';Reveal '24-source-row' 'chat-row-1' $true;Step 'Click' '25-source' 'chat-row-1';Wait '26-source-preserved' '' '^Poll_readonly_source$'
Check 'Poll browsing/search preserves the unrelated original chat draft' '26-source-preserved' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Poll_readonly_source'}).Count -eq 1}
Finish-Report 'Synthetic read-only polls: hidden anonymous results, public multiple choice with exact option order/percentages and independent participant count, closed quiz/correct explanation, inert option tap, question search/pagination/focus and two drafts. Live updatePoll overlays, malformed data, int64 precision, forwarded copies, forum/search/history races core-tested only. No vote/retract/create/close API, real Telegram account, microphone/clipboard, ARM64 or physical device.'
