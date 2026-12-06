#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/poll-quiz-0.87.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.87.0')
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
function Dismiss-Keyboard([string]$label){Step 'Dump' "$label-keyboard" '' '' '';if((Nodes "$label-keyboard")|Where-Object {$_.bundleName -eq 'com.huawei.hmos.inputmethod' -and $_.visible -eq 'true'}){Step 'Back' "$label-dismiss"}}
function Open-Quiz([string]$label){Reveal "$label-question" 'poll-question-12-419430400';Reveal "$label-entry" 'poll-open-12-419430400';Step 'Click' "$label-open" 'poll-open-12-419430400';Wait $label 'poll-vote-question'}
function Option-Row($nodes,[int]$index){$option=$nodes|Where-Object {$_.id -eq "poll-option-12-419430400-$index"}|Select-Object -First 1;if(!$option -or !$option.hierarchy){throw 'Quiz option missing'};$parent=$option.hierarchy.Substring(0,$option.hierarchy.LastIndexOf(','));@($nodes|Where-Object {$_.hierarchy -and ($_.hierarchy -eq $parent -or $_.hierarchy.StartsWith("$parent,"))})}
Start-App
Step 'Click' '03-other-chat' 'chat-row-1';Input-Field '04-other-draft' '' 'Quiz_native_other' 'TextArea';Dismiss-Keyboard '04';Step 'Click' '05-list' 'chat-back';Reveal '06-poll-chat' 'chat-row-12';Step 'Click' '07-group' 'chat-row-12';Input-Field '08-group-draft' '' 'Quiz_native_group' 'TextArea';Dismiss-Keyboard '08';Reveal '09-hidden-quiz' 'poll-results-hidden-12-419430400';Step 'Dump' '10-hidden'
Check 'An unanswered active quiz hides returned correct answers, percentages and explanation' '10-hidden' {param($n) @($n|Where-Object {$_.id -eq 'poll-results-hidden-12-419430400'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-explanation-12-419430400' -or $_.id -like 'poll-percent-12-419430400-*'}).Count -eq 0}
Capture 'poll-quiz-hidden';Open-Quiz '11-preview';Step 'Click' '12-local-wrong' 'poll-vote-option-0';Step 'Dump' '13-local-only'
Check 'A local quiz choice has an irreversible warning and remains unsubmitted' '13-local-only' {param($n) @($n|Where-Object {$_.id -eq 'poll-vote-quiz-warning' -and $_.text -eq '测验提交后不能改票或撤回，请核对选择。'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-vote-option-0' -and $_.text -eq '✓ Swing'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-vote-accepted'}).Count -eq 0}
Step 'Click' '14-cancel' 'poll-vote-back';Reveal '15-hidden-again' 'poll-results-hidden-12-419430400';Step 'Dump' '16-cancelled'
Check 'Cancelling a quiz answer leaves the original result unpublished' '16-cancelled' {param($n) @($n|Where-Object {$_.id -eq 'poll-results-hidden-12-419430400'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-vote-question'}).Count -eq 0}
Open-Quiz '17-background';Step 'Click' '18-local-other' 'poll-vote-option-2';Step 'Home' '19-home' '' '' ''; & $hdcPath -t $Device shell aa start -b com.example.harmogram -a EntryAbility|Out-Null;Wait '20-foreground' 'chat-title';Reveal '21-hidden' 'poll-results-hidden-12-419430400';Step 'Dump' '22-home-cancelled'
Check 'Backgrounding discards an unconfirmed irreversible quiz answer' '22-home-cancelled' {param($n) @($n|Where-Object {$_.id -eq 'poll-vote-question'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'poll-results-hidden-12-419430400'}).Count -eq 1}
Open-Quiz '23-reopened'
Check 'Reopening does not restore the previous unsubmitted quiz choice' '23-reopened' {param($n) @($n|Where-Object {$_.id -eq 'poll-vote-confirm' -and $_.enabled -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-vote-option-2' -and $_.text -eq '✓ UIKit'}).Count -eq 0}
Step 'Click' '24-final-wrong' 'poll-vote-option-0';Capture 'poll-quiz-confirmation';Reveal '25-confirm-control' 'poll-vote-confirm';Step 'Click' '26-confirm' 'poll-vote-confirm';Wait '27-accepted' 'poll-vote-accepted' '^测验答案已回读确认$'
Check 'Explicit wrong-answer submission confirms the actual chosen option instead of claiming correctness' '27-accepted' {param($n) @($n|Where-Object {$_.id -eq 'poll-vote-selection' -and $_.text -eq '已确认：Swing'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-vote-quiz-result-hint'}).Count -eq 1}
Check 'An accepted quiz disables both selection and repeat confirmation and provides no withdrawal' '27-accepted' {param($n) @($n|Where-Object {$_.id -eq 'poll-vote-option-0' -and $_.enabled -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-vote-confirm' -and $_.enabled -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-vote-retract'}).Count -eq 0}
Reveal '28-refresh-control' 'poll-vote-refresh';Step 'Click' '29-refresh' 'poll-vote-refresh';Wait '30-already-answered' 'poll-vote-error' '此测验已提交'
Check 'A fresh quiz read remains immutable and labels the actual current choice' '30-already-answered' {param($n) @($n|Where-Object {$_.id -eq 'poll-vote-selection' -and $_.text -eq '当前选择：Swing'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-vote-confirm' -and $_.enabled -eq 'false'}).Count -eq 1}
Step 'Click' '31-answer-return' 'poll-vote-back';Reveal '32-results-question' 'poll-question-12-419430400' $true;Reveal '32-results-bottom' 'poll-total-12-419430400';Step 'Dump' '33-results'
Check 'The main card shows the actual wrong choice and separately marks the returned correct ArkUI answer' '33-results' {param($n) $wrong=Option-Row $n 0;$correct=Option-Row $n 1;@($wrong|Where-Object {$_.text -eq '✓'}).Count -eq 1 -and @($wrong|Where-Object {$_.text -eq '正确'}).Count -eq 0 -and @($correct|Where-Object {$_.text -eq '正确'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-explanation-12-419430400' -and $_.text -match '合成'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-total-12-419430400' -and $_.text -eq '11 人参与'}).Count -eq 1}
Capture 'poll-quiz-results';Reveal '34-readonly' 'poll-readonly-12-419430400';Step 'Dump' '35-readonly'
Check 'The answered live quiz becomes read-only without another answer entry' '35-readonly' {param($n) @($n|Where-Object {$_.id -eq 'poll-readonly-12-419430400'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-open-12-419430400'}).Count -eq 0}
if([version]$Version -ge [version]'0.98.0'){
 if(!(Nodes '35-readonly'|Where-Object {$_.id -eq 'poll-readonly-12-419430400' -and $_.text -eq '已作答 · 不可改答案'})){throw 'Answered quiz reason label missing'}
 Reveal '35-ended-visible' 'poll-readonly-12-314572800' $true;Step 'Dump' '35-ended'
 Check 'A closed quiz identifies its ended state without an answer action' '35-ended' {param($n) @($n|Where-Object {$_.id -eq 'poll-readonly-12-314572800' -and $_.text -eq '测验已结束'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-open-12-314572800'}).Count -eq 0}
 Capture 'poll-quiz-ended'
}
Step 'Dump' '36-group-draft'
Check 'Preview, cancellation, background and final answer preserve the group draft' '36-group-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Quiz_native_group'}).Count -eq 1}
Step 'Click' '37-list' 'chat-back';Reveal '38-other-row' 'chat-row-1' $true;Step 'Click' '39-other-chat' 'chat-row-1';Wait '40-other-draft' '' '^Quiz_native_other$'
Check 'The independent source draft survives quiz submission' '40-other-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Quiz_native_other'}).Count -eq 1}
Finish-Report 'Synthetic immutable single quiz: hidden answers/results, explicit irreversible local choice, cancel/Home do not answer, exact wrong-answer readback, disabled repeat/withdraw and refreshed actual selection, separately returned correct answer/explanation/participant count, read-only main card, two drafts. Correct answer, unsupported quiz modes/media, permissions/expiry/deletion/other-device/pending/error/background-during-request races core-tested only. No quiz creation, multiple-answer or revotable quiz support, real Telegram account, microphone/clipboard, physical device or ARM64 run.'
