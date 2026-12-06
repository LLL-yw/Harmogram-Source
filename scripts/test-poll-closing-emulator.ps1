#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/poll-closing-0.85.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.85.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Reveal([string]$label,[string]$id,[bool]$up=$false){
 for($attempt=0;$attempt -lt 18;$attempt++){
  Step 'Dump' "$label-$attempt";$n=Nodes "$label-$attempt";if($n|Where-Object {$_.id -eq $id -and $_.visible -eq 'true'}){return}
  if($n|Where-Object {$_.text -eq '加载更多会话' -and $_.visible -eq 'true' -and $_.enabled -eq 'true'}){Step 'Click' "$label-more-$attempt" '' '加载更多会话';continue}
  $list=$n|Where-Object {$_.type -in @('List','Scroll') -and $_.visible -eq 'true' -and $_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'}|Sort-Object -Property @{Expression={if($_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){[int]$Matches[4]-[int]$Matches[2]}else{0}}} -Descending|Select-Object -First 1
  if(!$list -or $list.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw 'Observed scroll list missing'}
  $x=[int](([int]$Matches[1]+[int]$Matches[3])/2);$top=[int]$Matches[2];$height=[int]$Matches[4]-$top;$high=[int]($top+$height*0.25);$low=[int]($top+$height*0.72)
  $goUp=$up
  if($id -match '^(?:poll-(?:question|status|total|results-hidden|open|readonly)-12-|message-actions-)(\d+)$'){
    $targetPoll=[long]$Matches[1]
    $visiblePolls=@($n|Where-Object {$_.visible -eq 'true' -and $_.id -match '^poll-card-12-(\d+)$'}|ForEach-Object {if($_.id -match '^poll-card-12-(\d+)$'){[long]$Matches[1]}})
    if($visiblePolls.Count){$minimum=($visiblePolls|Measure-Object -Minimum).Minimum;$maximum=($visiblePolls|Measure-Object -Maximum).Maximum;if($targetPoll -lt $minimum){$goUp=$true}elseif($targetPoll -gt $maximum){$goUp=$false}}
    $targetCard=$n|Where-Object {$_.id -eq "poll-card-12-$targetPoll" -and $_.visible -eq 'true'}|Select-Object -First 1
    if($targetCard -and $targetCard.origBounds -match '^\[(\d+),(-?\d+)\]\[(\d+),(-?\d+)\]$'){
      $cardTop=[int]$Matches[2];$cardBottom=[int]$Matches[4]
      if($cardTop -lt $top){$goUp=$true}elseif($cardBottom -gt ($top+$height)){$goUp=$false}
    }
  }
  if($goUp){& $hdcPath -t $Device shell uitest uiInput swipe $x $high $x $low 600|Out-Null}else{& $hdcPath -t $Device shell uitest uiInput swipe $x $low $x $high 600|Out-Null}
 };throw "Unavailable: $id"
}
function Open-Close([string]$label){Reveal "$label-question" 'poll-question-12-104857600' $true;Reveal "$label-menu" 'message-actions-104857600';Step 'Click' "$label-actions" 'message-actions-104857600';Wait "$label-entry" 'message-poll-close-open';Step 'Click' "$label-open" 'message-poll-close-open';Wait $label 'poll-close-question'}
function Dismiss-Keyboard([string]$label){Step 'Dump' "$label-keyboard" '' '' '';if((Nodes "$label-keyboard")|Where-Object {$_.bundleName -eq 'com.huawei.hmos.inputmethod' -and $_.visible -eq 'true'}){Step 'Back' "$label-dismiss"}}
Start-App
Step 'Click' '03-other-chat' 'chat-row-1';Input-Field '04-other-draft' '' 'Close_poll_other' 'TextArea';Dismiss-Keyboard '04';Step 'Click' '05-list' 'chat-back';Reveal '06-poll-chat' 'chat-row-12';Step 'Click' '07-group' 'chat-row-12';Input-Field '08-group-draft' '' 'Close_poll_group' 'TextArea';Dismiss-Keyboard '08';
Reveal '09-incoming-question' 'poll-question-12-209715200' $true;Reveal '09-incoming-menu' 'message-actions-209715200';Step 'Click' '10-incoming-actions' 'message-actions-209715200';Wait '11-incoming-menu' 'message-select-start'
Check 'A received poll without edit permission has no closing action' '11-incoming-menu' {param($n) @($n|Where-Object {$_.id -eq 'message-poll-close-open'}).Count -eq 0}
Step 'Click' '12-incoming-close' 'message-actions-close';Open-Close '13-owner-preview'
Check 'The owned poll opens an independent review with its original question and options' '13-owner-preview' {param($n) @($n|Where-Object {$_.id -eq 'poll-close-question' -and $_.text -eq '离线投票 · 下次先完善什么？'}).Count -eq 1 -and @($n|Where-Object {$_.id -match '^poll-close-option-'}).Count -eq 3}
Check 'The irreversible confirmation and synthetic-only scope are explicit' '13-owner-preview' {param($n) @($n|Where-Object {$_.id -eq 'poll-close-warning' -and $_.text -match '无法撤销'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-close-demo' -and $_.text -match '不发送到Telegram'}).Count -eq 1}
Capture 'poll-close-review';Step 'Click' '14-cancel' 'poll-close-back';Reveal '15-original-hidden' 'poll-results-hidden-12-104857600' $true;Step 'Dump' '16-cancelled'
Check 'Returning from closing review leaves the original poll open and its results hidden' '16-cancelled' {param($n) @($n|Where-Object {$_.id -eq 'poll-status-12-104857600' -and $_.text -match '进行中'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-results-hidden-12-104857600'}).Count -eq 1}
Open-Close '17-before-home';Step 'Home' '18-home' '' '' ''; & $hdcPath -t $Device shell aa start -b com.example.harmogram -a EntryAbility|Out-Null;Wait '19-foreground' 'chat-title';Reveal '20-original' 'poll-results-hidden-12-104857600' $true;Step 'Dump' '21-home-cancelled'
Check 'Native backgrounding dismisses closing review without ending the poll' '21-home-cancelled' {param($n) @($n|Where-Object {$_.id -eq 'poll-close-question'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'poll-results-hidden-12-104857600'}).Count -eq 1}
Open-Close '22-reopen';Step 'Click' '23-confirm' 'poll-close-confirm';Wait '24-accepted' 'poll-close-accepted'
Check 'Explicit ending is accepted only after the closed state is read back' '24-accepted' {param($n) @($n|Where-Object {$_.id -eq 'poll-close-accepted' -and $_.text -eq '投票已结束，关闭状态已回读确认'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-close-status' -and $_.text -match '已结束'}).Count -eq 1}
Check 'An accepted ending disables duplicate confirmation' '24-accepted' {param($n) @($n|Where-Object {$_.id -eq 'poll-close-confirm' -and $_.enabled -eq 'false'}).Count -eq 1}
Capture 'poll-close-accepted';Step 'Click' '25-refresh' 'poll-close-refresh';Wait '26-already-closed' 'poll-close-error' '投票已经结束'
Check 'Refreshing an ended poll reads its actual state without permitting another close' '26-already-closed' {param($n) @($n|Where-Object {$_.id -eq 'poll-close-confirm' -and $_.enabled -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-close-accepted'}).Count -eq 0}
Step 'Click' '27-return' 'poll-close-back';Reveal '28-closed-card' 'poll-readonly-12-104857600' $true;Reveal '28-total' 'poll-total-12-104857600';Step 'Dump' '29-main-closed'
Check 'The main poll becomes read-only with the same participant count after closing' '29-main-closed' {param($n) @($n|Where-Object {$_.id -eq 'poll-readonly-12-104857600'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-open-12-104857600'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'poll-total-12-104857600' -and $_.text -eq '10 人参与'}).Count -eq 1}
Reveal '30-closed-menu' 'message-actions-104857600';Step 'Click' '31-closed-actions' 'message-actions-104857600';Wait '32-closed-menu' 'message-select-start'
Check 'Message operations remove the ended poll action after fresh properties are checked' '32-closed-menu' {param($n) @($n|Where-Object {$_.id -eq 'message-poll-close-open'}).Count -eq 0}
Step 'Click' '33-close-menu' 'message-actions-close';Step 'Dump' '34-group-draft'
Check 'Cancel, background, confirm and refresh keep the group composer intact' '34-group-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Close_poll_group'}).Count -eq 1}
Step 'Click' '35-list' 'chat-back';Reveal '36-other-row' 'chat-row-1' $true;Step 'Click' '37-other-chat' 'chat-row-1';Wait '38-other-draft' '' '^Close_poll_other$'
Check 'Ending a poll preserves an unrelated source draft' '38-other-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Close_poll_other'}).Count -eq 1}
Finish-Report 'Synthetic owned ordinary poll ending: fresh message action permission, independent irreversible review, cancel and native Home leave open, exact closed readback and duplicate lock, refresh and main-card read-only state, no incoming/ended close entry, two drafts retained. Permission loss, quiz target, expiry/clock rewind, deletion, request-in-flight background/errors and late-readback races core-tested only. No creation, quiz answer, real account, microphone/clipboard, physical device or ARM64 run.'
