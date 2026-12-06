#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/forum-reader-0.49.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.49.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
Start-App
Step 'Click' '03-source' 'chat-row-1'
Input-Field '04-draft' '' 'Forum_source_draft' 'TextArea'
Step 'Back' '05-keyboard'
Step 'Click' '06-list' 'chat-back'
Step 'Click' '07-scan' '' '扫码加好友'
Wait '08-scanner' 'social-link-input'
for($i=0;$i -lt 7;$i++){
  Step 'Dump' "09-reveal-$i"
  if((Nodes "09-reveal-$i")|Where-Object {$_.id -eq 'social-demo-forum-link' -and $_.visible -eq 'true'}){break}
  & $hdcPath -t $Device shell uitest uiInput swipe 700 2200 700 800 600|Out-Null
}
Step 'Click' '10-topic-link' 'social-demo-forum-link'
Wait '11-preview' 'deep-link-title' '^论坛话题 · 演示$'
Check 'Forum link keeps main-chat navigation disabled and enables a separate reader' '11-preview' {param($n) @($n|Where-Object {$_.id -eq 'deep-link-open' -and $_.enabled -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'deep-link-topic-open' -and $_.enabled -eq 'true'}).Count -eq 1}
Step 'Click' '12-read' 'deep-link-topic-open'
Wait '13-title' 'forum-title' '^界面设计$'
Wait '14-target' 'forum-message-20971520' '话题设计样例 00'
Check 'Reader shows the server-provided topic title and explicit synthetic scope' '14-target' {param($n) @($n|Where-Object {$_.id -eq 'forum-title' -and $_.text -eq '界面设计'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'forum-scope' -and $_.text -match '合成只读演示'}).Count -eq 1}
Check 'The original linked message is positioned and highlighted' '14-target' {param($n) @($n|Where-Object {$_.id -eq 'forum-message-20971520' -and $_.visible -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'forum-focused' -and $_.visible -eq 'true'}).Count -eq 1}
Check 'Read-only topic view cannot send into the main chat' '14-target' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -or $_.id -eq 'chat-title'}).Count -eq 0}
Check 'Messages from another topic never appear in the focused view' '14-target' {param($n) @($n|Where-Object {$_.text -match '另一个话题的内容'}).Count -eq 0}
Capture 'forum-focused'
Step 'Click' '15-latest' 'forum-latest'
Wait '16-latest' 'forum-count' '^已显示 30 条话题消息$'
Wait '17-latest-message' 'forum-message-67108864' '话题设计样例 44'
Check 'Latest refresh replaces the anchor window with the latest thirty topic messages' '17-latest-message' {param($n) @($n|Where-Object {$_.id -eq 'forum-focused'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'forum-message-67108864' -and $_.visible -eq 'true'}).Count -eq 1}
Step 'Click' '18-older' 'forum-older'
Wait '19-expanded' 'forum-count' '^已显示 45 条话题消息$'
Check 'Older pagination merges a short page without claiming exhaustion' '19-expanded' {param($n) @($n|Where-Object {$_.id -eq 'forum-older' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.text -match '另一个话题的内容'}).Count -eq 0}
Step 'Click' '20-empty-page' 'forum-older'
Wait '21-exhausted' 'forum-older' '^没有更早消息$'
Check 'An empty older page ends pagination without dropping messages' '21-exhausted' {param($n) @($n|Where-Object {$_.id -eq 'forum-older' -and $_.enabled -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'forum-count' -and $_.text -eq '已显示 45 条话题消息'}).Count -eq 1}
Capture 'forum-paginated'
Step 'Click' '22-reader-back' 'forum-back'
Wait '23-preview-return' 'deep-link-title' '^论坛话题 · 演示$'
Check 'Leaving the reader returns to its own explicit link preview' '23-preview-return' {param($n) @($n|Where-Object {$_.id -eq 'deep-link-topic-open'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'forum-title'}).Count -eq 0}
Step 'Click' '24-preview-back' 'deep-link-back'
Wait '25-scanner-return' 'social-link-input'
Step 'Back' '26-list-return'
Step 'Click' '27-source-return' 'chat-row-1'
Wait '28-draft' '' '^Forum_source_draft$'
Check 'Topic reading and pagination preserve the source-chat draft exactly' '28-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Forum_source_draft'}).Count -eq 1}
Finish-Report 'Synthetic forum link preview, separate read-only topic, anchored original, latest refresh, cursor pagination and empty termination, isolation from another topic and source draft preservation. No real account, topic sending, topic list or physical device tested.'
