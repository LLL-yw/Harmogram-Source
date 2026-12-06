#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/message-deep-links-0.48.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.48.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Open-Message-Preview([string]$label){
  Step 'Click' "$label-links" 'message-links-1-1049624576'
  Wait "$label-options" 'message-link-option-0'
  Step 'Click' "$label-option" 'message-link-option-0'
  Wait "$label-confirm" 'message-link-confirm'
  Step 'Click' "$label-confirm-open" 'message-link-confirm'
  Wait "$label-preview" 'deep-link-open'
}
Start-App
Step 'Click' '03-source' 'chat-row-1'
Input-Field '04-link' '' 'https://t.me/tgx_demo/10' 'TextArea'
Step 'Click' '05-send-link' '' '发送'
Wait '06-link-ready' 'message-links-1-1049624576'
Input-Field '07-draft' '' 'Deep_link_draft' 'TextArea'
Step 'Back' '08-keyboard'
Open-Message-Preview '09-first'
Check 'Message bubble URL reaches the explicit synthetic message preview' '09-first-preview' {param($n) @($n|Where-Object {$_.id -eq 'deep-link-demo'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'deep-link-title' -and $_.text -eq 'Telegram X 研究 · 演示'}).Count -eq 1}
Check 'Preview contains the cache-external original message and a separate confirmation' '09-first-preview' {param($n) @($n|Where-Object {$_.id -eq 'deep-link-text' -and $_.text -match '深层搜索样例 00'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'deep-link-open' -and $_.enabled -eq 'true'}).Count -eq 1}
Capture 'message-link-preview'
Step 'Click' '10-cancel-preview' 'deep-link-back'
Wait '11-original-draft' '' '^Deep_link_draft$'
Check 'Cancelling a bubble message preview preserves the exact source draft' '11-original-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Deep_link_draft'}).Count -eq 1}
Open-Message-Preview '12-second'
Step 'Click' '13-locate-original' 'deep-link-open'
Wait '14-target-title' 'chat-title' '^Telegram X 研究 · 演示$'
Wait '15-target-text' '' '深层搜索样例 00'
Check 'Confirmed link navigates to its own chat and focused-message state' '15-target-text' {param($n) @($n|Where-Object {$_.id -eq 'search-focused-message'}).Count -eq 1}
Check 'The actual older target message is visible after positioning' '15-target-text' {param($n) @($n|Where-Object {$_.text -match '深层搜索样例 00' -and $_.visible -eq 'true'}).Count -ge 1}
Capture 'message-link-positioned'
Step 'Click' '16-list' 'chat-back'
Step 'Click' '17-source' 'chat-row-1'
Wait '18-source-draft' '' '^Deep_link_draft$'
Check 'Returning from the target chat keeps the source draft' '18-source-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Deep_link_draft'}).Count -eq 1}
Step 'Click' '19-list' 'chat-back'
Step 'Click' '20-scan' '' '扫码加好友'
Wait '21-scan' 'social-link-input'
Input-Field '22-private-message' 'social-link-input' 'https://t.me/c/30/10'
Step 'Back' '23-private-keyboard'
Step 'Click' '24-private-preview' 'social-preview-link'
Wait '25-private-target' 'deep-link-title' '^Telegram X 研究 · 演示$'
Check 'Private-channel URL resolves through message info instead of a profile or invite' '25-private-target' {param($n) @($n|Where-Object {$_.id -eq 'deep-link-open' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'social-add-contact'}).Count -eq 0}
Step 'Click' '26-private-cancel' 'deep-link-back'
Wait '27-empty-scan' 'social-link-input'
Check 'Returning to scanner clears the consumed message URL' '27-empty-scan' {param($n) @($n|Where-Object {$_.id -eq 'social-link-input' -and $_.text -eq ''}).Count -eq 1}
Input-Field '28-topic-url' 'social-link-input' 'https://t.me/tgx_demo/10?thread=10'
Step 'Back' '29-topic-keyboard'
Step 'Click' '30-topic-preview' 'social-preview-link'
Wait '31-topic-target' 'deep-link-topic'
Check 'Topic-bearing links retain their own topic metadata' '31-topic-target' {param($n) @($n|Where-Object {$_.id -eq 'deep-link-topic' -and $_.text -eq '话题目标 · 10'}).Count -eq 1}
Check 'Topic navigation cannot silently fall back to the main conversation' '31-topic-target' {param($n) @($n|Where-Object {$_.id -eq 'deep-link-open' -and $_.enabled -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'deep-link-notice' -and $_.text -match '话题|当前只显示预览'}).Count -eq 1}
Capture 'topic-link-preview-only'
Step 'Click' '32-topic-back' 'deep-link-back'
Step 'Back' '33-list'
Step 'Click' '34-source' 'chat-row-1'
Wait '35-draft-before-external' '' '^Deep_link_draft$'
& $hdcPath -t $Device shell "aa start -b com.example.harmogram -A ohos.want.action.viewData -U 'tg://privatepost?channel=30&post=10'"|Set-Content -Encoding utf8 "$outputPath/warm-message-link.log"
Wait '36-incoming' 'incoming-open'
Check 'Warm external message links enter the explicit incoming-link queue' '36-incoming' {param($n) @($n|Where-Object {$_.id -eq 'incoming-open' -and $_.enabled -eq 'true'}).Count -eq 1}
Step 'Click' '37-open-incoming' 'incoming-open'
Wait '38-external-preview' 'deep-link-title' '^Telegram X 研究 · 演示$'
Check 'External link preview matches the same internal message target' '38-external-preview' {param($n) @($n|Where-Object {$_.id -eq 'deep-link-text' -and $_.text -match '深层搜索样例 00'}).Count -eq 1}
Step 'Click' '39-external-cancel' 'deep-link-back'
Wait '40-final-draft' '' '^Deep_link_draft$'
Check 'Cancelling external preview preserves the current draft and clears the queue' '40-final-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Deep_link_draft'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'incoming-count'}).Count -eq 0}
Finish-Report 'Synthetic bubble/scanner/private/warm-intent message links, explicit preview/cancel and cache-external original positioning, topic metadata without wrong-main-chat fallback and source draft preservation. Physical camera, actual external app dispatch and real Telegram links untested.'
