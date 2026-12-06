#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/poll-recovery-0.97.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.97.0')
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
function Form-Ready([string]$label){for($attempt=0;$attempt -lt 12;$attempt++){Step 'Dump' "$label-$attempt";if(Nodes "$label-$attempt"|Where-Object {$_.id -in @('poll-create-question','poll-create-acknowledge') -and $_.enabled -eq 'true'}){Copy-Item "$outputPath/$label-$attempt.json" "$outputPath/$label.json";return}};throw 'Creation or recovery gate unavailable'}
function Open-Recovery([string]$label){Step 'Click' "$label-plus" 'composer-attachment-open';Wait "$label-menu" 'open-poll-creation';Step 'Click' "$label-open" 'open-poll-creation';Form-Ready $label}
function Process-Id([string]$label){$raw=(& $hdcPath -t $Device shell pidof com.example.harmogram)-join '';Set-Content -Encoding utf8 "$outputPath/$label-pid.log" $raw;if($raw.Trim() -notmatch '^\d+$'){throw 'Exact application PID unavailable'};return [int]$raw.Trim()}
function Restart-Demo([string]$label){& $hdcPath -t $Device shell aa force-stop com.example.harmogram|Set-Content -Encoding utf8 "$outputPath/$label-stop.log";& $hdcPath -t $Device shell aa start -b com.example.harmogram -a EntryAbility|Set-Content -Encoding utf8 "$outputPath/$label-start.log";Wait "$label-welcome" '' '^体验离线演示$';Step 'Click' "$label-demo" '' '体验离线演示';Wait "$label-list" 'open-global-search'}
Start-App
Step 'Click' '03-other' 'chat-row-1';Input-Field '04-other' '' 'Recovery_before_other' 'TextArea';Dismiss-Keyboard '04';Step 'Click' '05-list' 'chat-back';Reveal '06-source-row' 'chat-row-14';Step 'Click' '07-source' 'chat-row-14';Step 'Dump' '08-explicit-fixture'
Check 'The new recovery group explicitly describes synthetic incomplete poll receipts and reset messages' '08-explicit-fixture' {param($n) @($n|Where-Object {$_.text -match '提交恢复合成样例' -and $_.text -match '故意返回不完整回执'}).Count -eq 1}
Input-Field '09-source' '' 'Recovery_before_source' 'TextArea';Dismiss-Keyboard '09';Open-Recovery '10-open'
if(Nodes '10-open'|Where-Object {$_.id -eq 'poll-create-acknowledge'}){Reveal '10-setup-ack-visible' 'poll-create-acknowledge';Step 'Click' '10-setup-ack' 'poll-create-acknowledge';Wait '10-setup-blank' 'poll-create-question'}
Step 'Dump' '11-blank'
Check 'The independent form begins blank after current account and durable storage checks' '11-blank' {param($n) @($n|Where-Object {$_.id -eq 'poll-create-question' -and !$_.text -and $_.enabled -eq 'true'}).Count -eq 1}
Field '12-question' 'poll-create-question' 'Recovery_native_private';Field '13-first' 'poll-create-option-0' 'Recovery_answer_A';Field '14-second' 'poll-create-option-1' 'Recovery_answer_B';Reveal '15-preview-visible' 'poll-create-preview';Step 'Click' '15-preview' 'poll-create-preview';Wait '16-review' 'poll-create-review-question' '^Recovery_native_private$'
Check 'An explicit review precedes the only synthetic dispatch' '16-review' {param($n) @($n|Where-Object {$_.id -eq 'poll-create-confirm' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-create-review-option-1' -and $_.text -eq 'Recovery_answer_B'}).Count -eq 1}
Reveal '17-confirm-visible' 'poll-create-confirm';Step 'Click' '17-confirm' 'poll-create-confirm';Reveal '18-unknown-error' 'poll-create-error';Wait '19-unconfirmed' 'poll-create-error' '投票可能已提交'
Check 'Incomplete receipt keeps the durable fence and forbids another confirmation or automatic retry' '19-unconfirmed' {param($n) @($n|Where-Object {$_.id -eq 'poll-create-acknowledge'}).Count -eq 1 -and @($n|Where-Object {$_.id -in @('poll-create-confirm','poll-create-preview','poll-create-created')}).Count -eq 0}
Capture 'poll-recovery-unconfirmed';Step 'Click' '20-back' 'poll-create-back';Step 'Dump' '21-source-preserved'
Check 'Unknown result leaves the original source chat draft intact' '21-source-preserved' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Recovery_before_source'}).Count -eq 1}
Open-Recovery '22-reopen'
Check 'Same-process revisit keeps the unknown gate and the transient private draft without sending again' '22-reopen' {param($n) @($n|Where-Object {$_.id -eq 'poll-create-review-question' -and $_.text -eq 'Recovery_native_private'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-create-acknowledge'}).Count -eq 1}
Step 'Click' '23-back' 'poll-create-back';Step 'Click' '24-list' 'chat-back';Reveal '25-other-row' 'chat-row-1' $true;Step 'Click' '25-other' 'chat-row-1';Wait '26-other-preserved' '' '^Recovery_before_other$'
Check 'Another chat draft remains unchanged before restarting the process' '26-other-preserved' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Recovery_before_other'}).Count -eq 1}
$pidBefore=Process-Id '27-before';Restart-Demo '28-restart';$pidRestored=Process-Id '29-restored';Step 'Click' '30-after-other' 'chat-row-1';Input-Field '31-after-other' '' 'Recovery_after_other' 'TextArea';Dismiss-Keyboard '31';Step 'Click' '32-after-list' 'chat-back';Reveal '33-source-row' 'chat-row-14';Step 'Click' '33-source' 'chat-row-14';Input-Field '34-after-source' '' 'Recovery_after_source' 'TextArea';Dismiss-Keyboard '34';Open-Recovery '35-restored-gate'
Check 'The recovery gate is read in a different process without reinstalling or seeding a diagnostic record' '35-restored-gate' {param($n) $pidBefore -gt 0 -and $pidRestored -gt 0 -and $pidBefore -ne $pidRestored}
Check 'Only the minimum fence returns after restart: no private question/options, editable fields or resend action' '35-restored-gate' {param($n) @($n|Where-Object {$_.id -eq 'poll-create-acknowledge' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -match '^poll-create-(question|option-\d|review-question|review-option-\d|preview|confirm)$'}).Count -eq 0 -and @($n|Where-Object {$_.text -match 'Recovery_native_private|Recovery_answer_[AB]'}).Count -eq 0}
Reveal '36-restored-hint' 'poll-create-unconfirmed-hint';Step 'Dump' '37-restored';Capture 'poll-recovery-restored'
Check 'The restored page clearly requires checking chat history and promises no automatic submission' '37-restored' {param($n) @($n|Where-Object {$_.id -eq 'poll-create-unconfirmed-hint' -and $_.text -match '不会自动再次提交'}).Count -eq 1}
if([version]$Version -ge [version]'0.98.0'){
 Check 'The pending submission page has a dedicated heading and explanatory warning before acknowledgement' '37-restored' {param($n) @($n|Where-Object {$_.id -eq 'poll-create-title' -and $_.text -eq '核对此前提交'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-create-unconfirmed-title' -and $_.text -eq '提交结果待核对'}).Count -eq 1}
}
Reveal '38-ack-visible' 'poll-create-acknowledge';Step 'Click' '38-ack' 'poll-create-acknowledge';Wait '39-blank-after-clear' 'poll-create-question';Step 'Dump' '40-acknowledged'
Check 'Explicit acknowledgement waits for native clear then opens a blank ordinary two-choice form' '40-acknowledged' {param($n) @($n|Where-Object {$_.id -eq 'poll-create-question' -and !$_.text -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -match '^poll-create-option-[01]$' -and !$_.text}).Count -eq 2 -and @($n|Where-Object {$_.id -in @('poll-create-error','poll-create-acknowledge','poll-create-review-question')}).Count -eq 0}
Capture 'poll-recovery-acknowledged';Step 'Click' '41-source-return' 'poll-create-back';Step 'Dump' '42-source-after-clear'
Check 'Clearing the recovered fence preserves the new process source draft' '42-source-after-clear' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Recovery_after_source'}).Count -eq 1}
Step 'Click' '43-list' 'chat-back';Reveal '44-other-row' 'chat-row-1' $true;Step 'Click' '44-other' 'chat-row-1';Wait '45-other-after-clear' '' '^Recovery_after_other$'
Check 'The other new-process chat draft is also preserved by explicit fence clear' '45-other-after-clear' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Recovery_after_other'}).Count -eq 1}
Restart-Demo '46-restart';$pidCleared=Process-Id '47-cleared';Reveal '48-source-row' 'chat-row-14';Step 'Click' '48-source' 'chat-row-14';Open-Recovery '49-clear-survives'
Check 'A third distinct process confirms that explicit production fence clear survives restart' '49-clear-survives' {param($n) $pidCleared -gt 0 -and $pidCleared -ne $pidRestored -and $pidCleared -ne $pidBefore -and @($n|Where-Object {$_.id -eq 'poll-create-question' -and !$_.text}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-create-acknowledge'}).Count -eq 0}
Step 'Click' '50-source-back' 'poll-create-back';Step 'Dump' '51-no-replay'
Check 'No synthetic poll or private question was automatically recreated after the final restart' '51-no-replay' {param($n) @($n|Where-Object {$_.id -match '^poll-card-14-' -or $_.text -eq 'Recovery_native_private'}).Count -eq 0}
Step 'Click' '52-list' 'chat-back';Reveal '53-normal-row' 'chat-row-8' $true;Step 'Click' '53-normal' 'chat-row-8';Open-Recovery '54-independent-normal'
Check 'A separate ordinary group remains independently available with no recovered gate' '54-independent-normal' {param($n) @($n|Where-Object {$_.id -eq 'poll-create-question' -and !$_.text -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-create-acknowledge'}).Count -eq 0}
@{pids=@($pidBefore,$pidRestored,$pidCleared);normalProcessRestartOnly=$true;reinstalledBetweenRestarts=$false;productionPollCreationIntegrated=$true;seededByDiagnostic=$false;syntheticFixtureChat=14}|ConvertTo-Json -Depth 5|Set-Content -Encoding utf8 "$outputPath/process-restarts.json"
Finish-Report 'Production PollCreation ASSET journal integration exercised only with synthetic Ready account1000: demo group14 intentionally incomplete receipt, one explicit dispatch, same-process unknown gate/private draft, real force-stop/start into a different PID, minimum fence restored without question/options, explicit asynchronous acknowledge/clear into blank form, two current-process drafts preserved, third PID proves clear persistence and no replay, independent ordinary group. No diagnostic seeding, no real account/server, microphone/clipboard or ARM/physical runtime; owner/rights/clock/write/clear/race failures model-tested only, not power-loss/multiprocess proof.'
