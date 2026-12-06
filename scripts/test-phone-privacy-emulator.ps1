#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/phone-privacy-0.40.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.40.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
Start-App
Step 'Click' '03-source' 'chat-row-1'
Input-Field '04-source-draft' '' 'Privacy_draft_stays' 'TextArea'
Step 'Back' '05-dismiss-keyboard'
Step 'Click' '06-chat-list' 'chat-back'
Step 'Click' '07-settings' 'open-settings'
Wait '08-privacy-entry' 'settings-phone-privacy'
Step 'Click' '09-phone-privacy' 'settings-phone-privacy'
Wait '10-initial-number' 'phone-privacy-number-mode' '^默认范围：仅联系人$'
Check 'Both phone privacy settings load with explicit synthetic scope' '10-initial-number' {param($n) @($n|Where-Object {$_.id -eq 'phone-privacy-finding-mode' -and $_.text -eq '默认范围：所有人'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'phone-privacy-mode' -and $_.text -match '都是合成数据'}).Count -eq 1}
Check 'Priority exception remains visible separately from the default contact scope' '10-initial-number' {param($n) @($n|Where-Object {$_.id -eq 'phone-privacy-number-exceptions' -and $_.text -eq '保留 1 条优先例外'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq '1. 允许 1 个指定用户'}).Count -eq 1}
Capture 'phone-privacy-initial'
Step 'Click' '11-edit-number' 'phone-privacy-edit-number'
Wait '12-number-choices' 'phone-privacy-mode-none'
Check 'Phone visibility offers all, contacts and nobody as default scopes' '12-number-choices' {param($n) @($n|Where-Object {$_.id -in @('phone-privacy-mode-all','phone-privacy-mode-contacts','phone-privacy-mode-none')}).Count -eq 3}
Step 'Click' '13-number-none' 'phone-privacy-mode-none'
Step 'Click' '14-review-number' 'phone-privacy-review'
Wait '15-none-confirm' 'phone-privacy-confirm-submit'
Check 'Visibility confirmation identifies current and proposed defaults and preserved priority exception' '15-none-confirm' {param($n) @($n|Where-Object {$_.id -eq 'phone-privacy-confirm-key' -and $_.text -eq '谁能看到我的手机号'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'phone-privacy-confirm-before' -and $_.text -eq '当前默认：仅联系人'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'phone-privacy-confirm-next' -and $_.text -eq '将改为：没有人'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'phone-privacy-confirm-exceptions' -and $_.text -eq '保留 1 条优先例外，默认范围不覆盖这些例外。'}).Count -eq 1}
Capture 'visibility-confirmation'
Step 'Back' '16-cancel-confirmation'
Wait '17-number-editor' 'phone-privacy-review'
Step 'Back' '18-cancel-selection'
Wait '19-number-unchanged' 'phone-privacy-number-mode' '^默认范围：仅联系人$'
Check 'System Back cancels confirmation and selection without updating the default scope' '19-number-unchanged' {param($n) @($n|Where-Object {$_.id -eq 'phone-privacy-number-mode' -and $_.text -eq '默认范围：仅联系人'}).Count -eq 1}
Step 'Click' '20-edit-number-again' 'phone-privacy-edit-number'
Step 'Click' '21-none-again' 'phone-privacy-mode-none'
Step 'Click' '22-review-none-again' 'phone-privacy-review'
Wait '23-none-ready' 'phone-privacy-confirm-submit'
Step 'Click' '24-confirm-none' 'phone-privacy-confirm-submit'
Wait '25-none-saved' 'phone-privacy-number-mode' '^默认范围：没有人$'
Check 'Confirmed nobody default is read back while the allow exception is retained' '25-none-saved' {param($n) @($n|Where-Object {$_.id -eq 'phone-privacy-number-exceptions' -and $_.text -eq '保留 1 条优先例外'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq '1. 允许 1 个指定用户'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'phone-privacy-notice' -and $_.text -match '更新请求已确认'}).Count -eq 1}
Check 'Visibility change does not submit a finding change' '25-none-saved' {param($n) @($n|Where-Object {$_.id -eq 'phone-privacy-finding-mode' -and $_.text -eq '默认范围：所有人'}).Count -eq 1}
Step 'Click' '26-edit-all' 'phone-privacy-edit-number'
Step 'Click' '27-all' 'phone-privacy-mode-all'
Step 'Click' '28-review-all' 'phone-privacy-review'
Wait '29-all-ready' 'phone-privacy-confirm-submit'
Step 'Click' '30-confirm-all' 'phone-privacy-confirm-submit'
Wait '31-all-saved' 'phone-privacy-number-mode' '^默认范围：所有人$'
Check 'A second visibility change still preserves the original priority exception' '31-all-saved' {param($n) @($n|Where-Object {$_.id -eq 'phone-privacy-number-exceptions' -and $_.text -eq '保留 1 条优先例外'}).Count -eq 1}
Step 'Click' '32-edit-finding' 'phone-privacy-edit-finding'
Wait '33-finding-choices' 'phone-privacy-mode-contacts'
Check 'Phone finding never offers the unsupported nobody option' '33-finding-choices' {param($n) @($n|Where-Object {$_.id -eq 'phone-privacy-mode-all'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'phone-privacy-mode-none'}).Count -eq 0}
Step 'Click' '34-find-contacts' 'phone-privacy-mode-contacts'
Step 'Click' '35-review-finding' 'phone-privacy-review'
Wait '36-finding-confirm' 'phone-privacy-confirm-submit'
Check 'Finding confirmation targets its own setting with no fabricated exception' '36-finding-confirm' {param($n) @($n|Where-Object {$_.id -eq 'phone-privacy-confirm-key' -and $_.text -eq '谁能通过号码找到我'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'phone-privacy-confirm-next' -and $_.text -eq '将改为：仅联系人'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'phone-privacy-confirm-exceptions' -and $_.text -eq '保留 0 条优先例外，默认范围不覆盖这些例外。'}).Count -eq 1}
Step 'Click' '37-cancel-finding' 'phone-privacy-confirm-cancel'
Step 'Back' '38-finding-list'
Wait '39-finding-unchanged' 'phone-privacy-finding-mode' '^默认范围：所有人$'
Check 'Canceling finding confirmation leaves the server-reported finding scope unchanged' '39-finding-unchanged' {param($n) @($n|Where-Object {$_.id -eq 'phone-privacy-finding-mode' -and $_.text -eq '默认范围：所有人'}).Count -eq 1}
Step 'Click' '40-finding-again' 'phone-privacy-edit-finding'
Step 'Click' '41-contacts-again' 'phone-privacy-mode-contacts'
Step 'Click' '42-review-finding-again' 'phone-privacy-review'
Wait '43-finding-ready' 'phone-privacy-confirm-submit'
Step 'Click' '44-confirm-finding' 'phone-privacy-confirm-submit'
Wait '45-finding-saved' 'phone-privacy-finding-mode' '^默认范围：仅联系人$'
Check 'Confirmed finding scope is read back without altering visibility or its exception' '45-finding-saved' {param($n) @($n|Where-Object {$_.id -eq 'phone-privacy-number-mode' -and $_.text -eq '默认范围：所有人'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'phone-privacy-number-exceptions' -and $_.text -eq '保留 1 条优先例外'}).Count -eq 1}
Capture 'phone-privacy-after-changes'
Step 'Click' '46-refresh' 'phone-privacy-refresh'
Wait '47-refreshed' 'phone-privacy-finding-mode' '^默认范围：仅联系人$'
Check 'Explicit refresh retains both reported scopes without a stale or read error' '47-refreshed' {param($n) @($n|Where-Object {$_.id -eq 'phone-privacy-number-mode' -and $_.text -eq '默认范围：所有人'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'phone-privacy-error' -or $_.id -like 'phone-privacy-stale-*'}).Count -eq 0}
Step 'Back' '48-settings'
Wait '49-settings-returned' 'settings-phone-privacy'
Check 'System Back from privacy returns to settings' '49-settings-returned' {param($n) @($n|Where-Object {$_.id -eq 'phone-privacy-number-mode'}).Count -eq 0}
Step 'Back' '50-chat-list'
Wait '51-final-list' 'open-global-search'
Step 'Click' '52-source' 'chat-row-1'
Wait '53-final-draft' '' '^Privacy_draft_stays$'
Check 'Privacy confirmation and settings navigation preserve the original chat draft' '53-final-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Privacy_draft_stays'}).Count -eq 1}
Finish-Report 'Native synthetic phone visibility default all/contacts/nobody, retained priority allow exception, exact confirmation/cancel/readback, finding-only all/contacts, independent setting submission, explicit refresh, nested Back and draft preservation. Unknown/malformed policy, race and privacy ID limits core-tested only. No real phone number or account privacy changed.'
