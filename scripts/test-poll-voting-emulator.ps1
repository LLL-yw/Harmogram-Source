#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/poll-voting-0.84.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.84.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Reveal([string]$label,[string]$id,[bool]$up=$false){
 for($attempt=0;$attempt -lt 18;$attempt++){
  Step 'Dump' "$label-$attempt";$n=Nodes "$label-$attempt";if($n|Where-Object {$_.id -eq $id -and $_.visible -eq 'true'}){return}
  if($n|Where-Object {$_.text -eq '加载更多会话' -and $_.visible -eq 'true' -and $_.enabled -eq 'true'}){Step 'Click' "$label-more-$attempt" '' '加载更多会话';continue}
  $list=$n|Where-Object {$_.type -in @('List','Scroll') -and $_.visible -eq 'true' -and $_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'}|Sort-Object -Property @{Expression={if($_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){[int]$Matches[4]-[int]$Matches[2]}else{0}}} -Descending|Select-Object -First 1
  if(!$list -or $list.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw 'Observed scroll list missing'}
  $x=[int](([int]$Matches[1]+[int]$Matches[3])/2);$top=[int]$Matches[2];$height=[int]$Matches[4]-$top;$high=[int]($top+$height*0.25);$low=[int]($top+$height*0.72)
  $goUp=$up
  if($id -match '^poll-(?:question|total|results-hidden|open|readonly)-12-(\d+)$'){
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
function Open-Vote([string]$label,[long]$id){Reveal "$label-question" "poll-question-12-$id" $true;Reveal "$label-entry" "poll-open-12-$id";Step 'Click' "$label-open" "poll-open-12-$id";Wait $label 'poll-vote-question'}
function Choose([string]$label,[int]$index){Reveal "$label-top" 'poll-vote-question' $true;Reveal "$label-option" "poll-vote-option-$index";Step 'Click' $label "poll-vote-option-$index"}
function Confirm([string]$label){Reveal "$label-button" 'poll-vote-confirm';Step 'Click' "$label-click" 'poll-vote-confirm';Wait $label 'poll-vote-accepted' '^投票选择已回读确认$'}
function Dismiss-Keyboard([string]$label){Step 'Dump' "$label-keyboard" '' '' '';if((Nodes "$label-keyboard")|Where-Object {$_.bundleName -eq 'com.huawei.hmos.inputmethod' -and $_.visible -eq 'true'}){Step 'Back' "$label-dismiss"}}
Start-App
Step 'Click' '03-source' 'chat-row-1';Input-Field '04-unrelated' '' 'Poll_vote_unrelated' 'TextArea';Dismiss-Keyboard '04';Step 'Click' '05-list' 'chat-back';Reveal '06-poll-chat' 'chat-row-12';Step 'Click' '07-poll-chat' 'chat-row-12';Input-Field '08-group-draft' '' 'Poll_vote_group' 'TextArea';Dismiss-Keyboard '08';Open-Vote '09-single' 104857600
Check 'Opening a poll has no accepted result and cannot submit an unchanged empty selection' '09-single' {param($n) @($n|Where-Object {$_.id -eq 'poll-vote-confirm' -and $_.enabled -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-vote-accepted'}).Count -eq 0}
Choose '10-local-choice' 1;Step 'Dump' '11-local-only'
Check 'Radio selection is a local pending choice with explicit synthetic scope' '11-local-only' {param($n) @($n|Where-Object {$_.id -eq 'poll-vote-option-1' -and $_.text -eq '✓ 文件夹'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-vote-demo' -and $_.text -match '不发送到Telegram'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-vote-accepted'}).Count -eq 0}
Capture 'poll-vote-local-preview';Step 'Click' '12-cancel-local' 'poll-vote-back';Reveal '13-hidden' 'poll-results-hidden-12-104857600' $true;Step 'Dump' '14-cancelled'
Check 'Returning before confirmation leaves the original poll hidden and its draft intact' '14-cancelled' {param($n) @($n|Where-Object {$_.id -eq 'poll-results-hidden-12-104857600'}).Count -eq 1 -and @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Poll_vote_group'}).Count -eq 1}
Open-Vote '15-single-reopen' 104857600;Choose '16-first-vote' 0;Confirm '17-first-accepted'
Check 'The first single-choice vote is accepted only after the chosen option is read back' '17-first-accepted' {param($n) @($n|Where-Object {$_.id -eq 'poll-vote-selection' -and $_.text -eq '已确认：投票'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-vote-confirm' -and $_.enabled -eq 'false'}).Count -eq 1}
Capture 'poll-vote-single-accepted';Step 'Click' '18-first-return' 'poll-vote-back';Reveal '19-live-total' 'poll-total-12-104857600';Step 'Dump' '20-live-result'
Check 'The main card receives the actual synthetic update with 11 participants and a visible result' '20-live-result' {param($n) @($n|Where-Object {$_.id -eq 'poll-total-12-104857600' -and $_.text -eq '11 人参与'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-results-hidden-12-104857600'}).Count -eq 0}
Open-Vote '21-change-single' 104857600;Choose '22-change-choice' 1;Confirm '23-change-accepted';Step 'Click' '24-change-return' 'poll-vote-back';Open-Vote '25-withdraw-single' 104857600;Reveal '26-retract-control' 'poll-vote-retract';Step 'Click' '27-retract-draft' 'poll-vote-retract';Step 'Dump' '28-withdraw-pending'
Check 'Withdrawal is a separate local plan requiring its own confirmation' '28-withdraw-pending' {param($n) @($n|Where-Object {$_.id -eq 'poll-vote-confirm' -and $_.text -eq '确认撤回投票' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-vote-accepted'}).Count -eq 0}
Confirm '29-withdraw-accepted';Step 'Click' '30-withdraw-return' 'poll-vote-back';Reveal '31-hidden-again' 'poll-results-hidden-12-104857600' $true;Reveal '31-total-again' 'poll-total-12-104857600';Step 'Dump' '32-withdrawn'
Check 'Confirmed withdrawal removes the participant and hides the original results again' '32-withdrawn' {param($n) @($n|Where-Object {$_.id -eq 'poll-total-12-104857600' -and $_.text -eq '10 人参与'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-results-hidden-12-104857600'}).Count -eq 1}
Open-Vote '33-public-multi' 209715200
Check 'Public multiple choice explicitly warns that the selected answers may be visible to others' '33-public-multi' {param($n) @($n|Where-Object {$_.id -eq 'poll-vote-public-warning' -and $_.text -eq '这是公开投票，你的选择可能被其他参与者看到。'}).Count -eq 1}
Choose '34-multi-remove-phone' 0;Choose '35-multi-add-tablet' 1;Step 'Dump' '36-multi-local'
Check 'Multiple-choice editing retains computer and tablet as pending answers' '36-multi-local' {param($n) @($n|Where-Object {$_.id -eq 'poll-vote-option-1' -and $_.text -eq '✓ 平板'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-vote-option-2' -and $_.text -eq '✓ 电脑'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-vote-accepted'}).Count -eq 0}
Capture 'poll-vote-public-confirmation';Confirm '37-multi-accepted';Step 'Click' '38-multi-return' 'poll-vote-back';Reveal '39-multi-total' 'poll-total-12-209715200';Step 'Dump' '40-multi-result'
Check 'Changing an existing multi-choice answer keeps the participant count at six' '40-multi-result' {param($n) @($n|Where-Object {$_.id -eq 'poll-total-12-209715200' -and $_.text -eq '6 人参与'}).Count -eq 1}
Open-Vote '41-multi-withdraw' 209715200;Reveal '42-multi-retract-control' 'poll-vote-retract';Step 'Click' '43-multi-retract' 'poll-vote-retract';Confirm '44-multi-withdrawn';Step 'Click' '45-multi-close' 'poll-vote-back';Reveal '46-multi-hidden' 'poll-results-hidden-12-209715200';Step 'Dump' '47-multi-withdraw-result'
Check 'Multiple-choice withdrawal clears all selected options and hides its results' '47-multi-withdraw-result' {param($n) @($n|Where-Object {$_.id -eq 'poll-results-hidden-12-209715200'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-total-12-209715200' -and $_.text -eq '5 人参与'}).Count -eq 1}
Reveal '48-quiz-readonly' 'poll-readonly-12-314572800';Step 'Dump' '49-quiz-unchanged'
Check 'Closed quizzes retain read-only status without a vote entry' '49-quiz-unchanged' {param($n) @($n|Where-Object {$_.id -eq 'poll-readonly-12-314572800'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-open-12-314572800'}).Count -eq 0}
Open-Vote '50-background-plan' 104857600;Choose '51-background-choice' 2;Step 'Home' '52-home' '' '' '';Step 'Dump' '53-home' '' '' ''; & $hdcPath -t $Device shell aa start -b com.example.harmogram -a EntryAbility|Out-Null;Wait '54-foreground' 'chat-title';Reveal '55-foreground-original' 'poll-results-hidden-12-104857600' $true;Step 'Dump' '56-background-cancelled'
Check 'Backgrounding an unconfirmed selection returns to the original unchanged poll' '56-background-cancelled' {param($n) @($n|Where-Object {$_.id -eq 'poll-vote-question'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'poll-results-hidden-12-104857600'}).Count -eq 1}
Open-Vote '57-after-background' 104857600
Check 'A fresh visit after background does not restore the unsubmitted local choice' '57-after-background' {param($n) @($n|Where-Object {$_.id -eq 'poll-vote-confirm' -and $_.enabled -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-vote-option-2' -and $_.text -match '^✓'}).Count -eq 0}
Step 'Click' '58-final-vote-close' 'poll-vote-back';Step 'Dump' '59-group-draft'
Check 'All vote, change, withdrawal and background flows preserve the group draft' '59-group-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Poll_vote_group'}).Count -eq 1}
Step 'Click' '60-list' 'chat-back';Reveal '61-unrelated-row' 'chat-row-1' $true;Step 'Click' '62-unrelated-chat' 'chat-row-1';Wait '63-unrelated-draft' '' '^Poll_vote_unrelated$'
Check 'The unrelated source draft survives all poll submissions' '63-unrelated-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Poll_vote_unrelated'}).Count -eq 1}
Finish-Report 'Synthetic ordinary single/multi poll selection stays local until explicit confirmation; first vote/change/withdraw and public warning, exact readback success and live main-card updates, participant accounting, closed quiz read-only, native Home cancels a prepared draft, two chat drafts retained. Authority/expiry/duplicate/deletion/background-during-request/error/late-readback fences core-tested only. No quiz answer/create/close/membership/country/media poll support, real Telegram account, microphone/clipboard, physical device or ARM64 runtime.'
