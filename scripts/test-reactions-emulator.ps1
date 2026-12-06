#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/reactions-0.28.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.28.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Open-ReactionPicker([string]$label,[long]$messageId){Step 'Click' "$label-actions" "message-actions-$messageId";Wait "$label-menu" 'message-reactions-open';Step 'Click' "$label-open" 'message-reactions-open';Wait $label 'reaction-option-0'}
Start-App
Step 'Click' '03-group' 'chat-row-2'
Wait '04-initial-reactions' 'reaction-chip-2-742391808-0' '^👍 3$'
Check 'Message displays separate existing counts for ordinary reactions' '04-initial-reactions' {param($n) @($n|Where-Object {$_.id -eq 'reaction-chip-2-742391808-1' -and $_.text -eq '❤️ 1'}).Count -eq 1}
Input-Field '05-draft' '' 'Reaction_draft_stays' 'TextArea'
Step 'Click' '06-add-thumb' 'reaction-chip-2-742391808-0'
Wait '07-thumb-added' 'reaction-chip-2-742391808-0' '^👍 4$'
Check 'Tapping a normal chip adds own reaction and keeps the other count/draft' '07-thumb-added' {param($n) @($n|Where-Object {$_.text -eq '❤️ 1'}).Count -eq 1 -and @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Reaction_draft_stays'}).Count -eq 1}
Step 'Click' '08-remove-thumb' 'reaction-chip-2-742391808-0'
Wait '09-thumb-removed' 'reaction-chip-2-742391808-0' '^👍 3$'
Check 'Tapping an already selected ordinary reaction cancels it' '09-thumb-removed' {param($n) @($n|Where-Object {$_.text -eq '👍 4'}).Count -eq 0}
Open-ReactionPicker '10-picker' 742391808
Check 'Server picker deduplicates ordinary emoji and disables Premium-only addition without paid/custom actions' '10-picker' {param($n) @($n|Where-Object {$_.id -like 'reaction-option-*'}).Count -eq 4 -and @($n|Where-Object {$_.id -eq 'reaction-option-3' -and $_.enabled -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq '⭐'}).Count -eq 0}
Capture 'reaction-picker'
Step 'Click' '11-cancel-picker' 'reaction-panel-back'
Wait '12-picker-canceled' 'reaction-chip-2-742391808-0' '^👍 3$'
Check 'Cancel picker preserves reactions and editable draft' '12-picker-canceled' {param($n) @($n|Where-Object {$_.text -eq '❤️ 1'}).Count -eq 1 -and @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Reaction_draft_stays'}).Count -eq 1}
Open-ReactionPicker '13-add-fire-picker' 742391808
Step 'Click' '14-add-fire' 'reaction-option-2'
Wait '15-fire-added' 'reaction-chip-2-742391808-2' '^🔥 1$'
Check 'Choosing a new allowed emoji creates its own counter from the update' '15-fire-added' {param($n) @($n|Where-Object {$_.text -eq '👍 3'}).Count -eq 1}
Capture 'reaction-counters-updated'
Step 'Click' '16-remove-fire' 'reaction-chip-2-742391808-2'
Wait '17-fire-removed' 'reaction-chip-2-742391808-0' '^👍 3$'
Check 'Removing the final own fire reaction removes its zero-count chip' '17-fire-removed' {param($n) @($n|Where-Object {$_.id -eq 'reaction-chip-2-742391808-2'}).Count -eq 0}
Open-ReactionPicker '18-heart-selected' 742391808
Check 'Picker labels the currently selected ordinary reaction' '18-heart-selected' {param($n) @($n|Where-Object {$_.text -eq '已选'}).Count -eq 1}
Step 'Click' '19-cancel-heart' 'reaction-option-1'
Wait '20-heart-removed' 'reaction-chip-2-742391808-0' '^👍 3$'
Check 'Choosing a selected picker emoji cancels its existing reaction' '20-heart-removed' {param($n) @($n|Where-Object {$_.id -eq 'reaction-chip-2-742391808-1'}).Count -eq 0}
Open-ReactionPicker '21-heart-again' 742391808
Step 'Click' '22-readd-heart' 'reaction-option-1'
Wait '23-heart-restored' 'reaction-chip-2-742391808-1' '^❤️ 1$'
Check 'A removed ordinary emoji can be explicitly added again' '23-heart-restored' {param($n) @($n|Where-Object {$_.text -eq '👍 3'}).Count -eq 1}
Step 'Click' '24-main' 'chat-back'
Step 'Click' '25-restricted-group' 'chat-row-3'
Wait '26-own-heart' 'reaction-chip-3-314572800-0' '^❤️ 1$'
Open-ReactionPicker '27-restricted-picker' 314572800
Wait '28-restriction-hint' 'reaction-unavailable' '^当前聊天限制添加回应$'
Check 'Restriction disables additions while keeping chosen ordinary reaction removable' '28-restriction-hint' {param($n) @($n|Where-Object {$_.id -eq 'reaction-option-0' -and $_.enabled -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'reaction-option-1' -and $_.enabled -eq 'true'}).Count -eq 1}
Step 'Click' '29-remove-restricted-own' 'reaction-option-1'
Wait '30-restricted-after-removal' 'message-text-3-314572800'
Check 'Own chosen reaction can be removed under an addition restriction' '30-restricted-after-removal' {param($n) @($n|Where-Object {$_.id -like 'reaction-chip-3-314572800-*'}).Count -eq 0}
Step 'Click' '31-main' 'chat-back'
Step 'Click' '32-saved-messages' 'chat-row-1'
Wait '33-saved-ready' 'message-actions-314572800'
Open-ReactionPicker '34-tags-picker' 314572800
Wait '35-tags-hint' 'reaction-unavailable' '^此聊天使用消息标签'
Check 'Message tags are identified and cannot be sent as ordinary reactions' '35-tags-hint' {param($n) @($n|Where-Object {$_.id -like 'reaction-option-*' -and $_.enabled -eq 'true'}).Count -eq 0}
Step 'Click' '36-tags-back' 'reaction-panel-back'
Step 'Click' '37-main' 'chat-back'
Step 'Click' '38-original-group' 'chat-row-2'
Wait '39-original-draft' '' '^Reaction_draft_stays$'
Check 'Reaction activity in other chats preserves the original draft and counts' '39-original-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Reaction_draft_stays'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq '👍 3'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq '❤️ 1'}).Count -eq 1}
Finish-Report 'Native normal emoji chip add/remove, live counts, server picker/Premium disable, cancel, selected state, new/zero-count emoji, restricted removal, tag refusal and draft/chat isolation. Telegram reactions synthetic; no paid/custom/premium addition. Reactor directory acceptance is a separate report.'
