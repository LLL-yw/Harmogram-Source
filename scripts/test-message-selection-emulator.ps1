#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/message-selection-0.30.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.30.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Begin-Multi([string]$label,[long]$id){Step 'Click' "$label-actions" "message-actions-$id";Wait "$label-menu" 'message-select-start';Step 'Click' "$label-start" 'message-select-start';Wait $label 'selection-count' '^已选择 1 / 100 条$'}
function Open-Multi([string]$label){Step 'Click' "$label-open" 'selection-actions';Wait $label 'selection-copy'}
Start-App
Step 'Click' '03-source' 'chat-row-1'
Wait '04-source-ready' 'message-actions-104857600'
Input-Field '05-source-draft' '' 'Selection_draft_stays' 'TextArea'
Step 'Back' '05-keyboard-dismissed'
Begin-Multi '06-select-first' 104857600
Step 'Click' '07-select-second' 'message-select-1-209715200'
Wait '08-selected-two' 'selection-count' '^已选择 2 / 100 条$'
Check 'Entering multi-select hides the composer and checks two messages' '08-selected-two' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.visible -eq 'true'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'message-select-1-104857600' -and $_.text -eq '✓'}).Count -eq 1}
Step 'Click' '09-body-toggle-off' 'message-text-1-209715200'
Wait '10-body-off' 'selection-count' '^已选择 1 / 100 条$'
Step 'Click' '11-body-toggle-on' 'message-text-1-209715200'
Wait '12-body-on' 'selection-count' '^已选择 2 / 100 条$'
Check 'Message body tap toggles selection exactly once' '12-body-on' {param($n) @($n|Where-Object {$_.id -eq 'message-select-1-209715200' -and $_.text -eq '✓'}).Count -eq 1}
Capture 'multi-select-two'
Open-Multi '13-copy-plan'
Check 'Prepared batch shows the fixed count and common copy/forward/delete permissions' '13-copy-plan' {param($n) @($n|Where-Object {$_.id -eq 'message-action-preview' -and $_.text -match '^所选 2 条'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'selection-copy' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'selection-forward' -and $_.enabled -eq 'true'}).Count -eq 1}
Step 'Click' '14-copy' 'selection-copy'
Wait '15-copy-finished' '' '^已复制 2 条消息的文字/说明$'
Check 'Copy finishes selection and restores the exact draft' '15-copy-finished' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Selection_draft_stays'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'selection-count'}).Count -eq 0}
Begin-Multi '16-forward-first' 104857600
Step 'Click' '17-forward-second' 'message-select-1-209715200'
Open-Multi '18-forward-plan'
Step 'Click' '19-forward-targets' 'selection-forward'
Wait '20-targets-ready' 'forward-target-4'
Step 'Click' '21-target-chat' 'forward-target-4'
Step 'Click' '22-forward-confirm' 'message-forward-confirm'
Wait '23-forward-result' '' '^转发：已提交 2 条，未成功 0 条，结果未确认 0 条'
Check 'Batch forward reports two accepted messages and leaves source messages/draft intact' '23-forward-result' {param($n) @($n|Where-Object {$_.id -eq 'message-text-1-104857600'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'message-text-1-209715200'}).Count -eq 1 -and @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Selection_draft_stays'}).Count -eq 1}
Step 'Click' '24-back-list' 'chat-back'
Step 'Click' '25-target-open' 'chat-row-4'
Wait '26-forwarded-ready' 'message-text-4-1050673152'
Check 'Both forwarded messages appear in destination with source attribution' '26-forwarded-ready' {param($n) @($n|Where-Object {$_.id -eq 'message-text-4-1049624576'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'message-text-4-1050673152'}).Count -eq 1 -and @($n|Where-Object {$_.text -like '转发自 *'}).Count -ge 2}
Begin-Multi '27-own-forwarded-select' 1049624576
Step 'Click' '28-own-second' 'message-select-4-1050673152'
Open-Multi '29-own-plan'
Step 'Click' '30-own-delete' 'selection-delete'
Wait '31-own-delete-preview' 'selection-delete-all'
Step 'Click' '32-own-all-scope' 'selection-delete-all'
Wait '33-own-all-preview' 'selection-delete-scope' '^将为所有成员删除所选 2 条消息。$'
Check 'All-member batch deletion requires its explicit scope confirmation' '33-own-all-preview' {param($n) @($n|Where-Object {$_.id -eq 'selection-delete-confirm'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'message-text-4-1050673152'}).Count -eq 1}
Capture 'bulk-delete-all-confirmation'
Step 'Click' '34-own-delete-confirm' 'selection-delete-confirm'
Wait '35-own-deleted' '' '^已提交 2 条消息的删除请求'
Check 'Confirmed batch removes only the two forwarded messages' '35-own-deleted' {param($n) @($n|Where-Object {$_.id -eq 'message-text-4-1049624576' -or $_.id -eq 'message-text-4-1050673152'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'message-text-4-629145600'}).Count -eq 1}
Step 'Click' '36-failed-actions' 'message-actions-629145600'
Wait '37-failed-menu' '' '^重试发送$'
Check 'Unsettled messages keep retry but cannot enter multi-select' '37-failed-menu' {param($n) @($n|Where-Object {$_.id -eq 'message-select-start'}).Count -eq 0}
Step 'Click' '38-close-failed' 'message-actions-close'
Step 'Click' '39-list' 'chat-back'
Step 'Click' '40-original-source' 'chat-row-1'
Begin-Multi '41-delete-first' 104857600
Step 'Click' '42-delete-second' 'message-select-1-209715200'
Open-Multi '43-delete-plan'
Step 'Click' '44-self-delete' 'selection-delete'
Wait '45-self-preview' 'selection-delete-scope' '^仅从你的聊天记录删除所选 2 条消息。$'
Check 'Incoming messages expose only self deletion and show exact batch count' '45-self-preview' {param($n) @($n|Where-Object {$_.id -eq 'selection-delete-all'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'selection-delete-self'}).Count -eq 1}
Step 'Back' '46-cancel-delete-preview'
Wait '47-kept-selection' 'selection-count' '^已选择 2 / 100 条$'
Check 'System Back cancels delete confirmation without deleting or clearing selection' '47-kept-selection' {param($n) @($n|Where-Object {$_.id -eq 'message-text-1-104857600'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'message-text-1-209715200'}).Count -eq 1}
Step 'Click' '48-unselect-first' 'message-select-1-104857600'
Step 'Click' '49-unselect-second' 'message-select-1-209715200'
Wait '50-empty-selection' 'selection-count' '^已选择 0 / 100 条$'
Check 'Empty selection remains cancellable and disables bulk actions' '50-empty-selection' {param($n) @($n|Where-Object {$_.id -eq 'selection-actions' -and $_.enabled -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'selection-cancel' -and $_.enabled -eq 'true'}).Count -eq 1}
Step 'Click' '51-reselect-first' 'message-select-1-104857600'
Step 'Click' '52-reselect-second' 'message-select-1-209715200'
Open-Multi '53-self-final-plan'
Step 'Click' '54-self-final-delete' 'selection-delete'
Step 'Click' '55-self-final-confirm' 'selection-delete-confirm'
Wait '56-source-deleted' '' '^已提交 2 条消息的删除请求'
Check 'Self batch deletion preserves the remaining outgoing message and original draft' '56-source-deleted' {param($n) @($n|Where-Object {$_.id -eq 'message-text-1-104857600' -or $_.id -eq 'message-text-1-209715200'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'message-text-1-314572800'}).Count -eq 1 -and @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Selection_draft_stays'}).Count -eq 1}
Begin-Multi '57-last-selection' 314572800
Step 'Back' '58-exit-selection'
Wait '59-draft-restored' '' '^Selection_draft_stays$'
Check 'System Back exits selection and keeps composer contents' '59-draft-restored' {param($n) @($n|Where-Object {$_.id -eq 'selection-count'}).Count -eq 0}
Begin-Multi '60-chat-switch-selection' 314572800
Step 'Click' '61-leave-chat' 'chat-back'
Step 'Click' '62-other-chat' 'chat-row-3'
Wait '63-other-chat-ready' 'message-text-3-314572800'
Check 'Changing chats clears selection and never moves the source draft' '63-other-chat-ready' {param($n) @($n|Where-Object {$_.id -eq 'selection-count'}).Count -eq 0 -and @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text}).Count -eq 0}
Finish-Report 'Native message multi-select/body toggle, fixed count/common permissions, copy, two-message chronological forwarding/attribution, explicit all/self delete/cancel, zero state, failed message exclusion, draft and navigation isolation. Synthetic offline data only; clipboard content core-checked, native setData completion checked.'
