#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/poll-multiple-quiz-0.95.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.95.0')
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
Start-App
Step 'Click' '03-other' 'chat-row-1';Input-Field '04-other' '' 'Multi_quiz_other' 'TextArea';Dismiss-Keyboard '04';Step 'Click' '05-list' 'chat-back';Reveal '06-group-row' 'chat-row-8';Step 'Click' '07-group' 'chat-row-8';Input-Field '08-group-draft' '' 'Multi_quiz_group' 'TextArea';Dismiss-Keyboard '08';Open-Create '09-create';Fill-Multiple '10-fill';Reveal '11-revote' 'poll-create-revoting';Step 'Dump' '12-multi-mode'
Check 'Multiple quiz creation keeps explicit versioned revoting settings and a default immutable choice' '12-multi-mode' {param($n) $enabled=if([version]$Version -ge [version]'0.99.0'){'true'}else{'false'};@($n|Where-Object {$_.id -eq 'poll-create-multiple' -and $_.text -eq '✓ 允许多选' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-create-revoting' -and $_.enabled -eq $enabled -and $_.text -eq '○ 提交后不可改票'}).Count -eq 1}
Mark-Both '13-mark';Step 'Dump' '14-two-correct'
Check 'Two original answer indices can be independently marked correct without changing any option label' '14-two-correct' {param($n) @($n|Where-Object {$_.id -in @('poll-create-correct-0','poll-create-correct-2') -and $_.text -eq '✓ 正确'}).Count -eq 2 -and @($n|Where-Object {$_.id -match '^poll-create-option-' -and $_.text -in @('ArkUI','Swing','ArkTS')}).Count -eq 3}
Reveal '15-toggle-first' 'poll-create-correct-0' $true;Step 'Click' '16-unmark-first' 'poll-create-correct-0';Step 'Dump' '17-third-only'
Check 'Toggling one correct marker off leaves the other correct marker intact' '17-third-only' {param($n) @($n|Where-Object {$_.id -eq 'poll-create-correct-0' -and $_.text -eq '设为正确'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-create-correct-2' -and $_.text -eq '✓ 正确'}).Count -eq 1}
Step 'Click' '18-restore-first' 'poll-create-correct-0';Reveal '19-to-single-visible' 'poll-create-multiple';Step 'Click' '20-to-single' 'poll-create-multiple';Reveal '21-single-preview' 'poll-create-preview';Step 'Click' '22-preview-unmarked' 'poll-create-preview';Wait '23-reselect-required' 'poll-create-error' '正确选项'
Check 'Downgrading plural correct answers to single clears them and requires explicit reselection' '23-reselect-required' {param($n) @($n|Where-Object {$_.id -match '^poll-create-correct-' -and $_.text -eq '✓ 正确'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'poll-create-confirm'}).Count -eq 0}
Reveal '24-to-multi-visible' 'poll-create-multiple' $true;Step 'Click' '25-to-multi' 'poll-create-multiple';Mark-Both '26-remark';Field '27-explanation' 'poll-create-explanation' 'ArkUI and ArkTS' 'TextArea';Preview '28-review';Reveal '29-review-settings' 'poll-create-review-settings';Step 'Dump' '30-review'
Check 'Review lists both authored correct choices and explicitly identifies an immutable anonymous multiple quiz' '30-review' {param($n) @($n|Where-Object {$_.id -eq 'poll-create-review-answer' -and $_.text -eq '设置的正确答案：ArkUI、ArkTS'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-create-review-settings' -and $_.text -eq '匿名 · 多选测验 · 提交后不可改票'}).Count -eq 1}
Capture 'multiple-quiz-review';Reveal '31-edit-visible' 'poll-create-edit';Step 'Click' '32-edit' 'poll-create-edit';Reveal '33-edit-marks' 'poll-create-correct-0' $true;Step 'Dump' '34-edit-retained'
Check 'Returning to edit retains both correct markers rather than collapsing them to one scalar choice' '34-edit-retained' {param($n) @($n|Where-Object {$_.id -in @('poll-create-correct-0','poll-create-correct-2') -and $_.text -eq '✓ 正确'}).Count -eq 2}
Step 'Click' '35-cancel' 'poll-create-back';Wait '36-cancelled' '' '^Multi_quiz_group$'
Check 'Cancelling the multiple quiz keeps the normal source draft and creates no new quiz message' '36-cancelled' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Multi_quiz_group'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-question-8-1049624576'}).Count -eq 0}
Open-Create '37-reopen';Step 'Dump' '38-reset'
Check 'Reopening the cancelled form starts a blank ordinary poll with no retained private correct markers' '38-reset' {param($n) @($n|Where-Object {$_.id -eq 'poll-create-question' -and !$_.text}).Count -eq 1 -and @($n|Where-Object {$_.id -match '^poll-create-correct-'}).Count -eq 0}
Fill-Multiple '39-final';Mark-Both '40-final-marks';Field '41-final-explanation' 'poll-create-explanation' 'ArkUI and ArkTS' 'TextArea';Preview '42-final-review';Reveal '43-confirm-visible' 'poll-create-confirm';Step 'Click' '44-confirm' 'poll-create-confirm';Wait '45-created' 'poll-create-created' '^测验消息已生成'
Check 'The generated-message notice retains the distinction from server correct-answer verification' '45-created' {param($n) @($n|Where-Object {$_.id -eq 'poll-create-created' -and $_.text -match '正确答案以发送完成后的更新为准'}).Count -eq 1}
Capture 'multiple-quiz-generated';Step 'Click' '46-chat' 'poll-create-back';Reveal '47-hidden-visible' 'poll-results-hidden-8-1049624576';Step 'Dump' '48-hidden'
Check 'The new multiple quiz hides all correct markers and explanation until results become visible' '48-hidden' {param($n) @($n|Where-Object {$_.id -eq 'poll-results-hidden-8-1049624576'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-status-8-1049624576' -and $_.text -eq '匿名多选测验 · 进行中'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq '正确' -or $_.id -eq 'poll-explanation-8-1049624576'}).Count -eq 0}
Capture 'multiple-quiz-hidden';Reveal '49-vote-entry' 'poll-open-8-1049624576';Step 'Click' '50-vote' 'poll-open-8-1049624576';Wait '51-vote-ready' 'poll-vote-option-0';Step 'Click' '52-local-first' 'poll-vote-option-0';Step 'Click' '53-local-third' 'poll-vote-option-2';Step 'Dump' '54-local-pair'
Check 'Multiple quiz voting holds two local choices with an explicit multi-answer irreversible warning' '54-local-pair' {param($n) @($n|Where-Object {$_.id -eq 'poll-vote-option-0' -and $_.text -eq '✓ ArkUI'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-vote-option-2' -and $_.text -eq '✓ ArkTS'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-vote-quiz-warning' -and $_.text -match '多选测验'}).Count -eq 1}
Step 'Click' '55-cancel-local' 'poll-vote-back';Reveal '56-still-hidden' 'poll-results-hidden-8-1049624576';Step 'Dump' '57-cancelled-local'
Check 'Returning before confirmation leaves the original multiple quiz unanswered and hidden' '57-cancelled-local' {param($n) @($n|Where-Object {$_.id -eq 'poll-results-hidden-8-1049624576'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-explanation-8-1049624576'}).Count -eq 0}
Reveal '58-vote-again-entry' 'poll-open-8-1049624576';Step 'Click' '59-vote-again' 'poll-open-8-1049624576';Wait '60-vote-again-ready' 'poll-vote-option-0';Step 'Click' '61-third' 'poll-vote-option-2';Step 'Click' '62-first' 'poll-vote-option-0';Reveal '63-confirm-visible' 'poll-vote-confirm';Step 'Click' '64-submit' 'poll-vote-confirm';Wait '65-accepted' 'poll-vote-accepted' '^测验答案已回读确认$'
Check 'Both choices are accepted only after explicit confirmation and actual immutable readback' '65-accepted' {param($n) @($n|Where-Object {$_.id -eq 'poll-vote-confirm' -and $_.enabled -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-vote-selection' -and $_.text -eq '已确认：ArkUI、ArkTS'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-vote-retract'}).Count -eq 0}
Step 'Click' '66-vote-back' 'poll-vote-back';Reveal '67-result-explanation' 'poll-explanation-8-1049624576';Step 'Dump' '68-results'
Check 'Results retain two returned correct markers and two100-percent selections for one distinct participant' '68-results' {param($n) @($n|Where-Object {$_.text -eq '正确'}).Count -eq 2 -and @($n|Where-Object {$_.id -in @('poll-percent-8-1049624576-0','poll-percent-8-1049624576-2') -and $_.text -eq '100%'}).Count -eq 2 -and @($n|Where-Object {$_.id -eq 'poll-total-8-1049624576' -and $_.text -eq '1 人参与'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-explanation-8-1049624576' -and $_.text -eq '解析：ArkUI and ArkTS'}).Count -eq 1}
Capture 'multiple-quiz-results';Step 'Dump' '69-source-draft'
Check 'Multiple quiz authoring, cancellation and answering preserve the source chat draft' '69-source-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Multi_quiz_group'}).Count -eq 1}
Step 'Click' '70-list' 'chat-back';Reveal '71-other-row' 'chat-row-1' $true;Step 'Click' '72-other' 'chat-row-1';Wait '73-other-preserved' '' '^Multi_quiz_other$'
Check 'The independent other-chat draft survives the complete multiple quiz lifecycle' '73-other-preserved' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Multi_quiz_other'}).Count -eq 1}
Finish-Report 'Multiple-correct immutable quiz authoring: original indices0/2, independent correct toggles, downgrade-to-single clears plural answers, explicit private review/edit/cancel/reopen, generated-message notice differs from server-answer proof, hidden actual message, local two-choice cancel, confirmed actual readback, two correct markers/100percent each for one participant, two drafts. No client grading claim; permission/live/readback/unknown/duplicate/option deletion/display-order races core-tested only. No real Telegram account/server, microphone/clipboard, physical device or ARM64 runtime.'
