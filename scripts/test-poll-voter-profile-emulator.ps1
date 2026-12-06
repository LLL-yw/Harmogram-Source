#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/poll-voter-profile-0.94.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.94.0')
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
function Open-Voters([string]$label){Reveal "$label-entry" 'poll-voters-open-12-209715200';Step 'Click' "$label-open" 'poll-voters-open-12-209715200';Wait $label 'poll-voters-option-0'}
Start-App
Step 'Click' '03-other' 'chat-row-1';Input-Field '04-other' '' 'Voter_profile_other' 'TextArea';Dismiss-Keyboard '04';Step 'Click' '05-list' 'chat-back';Reveal '06-source-row' 'chat-row-12';Step 'Click' '07-source' 'chat-row-12';Input-Field '08-source-draft' '' 'Voter_profile_source' 'TextArea';Dismiss-Keyboard '08';Open-Voters '09-panel';Step 'Click' '10-phone' 'poll-voters-option-0';Wait '11-loaded' 'poll-voters-count' '^已加载 2 位 · 上次查询约 4 位$'
Check 'Only loaded user identities receive explicit profile actions in the public voter list' '11-loaded' {param($n) @($n|Where-Object {$_.id -match '^poll-voter-profile-user:(1001|1002)$' -and $_.enabled -eq 'true' -and $_.visible -eq 'true'}).Count -eq 2 -and @($n|Where-Object {$_.id -like 'poll-voter-profile-chat:*'}).Count -eq 0}
Check 'Vote dates use the consistent local year-month-day and hour-minute display' '11-loaded' {param($n) @($n|Where-Object {$_.id -match '^poll-voter-date-user:(1001|1002)$' -and $_.text -match '^投票时间：\d{4}-\d{2}-\d{2} \d{2}:\d{2}$'}).Count -eq 2}
Capture 'voter-profile-list';Step 'Click' '12-first-profile' 'poll-voter-profile-user:1001';Wait '13-first-user' '' '^@alice_demo$';Step 'Dump' '14-first-identity'
Check 'The first voter opens the matching existing synthetic profile with its verification marker and no retained voter panel' '14-first-identity' {param($n) @($n|Where-Object {$_.text -eq '@alice_demo'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'peer-verified' -and $_.text -eq '✓ Telegram 已认证'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq '演示'}).Count -ge 1 -and @($n|Where-Object {$_.id -eq 'poll-voters-back'}).Count -eq 0}
Capture 'voter-profile-verified';Step 'Click' '15-first-back' 'social-back';Wait '16-source-return' 'chat-back'
Check 'Returning from the first profile preserves the source chat draft without opening a different chat' '16-source-return' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Voter_profile_source'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'poll-voters-back'}).Count -eq 0}
Open-Voters '17-reopen';Step 'Dump' '18-new-query'
Check 'Reopening the voter panel after profile navigation requires a fresh option choice and keeps no old names' '18-new-query' {param($n) @($n|Where-Object {$_.id -eq 'poll-voters-count' -or $_.id -like 'poll-voter-name-*'}).Count -eq 0}
Step 'Click' '19-phone' 'poll-voters-option-0';Wait '20-second-list' 'poll-voters-count' '^已加载 2 位 · 上次查询约 4 位$';Step 'Click' '21-second-profile' 'poll-voter-profile-user:1002';Wait '22-second-user' '' '^@bob_demo$';Step 'Dump' '23-second-identity'
Check 'The second voter keeps the matching user identity and existing scam and fake warning markers' '23-second-identity' {param($n) @($n|Where-Object {$_.text -eq '@bob_demo'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'peer-scam' -and $_.text -eq 'Telegram 标记：诈骗'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'peer-fake' -and $_.text -eq 'Telegram 标记：假冒'}).Count -eq 1}
Capture 'voter-profile-warnings';Step 'Click' '24-second-back' 'social-back';Wait '25-source-restored' 'chat-back'
Check 'The source draft survives both identity views without a contact or message confirmation' '25-source-restored' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Voter_profile_source'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'social-notice' -and $_.text -match '已添加联系人'}).Count -eq 0}
Step 'Click' '26-list' 'chat-back';Reveal '27-other-row' 'chat-row-1' $true;Step 'Click' '28-other' 'chat-row-1';Wait '29-other-preserved' '' '^Voter_profile_other$'
Check 'The unrelated chat draft survives voter queries and both profile navigations' '29-other-preserved' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Voter_profile_other'}).Count -eq 1}
Finish-Report 'Explicit public-voter user profile actions, consistent local timestamp display, exact synthetic users1001/1002, existing verification and scam/fake warnings, closing/reopening clears prior voter selection, two drafts. Read-only preparation rechecks source permission and binds loaded user IDs; authority/live/close/background races, forged/chat identity keys, exclusive operations and no-contact/send mutations core-tested only. Native test only views profiles; no contact or message actions, real Telegram account/server, microphone/clipboard, physical device or ARM64 runtime.'
