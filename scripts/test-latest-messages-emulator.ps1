#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/latest-messages-0.24.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.24.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
Start-App
Step 'Click' '03-chat-three' 'chat-row-3'
Wait '04-initial-latest' 'message-text-3-314572800'
Check 'Initial chat opens at the newest actual message' '04-initial-latest' {param($n) @($n|Where-Object {$_.id -eq 'message-text-3-314572800' -and $_.visible -eq 'true'}).Count -eq 1}
Input-Field '05-draft' '' 'Latest_draft_stays' 'TextArea'
Step 'Click' '06-search' 'open-chat-search'
Input-Field '07-old-query' 'message-search-input' '深层搜索样例 00'
Step 'Click' '08-submit' 'message-search-submit'
Wait '09-old-result' 'search-result-3-10485760'
Step 'Click' '10-jump-old' 'search-result-3-10485760'
Wait '11-old-focused' 'message-text-3-10485760'
Check 'Old server search result opens the exact old message and focus marker' '11-old-focused' {param($n) @($n|Where-Object {$_.id -eq 'search-focused-message'}).Count -eq 1}
Wait '12-latest-control' 'return-latest-messages'
Check 'An old focused window offers an explicit Return latest action' '12-latest-control' {param($n) @($n|Where-Object {$_.id -eq 'return-latest-messages' -and $_.enabled -eq 'true'}).Count -eq 1}
Check 'Jumping to the old window preserves the existing draft' '12-latest-control' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Latest_draft_stays'}).Count -eq 1}
Capture 'old-window-return-control'
Step 'Click' '13-return-latest' 'return-latest-messages'
Wait '14-latest-restored' 'message-text-3-314572800'
Check 'Return latest fetches and scrolls to the actual newest message' '14-latest-restored' {param($n) @($n|Where-Object {$_.id -eq 'message-text-3-314572800' -and $_.visible -eq 'true'}).Count -eq 1}
Check 'Returning latest removes the old search marker and preserves editable draft' '14-latest-restored' {param($n) @($n|Where-Object {$_.id -eq 'search-focused-message'}).Count -eq 0 -and @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Latest_draft_stays'}).Count -eq 1}
for($taskAttempt=0;$taskAttempt -lt 4;$taskAttempt++){
  Step 'Dump' "15-scroll-$taskAttempt"
  $taskNodes=Nodes "15-scroll-$taskAttempt"
  if($taskNodes|Where-Object {$_.id -eq 'return-latest-messages' -and $_.visible -eq 'true'}){break}
  $taskList=$taskNodes|Where-Object {$_.type -eq 'List' -and $_.visible -eq 'true'}|Select-Object -First 1
  if(!$taskList -or $taskList.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw 'Conversation list bounds unavailable'}
  $taskX=[int](([int]$Matches[1]+[int]$Matches[3])/2);$taskTop=[int]$Matches[2];$taskHeight=[int]$Matches[4]-$taskTop
  & $hdcPath -t $Device shell uitest uiInput swipe $taskX ([int]($taskTop+$taskHeight*0.2)) $taskX ([int]($taskTop+$taskHeight*0.8)) 1000|Out-Null
}
Wait '16-scroll-away' 'return-latest-messages'
Check 'Manually scrolling away from the bottom also exposes Return latest' '16-scroll-away' {param($n) @($n|Where-Object {$_.id -eq 'return-latest-messages'}).Count -eq 1}
Step 'Click' '17-return-again' 'return-latest-messages'
Wait '18-latest-again' 'message-text-3-314572800'
Check 'Repeated explicit return works after manual history scrolling' '18-latest-again' {param($n) @($n|Where-Object {$_.id -eq 'message-text-3-314572800' -and $_.visible -eq 'true'}).Count -eq 1}
Capture 'latest-draft-restored'
Step 'Click' '19-list' '' '‹'
Step 'Click' '20-other-chat' 'chat-row-4'
Wait '21-other-ready' 'message-text-4-629145600'
Check 'Changing chat does not copy the previous latest-window draft into another chat' '21-other-ready' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq ''}).Count -eq 1}
Step 'Click' '22-list-again' '' '‹'
Step 'Click' '23-original-chat' 'chat-row-3'
Wait '24-original-draft' '' '^Latest_draft_stays$'
Check 'Returning to the original chat restores its draft' '24-original-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Latest_draft_stays'}).Count -eq 1}
Finish-Report 'Native remote old-result jump, explicit return to latest actual message, cleared focus, draft retention, manual scroll return and cross-chat draft isolation. Telegram history synthetic.'
