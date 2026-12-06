#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/topic-bubbles-0.54.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.54.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Box($nodes,[string]$id){
  $node=$nodes|Where-Object {$_.id -eq $id -and $_.visible -eq 'true'}|Select-Object -First 1
  if(!$node -or $node.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw "Missing bounds: $id"}
  return @{left=[int]$Matches[1];top=[int]$Matches[2];right=[int]$Matches[3];bottom=[int]$Matches[4];width=[int]$Matches[3]-[int]$Matches[1];height=[int]$Matches[4]-[int]$Matches[2]}
}
Start-App
for($i=0;$i -lt 10;$i++){
  Step 'Dump' "03-forum-$i"; $nodes=Nodes "03-forum-$i"
  if($nodes|Where-Object {$_.id -eq 'chat-row-11' -and $_.visible -eq 'true'}){break}
  if($nodes|Where-Object {$_.text -eq '加载更多会话' -and $_.visible -eq 'true' -and $_.enabled -eq 'true'}){Step 'Click' "03-more-$i" '' '加载更多会话'}
  else {& $hdcPath -t $Device shell uitest uiInput swipe 700 2200 700 800 600|Out-Null}
}
Step 'Click' '04-forum' 'chat-row-11'
Wait '05-entry' 'open-forum-topics'
Step 'Click' '06-directory' 'open-forum-topics'
Wait '07-directory' 'topics-query'
Input-Field '08-query' 'topics-query' 'Topic_demo_03'
Step 'Back' '09-keyboard'
Step 'Click' '10-search' 'topics-search'
Wait '11-target' 'topics-row-102'
Step 'Click' '12-topic' 'topics-row-102'
Wait '13-input' 'forum-send-input'
Input-Field '14-short' 'forum-send-input' 'Hi'
Step 'Back' '15-keyboard'
Step 'Click' '16-send-short' 'forum-send'
Wait '17-short-result' 'forum-message-1049624576' '^Hi$'
Step 'Dump' '18-short-geometry'
Check 'Short topic text produces a compact bubble instead of filling the message row' '18-short-geometry' {param($n) $bubble=Box $n 'forum-bubble-1049624576';$list=Box $n 'forum-message-list';$bubble.width -gt 0 -and $bubble.width -lt $list.width*0.5}
$longTopicText='Long_topic_message_'*16
Input-Field '19-long' 'forum-send-input' $longTopicText
Step 'Back' '20-keyboard'
Step 'Click' '21-send-long' 'forum-send'
Wait '22-long-result' 'forum-message-1050673152'
Wait '23-two-messages' 'forum-count' '^已显示 2 条话题消息$'
Step 'Dump' '24-both-geometry'
Check 'A long topic message expands and wraps within the eighty-six-percent width limit' '24-both-geometry' {param($n) $short=Box $n 'forum-bubble-1049624576';$long=Box $n 'forum-bubble-1050673152';$list=Box $n 'forum-message-list';$long.width -gt $short.width -and $long.height -gt $short.height -and $long.width -le $list.width*0.87}
Check 'Both outgoing bubbles stay aligned to the right while the composer is cleared' '24-both-geometry' {param($n) $short=Box $n 'forum-bubble-1049624576';$long=Box $n 'forum-bubble-1050673152';$list=Box $n 'forum-message-list';[Math]::Abs($short.right-$list.right) -le 6 -and [Math]::Abs($long.right-$list.right) -le 6 -and @($n|Where-Object {$_.id -eq 'forum-send-input' -and $_.text -eq ''}).Count -eq 1}
Capture 'adaptive-topic-bubbles'
Finish-Report 'Actual ArkUI bounds for short/long synthetic outgoing topic texts: compact short bubble, wrapped long bubble below eighty-six percent and right alignment. No tablet/rotation/physical-device visual test.'
