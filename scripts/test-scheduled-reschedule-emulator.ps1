#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/scheduled-reschedule-0.118.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.118.0')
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
$oldPublicId=([int64](1800000000-1073741824)*2097152+900*8+4)
$privateId=([int64](1800003600-1073741824)*2097152+899*8+4)
Start-App
Step 'Click' '03-other' 'chat-row-1';Input-Field '04-other-draft' '' 'Reschedule_native_other' 'TextArea';Step 'Click' '05-main' 'chat-back';Reveal '06-source-row' 'chat-row-3';Step 'Click' '07-source' 'chat-row-3';Input-Field '08-source-draft' '' 'Reschedule_native_source' 'TextArea';Step 'Click' '09-queue' 'open-scheduled-messages';Wait '10-mixed' 'scheduled-count' '^本次读取 2 条$'
Check 'Mixed queue exposes exactly two separately encoded synthetic messages and protects their joint sources' '10-mixed' {param($n) @($n|Where-Object {$_.id -in @("scheduled-text-$oldPublicId","scheduled-text-$privateId")}).Count -eq 2 -and @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 1}
Capture 'reschedule-mixed-queue';Open-Reschedule '11-editor' $oldPublicId
Check 'Public target editor releases only the hidden mixed queue scope and previews no other queued content' '11-editor' {param($n) @($n|Where-Object {$_.id -eq 'reschedule-text' -and $_.text -eq '合成公开摘要 · 筛选来源保护样例'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'screen-privacy-automatic' -or $_.text -eq '合成受保护摘要 · 仅演示' -or $_.id -match '^scheduled-cancel-'}).Count -eq 0}
Check 'Opening does not stage a change and leaves explicit review disabled' '11-editor' {param($n) @($n|Where-Object {$_.id -eq 'reschedule-review' -and $_.enabled -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.id -in @('reschedule-new-date','reschedule-confirm','reschedule-accepted')}).Count -eq 0}
Capture 'reschedule-editor';Choose '12-chosen' 30
Check 'Fresh shortcut stages a new local 24-hour time with a separate enabled review' '12-chosen' {param($n) @($n|Where-Object {$_.id -eq 'reschedule-new-date' -and $_.text -match '^新时间：\d{4}-\d{2}-\d{2} \d{2}:\d{2}$'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'reschedule-confirm'}).Count -eq 0}
Capture 'reschedule-chosen';Step 'Click' '13-review' 'reschedule-review';Wait '14-review' 'reschedule-confirm'
Check 'Independent review retains exact target and removes shortcuts before any confirmation' '14-review' {param($n) @($n|Where-Object {$_.id -eq 'reschedule-reviewed' -and $_.text -match '其他消息保持原计划'}).Count -eq 1 -and @($n|Where-Object {$_.id -match '^reschedule-preset-'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'reschedule-edit'}).Count -eq 1}
Capture 'reschedule-review';Back-Queue '15-abandoned'
Check 'Abandoning leaves both exact old queue IDs unchanged' '15-abandoned' {param($n) @($n|Where-Object {$_.id -in @("scheduled-text-$oldPublicId","scheduled-text-$privateId")}).Count -eq 2}
Open-Reschedule '16-again' $oldPublicId;Choose '17-two-hours' 120;$twoHours=((Nodes '17-two-hours')|Where-Object {$_.id -eq 'reschedule-new-date'}).text
Step 'Click' '18-review' 'reschedule-review';Wait '19-review' 'reschedule-edit';Step 'Click' '20-edit' 'reschedule-edit';Choose '21-day' 1440
Check 'Returning from review allows a fresh distinct 24-hour choice rather than retaining the old staged time' '21-day' {param($n) @($n|Where-Object {$_.id -eq 'reschedule-new-date' -and $_.text -ne $twoHours}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'reschedule-confirm'}).Count -eq 0}
Choose '22-final-time' 30;$chosenTime=((Nodes '22-final-time')|Where-Object {$_.id -eq 'reschedule-new-date'}).text -replace '^新时间：',''
Step 'Click' '23-review' 'reschedule-review';Wait '24-final-review' 'reschedule-confirm';Step 'Click' '25-confirm' 'reschedule-confirm';Wait '26-accepted' 'reschedule-accepted'
Check 'Single confirmation reports exact new time and complete queue readback without repeated mutation controls' '26-accepted' {param($n) @($n|Where-Object {$_.id -eq 'reschedule-accepted' -and $_.text -eq '新发送时间已回读，完整队列已核对一致'}).Count -eq 1 -and @($n|Where-Object {$_.id -in @('reschedule-confirm','reschedule-review')}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 0}
Capture 'reschedule-accepted';Back-Queue '27-migrated'
$newRow=@((Nodes '27-migrated')|Where-Object {$_.id -match '^scheduled-text-\d+$' -and $_.text -eq '合成公开摘要 · 筛选来源保护样例'})
if($newRow.Count -ne 1){throw 'Exact observed migrated row missing'}
$newPublicId=[int64]($newRow[0].id -replace '^scheduled-text-','');$newServerId=[int64]([Math]::Floor($newPublicId/8)%262144);$newDate=[int64][Math]::Floor($newPublicId/2097152)+1073741824
Check 'Full queue replaces old exact ID with observed same-server scheduled ID while the other exact ID and count remain' '27-migrated' {param($n) $newPublicId -ne $oldPublicId -and $newServerId -eq 900 -and $newPublicId%8 -eq 4 -and @($n|Where-Object {$_.id -eq "scheduled-text-$oldPublicId"}).Count -eq 0 -and @($n|Where-Object {$_.id -eq "scheduled-text-$privateId" -and $_.text -eq '合成受保护摘要 · 仅演示'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq "scheduled-state-$newPublicId" -and $_.text -match ([regex]::Escape($chosenTime))}).Count -eq 1}
$checks[$checks.Count-1].comparedWith='10-mixed.json'
@{version=$Version;oldId=$oldPublicId;newId=$newPublicId;serverId=$newServerId;newDateFromId=$newDate;unchangedOtherId=$privateId;chosenLocalTime=$chosenTime;before='10-mixed.json';after='27-migrated.json';method='Exact target text selected from actual UITest DOM then decoded scheduled server identity; not a time-only match'}|ConvertTo-Json|Set-Content -Encoding utf8 "$outputPath/id-migration.json"
Capture 'reschedule-migrated-queue';Open-Reschedule '28-reopened' $newPublicId
Check 'Reopening uses the new exact ID and saved time, with no stale staged change' '28-reopened' {param($n) @($n|Where-Object {$_.id -eq 'reschedule-original-date' -and $_.text -eq "原时间：$chosenTime"}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'reschedule-review' -and $_.enabled -eq 'false'}).Count -eq 1}
Capture 'reschedule-reopened';Back-Queue '29-queue';Open-Reschedule '30-protected' $privateId
Check 'Protected target editor acquires its own privacy before exposing target-only text' '30-protected' {param($n) @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'reschedule-text' -and $_.text -eq '合成受保护摘要 · 仅演示'}).Count -eq 1 -and @($n|Where-Object {$_.text -in @('复制','保存','转发','立即发送','合成公开摘要 · 筛选来源保护样例')}).Count -eq 0}
Capture 'reschedule-protected-editor';Choose '31-protected-time' 120;Step 'Click' '32-protected-review' 'reschedule-review';Wait '33-protected-review' 'reschedule-confirm'
Check 'Protected review remains protected across fresh target and queue checks' '33-protected-review' {param($n) @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'reschedule-confirm' -and $_.enabled -eq 'true'}).Count -eq 1}
Capture 'reschedule-protected-review';Back-Queue '34-protected-abandoned'
Check 'Abandoning protected reschedule retains its exact old ID and the already migrated public ID' '34-protected-abandoned' {param($n) @($n|Where-Object {$_.id -in @("scheduled-text-$newPublicId","scheduled-text-$privateId")}).Count -eq 2}
Click-Visible '35-cancel-new-id' "scheduled-cancel-open-$newPublicId";Wait '36-cancel-review' 'scheduled-cancel-confirm'
Check 'Downstream cancellation independently reviews the migrated target and new exact plan' '36-cancel-review' {param($n) @($n|Where-Object {$_.id -eq 'scheduled-cancel-text' -and $_.text -eq '合成公开摘要 · 筛选来源保护样例'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'scheduled-cancel-schedule' -and $_.text -match ([regex]::Escape($chosenTime))}).Count -eq 1}
Step 'Click' '37-cancel-confirm' 'scheduled-cancel-confirm';Wait '38-cancel-removed' 'scheduled-cancel-removed';Step 'Click' '39-cancel-back' 'scheduled-cancel-back';Wait '40-after-cancel' 'scheduled-count' '^本次读取 1 条$'
Check 'Cancelling the migrated exact ID removes only that row and leaves the protected original queued' '40-after-cancel' {param($n) @($n|Where-Object {$_.id -eq "scheduled-text-$newPublicId" -or $_.id -eq "scheduled-text-$oldPublicId"}).Count -eq 0 -and @($n|Where-Object {$_.id -eq "scheduled-text-$privateId"}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 1}
Capture 'reschedule-after-cancel';Step 'Click' '41-source' 'scheduled-back';Wait '42-source' '' '^Reschedule_native_source$'
Check 'Rescheduling and cancelling preserve the ordinary source draft and release hidden queue protection' '42-source' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Reschedule_native_source'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'screen-privacy-automatic' -or $_.id -eq 'reschedule-text'}).Count -eq 0}
Capture 'reschedule-source-chat';Step 'Click' '43-main' 'chat-back';Reveal '44-other' 'chat-row-1' $true;Step 'Click' '45-other' 'chat-row-1';Wait '46-other' '' '^Reschedule_native_other$'
Check 'The unrelated Saved Messages draft survives every target-specific operation' '46-other' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Reschedule_native_other'}).Count -eq 1}
Step 'Click' '47-main' 'chat-back';Reveal '48-legacy' 'chat-row-8';Step 'Click' '49-legacy' 'chat-row-8';Step 'Click' '50-legacy-queue' 'open-scheduled-messages';Wait '51-legacy' 'scheduled-count' '^本次读取 4 条$'
Check 'Legacy and unknown identity fixtures retain read/cancel behavior without invented reschedule eligibility' '51-legacy' {param($n) @($n|Where-Object {$_.id -match '^scheduled-reschedule-open-'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'scheduled-cancel-open-943718400'}).Count -eq 1}
Capture 'reschedule-legacy-queue';Step 'Click' '52-source' 'scheduled-back';Step 'Click' '53-main' 'chat-back';Wait '54-main' 'open-global-search'
Check 'Ordinary Main contains no staged reschedule or automatic source protection' '54-main' {param($n) @($n|Where-Object {$_.id -eq 'screen-privacy-automatic' -or $_.id -eq 'reschedule-text'}).Count -eq 0}
Capture 'reschedule-main'
Finish-Report 'Synthetic existing scheduled text rescheduling: three fresh-clock shortcuts, separate review/edit/abandon/confirm, exact encoded scheduled server ID migration and full queue preservation, reopening saved time, protected target privacy on editor/review and abandon, downstream cancellation by migrated exact ID, legacy read-only eligibility and two drafts. No actual delivery, immediate send, message creation, real account/server/ARM runtime, microphone or clipboard.'
