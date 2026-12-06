#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/forum-topics-0.52.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.52.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Reveal([string]$label,[string]$id,[bool]$up=$false){
  for($i=0;$i -lt 10;$i++){
    Step 'Dump' "$label-$i"
    $nodes=Nodes "$label-$i"
    if($nodes|Where-Object {$_.id -eq $id -and $_.visible -eq 'true'}){return}
    if($nodes|Where-Object {$_.text -eq '加载更多会话' -and $_.visible -eq 'true' -and $_.enabled -eq 'true'}){Step 'Click' "$label-load-$i" '' '加载更多会话';continue}
    if($up){& $hdcPath -t $Device shell uitest uiInput swipe 700 900 700 2250 600|Out-Null}
    else {& $hdcPath -t $Device shell uitest uiInput swipe 700 2200 700 800 600|Out-Null}
  };throw "Node unavailable: $id"
}
Start-App
Step 'Click' '03-source' 'chat-row-1'
Input-Field '04-source-draft' '' 'Topic_directory_source' 'TextArea'
Step 'Back' '05-keyboard'
Step 'Click' '06-list' 'chat-back'
Reveal '07-forum-chat' 'chat-row-11'
Step 'Click' '08-forum-chat' 'chat-row-11'
Wait '09-forum-title' 'chat-title' '^论坛话题 · 演示$'
Input-Field '10-main-draft' '' 'Forum_main_draft' 'TextArea'
Step 'Back' '11-keyboard'
Wait '12-entry' 'open-forum-topics'
Step 'Click' '13-directory' 'open-forum-topics'
Wait '14-first-page' 'topics-count' '^已显示 20 个话题$'
Check 'Forum header opens the independent explicit synthetic directory' '14-first-page' {param($n) @($n|Where-Object {$_.id -eq 'topics-scope' -and $_.text -match '合成目录'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'topics-more' -and $_.enabled -eq 'true'}).Count -eq 1}
Check 'The first topic retains its pinned label and own last-message preview' '14-first-page' {param($n) @($n|Where-Object {$_.id -eq 'topics-pinned-7'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'topics-preview-7' -and $_.text -match '话题设计样例 44'}).Count -eq 1}
Capture 'topics-directory'
Step 'Click' '15-more' 'topics-more'
Wait '16-all-topics' 'topics-count' '^已显示 35 个话题$'
Check 'A short first page follows the server cursor and ends with all thirty-five topics' '16-all-topics' {param($n) @($n|Where-Object {$_.id -eq 'topics-more' -and $_.text -eq '话题已加载完' -and $_.enabled -eq 'false'}).Count -eq 1}
Step 'Click' '17-read-topic' 'topics-row-7'
Wait '18-reader' 'forum-title' '^界面设计$'
Wait '19-topic-messages' 'forum-count' '^已显示 30 条话题消息$'
Check 'Opening a directory row loads its own independent topic history' '19-topic-messages' {param($n) @($n|Where-Object {$_.id -eq 'forum-title' -and $_.text -eq '界面设计'}).Count -eq 1}
Check 'Directory topic reading remains read-only' '19-topic-messages' {param($n) @($n|Where-Object {$_.type -eq 'TextArea'}).Count -eq 0}
Step 'Click' '20-reader-back' 'forum-back'
Wait '21-directory-retained' 'topics-count' '^已显示 35 个话题$'
Check 'Returning from the reader preserves the expanded directory window' '21-directory-retained' {param($n) @($n|Where-Object {$_.id -eq 'topics-title'}).Count -eq 1}
Input-Field '22-topic-query' 'topics-query' 'Topic_demo_03'
Step 'Back' '23-keyboard'
Step 'Click' '24-search' 'topics-search'
Wait '25-search-result' 'topics-name-102' '^Topic_demo_03$'
Check 'Name search replaces the directory with the matching server result' '25-search-result' {param($n) @($n|Where-Object {$_.id -eq 'topics-count' -and $_.text -eq '已显示 1 个话题'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'topics-row-7' -and $_.visible -eq 'true'}).Count -eq 0}
Capture 'topics-search'
Step 'Click' '26-empty-topic' 'topics-row-102'
Wait '27-empty-reader' 'forum-title' '^Topic_demo_03$'
Wait '28-empty-history' 'forum-count' '^已显示 0 条话题消息$'
Check 'An existing empty topic is readable without being reported as an access failure' '28-empty-history' {param($n) @($n|Where-Object {$_.id -eq 'forum-error' -and $_.visible -eq 'true'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'forum-older' -and $_.enabled -eq 'false'}).Count -eq 1}
Step 'Click' '29-empty-back' 'forum-back'
Wait '30-query-retained' 'topics-query' '^Topic_demo_03$'
Check 'Returning to the directory preserves the exact query' '30-query-retained' {param($n) @($n|Where-Object {$_.id -eq 'topics-name-102'}).Count -eq 1}
Step 'Click' '31-clear-query' 'topics-clear'
Wait '32-reset' 'topics-count' '^已显示 20 个话题$'
Check 'Clearing the query starts a fresh first-page cursor' '32-reset' {param($n) @($n|Where-Object {$_.id -eq 'topics-query' -and $_.text -eq ''}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'topics-more' -and $_.enabled -eq 'true'}).Count -eq 1}
Input-Field '33-closed-query' 'topics-query' 'Topic_demo_05'
Step 'Back' '34-keyboard'
Step 'Click' '35-closed-search' 'topics-search'
Wait '36-closed-row' 'topics-preview-104' '^已关闭 · 仍可阅读$'
Step 'Click' '37-closed-read' 'topics-row-104'
Wait '38-closed-status' 'forum-status' '^该话题已关闭$'
Check 'A closed topic is clearly labelled and can still be read' '38-closed-status' {param($n) @($n|Where-Object {$_.id -eq 'forum-title' -and $_.text -eq 'Topic_demo_05'}).Count -eq 1}
Capture 'topics-closed-reader'
Step 'Click' '39-closed-back' 'forum-back'
Step 'Click' '40-directory-back' 'topics-back'
Wait '41-main-draft' '' '^Forum_main_draft$'
Check 'Directory searches and topic reading preserve the main forum draft' '41-main-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Forum_main_draft'}).Count -eq 1}
Step 'Click' '42-main-back' 'chat-back'
Reveal '43-source-visible' 'chat-row-1' $true
Step 'Click' '44-source-return' 'chat-row-1'
Wait '45-source-draft' '' '^Topic_directory_source$'
Check 'The earlier unrelated chat draft is preserved as well' '45-source-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Topic_directory_source'}).Count -eq 1}
Finish-Report 'Synthetic forum directory from the actual group header, exact pinned preview, twenty-to-thirty-five cursor pagination, topic name search/clear, independent latest and empty/closed topic reading, preserved query/window and two chat drafts. No topic sends, management, real server or physical device tested.'
