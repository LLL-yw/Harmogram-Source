#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/folder-fixed-add-0.136.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.136.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Reveal([string]$label,[string]$id,[bool]$up=$false){
 for($attempt=0;$attempt -lt 14;$attempt++){
  Step 'Dump' "$label-$attempt";$n=Nodes "$label-$attempt";if($n|Where-Object {$_.id -eq $id -and $_.visible -eq 'true' -and $_.bounds -eq $_.origBounds}){return}
  $list=$n|Where-Object {$_.type -in @('List','Scroll') -and $_.visible -eq 'true' -and $_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'}|Sort-Object -Property @{Expression={if($_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){[int]$Matches[4]-[int]$Matches[2]}else{0}}} -Descending|Select-Object -First 1
  if(!$list -or $list.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw 'Observed scroll container missing'}
  $x=[int](([int]$Matches[1]+[int]$Matches[3])/2);$top=[int]$Matches[2];$height=[int]$Matches[4]-$top;$high=[int]($top+$height*0.25);$low=[int]($top+$height*0.72)
  if($up){& $hdcPath -t $Device shell uitest uiInput swipe $x $high $x $low 600|Out-Null}else{& $hdcPath -t $Device shell uitest uiInput swipe $x $low $x $high 600|Out-Null}
 };throw "Unavailable: $id"
}
function Click-Visible([string]$label,[string]$id,[bool]$up=$false){Reveal "$label-visible" $id $up;Step 'Click' $label $id}
function Open-Fixed([string]$label){Step 'Click' "$label-rules" 'folder-rules-toggle';Click-Visible "$label-open" 'folder-fixed-open';Wait $label 'folder-fixed-count'}


function Start-Adding([string]$label){Step 'Click' "$label-open" 'folder-fixed-add-open';Wait $label 'folder-fixed-add-count'}
function Archive-Choice([string]$label){Step 'Click' "$label-archive" 'folder-fixed-add-archive';Wait $label 'folder-fixed-add-select-4'}
function Stage-Addition([string]$label,[string]$kind){
 Step 'Click' "$label-select" 'folder-fixed-add-select-4'
 if($label -eq '24-pin-review'){Wait '24-new-target-editing' 'folder-fixed-add-review';Capture 'fixed-add-editing'}
 Step 'Click' "$label-kind" "folder-fixed-add-$kind";Step 'Click' "$label-review" 'folder-fixed-add-review';Wait $label 'folder-fixed-add-confirm'
}
Start-App
Step 'Click' '03-other' 'chat-row-1';Input-Field '04-other-draft' '' 'Fixed_add_native_other' 'TextArea';Step 'Click' '05-main' 'chat-back'
Click-Visible '06-source' 'chat-row-4';Input-Field '07-source-draft' '' 'Fixed_add_native_source' 'TextArea';Step 'Click' '08-main' 'chat-back'
Step 'LongClick' '09-menu' 'chat-row-4';Step 'Click' '10-archive-source' '' '移入归档';Step 'Click' '11-load-archive' 'chat-list-archive';Wait '12-archived' 'chat-row-4';Step 'Click' '13-main' 'chat-list-main'
Step 'Click' '14-folders' 'open-chat-folders';Wait '15-catalog' 'folder-open-1';Step 'Click' '16-work' 'folder-open-1';Wait '17-members' 'folder-chat-8';Open-Fixed '18-fixed';Start-Adding '19-candidates'
Check 'Explicit synthetic chooser binds loaded Main instead of creating or discovering chats' '19-candidates' {param($n) @($n|Where-Object {$_.id -eq 'folder-fixed-add-demo'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-fixed-add-main'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-fixed-add-select-5'}).Count -eq 1}
Check 'Already configured and archived targets are absent from Main candidates' '19-candidates' {param($n) @($n|Where-Object {$_.id -in @('folder-fixed-add-select-1','folder-fixed-add-select-3','folder-fixed-add-select-8','folder-fixed-add-select-4')}).Count -eq 0}
Check 'Full Main source protection is established before candidate names are displayed' '19-candidates' {param($n) @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 1}
Capture 'fixed-add-main-protected'
Input-Field '20-query' 'folder-fixed-add-query' '999999'; & $hdcPath -t $Device shell uitest uiInput keyEvent 2054|Out-Null;Wait '21-filter-empty' 'folder-fixed-add-filter-empty'
Check 'A query hiding all rows cannot release full candidate source protection' '21-filter-empty' {param($n) @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 1 -and @($n|Where-Object {$_.id -match '^folder-fixed-add-select-'}).Count -eq 0}
Capture 'fixed-add-query-protected';Step 'Click' '22-clear-query' 'folder-fixed-add-clear';Archive-Choice '23-archive-candidates'
Check 'Archive is read independently, clears query and does not retain hidden Main protection' '23-archive-candidates' {param($n) @($n|Where-Object {$_.id -eq 'folder-fixed-add-name-4' -and $_.text -eq '周末计划 · 演示'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-fixed-add-query' -and $_.text -eq ''}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 0}
Capture 'fixed-add-archive-candidates';Stage-Addition '24-pin-review' 'pinned'
Check 'Independent staged review names the exact new target and position' '24-pin-review' {param($n) @($n|Where-Object {$_.id -eq 'folder-fixed-add-target' -and $_.text -eq '周末计划 · 演示'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-fixed-add-reviewed' -and $_.text -eq '新增到：固定置顶末尾'}).Count -eq 1}
Check 'Confirmation is fully visible outside the scroll area' '24-pin-review' {param($n) @($n|Where-Object {$_.id -eq 'folder-fixed-add-confirm' -and $_.visible -eq 'true' -and $_.bounds -eq $_.origBounds -and $_.enabled -eq 'true'}).Count -eq 1}
Check 'The exact target remains near its folder heading with a fully visible review card' '24-pin-review' {param($n)
 $target=$n|Where-Object {$_.id -eq 'folder-fixed-add-target'}|Select-Object -First 1
 $folder=$n|Where-Object {$_.id -eq 'folder-fixed-add-folder'}|Select-Object -First 1
 $targetBounds=[regex]::Match($target.bounds,'^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$')
 $folderBounds=[regex]::Match($folder.bounds,'^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$')
 $gap=[int]$targetBounds.Groups[2].Value-[int]$folderBounds.Groups[4].Value
 $targetBounds.Success -and $folderBounds.Success -and $target.bounds -eq $target.origBounds -and $gap -ge 0 -and $gap -le 200
}
Capture 'fixed-add-review';Step 'Click' '25-abandon' 'folder-fixed-add-back';Wait '26-abandoned' 'folder-fixed-count' '^置顶 1 · 固定包含 2 · 固定排除 0$'
Check 'Abandoning review preserves the original complete fixed lists' '26-abandoned' {param($n) @($n|Where-Object {$_.id -eq 'folder-fixed-name-included-4'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 0}
Start-Adding '27-reopen';Archive-Choice '28-archive';Stage-Addition '29-staged' 'pinned';Step 'Click' '30-edit' 'folder-fixed-add-edit';Step 'Click' '31-include' 'folder-fixed-add-included';Step 'Click' '32-review' 'folder-fixed-add-review';Wait '33-included-review' 'folder-fixed-add-confirm'
Check 'Editing the staged choice requires a new review for the changed position' '33-included-review' {param($n) @($n|Where-Object {$_.id -eq 'folder-fixed-add-reviewed' -and $_.text -eq '新增到：固定包含'}).Count -eq 1}
Step 'Click' '34-confirm' 'folder-fixed-add-confirm';Wait '35-accepted' 'folder-fixed-add-accepted'
Check 'Only explicit confirmation reports a complete new-target readback' '35-accepted' {param($n) @($n|Where-Object {$_.id -eq 'folder-fixed-add-accepted' -and $_.text -eq '固定会话已新增，完整配置已回读一致'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-fixed-add-confirm'}).Count -eq 0}
Capture 'fixed-add-accepted';Step 'Click' '36-return-fixed' 'folder-fixed-add-back';Wait '37-configured' 'folder-fixed-count' '^置顶 1 · 固定包含 3 · 固定排除 0$'
Check 'The new target appears once while existing pinned and included entries remain' '37-configured' {param($n) @($n|Where-Object {$_.id -in @('folder-fixed-name-pinned-8','folder-fixed-name-included-3','folder-fixed-name-included-1','folder-fixed-name-included-4')}).Count -eq 4}
Capture 'fixed-add-configured';Step 'Click' '38-members' 'folder-fixed-back';Wait '39-members-top' 'folders-filter-count' '^显示 4 / 已加载 4 个会话$';Reveal '39-member-visible' 'folder-chat-4';Step 'Dump' '39-members'
Check 'Returning reads actual members separately after the configuration update' '39-members' {param($n) @(@($n)+@(Nodes '39-members-top')|Where-Object {$_.id -in @('folder-chat-8','folder-chat-3','folder-chat-1','folder-chat-4')}|Select-Object -ExpandProperty id -Unique).Count -eq 4};$checks[$checks.Count-1]['comparedWith']='39-members-top.json'
Capture 'fixed-add-members';Step 'Click' '40-catalog' 'folders-back';Wait '41-catalog' 'folder-open-2';Step 'Click' '42-shared' 'folder-open-2';Wait '43-shared-members' 'folder-chat-12';Open-Fixed '44-shared-fixed'
Check 'Shared configuration remains read-only with no add entry' '44-shared-fixed' {param($n) @($n|Where-Object {$_.id -eq 'folder-fixed-shared'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-fixed-add-open'}).Count -eq 0}
Step 'Click' '45-shared-members' 'folder-fixed-back';Wait '46-shared-members' 'folder-chat-12';Step 'Click' '47-catalog' 'folders-back';Wait '48-catalog' 'folder-open-4';Step 'Click' '49-empty' 'folder-open-4';Wait '50-empty-members' 'folders-empty';Open-Fixed '51-empty-fixed'
Check 'An empty ordinary fixed list offers a genuine new-target entry' '51-empty-fixed' {param($n) @($n|Where-Object {$_.id -eq 'folder-fixed-empty'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-fixed-add-open'}).Count -eq 1}
Start-Adding '52-empty-candidates';Archive-Choice '53-empty-archive'
Check 'A target configured in another folder is independently eligible here' '53-empty-archive' {param($n) @($n|Where-Object {$_.id -eq 'folder-fixed-add-select-4'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 0}
Capture 'fixed-add-empty-archive';Step 'Click' '54-empty-select' 'folder-fixed-add-select-4';Step 'Click' '55-excluded' 'folder-fixed-add-excluded';Step 'Click' '56-invalid-review' 'folder-fixed-add-review';Wait '57-invalid' 'folder-fixed-add-error'
Check 'An exclusion-only empty rule is rejected before any confirmation or update' '57-invalid' {param($n) @($n|Where-Object {$_.id -eq 'folder-fixed-add-error' -and $_.text}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-fixed-add-confirm'}).Count -eq 0}
Step 'Click' '58-cancel-empty' 'folder-fixed-add-back';Wait '59-empty-unchanged' 'folder-fixed-empty'
Check 'Canceling invalid empty-folder staging leaves the fixed configuration empty' '59-empty-unchanged' {param($n) @($n|Where-Object {$_.id -eq 'folder-fixed-count' -and $_.text -eq '置顶 0 · 固定包含 0 · 固定排除 0'}).Count -eq 1}
Step 'Click' '60-empty-members' 'folder-fixed-back';Wait '61-empty' 'folders-empty';Step 'Click' '62-catalog' 'folders-back';Wait '63-catalog' 'folder-open-1';Step 'Click' '64-main' 'folders-back';Wait '65-main' 'open-global-search';Step 'Click' '66-archive' 'chat-list-archive';Wait '67-source' 'chat-row-4';Step 'Click' '68-source-draft' 'chat-row-4';Wait '69-source-open' 'open-scheduled-messages'
Check 'Adding a fixed target preserves its independent draft and archive placement' '69-source-open' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Fixed_add_native_source'}).Count -eq 1}
Step 'Click' '70-source-back' 'chat-back';Step 'Click' '71-main-list' 'chat-list-main';Click-Visible '72-other-open' 'chat-row-1' $true;Wait '73-other' 'open-scheduled-messages'
Check 'The other ordinary draft survives without a message being sent by the folder action' '73-other' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Fixed_add_native_other'}).Count -eq 1}
Step 'Click' '74-main' 'chat-back';Wait '75-final' 'open-global-search'
Check 'Final Main has no leaked child or automatic protection scope' '75-final' {param($n) @($n|Where-Object {$_.id -eq 'screen-privacy-automatic' -or $_.id -eq 'folder-fixed-add-title'}).Count -eq 0}
Capture 'fixed-add-main-final'
Finish-Report 'Synthetic new fixed target chooser: loaded Main/archive boundaries, exclusion of existing IDs, full candidate protection independent of query, independent position review/edit/cancel, one explicit addition and complete readback, actual-member reread, shared read-only and empty-folder staging, two drafts and archive placement. Precise races/200-limit/unknown/secret targets are core-only. No discovery/create/join/message/read/real account/server/physical/ARM/microphone/clipboard operation.'
