#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/scheduled-custom-0.120.0-observation',[string]$Device='127.0.0.1:5555',[string]$Version='0.120.0')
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
Start-App
Step 'Click' '03-source' 'chat-row-3';Step 'Click' '04-queue' 'open-scheduled-messages';Wait '05-mixed' 'scheduled-count' '^本次读取 2 条$';Open-Reschedule '06-editor' $oldPublicId;Click-Visible '07-custom' 'reschedule-custom-open';Wait '08-custom' 'reschedule-custom-title';Capture 'custom-observation-top';Reveal '09-time' 'reschedule-custom-time';Step 'Dump' '10-time';Capture 'custom-observation-time';Reveal '11-apply' 'reschedule-custom-apply';Step 'Dump' '12-apply';Capture 'custom-observation-bottom'
