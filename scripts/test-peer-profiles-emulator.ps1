#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/peer-profiles-0.39.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.39.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Reveal-Fact([string]$label,[string]$id){
  for($attempt=0;$attempt -lt 5;$attempt++){
    Step 'Dump' "$label-$attempt"
    if(Nodes "$label-$attempt"|Where-Object {$_.id -eq $id -and $_.visible -eq 'true'}){Copy-Item "$outputPath/$label-$attempt.json" "$outputPath/$label.json";return}
    Step 'Swipe' "$label-scroll-$attempt"
  };throw "Profile fact not visible: $id"
}
Start-App
Step 'Click' '03-source' 'chat-row-4'
Input-Field '04-source-draft' '' 'Peer_draft_stays' 'TextArea'
Step 'Back' '05-dismiss-keyboard'
Step 'Click' '06-marked-profile' 'open-user-profile'
Wait '07-marked' 'peer-scam'
Check 'Typed scam and fake metadata are both shown without a Telegram verification badge' '07-marked' {param($n) @($n|Where-Object {$_.id -eq 'peer-scam' -and $_.text -eq 'Telegram 标记：诈骗'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'peer-fake' -and $_.text -eq 'Telegram 标记：假冒'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'peer-verified'}).Count -eq 0}
Check 'Identity warnings appear before the peer chat action' '07-marked' {param($n) $warning=$n|Where-Object {$_.id -eq 'peer-scam'}|Select-Object -First 1; $button=$n|Where-Object {$_.id -eq 'social-start-chat'}|Select-Object -First 1; $a=$warning.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'; $wy=if($a){[int]$Matches[2]}else{99999}; $b=$button.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'; $by=if($b){[int]$Matches[2]}else{-1}; $a -and $b -and $wy -lt $by}
Wait '08-online' 'peer-presence' '^在线$'
Check 'A live server online status is rendered while its expiry remains valid' '08-online' {param($n) @($n|Where-Object {$_.id -eq 'peer-presence' -and $_.text -eq '在线'}).Count -eq 1}
Capture 'marked-profile-online'
Wait '09-online-expired' 'peer-presence' '^在线状态待更新$'
Check 'Online expiry updates the view without inventing an offline timestamp' '09-online-expired' {param($n) @($n|Where-Object {$_.id -eq 'peer-presence' -and $_.text -eq '在线状态待更新'}).Count -eq 1}
Reveal-Fact '10-restriction' 'peer-restriction'
Check 'Server restriction text is shown as supplied metadata' '10-restriction' {param($n) @($n|Where-Object {$_.id -eq 'peer-restriction' -and $_.text -eq '访问限制：离线演示限制说明'}).Count -eq 1}
Reveal-Fact '11-marked-bio' 'peer-bio'
Check 'Full profile bio belongs to the marked peer' '11-marked-bio' {param($n) @($n|Where-Object {$_.id -eq 'peer-bio' -and $_.text -eq '阿明的合成资料简介 · 标记与状态均为测试数据'}).Count -eq 1}
Step 'Back' '12-chat'
Wait '13-source-draft' '' '^Peer_draft_stays$'
Check 'Closing detailed peer facts keeps the original chat draft' '13-source-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Peer_draft_stays'}).Count -eq 1}
Step 'Click' '14-list' 'chat-back'
Step 'Click' '15-contacts' 'open-contacts'
Wait '16-contact' 'contacts-user-1003'
Step 'Click' '17-ordinary-profile' 'contacts-user-1003'
Wait '18-offline' 'peer-presence' '^最近上线：'
Check 'An exact offline time is displayed only for the explicit offline status' '18-offline' {param($n) @($n|Where-Object {$_.id -eq 'peer-presence' -and $_.text -match '^最近上线：\d{4}-\d{2}-\d{2} \d{2}:\d{2}$'}).Count -eq 1 -and @($n|Where-Object {$_.id -in @('peer-verified','peer-third-party','peer-premium','peer-scam','peer-fake')}).Count -eq 0}
Reveal-Fact '19-unknown-birth-year' 'peer-birthday'
Check 'Birthdate with unknown year shows month and day without inferring an age or year' '19-unknown-birth-year' {param($n) @($n|Where-Object {$_.id -eq 'peer-birthday' -and $_.text -eq '生日：8 月 18 日'}).Count -eq 1}
Capture 'ordinary-peer-facts'
Step 'Back' '20-contacts'
Wait '21-contact-list' 'contacts-query'
Step 'Back' '22-main-list'
Wait '23-list-ready' 'open-global-search'
Step 'Click' '24-demo-scan' '' '扫码加好友'
Wait '25-scan' 'social-link-input'
Step 'Click' '26-synthetic-contact-code' '' '演示联系人码'
Wait '27-verified' 'peer-verified'
Check 'Telegram verification, third-party marker and Premium are distinct fields and labels' '27-verified' {param($n) @($n|Where-Object {$_.id -eq 'peer-verified' -and $_.text -eq '✓ Telegram 已认证'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'peer-third-party' -and $_.text -eq '第三方验证标记'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'peer-premium' -and $_.text -eq 'Premium'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'peer-scam'}).Count -eq 0}
Capture 'verified-profile-identity'
Reveal-Fact '28-approximate-presence' 'peer-presence'
Check 'Approximate last-seen status preserves the privacy explanation and does not create an exact time' '28-approximate-presence' {param($n) @($n|Where-Object {$_.id -eq 'peer-presence' -and $_.text -eq '最近在线'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'peer-presence-privacy' -and $_.text -eq '精确上线时间受你当前的隐私设置影响'}).Count -eq 1}
Reveal-Fact '29-verified-bio' 'peer-bio'
Check 'Changing profiles never retains the previous peers bio or warning flags' '29-verified-bio' {param($n) @($n|Where-Object {$_.id -eq 'peer-bio' -and $_.text -eq '小雨的合成资料简介 · 仅用于离线界面验证'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'peer-fake'}).Count -eq 0}
Reveal-Fact '30-known-birth-year' 'peer-birthday'
Check 'Known birth year is displayed as provided without an age calculation' '30-known-birth-year' {param($n) @($n|Where-Object {$_.id -eq 'peer-birthday' -and $_.text -eq '生日：2000 年 2 月 29 日'}).Count -eq 1}
Reveal-Fact '31-third-party-source' 'peer-verification-bot'
Check 'Third-party source is separately attributed to the matching bot rather than Telegram' '31-third-party-source' {param($n) @($n|Where-Object {$_.id -eq 'peer-verification-bot' -and $_.text -eq '第三方验证来源：机器人 ID 9001'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'peer-verification-description' -and $_.text -eq '离线合成的第三方验证说明'}).Count -eq 1}
Capture 'third-party-profile-facts'
Reveal-Fact '32-refresh-control' 'peer-refresh'
Step 'Click' '33-refresh' 'peer-refresh'
Wait '34-refreshed' 'peer-bio' '^小雨的合成资料简介'
Check 'Explicit profile refresh retains its own data and enables another refresh without a stale error' '34-refreshed' {param($n) @($n|Where-Object {$_.id -eq 'peer-refresh' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'peer-error'}).Count -eq 0}
Step 'Back' '35-scan-again'
Wait '36-scan-preserved' 'social-link-input'
Step 'Back' '37-list-again'
Wait '38-final-list' 'open-global-search'
Step 'Click' '39-source-again' 'chat-row-4'
Wait '40-final-draft' '' '^Peer_draft_stays$'
Check 'Contact and scan profiles preserve the original draft through all return levels' '40-final-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Peer_draft_stays'}).Count -eq 1}
Finish-Report 'Native synthetic user scam/fake/verified/third-party/Premium labels, warning order, live online expiry, offline and approximate presence privacy, bio/birthday/source attribution, explicit refresh, profile isolation and chat-draft navigation. Unknown/deleted user action gates and UTF-16 initials core-tested only. No real account identity or status verified.'
