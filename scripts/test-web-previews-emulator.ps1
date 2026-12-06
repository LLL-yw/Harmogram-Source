#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/web-previews-0.43.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.43.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Find-WebNodes([string]$label,[string[]]$ids,[bool]$older=$true){
  for($attempt=0;$attempt -lt 7;$attempt++){
    Step 'Dump' "$label-$attempt"
    $nodes=Nodes "$label-$attempt"
    $found=@($ids|Where-Object {$id=$_;@($nodes|Where-Object {$_.id -eq $id -and $_.visible -eq 'true'}).Count -gt 0})
    if($found.Count -eq $ids.Count){Copy-Item "$outputPath/$label-$attempt.json" "$outputPath/$label.json";return}
    if($older){& $hdcPath -t $Device shell uitest uiInput swipe 700 900 700 2250 600|Out-Null}
    else{& $hdcPath -t $Device shell uitest uiInput swipe 700 2200 700 800 600|Out-Null}
  };throw "Web preview nodes not visible: $label"
}
function Text-Y($nodes,[string]$id){$node=$nodes|Where-Object {$_.id -eq $id}|Select-Object -First 1;if(!$node -or $node.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw "Missing bounds: $id"};[int]$Matches[2]}
Start-App
Step 'Click' '03-source' 'chat-row-1'
Input-Field '04-source-draft' '' 'Preview_draft_stays' 'TextArea'
Step 'Back' '05-keyboard'
Step 'Click' '06-list' 'chat-back'
Find-WebNodes '07-preview-chat' @('chat-row-9') $false
Step 'Click' '08-open-preview-chat' 'chat-row-9'
Wait '09-invalid-message' 'message-text-9-314572800'
Check 'An invalid preview URL leaves its original message without an actionable preview card' '09-invalid-message' {param($n) @($n|Where-Object {$_.id -eq 'message-web-preview-9-314572800'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'message-text-9-314572800' -and $_.text -eq '预览失效后只保留消息正文。'}).Count -eq 1}
Input-Field '10-preview-draft' '' 'Preview_chat_draft' 'TextArea'
Step 'Back' '11-preview-keyboard'
Find-WebNodes '12-first-card' @('message-text-9-104857600','web-preview-title-9-104857600','web-preview-host-9-104857600','message-actions-104857600')
Check 'A message preview renders supplied title, description and author as plain metadata' '12-first-card' {param($n) @($n|Where-Object {$_.id -eq 'web-preview-title-9-104857600' -and $_.text -eq '合成文章 · 清晰的网页预览'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'web-preview-description-9-104857600' -and $_.text -eq '正文只读取消息里已有的预览信息，不会请求网页。'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'web-preview-author-9-104857600' -and $_.text -eq 'Harmogram 演示'}).Count -eq 1}
Check 'Preview footer displays the actual host rather than spoofable provider display URL' '12-first-card' {param($n) @($n|Where-Object {$_.id -eq 'web-preview-host-9-104857600' -and $_.text -eq 'example.org'}).Count -eq 1 -and @($n|Where-Object {$_.text -match 'trusted\.example'}).Count -eq 0}
Check 'Default preview placement is below its own message text' '12-first-card' {param($n) (Text-Y $n 'web-preview-title-9-104857600') -gt (Text-Y $n 'message-text-9-104857600')}
Capture 'web-preview-below-text'
Step 'Click' '13-first-target' 'message-web-preview-9-104857600'
Wait '14-first-confirm' 'message-link-target' '^https://example.org/article\?ref=harmogram$'
Check 'Tapping the card freshly confirms its real destination despite skip-confirmation metadata' '14-first-confirm' {param($n) @($n|Where-Object {$_.id -eq 'message-link-host' -and $_.text -eq '目标：example.org'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'message-link-confirm' -and $_.text -eq '交给系统打开'}).Count -eq 1}
Capture 'web-preview-target-confirmation'
Step 'Click' '15-cancel-target' 'message-actions-close'
Wait '16-draft-after-cancel' '' '^Preview_chat_draft$'
Check 'Canceling a preview target preserves this chats exact input' '16-draft-after-cancel' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Preview_chat_draft'}).Count -eq 1}
Step 'Click' '17-link-list' 'message-links-9-104857600'
Wait '18-preview-link-choice' 'message-link-option-0'
Check 'Forced preview URL remains available in the message link list exactly once' '18-preview-link-choice' {param($n) @($n|Where-Object {$_.id -eq 'message-link-option-0'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'message-link-option-1'}).Count -eq 0 -and @($n|Where-Object {$_.text -eq 'example.org · 交给系统打开'}).Count -eq 1}
Step 'Click' '19-close-list' 'message-actions-close'
Step 'Click' '20-message-menu' 'message-actions-104857600'
Wait '21-message-menu' 'message-select-start'
Step 'Click' '22-select' 'message-select-start'
Wait '23-selected' 'selection-count'
Check 'Multi-select keeps URL buttons disabled and has no opened target' '23-selected' {param($n) @($n|Where-Object {$_.id -eq 'message-links-9-104857600' -and $_.enabled -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'message-link-target'}).Count -eq 0}
Step 'Click' '23-toggle-card-off' 'message-web-preview-9-104857600'
Wait '23-card-off' 'selection-count' '^已选择 0 / 100 条$'
Check 'A card tap in multi-select deselects its message exactly once without navigating' '23-card-off' {param($n) @($n|Where-Object {$_.id -eq 'message-link-target'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'message-select-9-104857600' -and $_.text -eq '○'}).Count -eq 1}
Step 'Click' '23-toggle-card-on' 'message-web-preview-9-104857600'
Wait '23-card-on' 'selection-count' '^已选择 1 / 100 条$'
Check 'A second card tap restores only its message selection' '23-card-on' {param($n) @($n|Where-Object {$_.id -eq 'message-select-9-104857600' -and $_.text -eq '✓'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'message-link-target'}).Count -eq 0}
Step 'Click' '24-cancel-selection' 'selection-cancel'
Wait '25-draft-after-selection' '' '^Preview_chat_draft$'
Check 'Canceling multi-select restores the preview chats draft' '25-draft-after-selection' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Preview_chat_draft'}).Count -eq 1}
Find-WebNodes '26-above-card' @('web-preview-title-9-209715200','message-text-9-209715200') $false
Check 'Explicit above-text placement is preserved for the second preview' '26-above-card' {param($n) (Text-Y $n 'web-preview-title-9-209715200') -lt (Text-Y $n 'message-text-9-209715200')}
Capture 'web-preview-above-text'
Step 'Click' '27-second-target' 'message-web-preview-9-209715200'
Wait '28-second-confirm' 'message-link-target' '^https://example.net/above$'
Check 'A different preview confirms its own source and target without retaining the previous host' '28-second-confirm' {param($n) @($n|Where-Object {$_.id -eq 'message-link-host' -and $_.text -eq '目标：example.net'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'message-link-target' -and $_.text -match 'example.org'}).Count -eq 0}
Step 'Back' '29-cancel-confirmation'
Wait '30-preview-chat-returned' '' '^Preview_chat_draft$'
Check 'System Back closes preview confirmation and leaves the source message view' '30-preview-chat-returned' {param($n) @($n|Where-Object {$_.id -eq 'chat-title' -and $_.text -eq '网页预览 · 演示'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'message-link-target'}).Count -eq 0}
Step 'Click' '31-list' 'chat-back'
Find-WebNodes '32-original-chat' @('chat-row-1')
Step 'Click' '33-original' 'chat-row-1'
Wait '34-original-draft' '' '^Preview_draft_stays$'
Check 'Web cards and both confirmations preserve the original unrelated chat draft' '34-original-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Preview_draft_stays'}).Count -eq 1}
Finish-Report 'Native synthetic received web preview text metadata, actual domain, above/below placement, invalid URL fallback, forced URL choice, fresh target confirmation/cancel, multi-select activation gates and independent drafts. No external webpage, thumbnail or embedded player fetched; browser launch and real Telegram previews remain untested.'
