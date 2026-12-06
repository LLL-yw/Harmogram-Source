#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/service-messages-0.35.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.35.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Open-Events([string]$label){
  Step 'Dump' "$label-list"
  $row=Nodes "$label-list"|Where-Object {$_.id -eq 'chat-row-8'}|Select-Object -First 1
  if(!$row -or $row.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$' -or ([int]$Matches[4]-[int]$Matches[2]) -lt 100){Step 'Swipe' "$label-reveal"}
  Step 'Click' $label 'chat-row-8'
}
function Reveal-Event([string]$label,[string]$id,[bool]$earlier=$true){
  for($attempt=0;$attempt -lt 5;$attempt++){
    Step 'Dump' "$label-$attempt"
    if(Nodes "$label-$attempt"|Where-Object {$_.id -eq $id -and $_.visible -eq 'true'}){Copy-Item "$outputPath/$label-$attempt.json" "$outputPath/$label.json";return}
    if($earlier){& $hdcPath -t $Device shell uitest uiInput swipe 700 900 700 2100 600|Out-Null}else{& $hdcPath -t $Device shell uitest uiInput swipe 700 2100 700 900 600|Out-Null}
  };throw "Service event not visible: $id"
}
Start-App
Step 'Swipe' '02a-list-scrolled'
Check 'Dedicated service demo appears with a readable last-event preview' '02a-list-scrolled' {param($n) @($n|Where-Object {$_.id -eq 'chat-row-8'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq '群聊已升级为超级群'}).Count -ge 1}
Open-Events '03-events'
Wait '04-events-ready' 'service-reference-8-734003200'
Check 'Upgrade event has an explicit reference and no ordinary message bubble' '04-events-ready' {param($n) @($n|Where-Object {$_.id -eq 'service-event-8-734003200'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'service-reference-8-734003200' -and $_.text -eq '查看升级后的群'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'message-bubble-8-734003200'}).Count -eq 0}
Capture 'events-bottom'
Reveal-Event '05-timer' 'service-text-8-524288000'
Check 'Auto-delete service text states the exact duration for new messages' '05-timer' {param($n) @($n|Where-Object {$_.id -eq 'service-text-8-524288000' -and $_.text -eq '新消息将在 1 天后自动删除'}).Count -eq 1}
Reveal-Event '06-joined' 'service-text-8-314572800'
Check 'Self-add event shows the cached actor and join semantics' '06-joined' {param($n) @($n|Where-Object {$_.id -eq 'service-text-8-314572800' -and $_.text -eq '小雨 林 · 加入了群聊'}).Count -eq 1}
Reveal-Event '07-title' 'service-text-8-209715200'
Check 'Rename event contains its title and stays centered in the message area' '07-title' {param($n) $node=$n|Where-Object {$_.id -eq 'service-event-8-209715200'}|Select-Object -First 1; $boundsValid=$node.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'; $centered=$boundsValid -and [Math]::Abs(([int]$Matches[1]+[int]$Matches[3])/2-660) -lt 8; $centered -and @($n|Where-Object {$_.id -eq 'service-text-8-209715200' -and $_.text -eq '阿明 · 群名称改为“服务消息 · 演示”'}).Count -eq 1}
Reveal-Event '08-created' 'service-text-8-104857600'
Check 'Group creation is a service row with the actual cached actor' '08-created' {param($n) @($n|Where-Object {$_.id -eq 'service-text-8-104857600' -and $_.text -eq '小雨 林 · 创建了群聊“服务消息样例”'}).Count -eq 1}
Capture 'events-top'
Input-Field '09-source-draft' '' 'Service_draft_stays' 'TextArea'
Step 'Back' '10-dismiss-keyboard'
Reveal-Event '11-pin-event' 'service-reference-8-419430400' $false
Step 'Click' '12-open-original' 'service-reference-8-419430400'
Wait '13-original-focused' 'search-focused-message'
Check 'Pin service reference loads and highlights its original message in the same chat' '13-original-focused' {param($n) @($n|Where-Object {$_.id -eq 'message-text-8-83886080' -and $_.text -eq '服务消息引用的原文：这是一条普通消息，可从置顶事件准确定位。'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'chat-title' -and $_.text -eq '服务消息 · 演示'}).Count -eq 1}
Check 'Reference navigation preserves the existing source draft' '13-original-focused' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Service_draft_stays'}).Count -eq 1}
Capture 'pin-original-focused'
Step 'Click' '14-list' 'chat-back'
Open-Events '15-events-again'
Wait '16-upgrade-ready' 'service-reference-8-734003200'
Step 'Click' '17-upgraded-chat' 'service-reference-8-734003200'
Wait '18-upgraded-chat' 'chat-title' '^Telegram X 研究 · 演示$'
Check 'Upgrade event opens the matching existing supergroup without joining or copying the draft' '18-upgraded-chat' {param($n) @($n|Where-Object {$_.id -eq 'chat-title' -and $_.text -eq 'Telegram X 研究 · 演示'}).Count -eq 1 -and @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Service_draft_stays'}).Count -eq 0}
Step 'Click' '19-list' 'chat-back'
Open-Events '20-source-again'
Wait '21-source-draft' '' '^Service_draft_stays$'
Check 'Cross-group reference navigation restores the original draft on return' '21-source-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Service_draft_stays'}).Count -eq 1}
Reveal-Event '22-original-group-event' 'service-reference-8-629145600'
Step 'Click' '23-original-group' 'service-reference-8-629145600'
Wait '24-original-group' 'chat-title' '^鸿蒙开发交流 · 演示$'
Check 'Upgrade-from event opens the matching original basic group' '24-original-group' {param($n) @($n|Where-Object {$_.id -eq 'chat-title' -and $_.text -eq '鸿蒙开发交流 · 演示'}).Count -eq 1}
Step 'Click' '25-list' 'chat-back'
Open-Events '26-source-selection'
Reveal-Event '27-pin-menu' 'message-actions-419430400'
Step 'Click' '28-service-actions' 'message-actions-419430400'
Wait '29-service-menu' 'message-select-start'
Step 'Click' '30-multi-select' 'message-select-start'
Wait '31-service-selected' 'selection-count' '^已选择 1 / 100 条$'
Reveal-Event '32-disabled-reference' 'service-reference-8-419430400'
Check 'Service events support selection while reference navigation stays disabled' '32-disabled-reference' {param($n) @($n|Where-Object {$_.id -eq 'service-reference-8-419430400' -and $_.enabled -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'message-select-8-419430400' -and $_.text -eq '✓'}).Count -eq 1}
Step 'Click' '33-cancel' 'selection-cancel'
Wait '34-draft-after-selection' '' '^Service_draft_stays$'
Check 'Canceling service selection restores the unchanged composer' '34-draft-after-selection' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Service_draft_stays'}).Count -eq 1}
Finish-Report 'Native centered service events, readable list preview, cached actors/create/rename/join/exact auto-delete, fresh pin original focus, both migration peer types, cross-chat drafts, selection and navigation gating. Synthetic offline fixtures only; real server membership/deleted/private history not native-tested.'
