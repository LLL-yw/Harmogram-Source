#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/scheduled-create-custom-0.125.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.125.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Reveal([string]$label,[string]$id,[bool]$up=$false){
 for($attempt=0;$attempt -lt 16;$attempt++){
  Step 'Dump' "$label-$attempt";$n=Nodes "$label-$attempt";if($n|Where-Object {$_.id -eq $id -and $_.visible -eq 'true'}){return}
  $list=$n|Where-Object {$_.type -in @('List','Scroll') -and $_.visible -eq 'true' -and $_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'}|Sort-Object -Property @{Expression={if($_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){[int]$Matches[4]-[int]$Matches[2]}else{0}}} -Descending|Select-Object -First 1
  if(!$list -or $list.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw 'Observed scroll missing'}
  $x=[int](([int]$Matches[1]+[int]$Matches[3])/2);$top=[int]$Matches[2];$height=[int]$Matches[4]-$top;$high=[int]($top+$height*0.23);$low=[int]($top+$height*0.74)
  if($up){& $hdcPath -t $Device shell uitest uiInput swipe $x $high $x $low 600|Out-Null}else{& $hdcPath -t $Device shell uitest uiInput swipe $x $low $x $high 600|Out-Null}
 };throw "Unavailable: $id"
}
function Click-Visible([string]$label,[string]$id,[bool]$up=$false){Reveal "$label-visible" $id $up;Step 'Click' $label $id}
function Wait-Enabled([string]$label,[string]$id){
 for($i=0;$i -lt 15;$i++){Step 'Dump' "$label-$i";if((Nodes "$label-$i")|Where-Object {$_.id -eq $id -and $_.enabled -eq 'true' -and $_.visible -eq 'true'}){Copy-Item "$outputPath/$label-$i.json" "$outputPath/$label.json";return}}
 throw "Not enabled: $id"
}
function Civil-Time([string]$label,[string]$id){$text=((Nodes $label)|Where-Object {$_.id -eq $id}).text;if($text -notmatch '(\d{4}-\d{2}-\d{2} \d{2}:\d{2})'){throw 'Exact observed local time missing'};return $Matches[1]}
function Open-Custom([string]$label){Click-Visible "$label-click" 'scheduled-create-custom-open';Wait $label 'scheduled-create-custom-title'}
function Move-Wheel([string]$label,[string]$id,[double]$column){
 Reveal "$label-visible" $id;Step 'Dump' "$label-before";$picker=(Nodes "$label-before")|Where-Object {$_.id -eq $id -and $_.visible -eq 'true'}|Select-Object -First 1
 if(!$picker -or $picker.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw 'Observed native wheel missing'}
 $left=[int]$Matches[1];$top=[int]$Matches[2];$width=[int]$Matches[3]-$left;$height=[int]$Matches[4]-$top
 $x=[int]($left+$width*$column);$next=[int]($top+$height*0.83)
 if($top -lt 400 -or $next -gt 2650){throw 'Native wheel outside usable viewport'}
 # Tap the observed next visible wheel row; fling scrolling may continue after several stable snapshots.
 & $hdcPath -t $Device shell uitest uiInput click $x $next|Out-Null
 $original=((Nodes "$label-before")|Where-Object {$_.id -eq 'scheduled-create-custom-preview'}).text;$previous='';$stable=0
 for($attempt=0;$attempt -lt 12;$attempt++){Step 'Dump' "$label-$attempt";$current=((Nodes "$label-$attempt")|Where-Object {$_.id -eq 'scheduled-create-custom-preview'}).text
  if($current -and $current -ne $original -and $current -eq $previous){$stable++}else{$stable=0};$previous=$current
  if($stable -ge 4){Copy-Item "$outputPath/$label-$attempt.json" "$outputPath/$label.json";return}
 }
 throw 'Native wheel did not change actual civil preview'
}
function Open-Create([string]$label){Click-Visible "$label-open" 'scheduled-create-open';Wait $label 'scheduled-create-text'}
function Return-Queue([string]$label,[int]$count=2){Step 'Click' "$label-back" 'scheduled-create-back';Wait $label 'scheduled-count' "^本次读取 $count 条$"}
$oldPublicId=([int64](1800000000-1073741824)*2097152+900*8+4);$privateId=([int64](1800003600-1073741824)*2097152+899*8+4)
Start-App
Step 'Click' '03-other' 'chat-row-1';Input-Field '04-other-draft' '' 'Custom_create_native_other' 'TextArea';Step 'Click' '05-main' 'chat-back';Click-Visible '06-source' 'chat-row-3';Input-Field '07-source-draft' '' 'Custom_create_native_source' 'TextArea';Step 'Click' '08-queue' 'open-scheduled-messages';Wait '09-mixed' 'scheduled-count' '^本次读取 2 条$'
Check 'Custom creation starts from the existing protected mixed queue without mutating either message' '09-mixed' {param($n) @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-count' -and $_.text -eq '本次读取 2 条'}).Count -eq 1}
Capture 'create-custom-mixed';Open-Create '10-editor';Input-Field '11-private-body' 'scheduled-create-text' 'Custom_create_native_body';Open-Custom '12-picker'
Check 'Fresh creation picker uses actual native date and 24-hour time wheels without staging or submitting' '12-picker' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-create-custom-date' -and $_.type -eq 'DatePicker'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-create-custom-time' -and $_.type -eq 'TimePicker' -and $_.text -match '^\d{1,2}:\d{2}$'}).Count -eq 1 -and @($n|Where-Object {$_.id -in @('scheduled-create-date','scheduled-create-confirm','scheduled-create-review')}).Count -eq 0}
Check 'Sticky native picker apply and cancel are simultaneously visible and public child releases hidden mixed parent' '12-picker' {param($n) @($n|Where-Object {$_.id -in @('scheduled-create-custom-cancel','scheduled-create-custom-apply') -and $_.visible -eq 'true' -and $_.enabled -eq 'true'}).Count -eq 2 -and @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 0}
Capture 'create-custom-picker';Step 'Click' '13-cancel' 'scheduled-create-custom-cancel';Wait '14-cancelled' 'scheduled-create-text'
Check 'Cancelling an unselected window preserves the exact independent body and leaves review disabled' '14-cancelled' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-create-text' -and $_.text -eq 'Custom_create_native_body'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-create-review' -and $_.enabled -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-create-date'}).Count -eq 0}
Capture 'create-custom-cancelled';Click-Visible '15-preset' 'scheduled-create-preset-120';Wait '16-preset-date' 'scheduled-create-date';$previous=Civil-Time '16-preset-date' 'scheduled-create-date';Open-Custom '17-staged-picker'
Check 'Opening after a valid shortcut seeds the observed selected minute without replacing it' '17-staged-picker' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-create-custom-preview' -and $_.text -eq "候选：$previous"}).Count -eq 1}
Step 'Click' '18-back-cancel' 'scheduled-create-back';Wait '19-back-editor' 'scheduled-create-date'
Check 'Back from the picker cancels only that window and preserves the prior selected date and body' '19-back-editor' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-create-date' -and $_.text -eq "计划于 $previous"}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-create-text' -and $_.text -eq 'Custom_create_native_body'}).Count -eq 1}
Open-Custom '20-picker';$before=Civil-Time '20-picker' 'scheduled-create-custom-preview';Move-Wheel '21-day' 'scheduled-create-custom-date' 0.83;$day=Civil-Time '21-day' 'scheduled-create-custom-preview'
Check 'Actual native day next-row tap changes only the civil date after five stable snapshots' '21-day' {param($n) $day.Substring(0,10) -ne $before.Substring(0,10) -and $day.Substring(11) -eq $before.Substring(11)}
Move-Wheel '22-minute' 'scheduled-create-custom-time' 0.75;$chosen=Civil-Time '22-minute' 'scheduled-create-custom-preview'
Check 'Actual native minute next-row tap changes time while the chosen civil date remains stable' '22-minute' {param($n) $chosen.Substring(0,10) -eq $day.Substring(0,10) -and $chosen.Substring(11) -ne $day.Substring(11)}
Capture 'create-custom-wheels-changed';Step 'Click' '23-apply' 'scheduled-create-custom-apply';Wait '24-staged' 'scheduled-create-date'
Check 'Applying a valid civil minute stages the exact plan and does not bypass separate review' '24-staged' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-create-date' -and $_.text -eq "计划于 $chosen"}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-create-confirm'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'scheduled-create-review' -and $_.enabled -eq 'true'}).Count -eq 1}
Capture 'create-custom-staged';Step 'Click' '25-review' 'scheduled-create-review';Wait '26-review' 'scheduled-create-confirm'
Check 'Review keeps the exact body and chosen date with no native picker or immediate-send control' '26-review' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-create-preview' -and $_.text -eq 'Custom_create_native_body'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-create-date' -and $_.text -eq "计划于 $chosen"}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-create-custom-date'}).Count -eq 0}
Capture 'create-custom-review';Step 'Click' '27-edit' 'scheduled-create-edit';Open-Custom '28-reopened-picker'
Check 'Reopening after review restores the staged minute without rewriting the other wheel seed' '28-reopened-picker' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-create-custom-preview' -and $_.text -eq "候选：$chosen"}).Count -eq 1}
Step 'Click' '29-picker-cancel' 'scheduled-create-custom-cancel';Step 'Click' '30-final-review' 'scheduled-create-review';Wait '31-final-review' 'scheduled-create-confirm';Step 'Click' '32-confirm' 'scheduled-create-confirm';Wait '33-created' '' '^定时消息已排队，完整队列已核对一致$'
$result=@(Nodes '33-created'|Where-Object {$_.id -match '^scheduled-create-result-\d+$'});if($result.Count -ne 1){throw 'Exact observed server result missing'};$newId=[int64]($result[0].id -replace '^scheduled-create-result-','');$server=[int64]([Math]::Floor($newId/8)%262144);$date=[int64][Math]::Floor($newId/2097152)+1073741824
Check 'Confirmed custom create has a new exact server identity at an exact minute and no repeated confirmation' '33-created' {param($n) $server -eq 951 -and $newId%8 -eq 4 -and $date%60 -eq 0 -and @($n|Where-Object {$_.id -eq 'scheduled-create-confirm' -or $_.id -eq 'scheduled-create-text'}).Count -eq 0}
Capture 'create-custom-accepted';Return-Queue '34-queue' 3;Reveal '35-new-visible' "scheduled-text-$newId";Step 'Dump' '36-new-row'
Check 'Full queue shows the exact created ID, text and chosen local minute once while retaining three total items' '36-new-row' {param($n) @($n|Where-Object {$_.id -eq "scheduled-text-$newId" -and $_.text -eq 'Custom_create_native_body'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq "scheduled-state-$newId" -and $_.text -eq "计划于 $chosen"}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-count' -and $_.text -eq '本次读取 3 条'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 1}
Capture 'create-custom-queued-protected';Click-Visible '37-existing-reschedule' "scheduled-reschedule-open-$newId";Wait '38-created-editor' 'reschedule-original-date'
Check 'Existing independent rescheduling reads the new exact created ID and its original custom minute' '38-created-editor' {param($n) @($n|Where-Object {$_.id -eq 'reschedule-original-date' -and $_.text -eq "原时间：$chosen"}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'reschedule-text' -and $_.text -eq 'Custom_create_native_body'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 0}
Capture 'create-custom-existing-editor';Step 'Click' '39-reschedule-abandon' 'reschedule-back';Wait '40-unchanged' 'scheduled-count' '^本次读取 3 条$';Click-Visible '41-cancel-new' "scheduled-cancel-open-$newId";Wait '42-cancel-review' 'scheduled-cancel-text' '^Custom_create_native_body$';Step 'Click' '43-cancel' 'scheduled-cancel-confirm';Wait '44-removed' 'scheduled-cancel-removed';Step 'Click' '45-cancel-return' 'scheduled-cancel-back';Wait '46-two' 'scheduled-count' '^本次读取 2 条$';Reveal '47-public-visible' "scheduled-text-$oldPublicId" $true;Step 'Dump' '48-public';Reveal '49-private-visible' "scheduled-text-$privateId" $true;Step 'Dump' '50-private'
Check 'Cancelling only the new exact custom ID retains both original messages and their identities' '50-private' {param($n) @((Nodes '48-public')|Where-Object {$_.id -eq "scheduled-text-$oldPublicId" -and $_.text -eq '合成公开摘要 · 筛选来源保护样例'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq "scheduled-text-$privateId" -and $_.text -eq '合成受保护摘要 · 仅演示'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-count' -and $_.text -eq '本次读取 2 条'}).Count -eq 1}
Open-Create '51-new-intent'
Check 'A new intent after close has no custom date, private body or picker and still requires a new plan' '51-new-intent' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-create-text' -and !$_.text}).Count -eq 1 -and @($n|Where-Object {$_.id -in @('scheduled-create-date','scheduled-create-custom-title')}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'scheduled-create-review' -and $_.enabled -eq 'false'}).Count -eq 1}
Return-Queue '52-back' 2;Step 'Click' '53-source-return' 'scheduled-back';Wait '54-source' 'open-scheduled-messages'
Check 'Custom creation and cancellation retain the ordinary source draft and release its automatic window protection' '54-source' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Custom_create_native_source'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 0}
Step 'Click' '55-main' 'chat-back';Click-Visible '56-other' 'chat-row-1' $true;Wait '57-other' 'open-scheduled-messages'
Check 'Custom flow preserves the other ordinary chat draft independently' '57-other' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Custom_create_native_other'}).Count -eq 1}
Step 'Click' '58-main' 'chat-back';Wait '59-main' 'open-global-search';Capture 'create-custom-main'
@{version=$Version;oldPublicId=$oldPublicId;oldPrivateId=$privateId;newId=$newId;serverId=$server;newDateFromId=$date;chosenLocalTime=$chosen;body='Custom_create_native_body';beforeDay=$before;afterDay=$day;afterMinute=$chosen;method='Actual native DatePicker day and TimePicker minute next-row taps with five stable civil snapshots, original request association and exact scheduled server identity/full queue readback';created='33-created.json';queue='36-new-row.json';existingEditor='38-created-editor.json';oldPublic='48-public.json';oldPrivate='50-private.json';ordinaryDraftsRetained=$true;flingGesturesValidated=$false}|ConvertTo-Json -Depth 5|Set-Content -Encoding utf8 "$outputPath/custom-creation-proof.json"
Finish-Report 'Actual native custom date/time creation: independent plain-text draft, fresh non-staging window, cancel/back preserves earlier preset and body, stable private native selected seeds, actual day and minute next-row taps with five stable observed civil snapshots; staged minute still requires independent review/confirm. Original pending request association and exact server scheduled ID/full queue adding one, existing rescheduling reads exact created ID/minute, exact new-ID cancellation retains both original messages, two ordinary drafts and mixed-parent/public-child privacy scopes preserved. Fling gestures not validated. Same-package server/business are offline synthetic; no actual account/server/delivery/ARM/physical/6.1, native timezone-change or power-loss proof; no microphone or clipboard.'
