#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/block-code-0.82.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.82.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Open-Format([string]$label){Step 'Click' "$label-open" 'composer-format-open';Wait $label 'composer-format-range' '^范围：全部输入文字$'}
function Dismiss-Keyboard([string]$label){Step 'Dump' "$label-keyboard" '' '' '';if((Nodes "$label-keyboard")|Where-Object {$_.bundleName -eq 'com.huawei.hmos.inputmethod' -and $_.visible -eq 'true'}){Step 'Back' "$label-dismiss"}}
Start-App
Step 'Click' '03-source' 'chat-row-1';Input-Field '04-body' '' 'Block_native_01' 'TextArea';Open-Format '05-format';Step 'Click' '06-bold' 'composer-format-bold';Input-Field '07-language' 'composer-format-language' 'ts';Dismiss-Keyboard '07-language';Step 'Click' '08-block' 'composer-format-block';Wait '09-block-preview' 'composer-format-preview-code-language-0' '^ts$'
Check 'Code block replaces visual style with one entity and draws a labelled native code card' '09-block-preview' {param($n) @($n|Where-Object {$_.id -eq 'composer-format-summary' -and $_.text -eq '已保留 1 项文字格式'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'composer-format-preview-code-body-0' -and $_.text -eq 'Block_native_01'}).Count -eq 1}
Capture 'block-code-preview'
Step 'Click' '10-reject-bold' 'composer-format-bold';Wait '11-block-conflict' 'composer-format-error' '代码文字不能叠加'
Check 'Block and visual-style conflict stays local and leaves the code body visible' '11-block-conflict' {param($n) @($n|Where-Object {$_.id -eq 'composer-format-preview-code-body-0' -and $_.text -eq 'Block_native_01'}).Count -eq 1}
Step 'Click' '12-clear' 'composer-format-clear';Wait '13-clear' 'composer-format-summary' '^可选择部分文字或应用到全部输入$'
Check 'Clear removes the whole block and its error without modifying input' '13-clear' {param($n) @($n|Where-Object {$_.id -eq 'composer-format-preview-code-language-0' -or $_.id -eq 'composer-format-error'}).Count -eq 0 -and @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Block_native_01'}).Count -eq 1}
Step 'Click' '14-block-for-send' 'composer-format-block';Step 'Click' '15-send' '' '发送';Wait '16-sent-block' 'message-text-1-1049624576-code-language-0' '^ts$'
Check 'Synthetic send renders its language and exact body and clears accepted input' '16-sent-block' {param($n) @($n|Where-Object {$_.id -eq 'message-text-1-1049624576-code-body-0' -and $_.text -eq 'Block_native_01'}).Count -eq 1 -and @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text}).Count -eq 0}
Capture 'block-code-sent'
Step 'Click' '17-actions' 'message-actions-1049624576';Wait '18-edit' '' '^编辑文字$';Step 'Click' '19-edit' '' '编辑文字';Open-Format '20-edit-format'
Check 'Editing restores the server-shaped PreCode language into the language field' '20-edit-format' {param($n) @($n|Where-Object {$_.id -eq 'composer-format-language' -and $_.text -eq 'ts'}).Count -eq 1}
Step 'Click' '21-toggle-off' 'composer-format-block';Wait '22-toggled' 'composer-format-summary' '^可选择部分文字或应用到全部输入$'
Check 'Applying the same range and language removes the restored block' '22-toggled' {param($n) @($n|Where-Object {$_.id -eq 'composer-format-preview-code-language-0'}).Count -eq 0 -and @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Block_native_01'}).Count -eq 1}
Step 'Click' '23-reapply' 'composer-format-block';Step 'Click' '24-save' '' '保存修改';Wait '25-edited' 'message-text-1-1049624576-code-language-0' '^ts$'
Check 'Saving the code edit refreshes the original message and clears its independent edit buffer' '25-edited' {param($n) @($n|Where-Object {$_.text -eq '已编辑'}).Count -eq 1 -and @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text}).Count -eq 0}
Input-Field '26-draft' '' 'Block_draft_01' 'TextArea';Open-Format '27-draft-format';Step 'Click' '28-plain-block' 'composer-format-block';Wait '29-default-language' 'composer-format-preview-code-language-0' '^代码块$'
Check 'A new draft has an empty independent language and uses a plain code block' '29-default-language' {param($n) @($n|Where-Object {$_.id -eq 'composer-format-language' -and $_.text}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'composer-format-preview-code-body-0' -and $_.text -eq 'Block_draft_01'}).Count -eq 1}
Step 'Click' '30-close-format' 'composer-format-open';Step 'Click' '31-list' 'chat-back';Step 'Click' '32-other' 'chat-row-4';Input-Field '33-other-draft' '' 'Block_unrelated_draft' 'TextArea';Dismiss-Keyboard '33-other';Step 'Click' '34-list' 'chat-back';Step 'Click' '35-return' 'chat-row-1';Open-Format '36-restored';Wait '37-restored-block' 'composer-format-preview-code-language-0' '^代码块$'
Check 'Cloud draft navigation restores its distinct Pre entity and exact body' '37-restored-block' {param($n) @($n|Where-Object {$_.id -eq 'composer-format-preview-code-body-0' -and $_.text -eq 'Block_draft_01'}).Count -eq 1}
Step 'Click' '38-clear-draft' 'composer-format-clear';Wait '39-cleared-draft' 'composer-format-summary' '^可选择部分文字或应用到全部输入$'
Check 'Clearing the restored draft keeps its body and removes all block card nodes' '39-cleared-draft' {param($n) @($n|Where-Object {$_.id -eq 'composer-format-preview-code-body-0'}).Count -eq 0 -and @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Block_draft_01'}).Count -eq 1}
Step 'Click' '40-close-format' 'composer-format-open';Step 'Click' '41-list' 'chat-back';Step 'Click' '42-other-return' 'chat-row-4';Wait '43-other-preserved' '' '^Block_unrelated_draft$'
Check 'Block formatting, send, edit and navigation preserve the unrelated chat draft' '43-other-preserved' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Block_unrelated_draft'}).Count -eq 1}
Finish-Report 'Whole-input plain and language-tagged code blocks, native labelled monospace card, local style conflict/clear, synthetic send/edit entity roundtrip, same-language toggle and independent cloud/other drafts. Partial/multiline UTF16 ranges, language replacement/validation, multiple blocks and invalid incoming entities core-tested only. No real Telegram server, microphone/clipboard, physical device or ARM64 runtime.'
