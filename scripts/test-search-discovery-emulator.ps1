#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/search-discovery-0.13.0-final-run5',[string]$Device='127.0.0.1:5557',[string]$Version='0.13.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Select-Option([string]$label,[string]$id,[string]$value){
  Step 'Click' "$label-options" $id
  Step 'Click' $label '' $value
}
Start-App
Step 'Click' '03-search' 'open-global-search'
Select-Option '04-audio' 'search-kind' '音乐'
Step 'Click' '05-audio-search' 'message-search-submit'
Wait '06-audio-results' 'message-search-count' '^2 条已加载.*2 条'
Check 'Empty keyword music filter finds both audio messages' '06-audio-results' {param($n) @($n|Where-Object {$_.id -like 'search-result-2-*'}).Count -eq 2 -and @($n|Where-Object {$_.text -match 'Harmogram 音乐测试'}).Count -eq 2}
Select-Option '07-photo' 'search-kind' '图片'
Check 'Changing the media filter removes previous results before searching' '07-photo' {param($n) @($n|Where-Object {$_.id -like 'search-result-*'}).Count -eq 0}
Step 'Click' '08-photo-search' 'message-search-submit'
Wait '09-photo-result' 'search-result-2-419430400'
Check 'Photo filter excludes video and audio messages' '09-photo-result' {param($n) @($n|Where-Object {$_.id -like 'search-result-*'}).Count -eq 1 -and @($n|Where-Object {$_.text -match '^图片样例：'}).Count -eq 1}
Capture 'photo-search'
Select-Option '10-video' 'search-kind' '视频'
Step 'Click' '11-video-search' 'message-search-submit'
Wait '12-video-result' 'search-result-2-524288000'
Check 'Video filter locates only the video fixture' '12-video-result' {param($n) @($n|Where-Object {$_.id -like 'search-result-*'}).Count -eq 1 -and @($n|Where-Object {$_.text -match '^视频样例：'}).Count -eq 1}
Select-Option '13-document' 'search-kind' '文件'
Step 'Click' '14-document-search' 'message-search-submit'
Wait '15-document-empty' 'message-search-empty'
Check 'A supported filter with no fixture has an explicit empty state' '15-document-empty' {param($n) @($n|Where-Object {$_.id -eq 'message-search-count' -and $_.text -match '^0 条已加载.*0 条'}).Count -eq 1}
Step 'Click' '16-reset' 'message-search-clear'
Input-Field '17-keyword' 'message-search-input' '欢迎'
Step 'Click' '18-expand' 'search-expand-filters'
Select-Option '19-groups' 'search-chat-type' '群聊'
Step 'Click' '20-group-search' 'message-search-submit'
Wait '21-group-results' 'message-search-count' '^2 条已加载.*2 条'
Check 'Group filter excludes private chat results' '21-group-results' {param($n) @($n|Where-Object {$_.id -like 'search-result-2-*' -or $_.id -like 'search-result-3-*'}).Count -eq 2 -and @($n|Where-Object {$_.id -like 'search-result-1-*' -or $_.id -like 'search-result-4-*'}).Count -eq 0}
Input-Field '22-invalid-date' 'search-end-date' '2026-02-30'
Step 'Click' '23-invalid-submit' 'message-search-submit'
Wait '24-date-error' 'message-search-error' '日期.*不存在'
Check 'Invalid calendar dates are rejected in the actual form' '24-date-error' {param($n) @($n|Where-Object {$_.id -like 'search-result-*'}).Count -eq 0}
Step 'Click' '25-reset' 'message-search-clear'
Input-Field '26-date-keyword' 'message-search-input' '欢迎'
Input-Field '27-date-bound' 'search-start-date' '2030-01-01'
Step 'Click' '28-date-search' 'message-search-submit'
Wait '29-date-empty' 'message-search-empty'
Check 'A future lower date bound excludes older matching messages' '29-date-empty' {param($n) @($n|Where-Object {$_.id -eq 'message-search-count' -and $_.text -match '^0 条已加载.*0 条'}).Count -eq 1}
Capture 'date-filters'
Step 'Click' '30-discovery-mode' 'search-mode-chats'
Check 'Discovery mode clears message results and exposes its own scope' '30-discovery-mode' {param($n) @($n|Where-Object {$_.id -eq 'search-scope' -and $_.text -ceq '已有聊天与公开搜索'}).Count -eq 1 -and @($n|Where-Object {$_.id -like 'search-result-*'}).Count -eq 0}
Input-Field '31-discovery-query' 'message-search-input' 'Harmogram'
Step 'Click' '32-discover' 'message-search-submit'
Wait '33-discovered' 'discovery-count' '^3 个聊天$'
Check 'Discovery combines an existing chat with public group and channel fixtures' '33-discovered' {param($n) @($n|Where-Object {$_.id -like 'discovery-result-*'}).Count -eq 3 -and @($n|Where-Object {$_.text -ceq '公开搜索 · 群聊'}).Count -eq 1 -and @($n|Where-Object {$_.text -ceq '公开搜索 · 频道'}).Count -eq 1}
Capture 'discovery-results'
Step 'Click' '34-group-preview' 'discovery-result-6'
Wait '35-group-preview-ready' 'social-confirm-join' '^确认加入群$'
Check 'Public group opens a preview with an explicit join action' '35-group-preview-ready' {param($n) @($n|Where-Object {$_.id -eq 'social-preview-title' -and $_.text -ceq 'Harmogram 公开讨论 · 演示'}).Count -eq 1 -and @($n|Where-Object {$_.type -eq 'TextArea'}).Count -eq 0}
Step 'Click' '36-cancel-preview' 'social-back'
Wait '37-search-restored' 'discovery-result-6'
Check 'Canceling a preview retains the discovery query and results' '37-search-restored' {param($n) @($n|Where-Object {$_.id -eq 'message-search-input' -and $_.text -ceq 'Harmogram'}).Count -eq 1 -and @($n|Where-Object {$_.id -like 'discovery-result-*'}).Count -eq 3}
Step 'Click' '38-channel-preview' 'discovery-result-7'
Wait '39-channel-preview-ready' 'social-confirm-join' '^确认订阅频道$'
Check 'Channel preview uses a subscription confirmation' '39-channel-preview-ready' {param($n) @($n|Where-Object {$_.id -eq 'social-preview-title' -and $_.text -ceq 'Harmogram 公告频道 · 演示'}).Count -eq 1}
Step 'Click' '40-cancel-channel' 'social-back'
Step 'Click' '41-clear-discovery' 'message-search-clear'
Input-Field '42-user-query' 'message-search-input' '@alice_demo'
Step 'Click' '43-user-search' 'message-search-submit'
Wait '44-user-result' 'discovery-result-11001'
Check 'Username discovery returns a public user separately from groups' '44-user-result' {param($n) @($n|Where-Object {$_.text -ceq '公开搜索 · 用户'}).Count -eq 1}
Step 'Click' '45-user-preview' 'discovery-result-11001'
Wait '46-user-profile' 'social-add-contact'
Check 'User discovery opens a profile before adding a contact or starting a chat' '46-user-profile' {param($n) @($n|Where-Object {$_.text -ceq '@alice_demo'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'social-start-chat'}).Count -eq 1 -and @($n|Where-Object {$_.text -ceq '已在 Telegram 联系人中'}).Count -eq 0}
Capture 'public-user-profile'
Step 'Click' '47-cancel-user' 'social-back'
Step 'Click' '48-clear-user' 'message-search-clear'
Input-Field '49-missing-query' 'message-search-input' 'No_such_public_fixture_0x13'
Step 'Click' '50-missing-search' 'message-search-submit'
Wait '51-discovery-empty' 'discovery-empty'
Check 'Unmatched discovery has its own empty state' '51-discovery-empty' {param($n) @($n|Where-Object {$_.id -eq 'discovery-count' -and $_.text -ceq '0 个聊天'}).Count -eq 1}
Step 'Click' '52-clear' 'message-search-clear'
Input-Field '53-group-query' 'message-search-input' 'Harmogram'
Step 'Click' '54-group-discover' 'message-search-submit'
Wait '55-group-result' 'discovery-result-6'
Step 'Click' '56-group-preview' 'discovery-result-6'
Wait '57-confirm-ready' 'social-confirm-join'
Step 'Click' '58-confirm-join' 'social-confirm-join'
Wait '59-joined' 'open-chat-search'
Check 'Only explicit confirmation opens the joined chat and retains its server text restriction' '59-joined' {param($n) @($n|Where-Object {$_.text -ceq 'Harmogram 公开讨论 · 演示'}).Count -ge 1 -and @($n|Where-Object {$_.text -ceq '已加入'}).Count -eq 1 -and @($n|Where-Object {$_.type -eq 'TextArea' -and $_.hint -ceq '群权限限制了文本发送' -and $_.enabled -eq 'false'}).Count -eq 1}
Step 'Click' '60-current-search' 'open-chat-search'
Check 'Chat scoped filters omit unsupported date and chat-type controls' '60-current-search' {param($n) @($n|Where-Object {$_.id -eq 'search-kind'}).Count -eq 1 -and @($n|Where-Object {$_.id -in @('search-start-date','search-end-date','search-chat-type','search-expand-filters')}).Count -eq 0}
Step 'Click' '61-close' 'search-back'
Step 'Click' '62-list' '' '‹'
Check 'Canceled channel preview did not subscribe it into the main chat list' '62-list' {param($n) @($n|Where-Object {$_.text -ceq 'Harmogram 公告频道 · 演示'}).Count -eq 0}
Finish-Report 'Offline message type/global chat type/local-calendar date filters and known/public discovery, actual ArkUI controls and explicit preview/confirmation navigation; Telegram data synthetic'
