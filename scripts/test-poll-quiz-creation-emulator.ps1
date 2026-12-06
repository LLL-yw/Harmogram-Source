#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/poll-quiz-creation-0.93.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.93.0')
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
function Fill-Quiz([string]$label){Reveal "$label-mode-visible" 'poll-create-quiz' $true;Step 'Click' "$label-mode" 'poll-create-quiz';Field "$label-question" 'poll-create-question' 'Quiz_create_native';Field "$label-first" 'poll-create-option-0' 'Swing';Field "$label-second" 'poll-create-option-1' 'ArkUI';Reveal "$label-add-visible" 'poll-create-add';Step 'Click' "$label-add" 'poll-create-add';Field "$label-third" 'poll-create-option-2' 'UIKit'}
function Preview([string]$label){Reveal "$label-visible" 'poll-create-preview';Step 'Click' "$label-click" 'poll-create-preview';Wait $label 'poll-create-review-answer'}
Start-App
Step 'Click' '03-other' 'chat-row-1';Input-Field '04-other' '' 'Quiz_create_other' 'TextArea';Dismiss-Keyboard '04';Step 'Click' '05-list' 'chat-back';Reveal '06-group-row' 'chat-row-8';Step 'Click' '07-group' 'chat-row-8';Input-Field '08-group-draft' '' 'Quiz_create_group' 'TextArea';Dismiss-Keyboard '08';Open-Create '09-create';Fill-Quiz '10-fill';Reveal '11-settings' 'poll-create-revoting';Step 'Dump' '12-mode'
Check 'Quiz mode keeps the independent question and explicit versioned choice and revoting constraints' '12-mode' {param($n) $choices=if([version]$Version -ge [version]'0.99.0'){@($n|Where-Object {$_.id -in @('poll-create-multiple','poll-create-revoting') -and $_.enabled -eq 'true'}).Count -eq 2}elseif([version]$Version -ge [version]'0.95.0'){@($n|Where-Object {$_.id -eq 'poll-create-multiple' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-create-revoting' -and $_.enabled -eq 'false'}).Count -eq 1}else{@($n|Where-Object {$_.id -in @('poll-create-multiple','poll-create-revoting') -and $_.enabled -eq 'false'}).Count -eq 2};$choices -and @($n|Where-Object {$_.id -eq 'poll-create-option-1' -and $_.text -eq 'ArkUI'}).Count -eq 1}
Reveal '13-unmarked-preview' 'poll-create-preview';Step 'Click' '14-unmarked' 'poll-create-preview';Wait '15-answer-required' 'poll-create-error' '正确选项'
Check 'An unmarked correct answer is rejected before confirmation or message generation' '15-answer-required' {param($n) @($n|Where-Object {$_.id -eq 'poll-create-error' -and $_.text -match '正确选项'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-create-confirm'}).Count -eq 0}
Reveal '16-first-answer' 'poll-create-correct-0' $true;Step 'Click' '17-mark-first' 'poll-create-correct-0';Reveal '18-second-answer' 'poll-create-correct-1';Step 'Click' '19-mark-second' 'poll-create-correct-1';Step 'Dump' '20-one-answer'
Check 'Changing the correct answer keeps exactly one marked original option index' '20-one-answer' {param($n) @($n|Where-Object {$_.id -match '^poll-create-correct-' -and $_.text -eq '✓ 正确'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-create-correct-1' -and $_.text -eq '✓ 正确'}).Count -eq 1}
Field '21-explanation' 'poll-create-explanation' 'ArkUI explanation' 'TextArea';Step 'Dump' '22-explanation-retained'
Check 'An optional literal explanation is retained separately from the normal chat input' '22-explanation-retained' {param($n) @($n|Where-Object {$_.id -eq 'poll-create-explanation' -and $_.text -eq 'ArkUI explanation'}).Count -eq 1}
Preview '23-review';Reveal '24-review-explanation' 'poll-create-review-explanation';Step 'Dump' '25-review'
Check 'Review exposes the exact private authored answer, explanation and immutable anonymous quiz settings' '25-review' {param($n) @($n|Where-Object {$_.id -eq 'poll-create-review-answer' -and $_.text -eq '设置的正确答案：ArkUI'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-create-review-explanation' -and $_.text -eq '设置的解析：ArkUI explanation'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-create-review-settings' -and $_.text -eq '匿名 · 单选测验 · 提交后不可改票'}).Count -eq 1}
Capture 'quiz-create-review';Reveal '26-edit-visible' 'poll-create-edit';Step 'Click' '27-edit' 'poll-create-edit';Reveal '28-edit-answer' 'poll-create-correct-1' $true;Step 'Dump' '29-edit-retained'
Check 'Returning to edit preserves the selected answer and three authored option labels without sending' '29-edit-retained' {param($n) @($n|Where-Object {$_.id -eq 'poll-create-correct-1' -and $_.text -eq '✓ 正确'}).Count -eq 1 -and @($n|Where-Object {$_.id -match '^poll-create-option-' -and $_.text -in @('Swing','ArkUI','UIKit')}).Count -eq 3}
Step 'Click' '30-cancel' 'poll-create-back';Wait '31-cancelled' '' '^Quiz_create_group$'
Check 'Cancelling an authored quiz leaves the source draft and creates no new quiz card' '31-cancelled' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Quiz_create_group'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-question-8-1049624576'}).Count -eq 0}
Open-Create '32-reopen';Step 'Dump' '33-reset'
Check 'Reopening a cancelled form starts a blank ordinary poll with no retained private answer controls' '33-reset' {param($n) @($n|Where-Object {$_.id -eq 'poll-create-question' -and !$_.text}).Count -eq 1 -and @($n|Where-Object {$_.id -match '^poll-create-correct-'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'poll-create-quiz' -and $_.text -match '^○ 普通投票'}).Count -eq 1}
Fill-Quiz '34-final';Reveal '35-answer' 'poll-create-correct-1' $true;Step 'Click' '36-mark' 'poll-create-correct-1';Field '37-explanation' 'poll-create-explanation' 'ArkUI explanation' 'TextArea';Preview '38-final-review';Reveal '39-confirm-visible' 'poll-create-confirm';Step 'Click' '40-confirm' 'poll-create-confirm';Wait '41-created' 'poll-create-created' '^测验消息已生成'
Check 'Creation reports generated message status and explicitly defers server answer verification' '41-created' {param($n) @($n|Where-Object {$_.id -eq 'poll-create-created' -and $_.text -match '正确答案以发送完成后的更新为准'}).Count -eq 1}
Capture 'quiz-create-generated';Step 'Click' '42-chat' 'poll-create-back';Reveal '43-hidden-visible' 'poll-results-hidden-8-1049624576';Step 'Dump' '44-hidden'
Check 'The actual synthetic quiz message hides correct markers and explanation before answering' '44-hidden' {param($n) @($n|Where-Object {$_.id -eq 'poll-results-hidden-8-1049624576'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-explanation-8-1049624576'}).Count -eq 0 -and @($n|Where-Object {$_.text -eq '正确'}).Count -eq 0}
Capture 'quiz-create-hidden';Reveal '45-vote-entry' 'poll-open-8-1049624576';Step 'Click' '46-vote' 'poll-open-8-1049624576';Wait '47-vote-ready' 'poll-vote-option-0';Step 'Click' '48-wrong-choice' 'poll-vote-option-0';Reveal '49-confirm-vote' 'poll-vote-confirm';Step 'Click' '50-submit' 'poll-vote-confirm';Wait '51-vote-accepted' 'poll-vote-accepted' '^测验答案已回读确认$'
Check 'Voting on the new quiz uses the existing explicit immutable submission and actual readback' '51-vote-accepted' {param($n) @($n|Where-Object {$_.id -eq 'poll-vote-confirm' -and $_.enabled -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-vote-retract'}).Count -eq 0}
Step 'Click' '52-vote-back' 'poll-vote-back';Reveal '53-result-explanation' 'poll-explanation-8-1049624576';Step 'Dump' '54-result'
Check 'After the synthetic vote the main card reveals only the actual correct option and authored explanation' '54-result' {param($n) @($n|Where-Object {$_.text -eq '正确'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-explanation-8-1049624576' -and $_.text -eq '解析：ArkUI explanation'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-results-hidden-8-1049624576'}).Count -eq 0}
Capture 'quiz-create-results';Step 'Dump' '55-source-draft'
Check 'Quiz creation and answering preserve the independent normal source draft' '55-source-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Quiz_create_group'}).Count -eq 1}
Step 'Click' '56-list' 'chat-back';Reveal '57-other-row' 'chat-row-1' $true;Step 'Click' '58-other' 'chat-row-1';Wait '59-other-preserved' '' '^Quiz_create_other$'
Check 'A separate chat draft survives all quiz form, cancellation, creation and voting operations' '59-other-preserved' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Quiz_create_other'}).Count -eq 1}
Finish-Report 'Single-answer immutable quiz creation, correct option required and uniquely marked, optional literal explanation, review and return-to-edit, cancellation resets private answer, synthetic generated-message status explicitly differs from server answer proof, actual message hides answer before vote then normal explicit quiz voting reveals correct metadata and explanation, two drafts. Unicode/line limits, option deletion shifts, pending hidden answers, contradictory returned metadata, auth/background/uncertain races core-tested only. No real Telegram server/account, microphone/clipboard, physical device or ARM64 runtime.'
