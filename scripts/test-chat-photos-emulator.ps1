#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/chat-photos-0.58.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.58.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Reveal-Row([int]$id,[bool]$up=$false){
  for($attempt=0;$attempt -lt 8;$attempt++){
    Step 'Dump' "find-$id-$attempt"
    if(Nodes "find-$id-$attempt"|Where-Object {$_.id -eq "chat-row-$id" -and $_.visible -eq 'true'}){Copy-Item "$outputPath/find-$id-$attempt.json" "$outputPath/row-$id.json";return}
    if(Nodes "find-$id-$attempt"|Where-Object {$_.text -eq '加载更多会话' -and $_.visible -eq 'true' -and $_.enabled -eq 'true'}){Step 'Click' "more-$id-$attempt" '' '加载更多会话';continue}
    if($up){& $hdcPath -t $Device shell uitest uiInput swipe 700 900 700 2250 600|Out-Null}
    else{& $hdcPath -t $Device shell uitest uiInput swipe 700 2200 700 800 600|Out-Null}
  };throw "Chat $id not visible"
}
Start-App
Step 'Click' '03-source' 'chat-row-1'
Wait '04-source-ready' 'open-shared-media'
Input-Field '05-source-draft' '' 'Group_avatar_draft' 'TextArea'
Step 'Back' '06-keyboard'
Step 'Click' '07-list' 'chat-back'
Reveal-Row 5
Wait '08-channel-list-photo' 'group-avatar-photo-ready-5'
Check 'Channel list photo fires the actual native image completion callback' '08-channel-list-photo' {param($n) @($n|Where-Object {$_.id -eq 'group-avatar-photo-ready-5'}).Count -ge 1}
Check 'Channel list avatar displays its verified check' 'row-5' {param($n) @($n|Where-Object {$_.id -eq 'group-avatar-badge-5' -and $_.text -eq '✓' -and $_.visible -eq 'true'}).Count -eq 1}
Capture 'channel-list'
Step 'Click' '08-channel' 'chat-row-5'
Wait '09-channel-header' 'group-avatar-badge-5' '^✓$'
Wait '09-channel-header-photo' 'group-avatar-photo-ready-5'
Check 'Channel title renders the decoded channel photo' '09-channel-header-photo' {param($n) @($n|Where-Object {$_.id -eq 'group-avatar-photo-ready-5'}).Count -ge 1}
Check 'Channel title uses exactly one channel check' '09-channel-header' {param($n) @($n|Where-Object {$_.id -eq 'group-avatar-badge-5' -and $_.text -eq '✓'}).Count -eq 1}
Step 'Click' '10-channel-profile' '' '群资料'
Wait '10-channel-profile-photo' 'group-avatar-photo-ready-5'
Check 'Channel profile reuses the downloaded real image' '10-channel-profile-photo' {param($n) @($n|Where-Object {$_.id -eq 'group-avatar-photo-ready-5'}).Count -ge 1}
Wait '11-channel-profile' 'group-verified'
Check 'Profile hero avatar agrees with channel certification' '11-channel-profile' {param($n) @($n|Where-Object {$_.id -eq 'group-avatar-badge-5' -and $_.text -eq '✓'}).Count -eq 1}
Check 'Profile description has a separate readable card' '11-channel-profile' {param($n) @($n|Where-Object {$_.id -eq 'group-description' -and $_.text}).Count -eq 1}
Capture 'channel-profile-cards'
Step 'Back' '12-profile-back'
Step 'Click' '13-list' 'chat-back'
Reveal-Row 10
Wait '13-warning-list-photo' 'group-avatar-photo-ready-10'
Check 'Warning group list has its own decoded photo rather than the channel photo' '13-warning-list-photo' {param($n) @($n|Where-Object {$_.id -eq 'group-avatar-photo-ready-10'}).Count -ge 1}
Check 'Marked supergroup list uses warning instead of contradictory verification' 'row-10' {param($n) @($n|Where-Object {$_.id -eq 'group-avatar-badge-10' -and $_.text -eq '!'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'group-avatar-badge-10' -and $_.text -eq '✓'}).Count -eq 0}
Capture 'warning-list'
Step 'Click' '14-warning-chat' 'chat-row-10'
Wait '15-warning-header' 'group-avatar-badge-10' '^!$'
Wait '15-warning-header-photo' 'group-avatar-photo-ready-10'
Check 'Warning group title keeps the photo after navigation' '15-warning-header-photo' {param($n) @($n|Where-Object {$_.id -eq 'group-avatar-photo-ready-10'}).Count -ge 1}
Check 'Supergroup title preserves the warning' '15-warning-header' {param($n) @($n|Where-Object {$_.id -eq 'group-avatar-badge-10' -and $_.text -eq '!'}).Count -eq 1}
Check 'A verified user sender keeps its separate user badge' '15-warning-header' {param($n) @($n|Where-Object {$_.id -eq 'user-avatar-badge-1001' -and $_.text -eq '✓'}).Count -eq 1}
Capture 'warning-title-user-isolation'
Step 'Click' '16-warning-profile' '' '群资料'
Wait '17-warning-profile' 'group-fake'
Wait '17-warning-profile-photo' 'group-avatar-photo-ready-10'
Check 'Warning profile renders the photo together with its risk badge' '17-warning-profile-photo' {param($n) @($n|Where-Object {$_.id -eq 'group-avatar-photo-ready-10'}).Count -ge 1 -and @($n|Where-Object {$_.id -eq 'group-avatar-badge-10' -and $_.text -eq '!'}).Count -ge 1}
Check 'Warning hero and detailed scam/fake flags agree' '17-warning-profile' {param($n) @($n|Where-Object {$_.id -eq 'group-avatar-badge-10' -and $_.text -eq '!'}).Count -eq 1 -and @($n|Where-Object {$_.id -in @('group-scam','group-fake')}).Count -eq 2 -and @($n|Where-Object {$_.id -eq 'group-verified'}).Count -eq 0}
Capture 'warning-profile-cards'
Step 'Back' '18-profile-back'
Step 'Click' '19-list' 'chat-back'
Reveal-Row 2 $true
Check 'Basic group list does not inherit a channel badge' 'row-2' {param($n) @($n|Where-Object {$_.id -eq 'group-avatar-badge-2'}).Count -eq 0}
Step 'Click' '20-basic' 'chat-row-2'
Wait '21-basic-header' 'group-avatar-2'
Check 'A group without a photo keeps the initials fallback' '21-basic-header' {param($n) @($n|Where-Object {$_.id -like 'group-avatar-photo-*-2'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'group-avatar-2'}).Count -eq 1}
Check 'Basic group title displays an unmarked group avatar' '21-basic-header' {param($n) @($n|Where-Object {$_.id -eq 'group-avatar-2'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'group-avatar-badge-2'}).Count -eq 0}
Step 'Click' '22-list' 'chat-back'
Reveal-Row 4
Step 'Click' '23-user' 'chat-row-4'
Wait '24-user-header' 'user-avatar-badge-1002' '^!$'
Check 'Changing to private chat removes all group badges' '24-user-header' {param($n) @($n|Where-Object {$_.id -like 'group-avatar-badge-*'}).Count -eq 0}
Check 'Marked private user retains its own warning' '24-user-header' {param($n) @($n|Where-Object {$_.id -eq 'user-avatar-badge-1002' -and $_.text -eq '!'}).Count -eq 1}
Step 'Click' '25-list' 'chat-back'
Reveal-Row 1 $true
Step 'Click' '26-source' 'chat-row-1'
Wait '27-final-draft' '' '^Group_avatar_draft$'
Check 'List/title/profile navigation preserves the source draft' '27-final-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Group_avatar_draft'}).Count -eq 1}
$photoFiles=@()
foreach($photoItem in @(@{id=301;raw='photo-105.jpg'},@{id=302;raw='photo-106.jpg'})){
  $localName="chat-photo-$($photoItem.id).jpg"; $remotePath="/data/app/el2/100/base/com.example.harmogram/haps/entry/files/media-demo/$localName"
  & $hdcPath -t $Device file recv $remotePath "$outputPath/$localName"|Out-Null
  $originalHash=(Get-FileHash -LiteralPath "$workspacePath/entry/src/main/resources/rawfile/media-demo/$($photoItem.raw)" -Algorithm SHA256).Hash.ToLowerInvariant()
  $downloadedHash=(Get-FileHash -LiteralPath "$outputPath/$localName" -Algorithm SHA256).Hash.ToLowerInvariant()
  if($originalHash -cne $downloadedHash){throw 'Avatar download hash mismatch'}
  $photoFiles+=@{id=$photoItem.id;file=$localName;bytes=(Get-Item "$outputPath/$localName").Length;sha256=$downloadedHash;raw=$photoItem.raw;matched=$true}
}
$photoFiles|ConvertTo-Json -Depth 4|Set-Content -Encoding utf8 "$outputPath/photo-files.json"
$checks.Add(@{name='Both native downloaded avatar files match their original synthetic assets';passed=$true;evidence='photo-files.json'})
Finish-Report 'Native synthetic group/channel decoded photos in list/title/profile, unchanged certification/warning precedence, initials fallback and user isolation, source draft preserved; two sandbox image files match original asset hashes. Live photo changes and stale snapshots core-tested only. No real Telegram photo download, physical device or actual certification verified.'

