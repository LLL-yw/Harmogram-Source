#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/text-styles-0.32.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.32.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Open-Format([string]$label){Step 'Click' "$label-open" 'composer-format-open';Wait $label 'composer-format-range' '^范围：全部输入文字$'}
function Reveal-Caption {
  for($attempt=0;$attempt -lt 12;$attempt++){
    Step 'Dump' "40-caption-visible-$attempt";$nodes=Nodes "40-caption-visible-$attempt"
    if($nodes|Where-Object {$_.id -eq 'message-text-2-741343232' -and $_.visible -eq 'true'}){return}
    $list=$nodes|Where-Object {$_.type -eq 'List' -and $_.visible -eq 'true'}|Select-Object -First 1
    if(!$list -or $list.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw 'Observed message list unavailable'}
    $x=[int](([int]$Matches[1]+[int]$Matches[3])/2);$top=[int]$Matches[2];$height=[int]$Matches[4]-$top
    & $hdcPath -t $Device shell uitest uiInput swipe $x ([int]($top+$height*0.25)) $x ([int]($top+$height*0.75)) 600|Out-Null
  };throw 'Exact caption could not be revealed'
}
Start-App
Step 'Click' '03-incoming-private' 'chat-row-4'
Wait '04-formatted-welcome' 'message-text-4-104857600' '^欢迎来到 Harmogram 的离线演示。$'
Check 'Formatted incoming text retains complete accessible text while native spans draw four styles' '04-formatted-welcome' {param($n) @($n|Where-Object {$_.id -eq 'message-text-4-104857600' -and $_.text -eq '欢迎来到 Harmogram 的离线演示。'}).Count -eq 1}
Capture 'incoming-four-styles'
Step 'Click' '05-list' 'chat-back'
Step 'Click' '06-source' 'chat-row-1'
Capture 'plain-chat-after-formatted'
& 'C:\Users\30977\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe' "$PSScriptRoot/inspect-text-style-screenshots.py" $OutputDirectory '04-formatted-welcome' 'incoming-four-styles' '06-source' 'plain-chat-after-formatted'
if($LASTEXITCODE -ne 0){throw 'Styled/plain screenshot comparison failed'}
Check 'Identical bodies in different chats use distinct styled and plain glyph masks' '06-source' {param($n) $comparison=Get-Content "$outputPath/comparison.json" -Raw|ConvertFrom-Json; $comparison.identicalText -eq $true -and $comparison.differentGlyphMasks -eq $true -and $comparison.changedPixelRatio -gt 0.005 -and @($n|Where-Object {$_.id -eq 'message-text-1-104857600'}).Count -eq 1}
Input-Field '07-input' '' 'Format_native' 'TextArea'
Open-Format '08-range'
Check 'Opening formatting freezes an explicit whole-input range and preserves the input text' '08-range' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Format_native'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'composer-format-preview' -and $_.text -eq 'Format_native'}).Count -eq 1}
Step 'Click' '09-bold' 'composer-format-bold'
Wait '10-bold-summary' 'composer-format-summary' '^已保留 1 项文字格式$'
Check 'Bold adds one entity without changing text' '10-bold-summary' {param($n) @($n|Where-Object {$_.id -eq 'composer-format-preview' -and $_.text -eq 'Format_native'}).Count -eq 1}
Step 'Click' '11-italic' 'composer-format-italic'
Wait '12-bold-italic' 'composer-format-summary' '^已保留 2 项文字格式$'
Capture 'bold-italic-preview'
Step 'Click' '13-underline' 'composer-format-underline'
Step 'Click' '14-strike' 'composer-format-strike'
Wait '15-four-entities' 'composer-format-summary' '^已保留 4 项文字格式$'
Check 'Four style toggles preserve all entities and expose a preview' '15-four-entities' {param($n) @($n|Where-Object {$_.id -eq 'composer-format-preview' -and $_.text -eq 'Format_native'}).Count -eq 1}
Step 'Click' '16-toggle-underline-off' 'composer-format-underline'
Step 'Click' '17-toggle-strike-off' 'composer-format-strike'
Wait '18-two-remain' 'composer-format-summary' '^已保留 2 项文字格式$'
Check 'Toggling selected underline and strike removes only those styles' '18-two-remain' {param($n) @($n|Where-Object {$_.id -eq 'composer-format-preview' -and $_.text -eq 'Format_native'}).Count -eq 1}
Step 'Click' '19-clear-styles' 'composer-format-clear'
Wait '20-cleared' 'composer-format-summary' '^可选择部分文字或应用到全部输入$'
Check 'Clearing styles leaves the exact original input unchanged' '20-cleared' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Format_native'}).Count -eq 1}
Step 'Click' '21-bold-for-send' 'composer-format-bold'
Step 'Click' '22-send' '' '发送'
Wait '23-sent-bold' 'message-text-1-1049624576' '^Format_native$'
Check 'Formatted send closes the formatting panel and clears accepted input' '23-sent-bold' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'composer-format-preview'}).Count -eq 0}
Capture 'sent-bold-message'
Step 'Click' '24-sent-actions' 'message-actions-1049624576'
Wait '25-edit-menu' '' '^编辑文字$'
Step 'Click' '26-edit' '' '编辑文字'
Wait '27-edit-buffer' '' '^Format_native$'
Open-Format '28-edit-format'
Step 'Click' '29-edit-italic' 'composer-format-italic'
Wait '30-edit-two-entities' 'composer-format-summary' '^已保留 2 项文字格式$'
Step 'Click' '31-save-edit' '' '保存修改'
Wait '32-edited-message' 'message-text-1-1049624576' '^Format_native$'
Check 'Format-only edit refreshes the original message and marks it edited' '32-edited-message' {param($n) @($n|Where-Object {$_.text -eq '已编辑'}).Count -eq 1 -and @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text}).Count -eq 0}
Capture 'edited-bold-italic-message'
Input-Field '33-new-draft' '' 'Styled_draft' 'TextArea'
Open-Format '34-draft-format'
Step 'Click' '35-draft-bold' 'composer-format-bold'
Step 'Click' '36-draft-strike' 'composer-format-strike'
Step 'Click' '37-close-format' 'composer-format-open'
Step 'Click' '38-list' 'chat-back'
Step 'Click' '39-media-chat' 'chat-row-2'
Reveal-Caption
Wait '40-caption' 'message-text-2-741343232' '^共享媒体文档 · 原创离线说明$'
Check 'Media caption uses the same formatted text renderer and keeps its text intact' '40-caption' {param($n) @($n|Where-Object {$_.id -eq 'message-text-2-741343232' -and $_.text -eq '共享媒体文档 · 原创离线说明'}).Count -eq 1}
Capture 'formatted-caption'
Step 'Click' '41-list' 'chat-back'
Step 'Click' '42-return-source' 'chat-row-1'
Wait '43-draft-restored' 'composer-format-summary' '^已保留 2 项文字格式$'
Check 'Chat switch and cloud draft reload preserve text and its two style entities' '43-draft-restored' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Styled_draft'}).Count -eq 1}
Open-Format '44-restored-preview'
Capture 'restored-styled-draft'
Step 'Click' '45-clear-draft-style' 'composer-format-clear'
Wait '46-restored-clear' 'composer-format-summary' '^可选择部分文字或应用到全部输入$'
Step 'Back' '47-close-format-back'
Step 'Dump' '48-final-draft'
Check 'Back closes inline formatting while preserving the unformatted draft' '48-final-draft' {param($n) @($n|Where-Object {$_.id -eq 'composer-format-preview'}).Count -eq 0 -and @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Styled_draft'}).Count -eq 1}
Finish-Report 'Native received four styles, whole-input style add/toggle/clear/preview, formatted send/edit, media caption and cloud draft navigation. Selected-subrange UTF-16 behavior and actual outgoing entities core-verified; overlapping underline+strike retains both entities but renderer prioritizes strike. Synthetic Telegram only.'
