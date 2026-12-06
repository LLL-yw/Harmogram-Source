#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/message-links-0.34.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.34.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
Start-App
Step 'Click' '03-saved' 'chat-row-1'
Input-Field '04-internal-url' '' 'https://t.me/alice_demo' 'TextArea'
Step 'Click' '05-send-internal' '' '发送'
Wait '06-link-entry' 'message-links-1-1049624576'
Input-Field '07-source-draft' '' 'Links_draft_stays' 'TextArea'
Step 'Back' '08-dismiss-keyboard'
Step 'Click' '09-open-links' 'message-links-1-1049624576'
Wait '10-link-list' 'message-link-option-0'
Check 'Message URL exposes one explicit link choice without leaving the app' '10-link-list' {param($n) @($n|Where-Object {$_.id -eq 'message-link-option-0' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq 't.me · 应用内预览'}).Count -eq 1}
Step 'Click' '11-choose-internal' 'message-link-option-0'
Wait '12-real-internal-target' 'message-link-target' '^https://t.me/alice_demo$'
Check 'Internal confirmation displays the canonical destination host and complete target' '12-real-internal-target' {param($n) @($n|Where-Object {$_.id -eq 'message-link-host' -and $_.text -eq '目标：t.me'}).Count -eq 1}
Capture 'telegram-link-confirmation'
Step 'Click' '13-return-list' 'message-links-back'
Wait '14-canceled-confirmation' 'message-link-option-0'
Check 'Returning from confirmation does not open a contact preview' '14-canceled-confirmation' {param($n) @($n|Where-Object {$_.id -eq 'social-add-contact'}).Count -eq 0}
Step 'Click' '15-internal-again' 'message-link-option-0'
Wait '16-confirm-ready' 'message-link-confirm'
Step 'Click' '17-confirm-preview' 'message-link-confirm'
Wait '18-contact-preview' 'social-add-contact'
Check 'Confirmed Telegram URL reaches an existing contact preview without adding automatically' '18-contact-preview' {param($n) @($n|Where-Object {$_.text -eq '小雨 林'}).Count -ge 1 -and @($n|Where-Object {$_.id -eq 'social-add-contact' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq '已添加联系人'}).Count -eq 0}
Step 'Back' '19-return-source'
Wait '20-source-draft' '' '^Links_draft_stays$'
Check 'Returning from internal preview restores the exact source draft' '20-source-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Links_draft_stays'}).Count -eq 1}
Step 'Click' '21-list' 'chat-back'
Step 'Click' '22-private' 'chat-row-4'
Input-Field '23-web-url' '' 'https://example.com' 'TextArea'
Step 'Click' '24-send-web' '' '发送'
Wait '25-web-link' 'message-links-4-1050673152'
Input-Field '26-web-draft' '' 'Web_draft_stays' 'TextArea'
Step 'Back' '27-web-keyboard-dismissed'
Step 'Click' '28-open-web-links' 'message-links-4-1050673152'
Wait '29-web-choice' 'message-link-option-0'
Step 'Click' '30-inspect-web' 'message-link-option-0'
Wait '31-real-web-target' 'message-link-target' '^https://example.com/$'
Check 'External web confirmation reveals the real host before a system application can be invoked' '31-real-web-target' {param($n) @($n|Where-Object {$_.id -eq 'message-link-host' -and $_.text -eq '目标：example.com'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'message-link-confirm' -and $_.text -eq '交给系统打开'}).Count -eq 1}
Capture 'web-link-confirmation'
Step 'Click' '32-cancel-web' 'message-actions-close'
Wait '33-web-draft' '' '^Web_draft_stays$'
Check 'Canceling external confirmation keeps the app and the draft without opening a browser' '33-web-draft' {param($n) @($n|Where-Object {$_.id -eq 'message-link-target'}).Count -eq 0 -and @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Web_draft_stays'}).Count -eq 1}
Step 'Click' '34-list' 'chat-back'
Step 'Click' '35-other-group' 'chat-row-3'
Input-Field '36-unsupported-url' '' 'tg://login?token=demo' 'TextArea'
Step 'Click' '37-send-unsupported' '' '发送'
Wait '38-unsupported-entry' 'message-links-3-1051721728'
Step 'Click' '39-unsupported-list' 'message-links-3-1051721728'
Wait '40-unsupported-option' 'message-link-option-0'
Check 'Unsupported login URI remains disabled and action preview never repeats its token' '40-unsupported-option' {param($n) @($n|Where-Object {$_.id -eq 'message-link-option-0' -and $_.enabled -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq '暂未支持的 Telegram 链接'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'message-action-preview' -and $_.text -notmatch 'token='}).Count -eq 1}
Step 'Click' '41-close-unsupported' 'message-actions-close'
Step 'Click' '42-message-actions' 'message-actions-1051721728'
Wait '43-selection-menu' 'message-select-start'
Step 'Click' '44-select' 'message-select-start'
Wait '45-selected' 'selection-count'
Check 'Multi-select disables link activation while keeping its message selected' '45-selected' {param($n) @($n|Where-Object {$_.id -eq 'message-links-3-1051721728' -and $_.enabled -eq 'false'}).Count -eq 1}
Step 'Click' '46-cancel-selection' 'selection-cancel'
Step 'Click' '47-list' 'chat-back'
Step 'Click' '48-original-chat' 'chat-row-1'
Wait '49-original-draft' '' '^Links_draft_stays$'
Check 'Link confirmations and other chats never overwrite the original draft' '49-original-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Links_draft_stays'}).Count -eq 1}
Finish-Report 'Native explicit message link choice, real destination host/target, internal Telegram contact preview without add, confirmation cancel, unsupported-login refusal, selection and draft isolation. External browser launch not exercised; platform openLink compiled and target validation core-checked. All messages/users synthetic.'
