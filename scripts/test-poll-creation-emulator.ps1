#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/poll-creation-0.86.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.86.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Reveal([string]$label,[string]$id,[bool]$up=$false){
 for($attempt=0;$attempt -lt 18;$attempt++){
  Step 'Dump' "$label-$attempt";$n=Nodes "$label-$attempt";if($n|Where-Object {$_.id -eq $id -and $_.visible -eq 'true'}){return}
  if($n|Where-Object {$_.text -eq '加载更多会话' -and $_.visible -eq 'true' -and $_.enabled -eq 'true'}){Step 'Click' "$label-more-$attempt" '' '加载更多会话';continue}
  $list=$n|Where-Object {$_.type -in @('List','Scroll') -and $_.visible -eq 'true' -and $_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'}|Sort-Object -Property @{Expression={if($_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){[int]$Matches[4]-[int]$Matches[2]}else{0}}} -Descending|Select-Object -First 1
  if(!$list -or $list.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw 'Observed scroll list missing'}
  $x=[int](([int]$Matches[1]+[int]$Matches[3])/2);$top=[int]$Matches[2];$height=[int]$Matches[4]-$top;$high=[int]($top+$height*0.25);$low=[int]($top+$height*0.72)
  $goUp=$up
  if($id -match '^(?:poll-(?:question|status|total|results-hidden|open|readonly)-8-|message-actions-)(\d+)$'){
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
function Open-Create([string]$label){Step 'Click' "$label-plus" 'composer-attachment-open';Wait "$label-menu" 'open-poll-creation';Step 'Click' "$label-open" 'open-poll-creation';Wait $label 'poll-create-question'}
function Field([string]$label,[string]$id,[string]$text){Reveal "$label-field" $id $true;Input-Field $label $id $text 'TextInput';Dismiss-Keyboard $label}
function Fill-Create([string]$label){Field "$label-question" 'poll-create-question' 'Poll_create_native';Field "$label-first" 'poll-create-option-0' 'Phone';Field "$label-second" 'poll-create-option-1' 'Tablet';Reveal "$label-add" 'poll-create-add';Step 'Click' "$label-add-third" 'poll-create-add';Field "$label-third" 'poll-create-option-2' 'Computer';Reveal "$label-settings" 'poll-create-anonymous';Step 'Click' "$label-public" 'poll-create-anonymous';Reveal "$label-multiple" 'poll-create-multiple';Step 'Click' "$label-multi" 'poll-create-multiple'}
function Preview([string]$label){Reveal "$label-control" 'poll-create-preview';Step 'Click' "$label-click" 'poll-create-preview';Wait $label 'poll-create-review-question'}
Start-App
Step 'Click' '03-other-chat' 'chat-row-1';Input-Field '04-other-draft' '' 'Poll_creation_other' 'TextArea';Dismiss-Keyboard '04';Step 'Click' '05-list' 'chat-back';Reveal '06-group-row' 'chat-row-8';Step 'Click' '06-group' 'chat-row-8';Input-Field '07-group-draft' '' 'Poll_creation_group' 'TextArea';Dismiss-Keyboard '07';Open-Create '08-empty'
Check 'The group attachment menu opens an independent anonymous single-choice poll draft' '08-empty' {param($n) @($n|Where-Object {$_.id -eq 'poll-create-question' -and !$_.text}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-create-option-0' -and !$_.text}).Count -eq 1}
Reveal '09-preview-control' 'poll-create-preview';Step 'Click' '10-empty-preview' 'poll-create-preview';Wait '11-required' 'poll-create-error' '问题需要'
Check 'Empty questions are rejected before a review or message is generated' '11-required' {param($n) @($n|Where-Object {$_.id -eq 'poll-create-error' -and $_.text -match '问题需要'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-create-confirm'}).Count -eq 0}
Fill-Create '12-fill';Reveal '13-remove-third' 'poll-create-remove-2';Step 'Click' '14-remove' 'poll-create-remove-2';Step 'Dump' '15-removed'
Check 'Removing an extra option keeps the two required choices' '15-removed' {param($n) @($n|Where-Object {$_.id -eq 'poll-create-option-2'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'poll-create-add' -and $_.text -eq '添加选项（2/10）'}).Count -eq 1}
Reveal '16-readd' 'poll-create-add';Step 'Click' '17-add-third' 'poll-create-add';Field '18-third' 'poll-create-option-2' 'Computer';Preview '19-review';Reveal '19-warning' 'poll-create-public-warning';Step 'Dump' '20-review-public'
Check 'Review contains the exact question, three choices and explicit public multiple-choice settings' '20-review-public' {param($n) @($n|Where-Object {$_.id -eq 'poll-create-review-question' -and $_.text -eq 'Poll_create_native'}).Count -eq 1 -and @($n|Where-Object {$_.id -match '^poll-create-review-option-' -and $_.text -in @('Phone','Tablet','Computer')}).Count -eq 3 -and @($n|Where-Object {$_.id -eq 'poll-create-review-settings' -and $_.text -eq '公开 · 多选 · 允许改票与撤票'}).Count -eq 1}
Check 'Public visibility and synthetic scope are explicit before confirmation' '20-review-public' {param($n) @($n|Where-Object {$_.id -eq 'poll-create-public-warning' -and $_.text -match '投票者及其选择'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-create-demo' -and $_.text -match '不发送到Telegram'}).Count -eq 1}
Capture 'poll-create-review';Reveal '21-edit-control' 'poll-create-edit';Step 'Click' '22-edit' 'poll-create-edit';Reveal '23-edit-question' 'poll-create-question' $true;Step 'Dump' '24-edit-retained'
Check 'Returning to edit preserves the prepared question without sending' '24-edit-retained' {param($n) @($n|Where-Object {$_.id -eq 'poll-create-question' -and $_.text -eq 'Poll_create_native'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-create-confirm'}).Count -eq 0}
Preview '25-review-again';Step 'Click' '26-cancel' 'poll-create-back';Step 'Dump' '27-cancelled'
Check 'Cancelling a complete preview leaves the original group draft and generates no poll card' '27-cancelled' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Poll_creation_group'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-card-8-1049624576'}).Count -eq 0}
Open-Create '28-home-plan';Field '29-background-question' 'poll-create-question' 'Unsubmitted_background_poll';Step 'Home' '30-home' '' '' ''; & $hdcPath -t $Device shell aa start -b com.example.harmogram -a EntryAbility|Out-Null;Wait '31-foreground' 'chat-title';Step 'Dump' '32-home-cancelled'
Check 'Backgrounding discards the unsubmitted new poll while keeping the chat composer' '32-home-cancelled' {param($n) @($n|Where-Object {$_.id -eq 'poll-create-question'}).Count -eq 0 -and @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Poll_creation_group'}).Count -eq 1}
Open-Create '33-new-after-home'
Check 'Reopening after background starts a blank independent poll' '33-new-after-home' {param($n) @($n|Where-Object {$_.id -eq 'poll-create-question' -and !$_.text}).Count -eq 1}
Fill-Create '34-final-fill';Preview '35-final-review';Reveal '36-confirm-control' 'poll-create-confirm';Step 'Click' '37-confirm' 'poll-create-confirm';Wait '38-created' 'poll-create-created'
Check 'Explicit confirmation generates a poll message while leaving delivery status to the chat' '38-created' {param($n) @($n|Where-Object {$_.id -eq 'poll-create-created' -and $_.text -eq '投票消息已生成。请返回聊天查看发送状态。'}).Count -eq 1}
Check 'The generated message removes the confirmation action to prevent duplicate creation' '38-created' {param($n) @($n|Where-Object {$_.id -eq 'poll-create-confirm'}).Count -eq 0}
Capture 'poll-create-generated';Step 'Click' '39-created-return' 'poll-create-back';Reveal '40-created-question' 'poll-question-8-1049624576';Reveal '40-created-total' 'poll-total-8-1049624576';Step 'Dump' '41-main-poll'
Check 'The created public multiple-choice poll appears in the intended group with zero participants' '41-main-poll' {param($n) @($n|Where-Object {$_.id -eq 'poll-question-8-1049624576' -and $_.text -eq 'Poll_create_native'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-status-8-1049624576' -and $_.text -eq '公开多选投票 · 进行中'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-total-8-1049624576' -and $_.text -eq '0 人参与'}).Count -eq 1}
Capture 'poll-create-chat';Reveal '42-vote-entry' 'poll-open-8-1049624576';Step 'Click' '43-vote' 'poll-open-8-1049624576';Wait '44-vote-loaded' 'poll-vote-question';Step 'Click' '45-vote-phone' 'poll-vote-option-0';Step 'Click' '46-vote-computer' 'poll-vote-option-2';Reveal '47-vote-confirm' 'poll-vote-confirm';Step 'Click' '48-confirm-vote' 'poll-vote-confirm';Wait '49-voted' 'poll-vote-accepted'
Check 'The generated poll participates in the ordinary multi-choice readback flow' '49-voted' {param($n) @($n|Where-Object {$_.id -eq 'poll-vote-selection' -and $_.text -eq '已确认：Phone、Computer'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-vote-accepted'}).Count -eq 1}
Step 'Click' '50-vote-return' 'poll-vote-back';Reveal '51-owner-menu' 'message-actions-1049624576';Step 'Click' '52-actions' 'message-actions-1049624576';Wait '53-owner-menu' 'message-poll-close-open';Step 'Click' '54-close-open' 'message-poll-close-open';Wait '55-close-preview' 'poll-close-question';Step 'Click' '56-close-confirm' 'poll-close-confirm';Wait '57-ended' 'poll-close-accepted'
Check 'The generated owned poll can be ended through its fresh message-management permission' '57-ended' {param($n) @($n|Where-Object {$_.id -eq 'poll-close-accepted'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-close-status' -and $_.text -eq '公开多选投票 · 已结束'}).Count -eq 1}
Step 'Click' '58-close-return' 'poll-close-back';Step 'Dump' '59-group-draft'
Check 'Create, vote and close keep the original group draft intact' '59-group-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Poll_creation_group'}).Count -eq 1}
Step 'Click' '60-list' 'chat-back';Step 'Click' '61-other-chat' 'chat-row-1';Wait '62-other-draft' '' '^Poll_creation_other$'
Check 'The independent source draft survives the complete poll lifecycle' '62-other-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Poll_creation_other'}).Count -eq 1}
Finish-Report 'Synthetic ordinary basic-group poll creation: separate draft, empty question rejection, add/remove choice, public multi-choice review and back-to-edit, cancel/Home leave source intact, explicit message generation without delivery claim, new card then actual synthetic vote and owner-close lifecycle, two drafts. Supergroup creation, permission/fee/option-limit/expiry/request/error/uncertain-marker races core-tested only. No quiz creation/answer, private/channel/forum polls, real Telegram account, microphone/clipboard, physical device or ARM64 run.'
