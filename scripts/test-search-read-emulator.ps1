#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/search-read-0.12.0-20261015-final',[string]$Device='127.0.0.1:5557',[string]$Version='0.12.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Return-ToList([string]$label){
  Step 'Dump' "$label-navigation"
  if((Nodes "$label-navigation")|Where-Object {$_.text -ceq '‹' -and $_.visible -eq 'true'}){Step 'Click' $label '' '‹'}
  else {
    if(!((Nodes "$label-navigation")|Where-Object {$_.id -eq 'open-global-search' -and $_.visible -eq 'true'})){throw 'Neither phone back nor wide chat list is visible'}
    Step 'Dump' $label
  }
}
Start-App
Step 'Click' '03-global-search' 'open-global-search'
Check 'Global message search has a distinct server search entry' '03-global-search' {param($n) @($n|Where-Object {$_.id -eq 'search-scope' -and $_.text -ceq '所有聊天的消息'}).Count -eq 1}
Input-Field '04-query' 'message-search-input' '深层搜索样例'
Step 'Click' '05-search' 'message-search-submit'
Wait '06-results' 'message-search-count' '2 条已加载.*65 条'
Check 'Server search returns a short page and a server count beyond loaded history' '06-results' {param($n) @($n|Where-Object {$_.id -like 'search-result-*'}).Count -eq 2 -and @($n|Where-Object {$_.id -eq 'search-more'}).Count -eq 1}
Step 'Click' '07-more' 'search-more'
Wait '08-more-ready' 'message-search-count' '4 条已加载.*65 条'
if([version]$Version -ge [version]'0.104.0'){
 $seenBefore=@((Nodes '08-more-ready')|Where-Object {$_.id -match '^search-result-\d+-\d+$'}|ForEach-Object {$_.id})
 $list=(Nodes '08-more-ready')|Where-Object {$_.type -eq 'List' -and $_.visible -eq 'true' -and $_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'}|Select-Object -First 1
 if(!$list -or $list.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw 'Observed search List missing'}
 $sx=[int](([int]$Matches[1]+[int]$Matches[3])/2);$sy=[int]$Matches[2];$sh=[int]$Matches[4]-$sy
 & $hdcPath -t $Device shell uitest uiInput swipe $sx ([int]($sy+$sh*0.75)) $sx ([int]($sy+$sh*0.25)) 600|Out-Null
 Step 'Dump' '08-more-ready-bottom'
 Check 'Returned cursor appends distinct results' '08-more-ready-bottom' {param($n) $all=@($seenBefore)+@($n|Where-Object {$_.id -match '^search-result-\d+-\d+$'}|ForEach-Object {$_.id}); @($all|Sort-Object -Unique).Count -eq 4 -and @($n|Where-Object {$_.id -eq 'message-search-count' -and $_.text -match '^4 条已加载'}).Count -eq 1}
 $checks[$checks.Count-1].comparedWith='08-more-ready.json'
}else{Check 'Returned cursor appends distinct results' '08-more-ready' {param($n) @($n|Where-Object {$_.id -like 'search-result-*'}).Count -eq 4}}
Capture 'global-search-pagination'
Step 'Click' '09-clear' 'message-search-clear'
Check 'Clear removes the query and results' '09-clear' {param($n) @($n|Where-Object {$_.id -eq 'message-search-input' -and $_.text -eq ''}).Count -eq 1 -and @($n|Where-Object {$_.id -like 'search-result-*'}).Count -eq 0}
Input-Field '10-old-query' 'message-search-input' '00'
Step 'Click' '11-old-search' 'message-search-submit'
Wait '12-old-hit' 'search-result-3-10485760'
Check 'Search can return an old message outside the initial forty-message window' '12-old-hit' {param($n) @($n|Where-Object {$_.id -eq 'search-result-3-10485760'}).Count -eq 1 -and @($n|Where-Object {$_.text -match '^深层搜索样例 00：'}).Count -eq 1}
Step 'Click' '13-jump' 'search-result-3-10485760'
Wait '14-jump-ready' 'message-text-3-10485760' '^深层搜索样例 00：'
Check 'Clicking an old result loads and displays the exact original message ID' '14-jump-ready' {param($n) @($n|Where-Object {$_.id -eq 'search-focused-message'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'message-text-3-10485760' -and $_.visible -eq 'true'}).Count -eq 1}
Capture 'old-message-focused'
Input-Field '15-draft' '' 'Search_draft_stays' 'TextArea'
Step 'Click' '16-chat-search' 'open-chat-search'
Check 'Conversation search starts with its current chat scope' '16-chat-search' {param($n) @($n|Where-Object {$_.id -eq 'search-scope' -and $_.text -match '^当前聊天：Telegram X'}).Count -eq 1}
Input-Field '17-missing-query' 'message-search-input' 'No_match_fixture_0x12'
Step 'Click' '18-empty-search' 'message-search-submit'
Wait '19-empty' 'message-search-empty'
Check 'Unmatched query has an explicit empty state' '19-empty' {param($n) @($n|Where-Object {$_.id -eq 'message-search-count' -and $_.text -match '^0 条已加载'}).Count -eq 1}
Step 'Click' '20-clear-empty' 'message-search-clear'
Input-Field '21-chat-query' 'message-search-input' '深层搜索样例'
Step 'Click' '22-scoped-search' 'message-search-submit'
Wait '23-scoped' 'message-search-count' '2 条已加载.*65 条'
Check 'Chat-scoped search excludes other chats' '23-scoped' {param($n) @($n|Where-Object {$_.id -like 'search-result-3-*'}).Count -eq 2 -and @($n|Where-Object {$_.id -like 'search-result-*' -and $_.id -notlike 'search-result-3-*'}).Count -eq 0}
Step 'Click' '24-all-scope' 'search-toggle-scope'
Check 'Changing scope invalidates earlier results' '24-all-scope' {param($n) @($n|Where-Object {$_.id -eq 'search-scope' -and $_.text -ceq '所有聊天的消息'}).Count -eq 1 -and @($n|Where-Object {$_.id -like 'search-result-*'}).Count -eq 0}
Step 'Click' '25-clear-scope' 'message-search-clear'
Input-Field '26-global-query' 'message-search-input' '欢迎'
Step 'Click' '27-global-again' 'message-search-submit'
Wait '28-global-again-ready' 'message-search-count' '2 条已加载.*4 条'
Check 'All-chat search can return messages from more than one chat' '28-global-again-ready' {param($n) @($n|Where-Object {$_.id -like 'search-result-4-*'}).Count -eq 1 -and @($n|Where-Object {$_.id -like 'search-result-3-*'}).Count -eq 1}
Step 'Click' '29-close-search' 'search-back'
Check 'Closing search preserves the actual unsent draft' '29-close-search' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -ceq 'Search_draft_stays'}).Count -eq 1}
Return-ToList '30-list'
Step 'Click' '31-private' '' '周末计划 · 演示'
Check 'Existing private outgoing read watermark renders double checks' '31-private' {param($n) @($n|Where-Object {$_.id -eq 'message-receipt-4-314572800' -and $_.text -ceq '✓✓ 已读'}).Count -eq 1}
Check 'Failed messages keep their failure label despite the watermark' '31-private' {param($n) @($n|Where-Object {$_.id -eq 'message-receipt-4-629145600' -and $_.text -ceq '⚠ 发送失败'}).Count -eq 1}
Input-Field '32-send-input' '' 'Read_receipt_test' 'TextArea'
Step 'Click' '33-sent' '' '发送'
Check 'A newly sent outgoing message first shows sent status' '33-sent' {param($n) @($n|Where-Object {$_.id -eq 'message-receipt-4-1049624576' -and $_.text -ceq '✓ 已发送'}).Count -eq 1}
Wait '34-read' 'message-receipt-4-1049624576' '^✓✓ 已读$'
Check 'Later outbox update changes the same row to read' '34-read' {param($n) @($n|Where-Object {$_.id -eq 'message-text-4-1049624576' -and $_.text -ceq 'Read_receipt_test'}).Count -eq 1}
Check 'A read update cannot relabel an earlier failed message' '34-read' {param($n) @($n|Where-Object {$_.id -eq 'message-receipt-4-629145600' -and $_.text -ceq '⚠ 发送失败'}).Count -eq 1}
Capture 'private-read-receipts'
Return-ToList '35-list'
Step 'Click' '36-group' '' '鸿蒙开发交流 · 演示'
Step 'Click' '37-group-search' 'open-chat-search'
Input-Field '38-group-query' 'message-search-input' '离线演示使用模拟消息'
Step 'Click' '39-group-search-submit' 'message-search-submit'
Wait '40-group-hit' 'search-result-2-314572800'
Step 'Click' '41-group-jump' 'search-result-2-314572800'
Wait '42-group-read' 'message-receipt-2-314572800' '^✓✓ 有人已读$'
Check 'Group receipt says at least one person read, not all members' '42-group-read' {param($n) @($n|Where-Object {$_.id -eq 'message-receipt-2-314572800' -and $_.text -ceq '✓✓ 有人已读'}).Count -eq 1}
Return-ToList '43-list'
Step 'Click' '44-saved' '' '收藏夹 · 演示'
Check 'Saved messages do not pretend another user read them' '44-saved' {param($n) @($n|Where-Object {$_.id -eq 'message-receipt-1-314572800' -and $_.text -ceq '✓ 已保存'}).Count -eq 1}
Finish-Report 'Offline server message search, returned cursors, exact old-message navigation, draft retention and synthetic outbox read updates'
