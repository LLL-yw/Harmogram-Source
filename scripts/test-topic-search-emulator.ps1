#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/topic-search-0.64.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.64.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Reveal([string]$label,[string]$id,[bool]$up=$false){
  for($i=0;$i -lt 10;$i++){
    Step 'Dump' "$label-$i";$n=Nodes "$label-$i"
    if($n|Where-Object {$_.id -eq $id -and $_.visible -eq 'true'}){return}
    if($n|Where-Object {$_.text -eq '加载更多会话' -and $_.visible -eq 'true' -and $_.enabled -eq 'true'}){Step 'Click' "$label-load-$i" '' '加载更多会话';continue}
    if($up){& $hdcPath -t $Device shell uitest uiInput swipe 700 900 700 2250 600|Out-Null}else{& $hdcPath -t $Device shell uitest uiInput swipe 700 2200 700 800 600|Out-Null}
  };throw "Unavailable: $id"
}
Start-App
Step 'Click' '03-source' 'chat-row-1';Input-Field '04-source' '' 'Topic_search_source' 'TextArea';Step 'Click' '05-list' 'chat-back'
Reveal '06-forum' 'chat-row-11';Step 'Click' '07-forum' 'chat-row-11';Wait '08-main' 'chat-title' '^论坛话题 · 演示$';Input-Field '09-main-draft' '' 'Topic_search_main' 'TextArea';Step 'Click' '10-directory' 'open-forum-topics';Wait '11-directory' 'topics-row-7';Step 'Click' '12-topic' 'topics-row-7';Wait '13-topic' 'forum-title' '^界面设计$'
Input-Field '14-topic-draft' 'forum-send-input' 'Topic_search_topic';Step 'Click' '15-search' 'forum-search';Wait '16-scope' 'search-scope' '^当前话题：界面设计$'
Check 'Forum search exposes only its fixed topic scope without global or chat-discovery navigation' '16-scope' {param($n) @($n|Where-Object {$_.id -eq 'search-toggle-scope' -or $_.id -eq 'search-mode-chats'}).Count -eq 0}
Step 'Click' '17-cancel' 'search-back';Wait '18-topic-draft' 'forum-send-input' '^Topic_search_topic$'
Check 'Cancelling topic search preserves the unsent topic draft' '18-topic-draft' {param($n) @($n|Where-Object {$_.id -eq 'forum-send-input' -and $_.text -eq 'Topic_search_topic'}).Count -eq 1}
Step 'Click' '19-search' 'forum-search';Wait '20-input' 'message-search-input';Input-Field '21-query' 'message-search-input' '话题';Step 'Click' '22-submit' 'message-search-submit';Wait '23-first-page' 'message-search-count' '^2 条已加载.*45 条'
Check 'Topic search reports only its own forty-five messages instead of the other-topic match' '23-first-page' {param($n) @($n|Where-Object {$_.id -eq 'search-result-11-83886080'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'search-result-11-67108864'}).Count -eq 1}
Step 'Click' '24-more' 'search-more';Wait '25-second-page' 'message-search-count' '^4 条已加载.*45 条'
Check 'Short search pages preserve the fixed topic scope' '25-second-page' {param($n) @($n|Where-Object {$_.id -eq 'search-scope' -and $_.text -eq '当前话题：界面设计'}).Count -eq 1}
Capture 'topic-search-results'
Step 'Click' '26-original' 'search-result-11-67108864';Wait '27-reader' 'forum-title' '^界面设计$';Wait '28-draft' 'forum-send-input' '^Topic_search_topic$'
Check 'Selecting a search result returns to the same topic without clearing its draft' '28-draft' {param($n) @($n|Where-Object {$_.id -eq 'forum-send-input' -and $_.text -eq 'Topic_search_topic'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'message-search-input' -and $_.visible -eq 'true'}).Count -eq 0}
Reveal '29-focused-visible' 'forum-focused';Wait '30-focused' 'forum-focused'
Check 'Fresh topic history marks the chosen message as the exact focus' '30-focused' {param($n) @($n|Where-Object {$_.id -eq 'forum-focused' -and $_.visible -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'forum-message-67108864' -and $_.visible -eq 'true'}).Count -eq 1}
Capture 'topic-search-focused'
Step 'Click' '31-directory' 'forum-back';Wait '32-directory' 'topics-row-8';Step 'Click' '33-other' 'topics-row-8';Wait '34-other' 'forum-title' '^其他讨论$';Step 'Click' '35-other-search' 'forum-search';Wait '36-other-search' 'message-search-input';Input-Field '37-other-query' 'message-search-input' '话题';Step 'Click' '38-other-submit' 'message-search-submit';Wait '39-other-result' 'message-search-count' '^1 条已加载.*1 条'
Check 'A second topic search excludes all messages from the first topic' '39-other-result' {param($n) @($n|Where-Object {$_.id -eq 'search-result-11-83886080'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'search-result-11-67108864'}).Count -eq 0}
Step 'Click' '40-reader' 'search-back';Wait '41-reader' 'forum-back';Step 'Click' '42-directory' 'forum-back';Wait '43-directory' 'topics-back';Step 'Click' '44-main' 'topics-back';Wait '45-main-draft' '' '^Topic_search_main$'
Check 'Independent topic search preserves the main forum draft' '45-main-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Topic_search_main'}).Count -eq 1}
Step 'Click' '46-list' 'chat-back';Reveal '47-source' 'chat-row-1' $true;Step 'Click' '48-source' 'chat-row-1';Wait '49-source-draft' '' '^Topic_search_source$'
Check 'Independent topic search preserves an unrelated chat draft' '49-source-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Topic_search_source'}).Count -eq 1}
Finish-Report 'Synthetic fixed-topic message search, no discovery/global fallback, short-page pagination, cancellation, fresh exact-topic history focus and main/topic/unrelated draft isolation, second-topic exclusion. No real Telegram network, exhaustive history index, secret chat or physical-device/ARM64 run.'
