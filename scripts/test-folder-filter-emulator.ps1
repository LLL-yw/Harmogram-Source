#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/folder-filter-0.101.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.101.0')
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
function Query([string]$label,[string]$text){Input-Field $label 'folders-query' $text 'TextInput';Dismiss $label}
function Clear-Query([string]$label){Step 'Click' "$label-click" 'folders-query-clear';Wait $label 'folders-query';Step 'Dump' $label}
Start-App
Step 'Click' '03-other' 'chat-row-1';Input-Field '04-other-draft' '' 'Filter_native_other' 'TextArea';Dismiss '04';Step 'Click' '05-list' 'chat-back';Reveal '06-source-row' 'chat-row-8';Step 'Click' '07-source' 'chat-row-8';Input-Field '08-source-draft' '' 'Filter_native_source' 'TextArea';Dismiss '08';Step 'Click' '09-list' 'chat-back';Open-Folders '10-directory'
Check 'Directory filter explicitly counts synced folders rather than claiming a remote search' '10-directory' {param($n) @($n|Where-Object {$_.id -eq 'folders-filter-count' -and $_.text -eq '显示 4 / 已同步 4 个文件夹'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folders-query' -and !$_.text}).Count -eq 1}
Query '11-directory-query' 'No_folder_match';Step 'Dump' '12-directory-empty'
Check 'An unmatched directory query shows a distinct filter-empty state without losing synced count' '12-directory-empty' {param($n) @($n|Where-Object {$_.id -match '^folder-open-'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'folders-filter-count' -and $_.text -eq '显示 0 / 已同步 4 个文件夹'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folders-filter-empty' -and $_.text -eq '已同步的文件夹中没有匹配项'}).Count -eq 1}
Capture 'filter-directory-empty';Clear-Query '13-directory-cleared'
Check 'Explicit clear restores all four directory cards and empties the controlled input' '13-directory-cleared' {param($n) @($n|Where-Object {$_.id -match '^folder-open-'}).Count -eq 4 -and @($n|Where-Object {$_.id -eq 'folders-query' -and !$_.text}).Count -eq 1}
Capture 'filter-directory-rounded';Step 'Click' '14-work-open' 'folder-open-1';Wait '15-work' 'folder-chat-8'
Check 'A new folder starts with an empty query and an explicit loaded member count' '15-work' {param($n) @($n|Where-Object {$_.id -eq 'folders-query' -and !$_.text}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folders-filter-count' -and $_.text -eq '显示 3 / 已加载 3 个会话'}).Count -eq 1}
Query '16-match' 'TELEGRAM';Step 'Dump' '17-matched'
Check 'Case-insensitive loaded title filtering keeps only the matching original chat' '17-matched' {param($n) @($n|Where-Object {$_.id -match '^folder-chat-\d+$'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-chat-3'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folders-filter-count' -and $_.text -eq '显示 1 / 已加载 3 个会话'}).Count -eq 1}
Capture 'filter-work-match';Clear-Query '18-clear';Query '19-unmatched' 'No_chat_match';Step 'Dump' '20-unmatched'
Check 'An unmatched loaded-chat filter retains continuation and does not become an empty server folder' '20-unmatched' {param($n) @($n|Where-Object {$_.id -eq 'folders-filter-empty' -and $_.text -eq '已加载的会话中没有匹配项'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folders-more' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folders-empty'}).Count -eq 0}
Step 'Click' '21-more-filtered' 'folders-more';Wait '22-filtered-ended' 'folders-exhausted'
Check 'Explicit loading preserves the active local filter while recording real exhaustion separately' '22-filtered-ended' {param($n) @($n|Where-Object {$_.id -eq 'folders-query' -and $_.text -eq 'No_chat_match'}).Count -eq 1 -and @($n|Where-Object {$_.id -match '^folder-chat-\d+$'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'folders-filter-count' -and $_.text -eq '显示 0 / 已加载 3 个会话'}).Count -eq 1}
Clear-Query '23-restored'
Check 'Clearing an exhausted filtered list restores every retained member without changing the boundary' '23-restored' {param($n) @($n|Where-Object {$_.id -match '^folder-chat-\d+$'}).Count -eq 3 -and @($n|Where-Object {$_.id -eq 'folders-exhausted'}).Count -eq 1}
Query '24-before-refresh' 'No_chat_match';Step 'Click' '25-refresh' 'folders-refresh';Wait '26-refreshed' 'folder-chat-8'
Check 'Explicit refresh resets the local query and rereads the same folder members' '26-refreshed' {param($n) @($n|Where-Object {$_.id -eq 'folders-query' -and !$_.text}).Count -eq 1 -and @($n|Where-Object {$_.id -match '^folder-chat-\d+$'}).Count -eq 3}
Query '27-target-filter' 'Telegram';Step 'Click' '28-target' 'folder-chat-3';Wait '29-target-chat' '' '^Telegram X 研究 · 演示$'
Check 'A filtered original member passes fresh target checks and opens its own normal chat' '29-target-chat' {param($n) @($n|Where-Object {$_.text -eq 'Telegram X 研究 · 演示'}).Count -ge 1 -and @($n|Where-Object {$_.id -eq 'chat-back'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folders-title'}).Count -eq 0}
Step 'Click' '30-main' 'chat-back'
if([version]$Version -ge [version]'0.102.0'){Wait '30-restored-folder' 'folder-chat-3';Step 'Click' '30-directory' 'folders-back';Wait '30-directory' 'folder-open-1';Step 'Click' '30-main-list' 'folders-back';Wait '30-main-list' 'open-global-search'}
Open-Folders '31-directory';Step 'Click' '32-protected-open' 'folder-open-3';Wait '33-protected' 'folder-chat-5';Query '34-private-unmatch' 'No_chat_match';Wait '35-private-filtered' 'screen-privacy-automatic';Step 'Dump' '36-private-filtered'
Check 'Filtering out protected rows retains the conservative loaded-source window policy' '36-private-filtered' {param($n) @($n|Where-Object {$_.id -match '^folder-chat-\d+$'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folders-filter-count' -and $_.text -eq '显示 0 / 已加载 2 个会话'}).Count -eq 1}
Capture 'filter-protected-empty';Clear-Query '37-private-clear'
Check 'Clearing a protected filter restores its original two members with privacy still active' '37-private-clear' {param($n) @($n|Where-Object {$_.id -match '^folder-chat-\d+$'}).Count -eq 2 -and @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 1}
Step 'Click' '38-directory' 'folders-back';Wait '39-directory' 'folder-open-1';Step 'Dump' '40-directory-released'
Check 'Leaving the folder clears its query and releases the protected loaded-source scope' '40-directory-released' {param($n) @($n|Where-Object {$_.id -eq 'folders-query' -and !$_.text}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'screen-privacy-automatic' -and $_.visible -eq 'true'}).Count -eq 0}
Capture 'filter-released-directory';Step 'Click' '41-empty-open' 'folder-open-4';Wait '42-true-empty' 'folders-empty'
Check 'A truly empty folder has zero loaded count and its separate original empty state' '42-true-empty' {param($n) @($n|Where-Object {$_.id -eq 'folders-filter-count' -and $_.text -eq '显示 0 / 已加载 0 个会话'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folders-empty' -and $_.text -eq '这个文件夹暂无会话'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folders-filter-empty'}).Count -eq 0}
Step 'Click' '43-directory' 'folders-back';Wait '44-directory' 'folder-open-1';Step 'Click' '45-main' 'folders-back';Wait '46-main' 'open-global-search';Reveal '47-source-row' 'chat-row-8';Step 'Click' '48-source' 'chat-row-8';Wait '49-source-draft' '' '^Filter_native_source$'
Check 'Source draft remains intact through query, clear, paging, refresh and protected filtering' '49-source-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Filter_native_source'}).Count -eq 1}
Step 'Click' '50-main' 'chat-back';Reveal '51-other-row' 'chat-row-1' $true;Step 'Click' '52-other' 'chat-row-1';Wait '53-other-draft' '' '^Filter_native_other$'
Check 'The independent other-chat draft also remains intact' '53-other-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Filter_native_other'}).Count -eq 1}
Finish-Report 'UI-only local filtering of synced folder names or loaded member titles, explicit shown/loaded counts, case-insensitive match, distinct filter-empty versus actual empty, clear, retained filter across explicit paging, refresh reset, fresh filtered target navigation, conservative protected source retained even when all rows filtered out and released on directory, two drafts. Rounded card visuals require actual screenshot inspection. No new remote search, folder management, account/server, microphone/clipboard or physical/ARM runtime.'
