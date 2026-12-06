#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/reaction-members-0.29.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.29.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Open-ReactionPicker([string]$label,[long]$messageId){Step 'Click' "$label-actions" "message-actions-$messageId";Wait "$label-menu" 'message-reactions-open';Step 'Click' "$label-open" 'message-reactions-open';Wait $label 'reaction-option-0'}
Start-App
Step 'Click' '03-group' 'chat-row-2'
Wait '04-thumb-ready' 'reaction-chip-2-742391808-0' '^👍 3$'
Input-Field '05-draft' '' 'Members_draft_stays' 'TextArea'
Step 'LongClick' '06-thumb-members' 'reaction-chip-2-742391808-0'
Wait '07-filtered-page' 'reaction-members-count' '^已加载 2 条 · 上次查询共 3 条$'
Check 'Long-press opens the chosen emoji member page with hydrated names' '07-filtered-page' {param($n) @($n|Where-Object {$_.id -eq 'reaction-members-filter' -and $_.text -eq '👍 的回应成员'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq '@alice_demo'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq '@bob_demo'}).Count -eq 1}
Step 'Click' '08-more' 'reaction-members-more'
Wait '09-filtered-three' 'reaction-members-count' '^已加载 3 条 · 上次查询共 3 条$'
Check 'Opaque member cursor loads the third distinct profile' '09-filtered-three' {param($n) @($n|Where-Object {$_.id -like 'reaction-member-*'}).Count -eq 3 -and @($n|Where-Object {$_.text -eq '@carol_demo'}).Count -eq 1}
Capture 'filtered-reaction-members'
Step 'Click' '10-return-picker' 'reaction-panel-back'
Wait '11-picker' 'reaction-option-0'
Step 'Click' '12-return-chat' 'reaction-panel-back'
Wait '13-counts-unchanged' 'reaction-chip-2-742391808-0' '^👍 3$'
Check 'Viewing members never toggles the long-pressed reaction and keeps draft' '13-counts-unchanged' {param($n) @($n|Where-Object {$_.text -eq '❤️ 1'}).Count -eq 1 -and @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Members_draft_stays'}).Count -eq 1}
Open-ReactionPicker '14-all-picker' 742391808
Step 'Click' '15-all-members' 'reaction-members-open'
Wait '16-all-first-page' 'reaction-members-count' '^已加载 2 条 · 上次查询共 4 条$'
Step 'Click' '17-all-more' 'reaction-members-more'
Wait '18-all-four' 'reaction-members-count' '^已加载 4 条 · 上次查询共 4 条$'
Check 'All-reaction member view includes different emoji and the current account' '18-all-four' {param($n) @($n|Where-Object {$_.id -like 'reaction-member-*'}).Count -eq 4 -and @($n|Where-Object {$_.text -eq '@harmogram_me'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq '❤️'}).Count -eq 1}
Step 'Click' '19-refresh-members' 'reaction-panel-refresh'
Wait '20-refreshed-page' 'reaction-members-count' '^已加载 2 条 · 上次查询共 4 条$'
Check 'Refresh restarts the current member filter instead of duplicating old pages' '20-refreshed-page' {param($n) @($n|Where-Object {$_.id -like 'reaction-member-*'}).Count -eq 2 -and @($n|Where-Object {$_.id -eq 'reaction-members-filter' -and $_.text -eq '所有回应成员'}).Count -eq 1}
Step 'Back' '21-hardware-back-picker'
Wait '22-hardware-picker-ready' 'reaction-option-0'
Check 'System Back returns from members to the reaction chooser' '22-hardware-picker-ready' {param($n) @($n|Where-Object {$_.id -eq 'reaction-members-count'}).Count -eq 0}
Step 'Back' '23-hardware-back-chat'
Step 'Click' '24-main' 'chat-back'
Step 'Click' '25-private-members-group' 'chat-row-3'
Wait '26-own-heart' 'reaction-chip-3-314572800-0' '^❤️ 1$'
Step 'LongClick' '27-hidden-members' 'reaction-chip-3-314572800-0'
Wait '28-privacy-error' 'reaction-members-error' '^此消息未开放回应成员列表$'
Check 'Closed member visibility shows a permission message and no profiles' '28-privacy-error' {param($n) @($n|Where-Object {$_.id -like 'reaction-member-*'}).Count -eq 0}
Step 'Click' '29-back-picker' 'reaction-panel-back'
Step 'Click' '30-back-chat' 'reaction-panel-back'
Wait '31-own-heart-retained' 'reaction-chip-3-314572800-0' '^❤️ 1$'
Check 'Denied member viewing leaves an already chosen reaction untouched' '31-own-heart-retained' {param($n) @($n|Where-Object {$_.text -eq '❤️ 1'}).Count -eq 1}
Step 'Click' '32-main' 'chat-back'
Step 'Click' '33-private-chat' 'chat-row-4'
Wait '34-private-message' 'message-actions-314572800'
Open-ReactionPicker '35-private-picker' 314572800
Check 'Private aggregate reactions do not expose a forbidden member-list button' '35-private-picker' {param($n) @($n|Where-Object {$_.id -eq 'reaction-members-open'}).Count -eq 0}
Step 'Click' '36-private-add' 'reaction-option-0'
Wait '37-private-added' 'reaction-chip-4-314572800-0' '^👍 1$'
Step 'LongClick' '38-private-members' 'reaction-chip-4-314572800-0'
Wait '39-private-denied' 'reaction-members-error' '^此消息未开放回应成员列表$'
Check 'Ordinary reaction addition still works while private member identities stay unavailable' '39-private-denied' {param($n) @($n|Where-Object {$_.id -like 'reaction-member-*'}).Count -eq 0}
Step 'Click' '40-private-back-picker' 'reaction-panel-back'
Step 'Click' '41-private-back-chat' 'reaction-panel-back'
Step 'Click' '42-main' 'chat-back'
Step 'Click' '43-original-chat' 'chat-row-2'
Wait '44-original-draft' '' '^Members_draft_stays$'
Check 'Member filtering, refresh and other chats keep the original draft and counts' '44-original-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Members_draft_stays'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq '👍 3'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq '❤️ 1'}).Count -eq 1}
Step 'LongClick' '45-bubble-long-press' 'message-text-2-742391808'
Wait '46-bubble-menu' 'message-reactions-open'
Check 'Long-press on message text still opens the ordinary message menu' '46-bubble-menu' {param($n) @($n|Where-Object {$_.text -eq '消息操作'}).Count -eq 1}
Step 'Click' '47-close-menu' '' '关闭'
Finish-Report 'Native reaction member emoji/all filters, cursor/names, refresh, nested/system back, child/parent long-press separation, privacy denial, ordinary reaction and draft/count isolation. Telegram profiles/members synthetic; no address-book access.'
