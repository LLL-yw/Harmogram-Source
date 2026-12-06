#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/topic-replies-0.55.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.55.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Reveal([string]$label,[string]$id,[bool]$up=$false){
  for($i=0;$i -lt 10;$i++){
    Step 'Dump' "$label-$i"; $nodes=Nodes "$label-$i"
    if($nodes|Where-Object {$_.id -eq $id -and $_.visible -eq 'true'}){return}
    if($nodes|Where-Object {$_.text -eq '加载更多会话' -and $_.visible -eq 'true' -and $_.enabled -eq 'true'}){Step 'Click' "$label-load-$i" '' '加载更多会话';continue}
    if($up){& $hdcPath -t $Device shell uitest uiInput swipe 700 900 700 2250 600|Out-Null}else{& $hdcPath -t $Device shell uitest uiInput swipe 700 2200 700 800 600|Out-Null}
  };throw "Node unavailable: $id"
}
function Open-Topic([string]$label,[string]$name,[int]$id){
  Step 'Click' "$label-clear" 'topics-clear'
  Wait "$label-reset" 'topics-count' '^已显示 20 个话题$'
  Input-Field "$label-query" 'topics-query' $name
  Step 'Click' "$label-search" 'topics-search'
  Wait "$label-row" "topics-row-$id"
  Step 'Click' "$label-open" "topics-row-$id"
  Wait "$label-reader" 'forum-title' "^$name`$"
}
Start-App
Step 'Click' '03-source' 'chat-row-1'
Input-Field '04-source-draft' '' 'Topic_reply_source' 'TextArea'
Step 'Click' '05-source-back' 'chat-back'
Reveal '06-forum-visible' 'chat-row-11'
Step 'Click' '07-main-forum' 'chat-row-11'
Wait '08-main-title' 'chat-title' '^论坛话题 · 演示$'
Input-Field '09-main-draft' '' 'Topic_reply_main' 'TextArea'
Step 'Click' '10-directory' 'open-forum-topics'
Wait '11-directory' 'topics-count' '^已显示 20 个话题$'
Open-Topic '12-topic-three' 'Topic_demo_03' 102
Check 'An empty writable topic starts without a reply target' '12-topic-three-reader' {param($n) @($n|Where-Object {$_.id -eq 'forum-reply-target'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'forum-send-input' -and $_.text -eq ''}).Count -eq 1}
Input-Field '13-seed' 'forum-send-input' 'Seed_topic_reply'
Step 'Click' '14-send-seed' 'forum-send'
Wait '15-seed' 'forum-reply-1049624576'
Check 'An accepted topic message offers a reply action' '15-seed' {param($n) @($n|Where-Object {$_.id -eq 'forum-message-1049624576' -and $_.text -eq 'Seed_topic_reply'}).Count -eq 1}
Step 'Click' '16-select-reply' 'forum-reply-1049624576'
Wait '17-selected' 'forum-reply-target' '^Seed_topic_reply$'
Check 'Selection shows a reply target and does not enable empty-text sending' '17-selected' {param($n) @($n|Where-Object {$_.id -eq 'forum-reply-cancel' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'forum-send' -and $_.enabled -eq 'false'}).Count -eq 1}
Input-Field '18-reply-body' 'forum-send-input' 'Reply_topic_text'
Step 'Click' '19-back-directory' 'forum-back'
Open-Topic '20-topic-four' 'Topic_demo_04' 103
Check 'A different topic has neither the first target nor the first text' '20-topic-four-reader' {param($n) @($n|Where-Object {$_.id -eq 'forum-reply-target'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'forum-send-input' -and $_.text -eq ''}).Count -eq 1}
Input-Field '21-other-draft' 'forum-send-input' 'Other_topic_reply_draft'
Step 'Click' '22-other-back' 'forum-back'
Open-Topic '23-reopen-three' 'Topic_demo_03' 102
Check 'Returning restores the exact target and reply text together' '23-reopen-three-reader' {param($n) @($n|Where-Object {$_.id -eq 'forum-reply-target' -and $_.text -eq 'Seed_topic_reply'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'forum-send-input' -and $_.text -eq 'Reply_topic_text'}).Count -eq 1}
Step 'Click' '24-cancel-target' 'forum-reply-cancel'
Check 'Cancel removes only the target and keeps the written reply body' '24-cancel-target' {param($n) @($n|Where-Object {$_.id -eq 'forum-reply-target'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'forum-send-input' -and $_.text -eq 'Reply_topic_text'}).Count -eq 1}
Step 'Click' '25-reselect' 'forum-reply-1049624576'
Wait '26-reselected' 'forum-reply-target' '^Seed_topic_reply$'
Check 'A fresh reselection keeps the existing body and enables submission' '26-reselected' {param($n) @($n|Where-Object {$_.id -eq 'forum-send' -and $_.enabled -eq 'true'}).Count -eq 1}
Capture 'topic-reply-target'
Step 'Click' '27-send-reply' 'forum-send'
Wait '28-reply-result' 'forum-message-1050673152' '^Reply_topic_text$'
Wait '29-reply-preview' 'forum-reply-preview-1050673152' '^Seed_topic_reply$'
Check 'The new topic message carries the original message reply preview' '29-reply-preview' {param($n) @($n|Where-Object {$_.id -eq 'forum-message-1050673152' -and $_.text -eq 'Reply_topic_text'}).Count -eq 1}
Check 'Accepted submission clears the target and text and leaves two messages' '29-reply-preview' {param($n) @($n|Where-Object {$_.id -eq 'forum-reply-target'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'forum-send-input' -and $_.text -eq ''}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'forum-count' -and $_.text -eq '已显示 2 条话题消息'}).Count -eq 1}
Capture 'topic-reply-submitted'
Step 'Click' '30-refresh' 'forum-refresh'
Wait '31-refreshed-reply' 'forum-reply-preview-1050673152' '^Seed_topic_reply$'
Check 'History refresh retains one reply without resubmitting it' '31-refreshed-reply' {param($n) @($n|Where-Object {$_.id -eq 'forum-message-1050673152'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'forum-count' -and $_.text -eq '已显示 2 条话题消息'}).Count -eq 1}
Step 'Click' '32-directory' 'forum-back'
Open-Topic '33-other-draft' 'Topic_demo_04' 103
Check 'Another topic draft survives the reply submission unchanged' '33-other-draft-reader' {param($n) @($n|Where-Object {$_.id -eq 'forum-send-input' -and $_.text -eq 'Other_topic_reply_draft'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'forum-reply-target'}).Count -eq 0}
Step 'Click' '34-other-back' 'forum-back'
Open-Topic '35-closed' 'Topic_demo_05' 104
Wait '36-closed' 'forum-read-only'
Check 'A closed topic offers no reply actions or composer' '36-closed' {param($n) @($n|Where-Object {$_.id -like 'forum-reply-*' -or $_.id -eq 'forum-send-input'}).Count -eq 0}
Step 'Click' '37-closed-back' 'forum-back'
Step 'Click' '38-main-back' 'topics-back'
Wait '39-main-draft' '' '^Topic_reply_main$'
Check 'Replies leave the main forum draft unchanged' '39-main-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Topic_reply_main'}).Count -eq 1}
Step 'Click' '40-list' 'chat-back'
Reveal '41-source-visible' 'chat-row-1' $true
Step 'Click' '42-source' 'chat-row-1'
Wait '43-source-draft' '' '^Topic_reply_source$'
Check 'Replies leave an unrelated chat draft unchanged' '43-source-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Topic_reply_source'}).Count -eq 1}
Finish-Report 'Synthetic same-topic text reply: revalidated selection, target/body draft isolation, cancel/reselect, exact original preview in submitted and refreshed history, cleared accepted draft, closed-topic read-only and two untouched main drafts. Deletion, permission and ambiguous-result races covered in core only. No real Telegram account or physical-device run.'
