#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/scheduled-custom-0.121.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.121.0')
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
function Choose([string]$label,[int]$minutes){Click-Visible "$label-click" "reschedule-preset-$minutes";Reveal "$label-review-visible" 'reschedule-review';Wait-Enabled $label 'reschedule-review'}
function Open-Reschedule([string]$label,[int64]$id){Click-Visible "$label-click" "scheduled-reschedule-open-$id";Wait $label 'reschedule-text'}
function Back-Queue([string]$label,[int]$count=2){Step 'Click' "$label-click" 'reschedule-back';Wait $label 'scheduled-count' "^本次读取 $count 条$"}
function Civil-Time([string]$label,[string]$id){$text=((Nodes $label)|Where-Object {$_.id -eq $id}).text;if($text -notmatch '(\d{4}-\d{2}-\d{2} \d{2}:\d{2})'){throw 'Exact observed local time missing'};return $Matches[1]}
function Open-Custom([string]$label){Click-Visible "$label-click" 'reschedule-custom-open';Wait $label 'reschedule-custom-title'}
function Move-Wheel([string]$label,[string]$id,[double]$column){
 Reveal "$label-visible" $id;Step 'Dump' "$label-before";$picker=(Nodes "$label-before")|Where-Object {$_.id -eq $id -and $_.visible -eq 'true'}|Select-Object -First 1
 if(!$picker -or $picker.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw 'Observed native wheel missing'}
 $left=[int]$Matches[1];$top=[int]$Matches[2];$width=[int]$Matches[3]-$left;$height=[int]$Matches[4]-$top
 $x=[int]($left+$width*$column);$next=[int]($top+$height*0.83)
 if($top -lt 400 -or $next -gt 2650){throw 'Native wheel outside usable viewport'}
 # Tap the observed next visible wheel row; fling scrolling may continue after several stable snapshots.
 & $hdcPath -t $Device shell uitest uiInput click $x $next|Out-Null
 $original=((Nodes "$label-before")|Where-Object {$_.id -eq 'reschedule-custom-preview'}).text;$previous='';$stable=0
 for($attempt=0;$attempt -lt 12;$attempt++){Step 'Dump' "$label-$attempt";$current=((Nodes "$label-$attempt")|Where-Object {$_.id -eq 'reschedule-custom-preview'}).text
  if($current -and $current -ne $original -and $current -eq $previous){$stable++}else{$stable=0};$previous=$current
  if($stable -ge 4){Copy-Item "$outputPath/$label-$attempt.json" "$outputPath/$label.json";return}
 }
 throw 'Native wheel did not change actual civil preview'
}
$oldPublicId=([int64](1800000000-1073741824)*2097152+900*8+4)
$privateId=([int64](1800003600-1073741824)*2097152+899*8+4)
Start-App
Step 'Click' '03-other' 'chat-row-1';Input-Field '04-other-draft' '' 'Custom_native_other' 'TextArea';Step 'Click' '05-main' 'chat-back';Reveal '06-source-row' 'chat-row-3';Step 'Click' '07-source' 'chat-row-3';Input-Field '08-source-draft' '' 'Custom_native_source' 'TextArea';Step 'Click' '09-queue' 'open-scheduled-messages';Wait '10-mixed' 'scheduled-count' '^本次读取 2 条$'
Check 'Custom workflow begins with the same two exact protected/mixed synthetic queued messages' '10-mixed' {param($n) @($n|Where-Object {$_.id -in @("scheduled-text-$oldPublicId","scheduled-text-$privateId")}).Count -eq 2 -and @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 1}
Capture 'custom-mixed-queue';Open-Reschedule '11-editor' $oldPublicId;Open-Custom '12-picker'
Check 'Fresh custom window exposes native date and 24-hour time wheels without staging or confirmation' '12-picker' {param($n) @($n|Where-Object {$_.id -eq 'reschedule-custom-date' -and $_.type -eq 'DatePicker'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'reschedule-custom-time' -and $_.type -eq 'TimePicker' -and $_.text -match '^\d{1,2}:\d{2}$'}).Count -eq 1 -and @($n|Where-Object {$_.id -in @('reschedule-review','reschedule-confirm','reschedule-new-date')}).Count -eq 0}
Check 'Sticky apply and cancel are simultaneously visible without scrolling over a wheel' '12-picker' {param($n) @($n|Where-Object {$_.id -in @('reschedule-custom-cancel','reschedule-custom-apply') -and $_.visible -eq 'true' -and $_.enabled -eq 'true'}).Count -eq 2 -and @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 0}
Capture 'custom-picker';Step 'Click' '13-cancel' 'reschedule-custom-cancel';Wait '14-cancelled' 'reschedule-review'
Check 'Cancelling a newly opened picker leaves the original schedule unchanged and review disabled' '14-cancelled' {param($n) @($n|Where-Object {$_.id -eq 'reschedule-review' -and $_.enabled -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.id -in @('reschedule-custom-title','reschedule-new-date','reschedule-confirm')}).Count -eq 0}
Capture 'custom-cancelled';Choose '15-shortcut' 120;$previous=Civil-Time '15-shortcut' 'reschedule-new-date';Open-Custom '16-staged-picker'
Check 'Custom editing preserves the already staged shortcut time as its initial civil selection' '16-staged-picker' {param($n) @($n|Where-Object {$_.id -eq 'reschedule-custom-preview' -and $_.text -eq "候选：$previous"}).Count -eq 1}
Step 'Click' '17-top-back' 'reschedule-back';Wait '18-back-kept' 'reschedule-review'
Check 'The page back action cancels only the picker and retains the earlier staged time' '18-back-kept' {param($n) @($n|Where-Object {$_.id -eq 'reschedule-new-date' -and $_.text -eq "新时间：$previous"}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'reschedule-custom-title'}).Count -eq 0}
Open-Custom '19-picker';Move-Wheel '20-date-wheel' 'reschedule-custom-date' 0.83;$afterDay=Civil-Time '20-date-wheel' 'reschedule-custom-preview'
Check 'A gesture on the observed native day wheel changes the selected date while retaining the exact time' '20-date-wheel' {param($n) $afterDay.Substring(0,10) -ne $previous.Substring(0,10) -and $afterDay.Substring(11) -eq $previous.Substring(11) -and [DateTime]::ParseExact($afterDay,'yyyy-MM-dd HH:mm',$null) -gt [DateTime]::ParseExact($previous,'yyyy-MM-dd HH:mm',$null)}
$checks[$checks.Count-1].comparedWith='20-date-wheel-before.json'
Move-Wheel '21-time-wheel' 'reschedule-custom-time' 0.75;$chosenTime=Civil-Time '21-time-wheel' 'reschedule-custom-preview'
Check 'A gesture on the observed native minute wheel updates time without changing the chosen date' '21-time-wheel' {param($n) $chosenTime.Substring(0,10) -eq $afterDay.Substring(0,10) -and $chosenTime.Substring(11) -ne $afterDay.Substring(11) -and @($n|Where-Object {$_.id -eq 'reschedule-custom-time' -and $_.text -eq $chosenTime.Substring(11)}).Count -eq 1}
$checks[$checks.Count-1].comparedWith='21-time-wheel-before.json'
Capture 'custom-wheels-changed';Step 'Click' '22-apply' 'reschedule-custom-apply';Wait-Enabled '23-staged' 'reschedule-review'
Check 'Applying the picker stages only its exact observed minute, with no immediate mutation confirmation' '23-staged' {param($n) @($n|Where-Object {$_.id -eq 'reschedule-new-date' -and $_.text -eq "新时间：$chosenTime"}).Count -eq 1 -and @($n|Where-Object {$_.id -in @('reschedule-confirm','reschedule-custom-title','reschedule-accepted')}).Count -eq 0}
Capture 'custom-staged';Step 'Click' '24-review' 'reschedule-review';Wait '25-review' 'reschedule-confirm'
Check 'A separate review retains the chosen custom minute and requires one explicit confirmation' '25-review' {param($n) @($n|Where-Object {$_.id -eq 'reschedule-new-date' -and $_.text -eq "新时间：$chosenTime"}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'reschedule-confirm' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'reschedule-custom-apply'}).Count -eq 0}
Capture 'custom-review';Step 'Click' '26-confirm' 'reschedule-confirm';Wait '27-accepted' 'reschedule-accepted'
Check 'Custom confirmation verifies the complete queue and exposes no repeat submission' '27-accepted' {param($n) @($n|Where-Object {$_.id -eq 'reschedule-accepted' -and $_.text -eq '新发送时间已回读，完整队列已核对一致'}).Count -eq 1 -and @($n|Where-Object {$_.id -in @('reschedule-review','reschedule-confirm','reschedule-custom-apply')}).Count -eq 0}
Capture 'custom-accepted';Back-Queue '28-migrated'
$row=@((Nodes '28-migrated')|Where-Object {$_.id -match '^scheduled-text-\d+$' -and $_.text -eq '合成公开摘要 · 筛选来源保护样例'});if($row.Count -ne 1){throw 'Exact new observed message row missing'}
$newId=[int64]($row[0].id -replace '^scheduled-text-','');$serverId=[int64]([Math]::Floor($newId/8)%262144);$newDate=[int64][Math]::Floor($newId/2097152)+1073741824
Check 'Custom submission changes only the exact encoded public ID and preserves its server identity and other queued message' '28-migrated' {param($n) $newId -ne $oldPublicId -and $serverId -eq 900 -and $newDate%60 -eq 0 -and @($n|Where-Object {$_.id -eq "scheduled-text-$oldPublicId"}).Count -eq 0 -and @($n|Where-Object {$_.id -eq "scheduled-text-$privateId"}).Count -eq 1 -and @($n|Where-Object {$_.id -eq "scheduled-state-$newId" -and $_.text -match ([regex]::Escape($chosenTime))}).Count -eq 1}
$checks[$checks.Count-1].comparedWith='10-mixed.json'
@{version=$Version;oldId=$oldPublicId;newId=$newId;serverId=$serverId;newDateFromId=$newDate;unchangedOtherId=$privateId;chosenLocalTime=$chosenTime;before='10-mixed.json';after='28-migrated.json';method='Actual native DatePicker day and TimePicker minute next-row taps, exact stable observed civil preview, typed Ok and observed encoded ID migration'}|ConvertTo-Json|Set-Content -Encoding utf8 "$outputPath/id-migration.json"
Open-Reschedule '29-reopened' $newId
Check 'Reopening shows the exact saved custom minute with no pending new change' '29-reopened' {param($n) @($n|Where-Object {$_.id -eq 'reschedule-original-date' -and $_.text -eq "原时间：$chosenTime"}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'reschedule-review' -and $_.enabled -eq 'false'}).Count -eq 1}
Capture 'custom-reopened';Back-Queue '30-queue';Open-Reschedule '31-private' $privateId;Open-Custom '32-private-picker'
Check 'Protected custom wheels and sticky actions retain target-specific automatic privacy' '32-private-picker' {param($n) @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'reschedule-text' -and $_.text -eq '合成受保护摘要 · 仅演示'}).Count -eq 1 -and @($n|Where-Object {$_.id -in @('reschedule-custom-cancel','reschedule-custom-apply') -and $_.visible -eq 'true'}).Count -eq 2}
Capture 'custom-protected-picker';Step 'Click' '33-private-cancel' 'reschedule-custom-cancel';Wait '34-private-cancelled' 'reschedule-review';Back-Queue '35-private-abandoned'
Check 'Cancelling protected custom selection preserves both exact queue IDs' '35-private-abandoned' {param($n) @($n|Where-Object {$_.id -in @("scheduled-text-$newId","scheduled-text-$privateId")}).Count -eq 2}
Step 'Click' '36-source' 'scheduled-back';Wait '37-source' '' '^Custom_native_source$'
Check 'Custom date changes and private picker cancellation preserve the ordinary source draft and release queue protection' '37-source' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Custom_native_source'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 0}
Step 'Click' '38-main' 'chat-back';Reveal '39-other' 'chat-row-1' $true;Step 'Click' '40-other' 'chat-row-1';Wait '41-other' '' '^Custom_native_other$'
Check 'The unrelated Saved Messages draft remains intact' '41-other' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Custom_native_other'}).Count -eq 1}
Step 'Click' '42-main' 'chat-back';Wait '43-main' 'open-global-search'
Check 'Ordinary Main releases every custom-date preview and source scope' '43-main' {param($n) @($n|Where-Object {$_.id -eq 'screen-privacy-automatic' -or $_.id -eq 'reschedule-custom-preview'}).Count -eq 0}
Capture 'custom-main'
Finish-Report 'Synthetic custom scheduling minute using real native DatePicker day and TimePicker minute gestures from observed bounds; sticky actions both visible, separate local apply/review/confirm, two forms of picker cancellation preserve earlier plan, exact encoded scheduled ID migration/full queue readback, saved reopen, protected picker black and cancelled without mutation, two drafts and Main release. Timezone gaps/overlaps/change and stale/unknown/expiry races core only. No real account/delivery/ARM runtime, immediate send, message creation, microphone or clipboard.'
