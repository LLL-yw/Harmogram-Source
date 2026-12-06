#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/topic-reads-0.77.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.77.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Reveal([string]$label,[string]$id,[bool]$up=$false){
 for($i=0;$i -lt 10;$i++){
  Step 'Dump' "$label-$i";$n=Nodes "$label-$i";if($n|Where-Object {$_.id -eq $id -and $_.visible -eq 'true'}){return}
  if($n|Where-Object {$_.text -eq '加载更多会话' -and $_.visible -eq 'true' -and $_.enabled -eq 'true'}){Step 'Click' "$label-load-$i" '' '加载更多会话';continue}
  $r=$n|Where-Object {$_.visible -eq 'true' -and $_.type -in @('List','Scroll') -and $_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'}|Sort-Object -Property @{Expression={if($_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){[int]$Matches[4]-[int]$Matches[2]}else{0}}} -Descending|Select-Object -First 1
  if(!$r -or $r.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw 'Observed scroll region unavailable'}
  $x=[int](([int]$Matches[1]+[int]$Matches[3])/2);$top=[int]$Matches[2];$h=[int]$Matches[4]-$top;$low=[int]($top+$h*0.8);$high=[int]($top+$h*0.25)
  if($up){& $hdcPath -t $Device shell uitest uiInput swipe $x $high $x $low 600|Out-Null}else{& $hdcPath -t $Device shell uitest uiInput swipe $x $low $x $high 600|Out-Null}
 };throw "Not visible: $id"
}
Start-App
Step 'Click' '03-source' 'chat-row-1';Input-Field '04-source-draft' '' 'Topic_read_source' 'TextArea';Step 'Click' '05-list' 'chat-back'
Reveal '06-forum' 'chat-row-11';Step 'Click' '07-forum' 'chat-row-11';Wait '08-main' 'open-forum-topics';Input-Field '09-main-draft' '' 'Topic_read_main' 'TextArea';Step 'Click' '10-directory' 'open-forum-topics';Wait '11-unread' 'topics-unread-7' '^3$'
Check 'The synthetic topic directory starts with its own unread badge' '11-unread' {param($n) @($n|Where-Object {$_.id -eq 'topics-unread-7' -and $_.text -eq '3'}).Count -eq 1}
Step 'Click' '12-topic' 'topics-row-7';Wait '13-topic' 'forum-send-input';Input-Field '14-topic-draft' 'forum-send-input' 'Topic_read_topic';Step 'Click' '15-preview' 'forum-mark-read';Wait '16-confirmation' 'topic-read-count' '^未读消息：3$'
Check 'Opening confirmation shows the exact topic and fresh unread range without entering a main chat' '16-confirmation' {param($n) @($n|Where-Object {$_.id -eq 'topic-read-name' -and $_.text -eq '界面设计'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'topic-read-confirm' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'forum-send-input' -and $_.visible -eq 'true'}).Count -eq 0}
Capture 'topic-read-confirmation';Step 'Click' '17-cancel' 'topic-read-back';Wait '18-topic-draft' 'forum-send-input' '^Topic_read_topic$'
Check 'Cancelling the confirmation preserves the unsent topic draft' '18-topic-draft' {param($n) @($n|Where-Object {$_.id -eq 'forum-send-input' -and $_.text -eq 'Topic_read_topic'}).Count -eq 1}
Step 'Click' '19-preview-again' 'forum-mark-read';Wait '20-still-unread' 'topic-read-count' '^未读消息：3$'
Check 'Cancelling has not cleared the topic unread count' '20-still-unread' {param($n) @($n|Where-Object {$_.id -eq 'topic-read-confirm' -and $_.enabled -eq 'true'}).Count -eq 1}
Step 'Click' '21-confirm' 'topic-read-confirm';Wait '22-confirmed' 'topic-read-notice' '^话题已读，已回读确认$'
Check 'Explicit confirmation displays zero only after the synthetic server readback' '22-confirmed' {param($n) @($n|Where-Object {$_.id -eq 'topic-read-count' -and $_.text -eq '未读消息：0'}).Count -eq 1}
Check 'The consumed confirmation cannot submit repeatedly' '22-confirmed' {param($n) @($n|Where-Object {$_.id -eq 'topic-read-confirm'}).Count -eq 0}
Capture 'topic-read-confirmed';Step 'Click' '23-reload' 'topic-read-reload';Wait '24-already-read' 'topic-read-notice' '^当前话题已读，无需提交$'
Check 'A fresh read of an already read topic never presents another submission action' '24-already-read' {param($n) @($n|Where-Object {$_.id -eq 'topic-read-count' -and $_.text -eq '未读消息：0'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'topic-read-confirm'}).Count -eq 0}
Step 'Click' '25-reader' 'topic-read-back';Wait '26-draft' 'forum-send-input' '^Topic_read_topic$';Step 'Click' '27-directory' 'forum-back';Wait '28-directory-refreshed' 'topics-row-7'
Check 'Returning refreshes the changed directory and removes only the read topic badge' '28-directory-refreshed' {param($n) @($n|Where-Object {$_.id -eq 'topics-unread-7'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'topics-name-7' -and $_.text -eq '界面设计'}).Count -eq 1}
Capture 'topic-read-directory';Step 'Click' '29-other' 'topics-row-8';Wait '30-other' 'forum-mark-read';Step 'Click' '31-other-preview' 'forum-mark-read';Wait '32-other-read' 'topic-read-notice' '^当前话题已读，无需提交$'
Check 'Another topic retains its independent already-read state and exact identity' '32-other-read' {param($n) @($n|Where-Object {$_.id -eq 'topic-read-name' -and $_.text -eq '其他讨论'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'topic-read-count' -and $_.text -eq '未读消息：0'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'topic-read-confirm'}).Count -eq 0}
Step 'Click' '33-other-reader' 'topic-read-back';Wait '34-other-reader' 'forum-back';Step 'Click' '35-directory' 'forum-back';Wait '36-directory' 'topics-row-7';Step 'Click' '37-first-topic' 'topics-row-7';Wait '38-topic-draft' 'forum-send-input' '^Topic_read_topic$'
Check 'Marking read and visiting another topic never consumes the original topic draft' '38-topic-draft' {param($n) @($n|Where-Object {$_.id -eq 'forum-send-input' -and $_.text -eq 'Topic_read_topic'}).Count -eq 1}
Step 'Click' '39-reopen-range' 'forum-mark-read';Wait '40-read-persists' 'topic-read-notice' '^当前话题已读，无需提交$'
Check 'The confirmed read state persists after closing and revisiting the topic' '40-read-persists' {param($n) @($n|Where-Object {$_.id -eq 'topic-read-count' -and $_.text -eq '未读消息：0'}).Count -eq 1}
Step 'Click' '41-reader' 'topic-read-back';Wait '42-reader' 'forum-back';Step 'Click' '43-directory' 'forum-back';Wait '44-directory' 'topics-back';Step 'Click' '45-main' 'topics-back';Wait '46-main-draft' '' '^Topic_read_main$'
Check 'Per-topic reads preserve the main forum chat draft' '46-main-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Topic_read_main'}).Count -eq 1}
Step 'Click' '47-list' 'chat-back';Reveal '48-source' 'chat-row-1' $true;Step 'Click' '49-source' 'chat-row-1';Wait '50-source-draft' '' '^Topic_read_source$'
Check 'Per-topic reads preserve an unrelated chat draft' '50-source-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Topic_read_source'}).Count -eq 1}
Finish-Report 'Synthetic explicit single-topic mark-read confirmation, no mutation on preview/cancel, fresh count readback before zero display, consumed confirmation, already-read no-op, directory refresh/badge removal, exact second-topic isolation and topic/main/unrelated drafts. Changed ranges, stale authority, timeouts and background races core-tested only. No real server/account read receipt, microphone capture or physical-device/ARM64 run.'
