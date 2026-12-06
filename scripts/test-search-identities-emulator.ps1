#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/search-identities-0.59.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.59.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Search([string]$label,[string]$query){Step 'Click' "$label-clear" 'message-search-clear';Input-Field "$label-query" 'message-search-input' $query;Step 'Click' "$label-submit" 'message-search-submit'}
Start-App
Step 'Click' '03-source' 'chat-row-1';Input-Field '04-source-draft' '' 'Search_identity_source' 'TextArea';Step 'Click' '05-source-back' 'chat-back'
Step 'Click' '06-search' 'open-global-search'
Step 'Click' '07-kind-options' 'search-kind';Step 'Click' '08-kind-audio' '' '音乐';Step 'Click' '09-search-audio' 'message-search-submit'
Wait '10-audio-results' 'message-search-count' '^2 条已加载.*2 条'
Check 'Empty-keyword music search retains both results with their basic-group headings' '10-audio-results' {param($n) @($n|Where-Object {$_.id -eq 'search-chat-title-2'}).Count -eq 2 -and @($n|Where-Object {$_.id -eq 'search-chat-identity-2'}).Count -eq 0}
Search '11-warning-message' '群身份'
Wait '12-warning-message' 'search-result-10-104857600'
Wait '13-message-identity' 'search-chat-identity-10' '^Telegram 标记：诈骗、假冒$'
Check 'A message result labels the actual source group rather than its verified sender' '13-message-identity' {param($n) @($n|Where-Object {$_.id -eq 'search-chat-title-10' -and $_.text -eq '身份标记 · 演示'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'group-avatar-badge-10' -and $_.text -eq '!'}).Count -eq 1}
Wait '14-message-photo' 'group-avatar-photo-ready-10'
Check 'Message search source headings decode the group photo without replacing the warning' '14-message-photo' {param($n) @($n|Where-Object {$_.id -eq 'search-chat-identity-10' -and $_.text -match '诈骗、假冒'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'group-avatar-badge-10' -and $_.text -eq '✓'}).Count -eq 0}
Capture 'message-source-identity'
Step 'Click' '15-chat-mode' 'search-mode-chats'
Search '16-channel' '只读频道'
Wait '17-channel-identity' 'search-chat-identity-5' '^Telegram 已认证频道$'
Check 'Known channel discovery shows its channel certification' '17-channel-identity' {param($n) @($n|Where-Object {$_.id -eq 'discovery-result-5'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'group-avatar-badge-5' -and $_.text -eq '✓'}).Count -eq 1}
Wait '18-channel-photo' 'group-avatar-photo-ready-5'
Check 'Channel discovery uses the decoded channel photo' '18-channel-photo' {param($n) @($n|Where-Object {$_.id -eq 'group-avatar-photo-ready-5'}).Count -eq 1}
Capture 'discovery-channel-identity'
Search '19-warning-group' '身份'
Wait '20-warning-group' 'search-chat-identity-10' '^Telegram 标记：诈骗、假冒$'
Check 'Group discovery gives warning precedence over contradictory verification' '20-warning-group' {param($n) @($n|Where-Object {$_.id -eq 'group-avatar-badge-10' -and $_.text -eq '!'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'group-avatar-badge-10' -and $_.text -eq '✓'}).Count -eq 0}
Search '21-private-user' '周末计划'
Wait '22-private-user' 'search-chat-identity-4' '^Telegram 标记：诈骗、假冒$'
Check 'Private-user discovery uses user identity and clears group badges from old results' '22-private-user' {param($n) @($n|Where-Object {$_.id -eq 'user-avatar-badge-1002' -and $_.text -eq '!'}).Count -eq 1 -and @($n|Where-Object {$_.id -like 'group-avatar-badge-*'}).Count -eq 0}
Search '23-basic-group' '鸿蒙开发'
Wait '24-basic-group' 'discovery-result-2'
Check 'A basic group does not inherit a channel or user certification' '24-basic-group' {param($n) @($n|Where-Object {$_.id -eq 'search-chat-identity-2' -or $_.id -eq 'group-avatar-badge-2'}).Count -eq 0}
Search '25-public' 'Harmogram'
Wait '26-public-channel' 'discovery-result-7'
Check 'Public results remain identified as public discovery before any join action' '26-public-channel' {param($n) @($n|Where-Object {$_.text -eq '公开搜索 · 频道'}).Count -ge 1}
Step 'Click' '27-public-preview' 'discovery-result-7'
Wait '28-public-confirmation' 'social-confirm-join'
Check 'Opening a public result still requires explicit join confirmation' '28-public-confirmation' {param($n) @($n|Where-Object {$_.id -eq 'social-confirm-join'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq '已加入'}).Count -eq 0}
Step 'Click' '29-cancel-preview' 'social-back'
Wait '30-discovery-restored' 'message-search-input' '^Harmogram$'
Check 'Cancelling public preview restores its search without joining' '30-discovery-restored' {param($n) @($n|Where-Object {$_.id -eq 'discovery-result-7'}).Count -eq 1}
Search '31-empty' 'No_search_identity_fixture'
Wait '32-empty' 'discovery-empty'
Check 'A new empty query result clears all previous identity cards' '32-empty' {param($n) @($n|Where-Object {$_.id -like 'search-chat-identity-*'}).Count -eq 0}
Step 'Click' '33-search-back' 'search-back';Wait '34-list' 'chat-row-1';Step 'Click' '35-source' 'chat-row-1';Wait '36-source-draft' '' '^Search_identity_source$'
Check 'Identity and discovery searches preserve the source-chat draft' '36-source-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Search_identity_source'}).Count -eq 1}
Finish-Report 'Synthetic source-chat identities in message and chat discovery, actual group/channel photo decode, warning/certification and private/basic-group isolation, music filter results, public preview/cancel without joining and source draft. Metadata concurrency/stale/TTL/auth races core-tested. No actual Telegram identity verification or real account.'
