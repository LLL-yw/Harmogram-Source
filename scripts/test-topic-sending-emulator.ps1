#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/topic-sending-0.53.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.53.0')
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
  Step 'Dump' "$label-keyboard"
  Step 'Click' "$label-search" 'topics-search'
  Wait "$label-row" "topics-row-$id"
  Step 'Click' "$label-open" "topics-row-$id"
  Wait "$label-reader" 'forum-title' "^$name`$"
}
Start-App
Step 'Click' '03-source' 'chat-row-1'
Input-Field '04-source-draft' '' 'Topic_send_source' 'TextArea'
Step 'Dump' '05-keyboard'
Step 'Click' '06-list' 'chat-back'
Reveal '07-forum-chat' 'chat-row-11'
Step 'Click' '08-forum-chat' 'chat-row-11'
Wait '09-forum-title' 'chat-title' '^论坛话题 · 演示$'
Input-Field '10-main-draft' '' 'Topic_send_main' 'TextArea'
Step 'Dump' '11-keyboard'
Wait '11-directory-ready' 'open-forum-topics'
Step 'Click' '12-directory' 'open-forum-topics'
Wait '13-directory' 'topics-count' '^已显示 20 个话题$'
Open-Topic '14-topic-three' 'Topic_demo_03' 102
Wait '15-empty-composer' 'forum-send-input' '^$'
Check 'A writable directory topic has an independent initially empty composer' '15-empty-composer' {param($n) @($n|Where-Object {$_.id -eq 'forum-send-input' -and $_.text -eq '' -and $_.enabled -eq 'true'}).Count -eq 1}
Input-Field '16-topic-three-draft' 'forum-send-input' 'Topic_03_draft'
Step 'Dump' '17-keyboard'
Step 'Click' '18-topic-three-back' 'forum-back'
Wait '19-query-retained' 'topics-query' '^Topic_demo_03$'
Check 'Leaving a topic preserves the directory query' '19-query-retained' {param($n) @($n|Where-Object {$_.id -eq 'topics-name-102'}).Count -eq 1}
Open-Topic '20-topic-four' 'Topic_demo_04' 103
Wait '21-other-empty' 'forum-send-input' '^$'
Check 'A second topic does not inherit the first topic draft' '21-other-empty' {param($n) @($n|Where-Object {$_.id -eq 'forum-send-input' -and $_.text -eq ''}).Count -eq 1}
Input-Field '22-topic-four-draft' 'forum-send-input' 'Topic_04_draft'
Step 'Dump' '23-keyboard'
Step 'Click' '24-topic-four-back' 'forum-back'
Open-Topic '25-three-again' 'Topic_demo_03' 102
Wait '26-first-draft' 'forum-send-input' '^Topic_03_draft$'
Check 'Reopening the first topic restores its own draft exactly' '26-first-draft' {param($n) @($n|Where-Object {$_.id -eq 'forum-send' -and $_.enabled -eq 'true'}).Count -eq 1}
Step 'Click' '27-send-three' 'forum-send'
Wait '28-submit-notice' 'forum-message-1049624576' '^Topic_03_draft$'
Wait '29-first-message' 'forum-message-1049624576' '^Topic_03_draft$'
Wait '30-first-draft-cleared' 'forum-send-input' '^$'
Check 'A confirmed request clears only the submitted topic draft' '30-first-draft-cleared' {param($n) @($n|Where-Object {$_.id -eq 'forum-send-input' -and $_.text -eq ''}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'forum-message-1049624576' -and $_.text -eq 'Topic_03_draft'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'forum-send-error'}).Count -eq 0}
Check 'The new message appears once in the chosen topic rather than the main conversation' '30-first-draft-cleared' {param($n) @($n|Where-Object {$_.id -eq 'forum-count' -and $_.text -eq '已显示 1 条话题消息'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'forum-message-1049624576'}).Count -eq 1}
if ([version]$Version -ge [version]'0.107.0') { Check 'Accepted topic notice survives the framework same-value empty-input echo' '30-first-draft-cleared' {param($n) @($n|Where-Object {$_.id -eq 'forum-send-notice' -and $_.text -eq '发送请求已提交'}).Count -eq 1} }
Capture 'topic-text-submitted'
Step 'Click' '31-refresh-message' 'forum-refresh'
Wait '32-refreshed-count' 'forum-count' '^已显示 1 条话题消息$'
Check 'Refreshing history does not resend or duplicate the submitted text' '32-refreshed-count' {param($n) @($n|Where-Object {$_.id -eq 'forum-message-1049624576' -and $_.text -eq 'Topic_03_draft'}).Count -eq 1}
Step 'Click' '33-back-directory' 'forum-back'
Wait '34-directory-stale' 'topics-preview-102' '^Topic_03_draft$'
Check 'The refreshed directory shows the accepted message while preserving its query' '34-directory-stale' {param($n) @($n|Where-Object {$_.id -eq 'topics-query' -and $_.text -eq 'Topic_demo_03'}).Count -eq 1}
Step 'Click' '35-refresh-directory' 'topics-refresh'
Wait '36-updated-preview' 'topics-preview-102' '^Topic_03_draft$'
Check 'Directory refresh reads the new message preview from the same topic' '36-updated-preview' {param($n) @($n|Where-Object {$_.id -eq 'topics-name-102' -and $_.text -eq 'Topic_demo_03'}).Count -eq 1}
Open-Topic '37-four-again' 'Topic_demo_04' 103
Wait '38-second-draft' 'forum-send-input' '^Topic_04_draft$'
Check 'Submitting one topic leaves the other topic draft untouched' '38-second-draft' {param($n) @($n|Where-Object {$_.id -eq 'forum-send-input' -and $_.text -eq 'Topic_04_draft'}).Count -eq 1}
Step 'Click' '39-send-four' 'forum-send'
Wait '40-second-message' 'forum-message-1050673152' '^Topic_04_draft$'
Check 'The second send is bound to the second topic with no first-topic message leakage' '40-second-message' {param($n) @($n|Where-Object {$_.text -eq 'Topic_03_draft'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'forum-count' -and $_.text -eq '已显示 1 条话题消息'}).Count -eq 1}
Step 'Click' '41-four-back' 'forum-back'
Open-Topic '42-closed' 'Topic_demo_05' 104
Wait '43-closed' 'forum-read-only' '^当前话题仅支持阅读$'
Check 'A closed topic keeps the reader and offers no sending input' '43-closed' {param($n) @($n|Where-Object {$_.id -eq 'forum-status' -and $_.text -eq '该话题已关闭'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'forum-send-input' -and $_.visible -eq 'true'}).Count -eq 0}
Capture 'topic-closed-read-only'
Step 'Click' '44-closed-back' 'forum-back'
Step 'Click' '45-directory-back' 'topics-back'
Wait '46-main-draft' '' '^Topic_send_main$'
Check 'Topic drafts and sends preserve the main forum composer' '46-main-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Topic_send_main'}).Count -eq 1}
Step 'Click' '47-list' 'chat-back'
Reveal '48-source-visible' 'chat-row-1' $true
Step 'Click' '49-source' 'chat-row-1'
Wait '50-source-draft' '' '^Topic_send_source$'
Check 'The unrelated source-chat draft remains intact after both sends' '50-source-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Topic_send_source'}).Count -eq 1}
Finish-Report 'Synthetic directory topic text sending with per-topic in-memory drafts, two exact topic targets, exact accepted-message and cleared-input proof (older transient notice may clear from same-value echo), one-message refresh and directory preview update, closed-topic read-only fallback and preserved main/unrelated drafts. Ambiguous-send and permission races covered in core only. No real Telegram sends or physical-device test.'
