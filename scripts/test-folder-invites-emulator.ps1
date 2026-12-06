#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/folder-invites-0.136.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.136.0')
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

Start-App
Step 'Click' '03-other' 'chat-row-1';Input-Field '04-other-draft' '' 'Invite_native_other' 'TextArea';Step 'Click' '05-main' 'chat-back'
Step 'Click' '06-source' 'chat-row-4';Input-Field '07-source-draft' '' 'Invite_native_source' 'TextArea';Step 'Click' '08-main' 'chat-back'
Step 'Click' '09-folders' 'open-chat-folders';Wait '10-catalog' 'folder-open-1';Step 'Click' '11-work' 'folder-open-1';Wait '12-work' 'folder-chat-8';Step 'Click' '13-work-rules' 'folder-rules-toggle';Step 'Dump' '14-work-rules'
Check 'Ordinary folders do not offer shared invite links' '14-work-rules' {param($n) @($n|Where-Object {$_.id -eq 'folder-invites-open'}).Count -eq 0}
Step 'Click' '15-catalog' 'folders-back';Wait '16-catalog' 'folder-open-2';Step 'Click' '17-shared' 'folder-open-2';Wait '18-shared-members' 'folder-chat-12';Step 'Click' '19-shared-rules' 'folder-rules-toggle';Reveal '20-shared-entry' 'folder-invites-open';Step 'Dump' '21-shared-entry'
Check 'A shareable folder offers the independent current-account link reader' '21-shared-entry' {param($n) @($n|Where-Object {$_.id -eq 'folder-invites-open' -and $_.enabled -eq 'true'}).Count -eq 1}
Step 'Click' '22-open-links' 'folder-invites-open';Wait '23-list' 'folder-invites-count'
Check 'The reader shows named and unnamed links with exact associated chat counts' '23-list' {param($n) @($n|Where-Object {$_.id -in @('folder-invites-name-1','folder-invites-name-2')}).Count -eq 2 -and @($n|Where-Object {$_.id -eq 'folder-invites-name-2' -and $_.text -eq '未命名链接'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-invites-associated-1' -and $_.text -eq '2 个关联会话'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-invites-associated-2' -and $_.text -eq '1 个关联会话'}).Count -eq 1}
Check 'Opaque URLs are absent until explicit detail selection' '23-list' {param($n) @($n|Where-Object {$_.id -eq 'folder-invites-url' -or $_.text -match 'https://t.me/addlist/'}).Count -eq 0}
Check 'The initial unprotected complete source range releases temporary loading protection' '23-list' {param($n) @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 0}
Check 'The first link is top-aligned directly below the count rather than centered in the remaining screen' '23-list' {param($n)
 $first=$n|Where-Object {$_.id -eq 'folder-invites-detail-1'}|Select-Object -First 1
 $count=$n|Where-Object {$_.id -eq 'folder-invites-count'}|Select-Object -First 1
 $firstBounds=[regex]::Match($first.bounds,'^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$')
 $countBounds=[regex]::Match($count.bounds,'^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$')
 $gap=[int]$firstBounds.Groups[2].Value-[int]$countBounds.Groups[4].Value
 $firstBounds.Success -and $countBounds.Success -and $first.bounds -eq $first.origBounds -and $gap -ge 0 -and $gap -le 160
}
Capture 'folder-invites-list'
Input-Field '24-query' 'folder-invites-query' 'NoInviteMatch';& $hdcPath -t $Device shell uitest uiInput keyEvent 2054|Out-Null;Wait '25-filter-empty' 'folder-invites-filter-empty'
Check 'Name filtering handles an empty match without inventing a link or URL' '25-filter-empty' {param($n) @($n|Where-Object {$_.id -match '^folder-invites-detail-' -or $_.id -eq 'folder-invites-url'}).Count -eq 0}
Capture 'folder-invites-filter-empty';Step 'Click' '26-clear' 'folder-invites-clear';Wait '27-restored' 'folder-invites-detail-1'
Check 'Clearing the query restores both account-owned fixture links' '27-restored' {param($n) @($n|Where-Object {$_.id -match '^folder-invites-detail-'}).Count -eq 2}
Step 'Click' '28-detail' 'folder-invites-detail-1';Wait '29-detail' 'folder-invites-url'
Check 'Explicit detail names the selected link after a fresh complete read' '29-detail' {param($n) @($n|Where-Object {$_.id -eq 'folder-invites-url' -and $_.text -eq 'https://t.me/addlist/HarmogramSyntheticA'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-invites-selected-name' -and $_.text -eq '兴趣小组 · 演示'}).Count -eq 1}
Check 'Only selected associations are shown, with token screen protection applied' '29-detail' {param($n) @($n|Where-Object {$_.id -in @('folder-invites-chat-12','folder-invites-chat-14')}).Count -eq 2 -and @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 1}
Check 'The URL is plain nonclickable text without a create/edit/delete/share action' '29-detail' {param($n) @($n|Where-Object {$_.id -eq 'folder-invites-url' -and $_.clickable -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.id -match '^folder-invites-(create|edit|delete|share|copy|open-url)$'}).Count -eq 0}
Capture 'folder-invites-detail-protected';Step 'Click' '30-back-list' 'folder-invites-back';Wait '31-list-returned' 'folder-invites-count'
Check 'Returning to the list erases the token and detail associations' '31-list-returned' {param($n) @($n|Where-Object {$_.id -eq 'folder-invites-url' -or $_.id -match '^folder-invites-chat-'}).Count -eq 0}
Check 'Protection remains latched for the surface after a token has been rendered' '31-list-returned' {param($n) @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 1}
Capture 'folder-invites-return-protected';Step 'Click' '32-refresh' 'folder-invites-refresh';Wait '33-refreshed' 'folder-invites-count'
Check 'Refresh removes old detail without releasing the surface token protection latch' '33-refreshed' {param($n) @($n|Where-Object {$_.id -eq 'folder-invites-url'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 1}
Capture 'folder-invites-refresh-protected';Step 'Click' '34-back-members' 'folder-invites-back';Wait '35-members' 'folder-chat-12'
Check 'Closing the surface restores actual folder members and releases the token scope' '35-members' {param($n) @($n|Where-Object {$_.id -eq 'folder-invites-title' -or $_.id -eq 'screen-privacy-automatic'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'folder-chat-12'}).Count -eq 1}
Click-Visible '36-reopen' 'folder-invites-open' $true;Wait '37-reopened' 'folder-invites-count'
Check 'A genuinely new surface starts without a previous URL or protection latch' '37-reopened' {param($n) @($n|Where-Object {$_.id -eq 'screen-privacy-automatic' -or $_.id -eq 'folder-invites-url'}).Count -eq 0}
Capture 'folder-invites-reopened';Step 'Click' '38-unnamed' 'folder-invites-detail-2';Wait '39-unnamed-detail' 'folder-invites-url'
Check 'An unnamed link still has its own URL and exact one group association' '39-unnamed-detail' {param($n) @($n|Where-Object {$_.id -eq 'folder-invites-selected-name' -and $_.text -eq '未命名链接'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-invites-url' -and $_.text -eq 'https://t.me/addlist/HarmogramSyntheticB'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-invites-chat-12'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-invites-chat-9'}).Count -eq 0}
Capture 'folder-invites-unnamed-protected';Step 'Click' '40-back-list' 'folder-invites-back';Wait '41-list' 'folder-invites-count';Step 'Click' '42-members' 'folder-invites-back';Wait '43-members' 'folder-chat-12';Step 'Click' '44-catalog' 'folders-back';Wait '45-catalog' 'folder-open-1';Step 'Click' '46-main' 'folders-back';Wait '47-main' 'open-global-search'
Check 'Final Main contains no leaked reader, URL or automatic token protection' '47-main' {param($n) @($n|Where-Object {$_.id -eq 'folder-invites-title' -or $_.id -eq 'folder-invites-url' -or $_.id -eq 'screen-privacy-automatic'}).Count -eq 0}
Step 'Click' '48-source' 'chat-row-4';Wait '49-source' 'open-scheduled-messages'
Check 'Read-only invite browsing preserves the independent source draft' '49-source' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Invite_native_source'}).Count -eq 1}
Step 'Click' '50-back-main' 'chat-back';Click-Visible '51-other' 'chat-row-1' $true;Wait '52-other' 'open-scheduled-messages'
Check 'The other existing chat draft also survives without an outgoing message' '52-other' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Invite_native_other'}).Count -eq 1}
Step 'Click' '53-main' 'chat-back';Wait '54-final' 'open-global-search'
Check 'Native browsing remains explicitly marked as a synthetic demo' '54-final' {param($n) @($n|Where-Object {$_.text -eq '离线演示'}).Count -ge 1}
Capture 'folder-invites-main-final'
Finish-Report 'Read-only synthetic account-created shared-folder links: normal/shared entry gates, complete list and empty query, fresh selected URL/associated metadata, token privacy latch across list and refresh, release only on closing the surface, independent reentry, unnamed detail, two unchanged drafts. No link creation/edit/revocation/open/join/share/copy, real account/server/physical/ARM/microphone/clipboard operation; exact metadata races and bounds core-only.'
