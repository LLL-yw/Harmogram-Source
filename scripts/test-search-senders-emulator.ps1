#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/search-senders-0.63.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.63.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Pick([string]$label,[string]$id){Step 'Click' "$label-open" 'search-select-sender';Wait "$label-ready" $id;Step 'Click' "$label-select" $id;Wait "$label-label" 'search-sender-label'}
Start-App
Step 'Click' '03-source' 'chat-row-1';Input-Field '04-source-draft' '' 'Sender_unrelated_draft' 'TextArea';Step 'Click' '05-list' 'chat-back'
Step 'Click' '06-chat' 'chat-row-2';Input-Field '07-chat-draft' '' 'Sender_chat_draft' 'TextArea';Step 'Click' '08-search' 'open-chat-search';Wait '09-initial' 'search-select-sender'
Check 'Current-chat search starts with all senders and no empty unfiltered query' '09-initial' {param($n) @($n|Where-Object {$_.id -eq 'search-sender-label' -and $_.text -eq '所有发送者'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'message-search-submit' -and $_.enabled -eq 'false'}).Count -eq 1}
Step 'Click' '10-choices' 'search-select-sender';Wait '11-candidates' 'search-sender-chat--99'
Check 'Picker distinguishes anonymous chat sources and user members' '11-candidates' {param($n) @($n|Where-Object {$_.id -eq 'search-sender-chat--99'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'search-sender-user-1002'}).Count -eq 1}
Step 'Click' '12-cancel' 'search-senders-back';Wait '13-cancelled' 'search-select-sender'
Check 'Cancelling the sender picker keeps the existing search unfiltered' '13-cancelled' {param($n) @($n|Where-Object {$_.id -eq 'search-sender-label' -and $_.text -eq '所有发送者'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'search-clear-sender'}).Count -eq 0}
Pick '14-user' 'search-sender-user-1002'
Check 'Choosing a user enables sender-only search without entering an implementation ID' '14-user-label' {param($n) @($n|Where-Object {$_.id -eq 'search-sender-label' -and $_.text -eq '来自：阿明'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'message-search-submit' -and $_.enabled -eq 'true'}).Count -eq 1}
Step 'Click' '15-user-search' 'message-search-submit';Wait '16-user-results' 'message-search-count' '^2 条已加载.*2 条'
Check 'Sender-only query returns the two messages actually sent by this user' '16-user-results' {param($n) @($n|Where-Object {$_.id -in @('search-result-2-209715200','search-result-2-524288000')}).Count -eq 2}
Capture 'sender-user-results'
Step 'Click' '17-type-options' 'search-kind';Step 'Click' '18-video-type' '' '视频';Wait '19-type-change' 'search-sender-label' '^来自：阿明$'
Check 'Changing media type retains the sender and clears old query results' '19-type-change' {param($n) @($n|Where-Object {$_.id -eq 'message-search-count'}).Count -eq 0}
Step 'Click' '20-video-search' 'message-search-submit';Wait '21-video-result' 'message-search-count' '^1 条已加载.*1 条'
Check 'Sender and media filters intersect before server pagination' '21-video-result' {param($n) @($n|Where-Object {$_.id -eq 'search-result-2-524288000'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'search-result-2-209715200'}).Count -eq 0}
Step 'Click' '22-remove-sender' 'search-clear-sender';Wait '23-removed' 'search-sender-label' '^所有发送者$'
Check 'Removing only the sender clears results and retains the selected video type' '23-removed' {param($n) @($n|Where-Object {$_.id -eq 'search-clear-sender' -or $_.id -eq 'message-search-count'}).Count -eq 0 -and @($n|Where-Object {$_.text -eq '视频' -and $_.visible -eq 'true'}).Count -ge 1}
Step 'Click' '24-reset' 'message-search-clear';Wait '25-reset' 'message-search-submit'
Pick '26-anonymous' 'search-sender-chat--99';Step 'Click' '27-anonymous-search' 'message-search-submit';Wait '28-anonymous-result' 'message-search-count' '^1 条已加载.*1 条'
Check 'An anonymous source uses its chat sender identity and finds the original channel-authored message' '28-anonymous-result' {param($n) @($n|Where-Object {$_.id -eq 'search-result-2-104857600'}).Count -eq 1}
Capture 'sender-anonymous-result'
Step 'Click' '29-open-original' 'search-result-2-104857600';Wait '30-chat-draft' '' '^Sender_chat_draft$'
Check 'Locating the anonymous result preserves the current chat draft' '30-chat-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Sender_chat_draft'}).Count -eq 1}
Step 'Click' '31-search' 'open-chat-search';Wait '32-search' 'search-select-sender';Step 'Click' '33-choose' 'search-select-sender';Wait '34-choices' 'search-senders-input';Input-Field '35-name' 'search-senders-input' 'alice_demo';Step 'Click' '36-find' 'search-senders-submit';Wait '37-name-result' 'search-sender-user-1001'
Check 'Name and username discovery displays a specific matching member without numeric ID entry' '37-name-result' {param($n) @($n|Where-Object {$_.id -eq 'search-sender-user-1001'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'search-sender-user-1002' -or $_.id -eq 'search-sender-chat--99'}).Count -eq 0}
Step 'Click' '38-choose-user' 'search-sender-user-1001';Wait '39-selected' 'search-sender-label' '^来自：小雨 林$';Step 'Click' '40-search' 'message-search-submit';Wait '41-first-page' 'message-search-count' '^2 条已加载.*7 条'
for($i=0;$i -lt 5;$i++){Step 'Dump' "42-page-$i";if((Nodes "42-page-$i")|Where-Object {$_.id -eq 'message-search-count' -and $_.text -match '^7 条已加载.*7 条'}){Copy-Item "$outputPath/42-page-$i.json" "$outputPath/43-all-pages.json";break};Step 'Click' "42-more-$i" 'search-more'}
Wait '43-all-pages' 'message-search-count' '^7 条已加载.*7 条'
Check 'Loading later pages retains the sender-only criterion and all seven matching messages' '43-all-pages' {param($n) @($n|Where-Object {$_.id -eq 'search-sender-label' -and $_.text -eq '来自：小雨 林'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'search-more'}).Count -eq 0}
Step 'Click' '44-global' 'search-toggle-scope';Wait '45-global' 'search-scope' '^所有聊天的消息$'
Check 'Switching to global search removes sender-only criteria and its picker' '45-global' {param($n) @($n|Where-Object {$_.id -eq 'search-select-sender' -or $_.id -eq 'search-clear-sender'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'message-search-submit' -and $_.enabled -eq 'false'}).Count -eq 1}
Step 'Click' '46-local' 'search-toggle-scope';Wait '47-local' 'search-sender-label' '^所有发送者$'
Check 'Returning to local scope does not silently restore an old sender' '47-local' {param($n) @($n|Where-Object {$_.id -eq 'search-clear-sender'}).Count -eq 0}
Step 'Click' '48-chat' 'search-back';Wait '49-chat-draft' '' '^Sender_chat_draft$';Step 'Click' '50-list' 'chat-back';Wait '51-source' 'chat-row-1';Step 'Click' '52-source' 'chat-row-1';Wait '53-source-draft' '' '^Sender_unrelated_draft$'
Check 'Sender discovery and searches preserve an unrelated draft' '53-source-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Sender_unrelated_draft'}).Count -eq 1}
Finish-Report 'Synthetic current-chat sender-only and video intersection, typed user/anonymous chat identities, cancellation/removal, username discovery, short-page pagination, global/local reset, original navigation and draft isolation. No real Telegram membership/network, exhaustive historical sender index, physical device or ARM64 runtime.'
