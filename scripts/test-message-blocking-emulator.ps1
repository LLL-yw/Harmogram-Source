#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/message-blocking-0.38.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.38.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
Start-App
Step 'Click' '03-private' 'chat-row-4'
Input-Field '04-private-draft' '' 'Blocking_draft_stays' 'TextArea'
Step 'Back' '05-dismiss-keyboard'
Step 'Click' '06-user-profile' 'open-user-profile'
Wait '07-profile' 'social-block-settings'
Check 'Private-chat profile exposes an explicit block-settings entry for its peer' '07-profile' {param($n) @($n|Where-Object {$_.text -eq '阿明'}).Count -ge 1 -and @($n|Where-Object {$_.text -eq '已在 Telegram 联系人中'}).Count -eq 1}
Step 'Click' '08-block-settings' 'social-block-settings'
Wait '09-unblocked' 'blocking-target-status' '^当前未屏蔽$'
Check 'Fresh target state identifies the current peer and unblocked scope' '09-unblocked' {param($n) @($n|Where-Object {$_.id -eq 'blocking-target-name' -and $_.text -eq '阿明'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'blocking-toggle' -and $_.text -eq '屏蔽此发送者'}).Count -eq 1}
Step 'Click' '10-prepare-block' 'blocking-toggle'
Wait '11-block-confirm' 'blocking-confirm-submit'
Check 'Block confirmation has exact user identity and account privacy scope with retained records' '11-block-confirm' {param($n) @($n|Where-Object {$_.id -eq 'blocking-confirm-id' -and $_.text -eq '用户 ID 1002'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'blocking-confirm-scope' -and $_.text -eq '此发送者将不能向我发消息、查看我的状态、头像和动态。联系人和聊天记录继续保留。'}).Count -eq 1}
Capture 'block-confirmation'
Step 'Back' '12-cancel-system-back'
Wait '13-still-unblocked' 'blocking-target-status' '^当前未屏蔽$'
Check 'System Back cancels a block confirmation inside the target settings' '13-still-unblocked' {param($n) @($n|Where-Object {$_.id -eq 'blocking-confirm-submit'}).Count -eq 0}
Step 'Click' '14-prepare-again' 'blocking-toggle'
Wait '15-block-ready' 'blocking-confirm-submit'
Step 'Click' '16-confirm-block' 'blocking-confirm-submit'
Wait '17-blocked-target' 'blocking-target-status' '^已屏蔽此发送者$'
Check 'Confirmed block is re-read as main block scope' '17-blocked-target' {param($n) @($n|Where-Object {$_.id -eq 'blocking-notice' -and $_.text -eq '屏蔽请求已确认，请核对当前状态'}).Count -eq 1}
Step 'Back' '18-user-profile'
Wait '19-contact-kept' 'social-start-chat'
Check 'Blocking does not remove the Telegram contact' '19-contact-kept' {param($n) @($n|Where-Object {$_.text -eq '已在 Telegram 联系人中'}).Count -eq 1}
Step 'Back' '20-source-chat'
Wait '21-blocked-chat' 'chat-blocked'
Check 'Blocked chat preserves its draft while new-message controls are disabled' '21-blocked-chat' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Blocking_draft_stays' -and $_.enabled -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.type -eq 'Button' -and $_.text -eq '发送' -and $_.enabled -eq 'false'}).Count -eq 1}
Check 'Blocking preserves existing message rows and the current chat identity' '21-blocked-chat' {param($n) @($n|Where-Object {$_.id -eq 'message-bubble-4-629145600'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'chat-title' -and $_.text -eq '周末计划 · 演示'}).Count -eq 1}
Capture 'blocked-chat-draft'
Step 'Click' '22-list' 'chat-back'
Step 'Click' '23-settings' 'open-settings'
Wait '24-list-entry' 'settings-blocked'
Step 'Click' '25-block-list' 'settings-blocked'
Wait '26-three-blocked' 'blocked-count' '^已加载 3 个发送者'
Check 'Main list shows user and channel sender identities and excludes story-only peers' '26-three-blocked' {param($n) @($n|Where-Object {$_.id -eq 'blocked-remove-user-1002'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'blocked-remove-chat-5'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'blocked-remove-user-1003'}).Count -eq 0}
Capture 'blocked-senders-list'
Step 'Click' '27-prepare-user-unblock' 'blocked-remove-user-1002'
Wait '28-user-unblock-confirm' 'blocking-confirm-title' '^取消屏蔽此发送者？$'
Check 'Unblocking confirms that both message and story restrictions will be removed' '28-user-unblock-confirm' {param($n) @($n|Where-Object {$_.id -eq 'blocking-confirm-scope' -and $_.text -eq '将解除对此发送者的消息及动态屏蔽。联系人和聊天记录继续保留。'}).Count -eq 1}
Step 'Click' '29-cancel-user-unblock' 'blocking-confirm-cancel'
Wait '30-three-remain' 'blocked-count' '^已加载 3 个发送者'
Check 'Canceling unblocking leaves the sender in the list' '30-three-remain' {param($n) @($n|Where-Object {$_.id -eq 'blocked-remove-user-1002'}).Count -eq 1}
Step 'Click' '31-prepare-user-again' 'blocked-remove-user-1002'
Wait '32-user-ready' 'blocking-confirm-submit'
Step 'Click' '33-confirm-user-unblock' 'blocking-confirm-submit'
Wait '34-two-remain' 'blocked-count' '^已加载 2 个发送者'
Check 'Confirmed user unblock refreshes the list without unblocking the channel' '34-two-remain' {param($n) @($n|Where-Object {$_.id -eq 'blocked-remove-user-1002'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'blocked-remove-chat-5'}).Count -eq 1}
Step 'Click' '35-prepare-channel' 'blocked-remove-chat-5'
Wait '36-channel-confirm' 'blocking-confirm-id' '^超级群/频道 ID 5$'
Check 'Channel sender confirmation cannot be confused with a same-numbered user' '36-channel-confirm' {param($n) @($n|Where-Object {$_.id -eq 'blocking-confirm-target' -and $_.text -eq '只读频道 · 演示'}).Count -eq 1}
Step 'Click' '37-confirm-channel' 'blocking-confirm-submit'
Wait '38-one-remains' 'blocked-count' '^已加载 1 个发送者'
Check 'Channel unblock retains the independent blocked user' '38-one-remains' {param($n) @($n|Where-Object {$_.id -eq 'blocked-remove-chat-5'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'blocked-remove-user-1004'}).Count -eq 1}
Step 'Click' '39-more-empty-page' 'blocked-more'
Wait '40-list-ended' 'blocked-count' '^已加载 1 个发送者'
Check 'An empty next page ends pagination while preserving the existing rows' '40-list-ended' {param($n) @($n|Where-Object {$_.id -eq 'blocked-more'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'blocked-remove-user-1004'}).Count -eq 1}
Step 'Back' '41-settings'
Wait '42-settings-ready' 'settings-blocked'
Step 'Back' '43-chat-list'
Wait '44-list-ready' 'open-global-search'
Step 'Click' '45-unblocked-private' 'chat-row-4'
Wait '46-draft-restored' '' '^Blocking_draft_stays$'
Check 'Unblocking restores sending controls and the exact original draft without a blocked badge' '46-draft-restored' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Blocking_draft_stays' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'chat-blocked'}).Count -eq 0 -and @($n|Where-Object {$_.type -eq 'Button' -and $_.text -eq '发送' -and $_.enabled -eq 'true'}).Count -eq 1}
Step 'Click' '47-chat-list' 'chat-back'
Step 'Click' '48-contacts' 'open-contacts'
Wait '49-contacts-ready' 'contacts-user-1003'
Step 'Click' '50-story-user' 'contacts-user-1003'
Wait '51-story-profile' 'social-block-settings'
Step 'Click' '52-story-settings' 'social-block-settings'
Wait '53-story-only' 'blocking-target-status' '^仅向此发送者隐藏动态$'
Check 'Story-only scope is distinct from a full message block' '53-story-only' {param($n) @($n|Where-Object {$_.id -eq 'blocking-toggle' -and $_.text -eq '屏蔽此发送者'}).Count -eq 1}
Step 'Click' '54-story-upgrade-confirm' 'blocking-toggle'
Wait '55-story-confirm' 'blocking-confirm-submit'
Check 'Full-block confirmation explains expansion from story-only scope' '55-story-confirm' {param($n) @($n|Where-Object {$_.text -eq '当前仅向此发送者隐藏动态，将改为完整屏蔽。'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'blocking-confirm-id' -and $_.text -eq '用户 ID 1003'}).Count -eq 1}
Step 'Back' '56-cancel-story-upgrade'
Wait '57-story-kept' 'blocking-target-status' '^仅向此发送者隐藏动态$'
Step 'Back' '58-contact-profile'
Wait '59-profile-kept' 'social-block-settings'
Step 'Back' '60-contacts-list'
Wait '61-contacts-returned' 'contacts-query'
Check 'System Back walks target, profile and contact-list levels without losing the directory' '61-contacts-returned' {param($n) @($n|Where-Object {$_.id -eq 'contacts-user-1003'}).Count -eq 1}
Step 'Back' '62-chat-list'
Wait '63-list-for-search' 'open-global-search'
Step 'Click' '64-search' 'open-global-search'
Step 'Click' '65-discovery-mode' 'search-mode-chats'
Input-Field '66-discovery-query' 'message-search-input' 'alice_demo'
Step 'Click' '67-search-peer' 'message-search-submit'
Wait '68-discovered-peer' 'discovery-result-11001'
Step 'Click' '69-discovered-profile' 'discovery-result-11001'
Wait '70-discovered-user' 'social-block-settings'
Step 'Click' '71-discovered-block-settings' 'social-block-settings'
Wait '72-discovered-unblocked' 'blocking-target-status' '^当前未屏蔽$'
Step 'Click' '73-discovered-confirm' 'blocking-toggle'
Wait '74-discovered-confirm' 'blocking-confirm-submit'
Step 'Back' '75-discovered-cancel'
Wait '76-discovered-target' 'blocking-target-status' '^当前未屏蔽$'
Step 'Back' '77-discovered-profile-again'
Wait '78-discovered-profile-ready' 'social-block-settings'
Step 'Back' '79-discovery-results-again'
Wait '80-query-and-result' 'discovery-result-11001'
Check 'Nested discovery confirmation returns through profile to the same search query and result' '80-query-and-result' {param($n) @($n|Where-Object {$_.id -eq 'message-search-input' -and $_.text -eq 'alice_demo'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'discovery-result-11001'}).Count -eq 1}
Step 'Back' '81-close-search'
Wait '82-final-list' 'open-global-search'
Step 'Click' '83-final-source' 'chat-row-4'
Wait '84-final-draft' '' '^Blocking_draft_stays$'
Check 'Contact and discovery block previews preserve the original chat draft' '84-final-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Blocking_draft_stays'}).Count -eq 1}
Finish-Report 'Native synthetic user block/cancel/confirm, contact/history/draft retention, disabled/restored send controls, main list with user/channel identity and explicit unblocking, empty-page pagination, story-only scope and expansion cancellation, nested contact/discovery system Back with preserved query and drafts. Real account block state not changed; single/batch forward refusal verified in core only.'
