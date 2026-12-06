#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/chat-folders-0.100.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.100.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Reveal([string]$label,[string]$id,[bool]$up=$false){
 for($attempt=0;$attempt -lt 14;$attempt++){
  Step 'Dump' "$label-$attempt";$n=Nodes "$label-$attempt";if($n|Where-Object {$_.id -eq $id -and $_.visible -eq 'true'}){return}
  $list=$n|Where-Object {$_.type -in @('List','Scroll') -and $_.visible -eq 'true' -and $_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'}|Sort-Object -Property @{Expression={if($_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){[int]$Matches[4]-[int]$Matches[2]}else{0}}} -Descending|Select-Object -First 1
  if(!$list -or $list.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw 'Observed scroll container missing'}
  $x=[int](([int]$Matches[1]+[int]$Matches[3])/2);$top=[int]$Matches[2];$height=[int]$Matches[4]-$top;$high=[int]($top+$height*0.25);$low=[int]($top+$height*0.72)
  if($up){& $hdcPath -t $Device shell uitest uiInput swipe $x $high $x $low 600|Out-Null}else{& $hdcPath -t $Device shell uitest uiInput swipe $x $low $x $high 600|Out-Null}
 };throw "Unavailable: $id"
}
function Dismiss([string]$label){Step 'Dump' "$label-keyboard";if((Nodes "$label-keyboard")|Where-Object {$_.bundleName -eq 'com.huawei.hmos.inputmethod' -and $_.visible -eq 'true'}){Step 'Back' "$label-dismiss"}}
function Open-Folders([string]$label){Step 'Click' "$label-open" 'open-chat-folders';Wait $label 'folder-open-1'}
Start-App
Step 'Click' '03-other' 'chat-row-1';Input-Field '04-other-draft' '' 'Folder_native_other' 'TextArea';Dismiss '04';Step 'Click' '05-list' 'chat-back';Reveal '06-source-row' 'chat-row-8';Step 'Click' '07-source' 'chat-row-8';Input-Field '08-source-draft' '' 'Folder_native_source' 'TextArea';Dismiss '08';Step 'Click' '09-list' 'chat-back'
Open-Folders '10-directory'
Check 'Directory shows four synthetic folders and identifies shared metadata as read-only' '10-directory' {param($n) @($n|Where-Object {$_.id -match '^folder-open-[1-4]$'}).Count -eq 4 -and @($n|Where-Object {$_.text -eq '可共享文件夹 · 只读浏览'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folders-title' -and $_.text -eq '聊天文件夹'}).Count -eq 1}
Capture 'folders-directory'
Step 'Click' '11-work-open' 'folder-open-1';Wait '12-work' 'folder-chat-8'
Check 'Work folder has only its three returned members and a pinned first row' '12-work' {param($n) @($n|Where-Object {$_.id -match '^folder-chat-\d+$'}).Count -eq 3 -and @($n|Where-Object {$_.id -in @('folder-chat-8','folder-chat-3','folder-chat-1')}).Count -eq 3 -and @($n|Where-Object {$_.text -eq '置顶会话'}).Count -eq 1}
Check 'Folder rows display metadata without a message composer or message previews' '12-work' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -or $_.id -match '^message-actions-'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'folder-chat-unread-8'}).Count -eq 0}
Check 'A short nonempty initial page keeps explicit continuation available' '12-work' {param($n) @($n|Where-Object {$_.id -eq 'folders-more' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folders-exhausted'}).Count -eq 0}
Capture 'folders-work'
Step 'Click' '13-more' 'folders-more';Wait '14-work-ended' 'folders-exhausted'
Check 'Explicit 404 exhaustion retains the same work members and removes continuation' '14-work-ended' {param($n) @($n|Where-Object {$_.id -match '^folder-chat-\d+$'}).Count -eq 3 -and @($n|Where-Object {$_.id -eq 'folders-more'}).Count -eq 0}
Step 'Click' '15-work-target' 'folder-chat-8';Wait '16-source-target' '' '^Folder_native_source$'
Check 'Fresh folder target navigation opens the real source chat with its draft intact' '16-source-target' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Folder_native_source'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'chat-back'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folders-title'}).Count -eq 0}
Step 'Click' '17-main' 'chat-back'
if([version]$Version -ge [version]'0.102.0'){Wait '17-restored-folder' 'folder-chat-8';Step 'Click' '17-directory' 'folders-back';Wait '17-directory' 'folder-open-1';Step 'Click' '17-main-list' 'folders-back';Wait '17-main-list' 'open-global-search'}
Open-Folders '18-directory';Step 'Click' '19-interest-open' 'folder-open-2';Wait '20-interest' 'folder-chat-12'
Check 'The shared interest folder uses its own four members without Main or work leakage' '20-interest' {param($n) @($n|Where-Object {$_.id -match '^folder-chat-\d+$'}).Count -eq 4 -and @($n|Where-Object {$_.id -in @('folder-chat-12','folder-chat-13','folder-chat-14','folder-chat-9')}).Count -eq 4 -and @($n|Where-Object {$_.id -eq 'folder-chat-8'}).Count -eq 0}
Step 'Click' '21-interest-target' 'folder-chat-12';Wait '22-quiz-target' '' '^投票与测验 · 演示$'
Check 'A second folder target opens its own quiz chat rather than the previous source' '22-quiz-target' {param($n) @($n|Where-Object {$_.id -eq 'chat-back'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq '投票与测验 · 演示'}).Count -ge 1}
Step 'Click' '23-main' 'chat-back'
if([version]$Version -ge [version]'0.102.0'){Wait '23-restored-folder' 'folder-chat-12';Step 'Click' '23-directory' 'folders-back';Wait '23-directory' 'folder-open-1';Step 'Click' '23-main-list' 'folders-back';Wait '23-main-list' 'open-global-search'}
Open-Folders '24-directory';Step 'Click' '25-empty-open' 'folder-open-4';Wait '26-empty' 'folders-empty' '^这个文件夹暂无会话$'
Check 'The explicit empty folder does not inherit populated Main rows' '26-empty' {param($n) @($n|Where-Object {$_.id -match '^folder-chat-\d+$'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'folders-more'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'folders-title' -and $_.text -eq '空文件夹 · 演示'}).Count -eq 1}
Capture 'folders-empty'
Step 'Click' '27-directory' 'folders-back';Wait '28-directory' 'folder-open-3';Step 'Click' '29-protected-open' 'folder-open-3';Wait '30-protected' 'folder-chat-5'
Check 'Protected folder membership is checked and not replaced by ordinary work rows' '30-protected' {param($n) @($n|Where-Object {$_.id -match '^folder-chat-\d+$'}).Count -eq 2 -and @($n|Where-Object {$_.id -in @('folder-chat-5','folder-chat-2')}).Count -eq 2}
Wait '31-protection' 'screen-privacy-automatic'
Check 'Actual loaded protected source activates the automatic window policy' '31-protection' {param($n) @($n|Where-Object {$_.id -eq 'screen-privacy-automatic' -and $_.text -eq '当前内容已自动保护'}).Count -eq 1}
Capture 'folders-protected'
Step 'Click' '32-directory' 'folders-back';Wait '33-released-directory' 'folder-open-1';Step 'Dump' '34-released-directory'
Check 'Returning to the metadata directory releases the protected member source' '34-released-directory' {param($n) @($n|Where-Object {$_.id -eq 'screen-privacy-automatic' -and $_.visible -eq 'true'}).Count -eq 0 -and @($n|Where-Object {$_.id -match '^folder-chat-\d+$'}).Count -eq 0}
Capture 'folders-released-directory'
Step 'Click' '35-work-open' 'folder-open-1';Wait '36-work-restored' 'folder-chat-8';Step 'Dump' '37-work-bright'
Check 'Ordinary folder remains visible after protected scope release' '37-work-bright' {param($n) @($n|Where-Object {$_.id -eq 'screen-privacy-automatic' -and $_.visible -eq 'true'}).Count -eq 0 -and @($n|Where-Object {$_.id -match '^folder-chat-\d+$'}).Count -eq 3}
Capture 'folders-restored-work'
Step 'Click' '38-directory' 'folders-back';Wait '39-directory' 'folder-open-1';Step 'Click' '40-main' 'folders-back';Wait '41-main-restored' 'open-global-search'
Check 'Closing folders restores the independent Main controls and no folder rows' '41-main-restored' {param($n) @($n|Where-Object {$_.id -in @('chat-list-main','chat-list-archive','open-chat-folders')}).Count -eq 3 -and @($n|Where-Object {$_.id -match '^folder-chat-\d+$'}).Count -eq 0}
Reveal '42-source-visible' 'chat-row-8';Step 'Click' '43-source' 'chat-row-8';Wait '44-source-preserved' '' '^Folder_native_source$'
Check 'The source draft survives ordinary, shared, empty and protected folder navigation' '44-source-preserved' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Folder_native_source'}).Count -eq 1}
Step 'Click' '45-list' 'chat-back';Reveal '46-other-visible' 'chat-row-1' $true;Step 'Click' '47-other' 'chat-row-1';Wait '48-other-preserved' '' '^Folder_native_other$'
Check 'The independent other-chat draft survives all folder operations' '48-other-preserved' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Folder_native_other'}).Count -eq 1}
Finish-Report 'Synthetic read-only directory/shared metadata, independent work/interest/empty/protected members, exact loaded target navigation, short-page continuation and explicit exhaustion, no message previews/composer, source privacy black capture and release to ordinary bright directory/list, independent Main/Archive controls and two drafts. Owner/catalog/position/getChat races and 100-row/four-read bounds core-tested only. No create/edit/delete/reorder/share management, preserved folder-return navigation, real account/server, microphone/clipboard, physical/ARM runtime.'
