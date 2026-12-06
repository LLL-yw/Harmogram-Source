#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/forward-options-0.78.0-final-run2',[string]$Device='127.0.0.1:5555',[string]$Version='0.78.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Reveal([string]$label,[string]$id,[bool]$up=$false){
 for($i=0;$i -lt 14;$i++){
  Step 'Dump' "$label-$i";$n=Nodes "$label-$i";if($n|Where-Object {$_.id -eq $id -and $_.visible -eq 'true'}){return}
  if($n|Where-Object {$_.text -eq '加载更多会话' -and $_.visible -eq 'true' -and $_.enabled -eq 'true'}){Step 'Click' "$label-more-$i" '' '加载更多会话';continue}
  $r=$n|Where-Object {$_.visible -eq 'true' -and $_.type -in @('List','Scroll') -and $_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'}|Sort-Object -Property @{Expression={if($_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){[int]$Matches[4]-[int]$Matches[2]}else{0}}} -Descending|Select-Object -First 1
  if(!$r -or $r.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw 'No observed scroll region'}
  $x=[int](([int]$Matches[1]+[int]$Matches[3])/2);$top=[int]$Matches[2];$h=[int]$Matches[4]-$top;$low=[int]($top+$h*0.8);$high=[int]($top+$h*0.25)
  if($up){& $hdcPath -t $Device shell uitest uiInput swipe $x $high $x $low 600|Out-Null}else{& $hdcPath -t $Device shell uitest uiInput swipe $x $low $x $high 600|Out-Null}
 };throw "Unavailable: $id"
}
function Bubble($nodes,[int]$chat,[long]$message){$root=$nodes|Where-Object {$_.id -eq "message-bubble-$chat-$message"}|Select-Object -First 1;if(!$root -or !$root.hierarchy){throw 'Exact bubble unavailable'};@($nodes|Where-Object {$_.hierarchy -and ($_.hierarchy -eq $root.hierarchy -or $_.hierarchy.StartsWith("$($root.hierarchy),"))})}
function Open-Forward([string]$label,[long]$id){Step 'Click' "$label-actions" "message-actions-$id";Wait "$label-menu" '' '^转发$';Step 'Click' "$label-forward" '' '转发';Wait "$label-ready" 'forward-options-summary'}
function Submit([string]$label){Step 'Click' "$label-target" 'forward-target-4';Step 'Click' "$label-confirm" 'message-forward-confirm';Wait "$label-result" '' '^转发已提交'}
function List-Chat([string]$label,[int]$id){Step 'Click' "$label-list" 'chat-back';Reveal "$label-row" "chat-row-$id";Step 'Click' "$label-open" "chat-row-$id";Wait "$label-ready" 'chat-title'}
Start-App
Step 'Click' '03-source' 'chat-row-1';Input-Field '04-draft' '' 'Forward_options_source' 'TextArea';Step 'Dump' '04-keyboard' '' '' '';if((Nodes '04-keyboard')|Where-Object {$_.bundleName -eq 'com.huawei.hmos.inputmethod' -and $_.visible -eq 'true'}){Step 'Back' '04-dismiss-keyboard'}
Open-Forward '05-default' 104857600
Check 'A fresh single-forward sheet preserves author and caption by default' '05-default-ready' {param($n) @($n|Where-Object {$_.id -eq 'forward-options-summary' -and $_.text -match '^保留原作者和媒体说明'}).Count -eq 1}
Check 'Caption removal stays disabled until content-copy mode is selected' '05-default-ready' {param($n) @($n|Where-Object {$_.id -eq 'forward-remove-caption' -and $_.enabled -eq 'false'}).Count -eq 1}
Submit '06-default';Open-Forward '07-copy-text' 209715200;Step 'Click' '08-hide-author' 'forward-hide-author';Step 'Click' '09-remove-caption' 'forward-remove-caption';Wait '10-copy-summary' 'forward-options-summary' '^发送内容副本，隐藏作者并移除媒体说明；文字消息保留正文。$'
Check 'Copy confirmation explicitly describes hidden author and media-only caption removal' '10-copy-summary' {param($n) @($n|Where-Object {$_.id -eq 'forward-remove-caption' -and $_.enabled -eq 'true'}).Count -eq 1}
Capture 'forward-copy-confirmation';Submit '11-copy-text'
Check 'Single default and copy forwards leave the original caption draft untouched' '11-copy-text-result' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Forward_options_source'}).Count -eq 1}
List-Chat '12-destination' 4;Wait '13-two-forwarded' 'message-bubble-4-1050673152'
Check 'The default forwarded message keeps its source attribution' '13-two-forwarded' {param($n) $b=Bubble $n 4 1049624576;@($b|Where-Object {$_.text -like '转发自 *'}).Count -eq 1}
Check 'A text copy removes attribution while retaining its entire text body' '13-two-forwarded' {param($n) $b=Bubble $n 4 1050673152;@($b|Where-Object {$_.text -like '转发自 *'}).Count -eq 0 -and @($b|Where-Object {$_.id -eq 'message-text-4-1050673152' -and $_.text -eq '这里可以查看会话、切换聊天并发送演示文本。'}).Count -eq 1}
List-Chat '14-media-source' 2;Reveal '15-video' 'message-actions-524288000' $true;Open-Forward '16-media' 524288000
Check 'Opening a new source resets the previous copy and caption-removal choices' '16-media-ready' {param($n) @($n|Where-Object {$_.id -eq 'forward-options-summary' -and $_.text -match '^保留原作者和媒体说明'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'forward-remove-caption' -and $_.enabled -eq 'false'}).Count -eq 1}
Step 'Click' '17-media-copy' 'forward-hide-author';Step 'Click' '18-media-caption' 'forward-remove-caption';Wait '19-media-review' 'forward-options-summary' '^发送内容副本，隐藏作者并移除媒体说明'
Check 'Media copy uses an explicit reviewed remove-caption choice before submission' '19-media-review' {param($n) @($n|Where-Object {$_.id -eq 'message-forward-confirm' -and $_.enabled -eq 'false'}).Count -eq 1}
Submit '20-media';Reveal '20-original-visible' 'message-bubble-2-524288000' $true;Step 'Dump' '21-original-source'
Check 'Removing a copied video caption does not mutate the original source caption' '21-original-source' {param($n) $b=Bubble $n 2 524288000;@($b|Where-Object {$_.text -match '^视频样例：8 秒动态测试画面'}).Count -ge 1}
List-Chat '22-media-destination' 4;Wait '23-copied-video' 'message-bubble-4-1051721728'
Check 'The copied video retains its media without source attribution or the removed caption' '23-copied-video' {param($n) $b=Bubble $n 4 1051721728;@($b|Where-Object {$_.id -in @('media-download-102','media-open-102')}).Count -ge 1 -and @($b|Where-Object {$_.text -like '转发自 *' -or $_.text -match '^视频样例：8 秒动态测试画面'}).Count -eq 0}
Capture 'forward-caption-removed';List-Chat '24-bulk-source' 1;Wait '25-source-draft' '' '^Forward_options_source$'
Step 'Click' '26-select-menu' 'message-actions-104857600';Wait '27-select-menu' 'message-select-start';Step 'Click' '28-select-first' 'message-select-start';Step 'Click' '29-select-second' 'message-select-1-209715200';Step 'Click' '30-selection-plan' 'selection-actions';Wait '31-plan' 'selection-forward';Step 'Click' '32-copy-options' 'selection-forward';Wait '33-bulk-default' 'forward-options-summary' '^保留原作者和媒体说明'
Check 'Bulk forwarding starts from preserving attribution independently of prior single-copy options' '33-bulk-default' {param($n) @($n|Where-Object {$_.id -eq 'message-action-preview' -and $_.text -match '^所选 2 条'}).Count -eq 1}
Step 'Click' '34-bulk-copy' 'forward-hide-author';Wait '35-bulk-copy-summary' 'forward-options-summary' '^发送内容副本，不显示原作者；保留文字和媒体说明。$';Step 'Click' '36-bulk-target' 'forward-target-4';Step 'Click' '37-bulk-confirm' 'message-forward-confirm';Wait '38-bulk-result' '' '^转发：已提交 2 条，未成功 0 条，结果未确认 0 条'
Check 'Bulk copying reports the exact accepted count and preserves both originals and draft' '38-bulk-result' {param($n) @($n|Where-Object {$_.id -in @('message-text-1-104857600','message-text-1-209715200')}).Count -eq 2 -and @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Forward_options_source'}).Count -eq 1}
List-Chat '39-bulk-destination' 4;Wait '40-bulk-copies' 'message-bubble-4-1053818880'
Check 'Both bulk content copies reach the destination without original-author headers' '40-bulk-copies' {param($n) $a=Bubble $n 4 1052770304;$b=Bubble $n 4 1053818880;@($a|Where-Object {$_.text -like '转发自 *'}).Count -eq 0 -and @($b|Where-Object {$_.text -like '转发自 *'}).Count -eq 0 -and @($a|Where-Object {$_.id -eq 'message-text-4-1052770304'}).Count -eq 1 -and @($b|Where-Object {$_.id -eq 'message-text-4-1053818880'}).Count -eq 1}
Capture 'forward-bulk-copies';List-Chat '41-protected' 5;Reveal '42-protected-message' 'message-actions-840957952';Step 'Click' '43-protected-menu' 'message-actions-840957952';Wait '44-protected-menu' 'message-actions-close'
Check 'A protected source cannot expose forward or author-hiding actions' '44-protected-menu' {param($n) @($n|Where-Object {$_.text -eq '转发' -or $_.id -in @('forward-hide-author','forward-remove-caption')}).Count -eq 0}
Step 'Click' '45-close-protected' 'message-actions-close';List-Chat '46-source-return' 1;Wait '47-final-draft' '' '^Forward_options_source$'
Check 'The complete forward-options workflow preserves the source draft across other chats' '47-final-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Forward_options_source'}).Count -eq 1}
Finish-Report 'Synthetic default-attributed forward, single content-copy/plain-text preservation, cloned video-caption removal/original preservation, explicit option resets and reviewed choices, two-message bulk copy/headers/count, protected-source omission and draft. Copy-only permission and stale option/permission races core-tested. No clipboard access, microphone, real Telegram server delivery, secret-chat forwarding or physical-device/ARM64 run.'
