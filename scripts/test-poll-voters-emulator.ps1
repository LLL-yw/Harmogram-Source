#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/poll-voters-0.91.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.91.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Reveal([string]$label,[string]$id,[bool]$up=$false){
 for($attempt=0;$attempt -lt 18;$attempt++){
  Step 'Dump' "$label-$attempt";$n=Nodes "$label-$attempt";if($n|Where-Object {$_.id -eq $id -and $_.visible -eq 'true'}){return}
  if($n|Where-Object {$_.text -eq '加载更多会话' -and $_.visible -eq 'true' -and $_.enabled -eq 'true'}){Step 'Click' "$label-more-$attempt" '' '加载更多会话';continue}
  $list=$n|Where-Object {$_.type -in @('List','Scroll') -and $_.visible -eq 'true' -and $_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'}|Sort-Object -Property @{Expression={if($_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){[int]$Matches[4]-[int]$Matches[2]}else{0}}} -Descending|Select-Object -First 1
  if(!$list -or $list.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw 'Observed scroll list missing'}
  $x=[int](([int]$Matches[1]+[int]$Matches[3])/2);$top=[int]$Matches[2];$height=[int]$Matches[4]-$top;$high=[int]($top+$height*0.25);$low=[int]($top+$height*0.72)
  $goUp=$up
  if($id -match '^poll-(?:question|total|results-hidden|open|readonly|voters-open)-12-(\d+)$'){
    $targetPoll=[long]$Matches[1]
    $visiblePolls=@($n|Where-Object {$_.visible -eq 'true' -and $_.id -match '^poll-card-12-(\d+)$'}|ForEach-Object {if($_.id -match '^poll-card-12-(\d+)$'){[long]$Matches[1]}})
    if($visiblePolls.Count){$minimum=($visiblePolls|Measure-Object -Minimum).Minimum;$maximum=($visiblePolls|Measure-Object -Maximum).Maximum;if($targetPoll -lt $minimum){$goUp=$true}elseif($targetPoll -gt $maximum){$goUp=$false}}
    $targetCard=$n|Where-Object {$_.id -eq "poll-card-12-$targetPoll" -and $_.visible -eq 'true'}|Select-Object -First 1
    if($targetCard -and $targetCard.origBounds -match '^\[(\d+),(-?\d+)\]\[(\d+),(-?\d+)\]$'){
      $cardTop=[int]$Matches[2];$cardBottom=[int]$Matches[4]
      if($cardTop -lt $top){$goUp=$true}elseif($cardBottom -gt ($top+$height)){$goUp=$false}
    }
  }
  if($goUp){& $hdcPath -t $Device shell uitest uiInput swipe $x $high $x $low 600|Out-Null}else{& $hdcPath -t $Device shell uitest uiInput swipe $x $low $x $high 600|Out-Null}
 };throw "Unavailable: $id"
}

function Dismiss-Keyboard([string]$label){Step 'Dump' "$label-keyboard" '' '' '';if((Nodes "$label-keyboard")|Where-Object {$_.bundleName -eq 'com.huawei.hmos.inputmethod' -and $_.visible -eq 'true'}){Step 'Back' "$label-dismiss"}}
Start-App
Step 'Click' '03-other' 'chat-row-1';Input-Field '04-other' '' 'Voters_other_draft' 'TextArea';Dismiss-Keyboard '04';Step 'Click' '05-list' 'chat-back';Reveal '06-source-row' 'chat-row-12';Step 'Click' '07-source' 'chat-row-12';Input-Field '08-source-draft' '' 'Voters_source_draft' 'TextArea';Dismiss-Keyboard '08';Reveal '09-anonymous-card' 'poll-total-12-104857600' $true;Step 'Dump' '10-anonymous'
Check 'The visible anonymous poll has no voter-list entry' '10-anonymous' {param($n) @($n|Where-Object {$_.id -eq 'poll-total-12-104857600' -and $_.visible -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-voters-open-12-104857600'}).Count -eq 0}
Reveal '11-public-entry' 'poll-voters-open-12-209715200';Step 'Click' '12-open' 'poll-voters-open-12-209715200';Wait '13-options' 'poll-voters-option-2'
Check 'The panel explicitly labels synthetic identities and requests no initial option list' '13-options' {param($n) @($n|Where-Object {$_.id -eq 'poll-voters-demo' -and $_.text -match '合成'}).Count -eq 1 -and @($n|Where-Object {$_.id -like 'poll-voter-name-*'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'poll-voters-count'}).Count -eq 0}
Check 'Public options retain their server display order while exposing the original option IDs' '13-options' {param($n) $ordered=@($n|Where-Object {$_.id -match '^poll-voters-option-[012]$'}|Sort-Object -Property @{Expression={if($_.origBounds -match '^\[(-?\d+),'){[int]$Matches[1]}else{9999}}});($ordered.id -join ',') -eq 'poll-voters-option-2,poll-voters-option-0,poll-voters-option-1' -and ($ordered.text -join ',') -eq '电脑,手机,平板'}
Step 'Click' '14-computer' 'poll-voters-option-2';Wait '15-computer-page' 'poll-voters-count' '^已加载 2 位 · 上次查询约 3 位$'
Check 'Selecting computer loads exactly its first two named users and keeps pagination available' '15-computer-page' {param($n) @($n|Where-Object {$_.id -like 'poll-voter-name-user:*'}).Count -eq 2 -and @($n|Where-Object {$_.id -eq 'poll-voters-more' -and $_.enabled -eq 'true'}).Count -eq 1}
Capture 'voters-first-page';Step 'Click' '16-more-computer' 'poll-voters-more';Wait '17-computer-chat' 'poll-voters-count' '^已加载 3 位 · 上次查询约 3 位$'
Check 'A short second page adds a chat identity and retains existing named users without duplication' '17-computer-chat' {param($n) @($n|Where-Object {$_.id -eq 'poll-voter-name-chat:2' -and $_.text}).Count -eq 1 -and @($n|Where-Object {$_.id -like 'poll-voter-name-user:*'}).Count -eq 2 -and @($n|Where-Object {$_.text -eq '聊天身份'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-voters-more'}).Count -eq 1}
Capture 'voters-chat-identity';Step 'Click' '18-empty-computer' 'poll-voters-more';Wait '19-computer-end' 'poll-voters-end'
Check 'Only an empty continuation ends the query, preserving all three identities' '19-computer-end' {param($n) @($n|Where-Object {$_.id -eq 'poll-voters-count' -and $_.text -eq '已加载 3 位 · 上次查询约 3 位'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-voters-more'}).Count -eq 0}
Step 'Click' '20-phone' 'poll-voters-option-0';Wait '21-phone-reset' 'poll-voters-count' '^已加载 2 位 · 上次查询约 4 位$'
Check 'Changing options resets pagination and removes identities belonging only to the previous option' '21-phone-reset' {param($n) @($n|Where-Object {$_.id -eq 'poll-voter-name-chat:2'}).Count -eq 0 -and @($n|Where-Object {$_.id -like 'poll-voter-name-user:*'}).Count -eq 2}
Step 'Click' '22-more-phone' 'poll-voters-more';Wait '23-phone-complete' 'poll-voters-count' '^已加载 4 位 · 上次查询约 4 位$'
Check 'The phone option can load its independent second page, including the synthetic blocked user' '23-phone-complete' {param($n) @($n|Where-Object {$_.id -eq 'poll-voter-name-user:1004' -and $_.text -match '屏蔽用户'}).Count -eq 1 -and @($n|Where-Object {$_.id -like 'poll-voter-name-user:*'}).Count -eq 4}
Step 'Click' '24-refresh' 'poll-voters-refresh';Wait '25-fresh-options' 'poll-voters-option-2'
Check 'Explicit refresh discards names, counts and the selected-option query instead of replaying it' '25-fresh-options' {param($n) @($n|Where-Object {$_.id -like 'poll-voter-name-*' -or $_.id -eq 'poll-voters-count' -or $_.id -eq 'poll-voters-more' -or $_.id -eq 'poll-voters-end'}).Count -eq 0}
Capture 'voters-refreshed';Step 'Click' '26-tablet' 'poll-voters-option-1';Wait '27-tablet-page' 'poll-voters-count' '^已加载 2 位 · 上次查询约 3 位$'
Step 'Home' '28-home' '' '' ''; & $hdcPath -t $Device shell aa start -b com.example.harmogram -a EntryAbility|Out-Null;Wait '29-resume' 'chat-back'
Check 'Backgrounding clears the identity panel and resumes the source chat with its exact draft' '29-resume' {param($n) @($n|Where-Object {$_.id -eq 'poll-voters-count' -or $_.id -like 'poll-voter-name-*' -or $_.id -eq 'poll-voters-back'}).Count -eq 0 -and @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Voters_source_draft'}).Count -eq 1}
Reveal '30-reopen-entry' 'poll-voters-open-12-209715200';Step 'Click' '31-reopen' 'poll-voters-open-12-209715200';Wait '32-reopened' 'poll-voters-option-2'
Check 'Reopening after background starts with no prior identities and no prior option selection' '32-reopened' {param($n) @($n|Where-Object {$_.id -like 'poll-voter-name-*' -or $_.id -eq 'poll-voters-count'}).Count -eq 0}
Step 'Click' '33-back-source' 'poll-voters-back';Step 'Click' '34-list' 'chat-back';Reveal '35-other-row' 'chat-row-1' $true;Step 'Click' '36-other' 'chat-row-1';Wait '37-other-preserved' '' '^Voters_other_draft$'
Check 'Read-only voter pagination and lifecycle leave the unrelated chat draft intact' '37-other-preserved' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Voters_other_draft'}).Count -eq 1}
Finish-Report 'Public synthetic poll voters by original zero-based option indices in server display order, explicit option choice, short-page pagination through an empty end page, user/chat identities, separate option lists, refresh and background clearing, two preserved drafts. Approximate total count is labelled, no vote/send/close action. Permission revocation, stale/live/deletion/auth races, 200 identities/1000 returned rows cap, duplicate offsets and malformed responses core-tested only. No real Telegram server, microphone/clipboard, physical device or ARM64 runtime.'
