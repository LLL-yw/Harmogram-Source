#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/poll-revotable-quiz-0.99.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.99.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Reveal([string]$label,[string]$id,[bool]$up=$false){
 for($attempt=0;$attempt -lt 18;$attempt++){
  Step 'Dump' "$label-$attempt";$n=Nodes "$label-$attempt";if($n|Where-Object {$_.id -eq $id -and $_.visible -eq 'true'}){return}
  if($n|Where-Object {$_.text -eq '加载更多会话' -and $_.visible -eq 'true' -and $_.enabled -eq 'true'}){Step 'Click' "$label-more-$attempt" '' '加载更多会话';continue}
  $list=$n|Where-Object {$_.type -in @('List','Scroll') -and $_.visible -eq 'true' -and $_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'}|Sort-Object -Property @{Expression={if($_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){[int]$Matches[4]-[int]$Matches[2]}else{0}}} -Descending|Select-Object -First 1
  if(!$list -or $list.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw 'Observed scroll list missing'}
  $x=[int](([int]$Matches[1]+[int]$Matches[3])/2);$top=[int]$Matches[2];$height=[int]$Matches[4]-$top;$high=[int]($top+$height*0.25);$low=[int]($top+$height*0.72)
  $goUp=$up
  if($id -match '^(?:poll-(?:question|status|total|results-hidden|open|readonly|explanation)-8-|message-actions-)(\d+)$'){
    $targetPoll=[long]$Matches[1]
    $visiblePolls=@($n|Where-Object {$_.visible -eq 'true' -and $_.id -match '^poll-card-8-(\d+)$'}|ForEach-Object {if($_.id -match '^poll-card-8-(\d+)$'){[long]$Matches[1]}})
    if($visiblePolls.Count){$minimum=($visiblePolls|Measure-Object -Minimum).Minimum;$maximum=($visiblePolls|Measure-Object -Maximum).Maximum;if($targetPoll -lt $minimum){$goUp=$true}elseif($targetPoll -gt $maximum){$goUp=$false}}
    $targetCard=$n|Where-Object {$_.id -eq "poll-card-8-$targetPoll" -and $_.visible -eq 'true'}|Select-Object -First 1
    if($targetCard -and $targetCard.origBounds -match '^\[(\d+),(-?\d+)\]\[(\d+),(-?\d+)\]$'){
      $cardTop=[int]$Matches[2];$cardBottom=[int]$Matches[4]
      if($cardTop -lt $top){$goUp=$true}elseif($cardBottom -gt ($top+$height)){$goUp=$false}
    }
  }
  if($goUp){& $hdcPath -t $Device shell uitest uiInput swipe $x $high $x $low 600|Out-Null}else{& $hdcPath -t $Device shell uitest uiInput swipe $x $low $x $high 600|Out-Null}
};throw "Unavailable: $id"
}


function Dismiss-Keyboard([string]$label){Step 'Dump' "$label-keyboard" '' '' '';if((Nodes "$label-keyboard")|Where-Object {$_.bundleName -eq 'com.huawei.hmos.inputmethod' -and $_.visible -eq 'true'}){Step 'Back' "$label-dismiss"}}
function Field([string]$label,[string]$id,[string]$text,[string]$type='TextInput'){Reveal "$label-visible" $id ($id -ne 'poll-create-explanation');Input-Field $label $id $text $type;Dismiss-Keyboard $label}
function Open-Create([string]$label){Step 'Click' "$label-plus" 'composer-attachment-open';Wait "$label-menu" 'open-poll-creation';Step 'Click' "$label-open" 'open-poll-creation';Wait $label 'poll-create-quiz'}
function Fill-Multiple([string]$label){Reveal "$label-mode-visible" 'poll-create-quiz' $true;Step 'Click' "$label-mode" 'poll-create-quiz';Field "$label-question" 'poll-create-question' 'Multi_quiz_native';Field "$label-first" 'poll-create-option-0' 'ArkUI';Field "$label-second" 'poll-create-option-1' 'Swing';Reveal "$label-add-visible" 'poll-create-add';Step 'Click' "$label-add" 'poll-create-add';Field "$label-third" 'poll-create-option-2' 'ArkTS';Reveal "$label-multiple-visible" 'poll-create-multiple';Step 'Click' "$label-multiple" 'poll-create-multiple'}
function Mark-Both([string]$label){Reveal "$label-first-visible" 'poll-create-correct-0' $true;Step 'Click' "$label-first" 'poll-create-correct-0';Reveal "$label-third-visible" 'poll-create-correct-2';Step 'Click' "$label-third" 'poll-create-correct-2'}
function Preview([string]$label){Reveal "$label-visible" 'poll-create-preview';Step 'Click' "$label-click" 'poll-create-preview';Wait $label 'poll-create-review-answer'}
function Open-Vote([string]$label){Reveal "$label-entry" 'poll-open-8-1049624576';Step 'Click' "$label-open" 'poll-open-8-1049624576';Wait $label 'poll-vote-option-0'}
function Confirm-Vote([string]$label){Reveal "$label-visible" 'poll-vote-confirm';Step 'Click' "$label-click" 'poll-vote-confirm';Wait $label 'poll-vote-accepted' '^测验选择已回读确认$'}
function Main-Result([string]$label){Step 'Click' "$label-back" 'poll-vote-back';Reveal "$label-total" 'poll-total-8-1049624576';Step 'Dump' $label}
Start-App
Step 'Click' '03-other' 'chat-row-1';Input-Field '04-other' '' 'Revote_native_other' 'TextArea';Dismiss-Keyboard '04';Step 'Click' '05-list' 'chat-back';Reveal '06-source-row' 'chat-row-8';Step 'Click' '07-source' 'chat-row-8';Input-Field '08-source' '' 'Revote_native_source' 'TextArea';Dismiss-Keyboard '08';Open-Create '09-create';Step 'Click' '10-quiz-mode' 'poll-create-quiz';Reveal '11-settings' 'poll-create-revoting';Step 'Dump' '12-default'
Check 'Quiz creation defaults to immutable while offering an explicit enabled author opt-in' '12-default' {param($n) @($n|Where-Object {$_.id -eq 'poll-create-revoting' -and $_.text -eq '○ 提交后不可改票' -and $_.enabled -eq 'true'}).Count -eq 1}
Field '13-question' 'poll-create-question' 'Revote_quiz_native';Field '14-first' 'poll-create-option-0' 'ArkUI';Field '15-second' 'poll-create-option-1' 'Swing';Reveal '16-add-visible' 'poll-create-add';Step 'Click' '16-add' 'poll-create-add';Field '17-third' 'poll-create-option-2' 'ArkTS';Reveal '18-multiple-visible' 'poll-create-multiple';Step 'Click' '18-multiple' 'poll-create-multiple';Mark-Both '19-correct';Field '20-explanation' 'poll-create-explanation' 'Returned revotable explanation' 'TextArea';Reveal '21-opt-in-visible' 'poll-create-revoting';Step 'Click' '21-opt-in' 'poll-create-revoting';Reveal '22-correct-retained' 'poll-create-correct-0' $true;Step 'Dump' '23-opted-in'
Check 'Explicit revoting opt-in preserves the two authored original correct indices' '23-opted-in' {param($n) @($n|Where-Object {$_.id -in @('poll-create-correct-0','poll-create-correct-2') -and $_.text -eq '✓ 正确'}).Count -eq 2}
Preview '24-review';Reveal '25-settings-review' 'poll-create-review-settings';Step 'Dump' '26-review'
Check 'Private review explicitly identifies anonymous multiple quiz with revoting and both correct choices' '26-review' {param($n) @($n|Where-Object {$_.id -eq 'poll-create-review-settings' -and $_.text -eq '匿名 · 多选测验 · 允许改票与撤票'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-create-review-answer' -and $_.text -eq '设置的正确答案：ArkUI、ArkTS'}).Count -eq 1}
Capture 'revotable-quiz-review';Reveal '27-confirm-visible' 'poll-create-confirm';Step 'Click' '27-confirm' 'poll-create-confirm';Wait '28-created' 'poll-create-created' '正确答案以发送完成后的更新为准';Step 'Click' '29-source-back' 'poll-create-back';Reveal '30-hidden' 'poll-results-hidden-8-1049624576';Step 'Dump' '31-hidden'
Check 'The generated revotable quiz still hides private correct answers and explanation before answering' '31-hidden' {param($n) @($n|Where-Object {$_.id -eq 'poll-results-hidden-8-1049624576'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq '正确' -or $_.id -eq 'poll-explanation-8-1049624576'}).Count -eq 0}
Open-Vote '32-first-preview';Step 'Dump' '33-modifiable-warning'
Check 'The answer page states revoting and explicit confirmation instead of an irreversible-answer warning' '33-modifiable-warning' {param($n) @($n|Where-Object {$_.id -eq 'poll-vote-quiz-warning' -and $_.text -match '允许修改或撤回' -and $_.text -notmatch '提交后不能'}).Count -eq 1}
Capture 'revotable-quiz-warning';Step 'Click' '34-local-first' 'poll-vote-option-0';Step 'Click' '35-local-third' 'poll-vote-option-2';Step 'Click' '36-cancel-first' 'poll-vote-back';Reveal '37-still-hidden' 'poll-results-hidden-8-1049624576';Step 'Dump' '38-cancelled'
Check 'Cancelling two local choices leaves the original quiz unanswered with hidden results' '38-cancelled' {param($n) @($n|Where-Object {$_.id -eq 'poll-results-hidden-8-1049624576'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-total-8-1049624576' -and $_.text -eq '0 人参与'}).Count -eq 1}
Open-Vote '39-first-answer';Step 'Click' '40-first' 'poll-vote-option-0';Step 'Click' '41-third' 'poll-vote-option-2';Confirm-Vote '42-first-accepted';Step 'Dump' '43-first-pair'
Check 'The complete first vector is accepted only after actual returned choices are read' '43-first-pair' {param($n) @($n|Where-Object {$_.id -eq 'poll-vote-selection' -and $_.text -eq '已确认：ArkUI、ArkTS'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-vote-quiz-result-hint' -and $_.text -match '可刷新后再次修改或撤回'}).Count -eq 1}
Main-Result '44-first-result'
Check 'A revotable answered card offers modification and retains two 100 percent choices for one participant' '44-first-result' {param($n) @($n|Where-Object {$_.id -eq 'poll-open-8-1049624576' -and $_.text -eq '修改测验答案'}).Count -eq 1 -and @($n|Where-Object {$_.id -in @('poll-percent-8-1049624576-0','poll-percent-8-1049624576-2') -and $_.text -eq '100%'}).Count -eq 2 -and @($n|Where-Object {$_.id -eq 'poll-total-8-1049624576' -and $_.text -eq '1 人参与'}).Count -eq 1}
Capture 'revotable-quiz-first-result';Open-Vote '45-edit';Step 'Click' '46-remove-first' 'poll-vote-option-0';Confirm-Vote '47-change-accepted';Step 'Dump' '48-third-only'
Check 'Changing a multiple quiz sends and accepts the full new original-index vector' '48-third-only' {param($n) @($n|Where-Object {$_.id -eq 'poll-vote-selection' -and $_.text -eq '已确认：ArkTS'}).Count -eq 1}
Main-Result '49-changed-result'
Check 'A changed answer does not inflate participant count and removes the old option vote' '49-changed-result' {param($n) @($n|Where-Object {$_.id -eq 'poll-percent-8-1049624576-0' -and $_.text -eq '0%'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-percent-8-1049624576-2' -and $_.text -eq '100%'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-total-8-1049624576' -and $_.text -eq '1 人参与'}).Count -eq 1}
Open-Vote '50-local-withdraw';Reveal '51-retract-visible' 'poll-vote-retract';Step 'Click' '51-retract-local' 'poll-vote-retract';Step 'Click' '52-cancel-withdraw' 'poll-vote-back';Reveal '53-retained-percent' 'poll-percent-8-1049624576-2';Step 'Dump' '54-cancelled-withdraw'
Check 'Cancelling a locally prepared withdrawal leaves the actual answer and public results intact' '54-cancelled-withdraw' {param($n) @($n|Where-Object {$_.id -eq 'poll-percent-8-1049624576-2' -and $_.text -eq '100%'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-results-hidden-8-1049624576'}).Count -eq 0}
Open-Vote '55-withdraw';Reveal '56-retract-visible' 'poll-vote-retract';Step 'Click' '56-retract' 'poll-vote-retract';Confirm-Vote '57-withdraw-accepted';Step 'Dump' '58-empty-choice'
Check 'Confirmed withdrawal reads back an empty vector and explicitly identifies the cleared choice' '58-empty-choice' {param($n) @($n|Where-Object {$_.id -eq 'poll-vote-selection' -and $_.text -eq '已确认：未选择任何选项。'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-vote-quiz-result-hint' -and $_.text -match '已回读确认撤回'}).Count -eq 1}
Main-Result '59-withdrawn';Reveal '60-hidden-restored' 'poll-results-hidden-8-1049624576';Step 'Dump' '61-hidden-restored'
Check 'Hidden results after withdrawal remove all correct markers, explanation and percentages' '61-hidden-restored' {param($n) @($n|Where-Object {$_.id -eq 'poll-results-hidden-8-1049624576'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq '正确' -or $_.id -eq 'poll-explanation-8-1049624576' -or $_.id -match '^poll-percent-8-1049624576-'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'poll-total-8-1049624576' -and $_.text -eq '0 人参与'}).Count -eq 1}
Capture 'revotable-quiz-withdrawn';Open-Vote '62-answer-again';Step 'Click' '63-other-choice' 'poll-vote-option-1';Confirm-Vote '64-reanswered';Main-Result '65-final-result'
Check 'After explicit withdrawal the user may answer again, retaining one participant and a separate correct vector' '65-final-result' {param($n) @($n|Where-Object {$_.id -eq 'poll-percent-8-1049624576-1' -and $_.text -eq '100%'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq '正确'}).Count -eq 2 -and @($n|Where-Object {$_.id -eq 'poll-total-8-1049624576' -and $_.text -eq '1 人参与'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-open-8-1049624576' -and $_.text -eq '修改测验答案'}).Count -eq 1}
Capture 'revotable-quiz-reanswered';Step 'Dump' '66-source-draft'
Check 'Creation and the complete change/withdraw/reanswer cycle preserve the source draft' '66-source-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Revote_native_source'}).Count -eq 1}
Step 'Click' '67-list' 'chat-back';Reveal '68-other-row' 'chat-row-1' $true;Step 'Click' '69-other' 'chat-row-1';Wait '70-other-preserved' '' '^Revote_native_other$'
Check 'The independent other-chat draft remains intact through all quiz mutations' '70-other-preserved' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Revote_native_other'}).Count -eq 1}
Finish-Report 'Synthetic multiple revotable quiz creation with explicit author opt-in/default immutable, correct vector0/2 retained, review/generation distinguish server proof, hidden initial results, modifiable confirmation warning, cancelled local pair, actual pair readback/one participant with two100percent, changed full vector2, cancelled local withdrawal, confirmed empty vector, hidden answer/explanation/percentages after actual withdrawal, explicit reanswer1 with separate correct metadata, two drafts. Single revotable quiz, flag/permission/unknown/partial/pending/background races core-tested only. No client grading, real account/server, microphone/clipboard, physical/ARM runtime.'
