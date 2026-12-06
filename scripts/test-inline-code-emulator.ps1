#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/inline-code-0.80.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.80.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Open-Format([string]$label){Step 'Click' "$label-open" 'composer-format-open';Wait $label 'composer-format-range' '^范围：全部输入文字$'}
Start-App
Step 'Click' '03-source' 'chat-row-1';Input-Field '04-input' '' 'Inline_code_01' 'TextArea';Open-Format '05-format'
Capture 'inline-plain-preview'
Step 'Click' '06-bold' 'composer-format-bold';Wait '07-bold' 'composer-format-summary' '^已保留 1 项文字格式$';Step 'Click' '08-code' 'composer-format-code';Wait '09-code' 'composer-format-summary' '^已保留 1 项文字格式$'
Check 'Code replaces bold instead of nesting a second style and preserves the input body' '09-code' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Inline_code_01'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'composer-format-preview' -and $_.text -eq 'Inline_code_01'}).Count -eq 1}
Capture 'inline-code-preview'
Step 'Click' '10-reject-bold' 'composer-format-bold';Wait '11-code-protected' '' '代码文字不能叠加'
Check 'A visual-style attempt on code is rejected while one code entity remains' '11-code-protected' {param($n) @($n|Where-Object {$_.id -eq 'composer-format-summary' -and $_.text -eq '已保留 1 项文字格式'}).Count -eq 1 -and ([version]$Version -lt [version]'0.81.0' -or @($n|Where-Object {$_.id -eq 'composer-format-error' -and $_.text -match '代码文字不能叠加'}).Count -eq 1)}
Step 'Click' '12-clear' 'composer-format-clear';Wait '13-clear' 'composer-format-summary' '^可选择部分文字或应用到全部输入$'
Check 'Clear removes inline code without changing the draft body' '13-clear' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Inline_code_01'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'composer-format-error'}).Count -eq 0}
Step 'Click' '14-code-draft' 'composer-format-code';Step 'Click' '15-close-format' 'composer-format-open';Step 'Click' '16-list' 'chat-back';Step 'Click' '17-other-chat' 'chat-row-2';Input-Field '18-other-draft' '' 'Inline_other_draft' 'TextArea';Step 'Dump' '18-keyboard';if((Nodes '18-keyboard')|Where-Object {$_.bundleName -eq 'com.huawei.hmos.inputmethod' -and $_.visible -eq 'true'}){Step 'Back' '18-dismiss-keyboard'}
Step 'Click' '19-list' 'chat-back';Step 'Click' '20-source-return' 'chat-row-1';Wait '21-restored' 'composer-format-summary' '^已保留 1 项文字格式$';Open-Format '22-restored-format';Step 'Click' '23-toggle-off' 'composer-format-code';Wait '24-restored-toggle' 'composer-format-summary' '^可选择部分文字或应用到全部输入$'
Check 'Cloud draft roundtrip retains code identity so its code toggle removes the restored entity' '24-restored-toggle' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Inline_code_01'}).Count -eq 1}
Step 'Click' '25-code-for-send' 'composer-format-code';Step 'Click' '26-send' '' '发送';Wait '27-sent' 'message-text-1-1049624576' '^Inline_code_01$'
Check 'Sending code preserves the message body and clears accepted input and preview' '27-sent' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'composer-format-preview'}).Count -eq 0}
Step 'Click' '28-actions' 'message-actions-1049624576';Wait '29-edit-menu' '' '^编辑文字$';Step 'Click' '30-edit' '' '编辑文字';Open-Format '31-edit-format';Step 'Click' '32-toggle-sent-code' 'composer-format-code';Wait '33-sent-code-restored' 'composer-format-summary' '^可选择部分文字或应用到全部输入$'
Check 'Editing the sent message restores the actual code entity rather than a visual-only preview' '33-sent-code-restored' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Inline_code_01'}).Count -eq 1}
Step 'Click' '34-code-edit' 'composer-format-code';Step 'Click' '35-save-edit' '' '保存修改';Wait '36-edited' 'message-text-1-1049624576' '^Inline_code_01$'
Check 'Format-only code editing updates the original and clears its edit buffer' '36-edited' {param($n) @($n|Where-Object {$_.text -eq '已编辑'}).Count -eq 1 -and @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text}).Count -eq 0}
Step 'Click' '37-list' 'chat-back';Step 'Click' '38-other-return' 'chat-row-2';Wait '39-other-preserved' '' '^Inline_other_draft$'
Check 'Code formatting, sending and editing preserve the unrelated chat draft' '39-other-preserved' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Inline_other_draft'}).Count -eq 1}
Finish-Report 'Explicit whole-input inline code replaces visual styles, rejects nesting, clears/toggles, survives cloud draft navigation, synthetic send and edit roundtrip, unrelated draft remains. Partial ranges/UTF-16/semantic overlap and exact RPC entities core-tested. Screenshots retained for visual review, no pixel glyph assertion. No real Telegram account, microphone/clipboard, ARM64 or physical device.'
