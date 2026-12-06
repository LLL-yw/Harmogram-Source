#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/saved-removal-0.145.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.145.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Reveal([string]$label,[string]$id,[bool]$up=$false){
 for($attempt=0;$attempt -lt 16;$attempt++){
  Step 'Dump' "$label-$attempt";$n=Nodes "$label-$attempt";if($n|Where-Object {$_.id -eq $id -and $_.visible -eq 'true' -and $_.bounds -eq $_.origBounds}){return}
  $list=$n|Where-Object {$_.type -in @('List','Scroll') -and $_.visible -eq 'true' -and $_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'}|Sort-Object -Property @{Expression={if($_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){[int]$Matches[4]-[int]$Matches[2]}else{0}}} -Descending|Select-Object -First 1
  if(!$list -or $list.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw 'Observed scroll container missing'}
  $x=[int](([int]$Matches[1]+[int]$Matches[3])/2);$top=[int]$Matches[2];$height=[int]$Matches[4]-$top;$high=[int]($top+$height*0.25);$low=[int]($top+$height*0.72)
  if($up){& $hdcPath -t $Device shell uitest uiInput swipe $x $high $x $low 600|Out-Null}else{& $hdcPath -t $Device shell uitest uiInput swipe $x $low $x $high 600|Out-Null}
 };throw "Unavailable: $id"
}

Start-App
Step 'Click' '03-settings' 'open-settings';Wait '04-settings' 'settings-account';Reveal '05-entry' 'settings-saved-animations';Step 'Click' '06-open' 'settings-saved-animations';Wait '07-catalog' 'saved-animation-402'
Check 'Both original animation references are in the fresh synthetic catalog' '07-catalog' {param($n) @($n|Where-Object {$_.id -eq 'saved-animation-401' -or $_.id -eq 'saved-animation-402'}).Count -eq 2}
Input-Field '08-filter' 'saved-animations-filter' 'GIF'; & $hdcPath -t $Device shell uitest uiInput keyEvent 2054|Out-Null
Step 'Click' '09-select' 'saved-animation-402';Wait '10-selected' 'saved-animation-remove';Step 'Click' '11-prepare' 'saved-animation-remove';Wait '12-confirmation' 'saved-removal-confirm'
Check 'Independent confirmation names the selected original GIF and exposes cancel' '12-confirmation' {param($n) @($n|Where-Object {$_.id -eq 'saved-removal-name' -and $_.text -match '\.gif$'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'saved-removal-cancel' -and $_.enabled -eq 'true'}).Count -eq 1}
Check 'Confirmation buttons are completely inside the visible viewport' '12-confirmation' {param($n) @($n|Where-Object {$_.id -in @('saved-removal-confirm','saved-removal-cancel') -and $_.visible -eq 'true' -and $_.bounds -eq $_.origBounds}).Count -eq 2}
Check 'Long original filename is retained without decoder fallback or clipping the action buttons' '12-confirmation' {param($n) @($n|Where-Object {$_.id -eq 'saved-removal-name' -and $_.text.Length -gt 200 -and $_.text -match '^Harmogram原创动图'}).Count -eq 1}
Reveal '12-file-id' 'saved-removal-file-id'
Step 'Dump' '12-file-id-visible'
Check 'The source file identity is reachable in the details region' '12-file-id-visible' {param($n) @($n|Where-Object {$_.id -eq 'saved-removal-file-id' -and $_.text -eq '文件编号 402' -and $_.visible -eq 'true'}).Count -eq 1}
Check 'Both actions remain fully visible after reading the details' '12-file-id-visible' {param($n) @($n|Where-Object {$_.id -in @('saved-removal-confirm','saved-removal-cancel') -and $_.visible -eq 'true' -and $_.bounds -eq $_.origBounds}).Count -eq 2}
Capture 'removal-confirm-protected'
Step 'Click' '13-cancel' 'saved-removal-cancel';Wait '16-catalog' 'saved-animation-402'
Check 'Cancel preserves the full catalog and GIF filter' '16-catalog' {param($n) @($n|Where-Object {$_.id -eq 'saved-animations-count' -and $_.text -eq '显示 1 / 已读取 2 个动图'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'saved-animations-filter' -and $_.text -eq 'GIF'}).Count -eq 1}
Step 'Click' '17-reselect' 'saved-animation-402';Wait '18-selected' 'saved-animation-remove';Step 'Click' '19-prepare' 'saved-animation-remove';Wait '20-confirmation' 'saved-removal-confirm';Step 'Click' '21-confirm' 'saved-removal-confirm';Wait '22-removed' 'saved-animations-count' '^显示 0 / 已读取 1'
Check 'Explicit GIF removal rereads a one-item catalog and retains the filter' '22-removed' {param($n) @($n|Where-Object {$_.id -eq 'saved-animations-filter' -and $_.text -eq 'GIF'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'saved-removal-confirm' -or $_.id -eq 'saved-animation-402'}).Count -eq 0}
Check 'Success identifies saved-reference removal without claiming message deletion' '22-removed' {param($n) @($n|Where-Object {$_.id -eq 'saved-animations-notice' -and $_.text -eq '已从保存的动图移除，聊天消息仍保留'}).Count -eq 1}
Capture 'removal-filtered-protected'
Step 'Click' '23-clear' 'saved-animations-filter-clear';Wait '24-other' 'saved-animation-401'
Check 'The other original MP4 reference remains independently selectable' '24-other' {param($n) @($n|Where-Object {$_.id -eq 'saved-animation-401'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'saved-animation-402'}).Count -eq 0}
Step 'Click' '25-select' 'saved-animation-401';Wait '26-selected' 'saved-animation-remove';Step 'Click' '27-prepare' 'saved-animation-remove';Wait '28-confirm' 'saved-removal-confirm';Step 'Click' '29-remove' 'saved-removal-confirm';Wait '30-empty' 'saved-animations-empty'
Check 'Removing the final saved reference yields an authoritative empty catalog' '30-empty' {param($n) @($n|Where-Object {$_.id -eq 'saved-animations-count' -and $_.text -eq '显示 0 / 已读取 0 个动图'}).Count -eq 1}
Step 'Click' '31-refresh' 'saved-animations-refresh';Wait '32-still-empty' 'saved-animations-empty'
Check 'Explicit refresh does not recreate removed references' '32-still-empty' {param($n) @($n|Where-Object {$_.id -eq 'saved-animation-401' -or $_.id -eq 'saved-animation-402'}).Count -eq 0}
Capture 'removal-empty-protected'
Step 'Click' '33-back' 'saved-animations-back';Wait '34-settings' 'settings-account'
Check 'Closing the catalog releases its automatic screen protection' '34-settings' {param($n) @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 0}
Capture 'removal-settings-final'
Step 'Click' '35-back' 'settings-back';Wait '36-main' 'open-global-search'
Check 'The original chat list remains available after both removals' '36-main' {param($n) @($n|Where-Object {$_.id -eq 'open-global-search'}).Count -eq 1}
Capture 'removal-main-final'
Finish-Report 'Synthetic saved-animation reference removal: independent confirmation/cancel, full reread, filter preservation, unrelated reference and empty list, protection release. No real account/server or native mutation-event injection.'
