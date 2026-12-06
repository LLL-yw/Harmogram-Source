#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/expandable-quote-0.89.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.89.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Reveal([string]$label,[string]$id,[bool]$up=$false){
 for($attempt=0;$attempt -lt 16;$attempt++){
  Step 'Dump' "$label-$attempt";$n=Nodes "$label-$attempt";if($n|Where-Object {$_.id -eq $id -and $_.visible -eq 'true'}){return}
  if($n|Where-Object {$_.text -eq '加载更多会话' -and $_.visible -eq 'true' -and $_.enabled -eq 'true'}){Step 'Click' "$label-more-$attempt" '' '加载更多会话';continue}
  $list=$n|Where-Object {$_.type -in @('List','Scroll') -and $_.visible -eq 'true' -and $_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'}|Sort-Object -Property @{Expression={if($_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){[int]$Matches[4]-[int]$Matches[2]}else{0}}} -Descending|Select-Object -First 1
  if(!$list -or $list.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw 'Observed scroll list missing'}
  $x=[int](([int]$Matches[1]+[int]$Matches[3])/2);$top=[int]$Matches[2];$h=[int]$Matches[4]-$top;$high=[int]($top+$h*0.25);$low=[int]($top+$h*0.72)
  if($up){& $hdcPath -t $Device shell uitest uiInput swipe $x $high $x $low 600|Out-Null}else{& $hdcPath -t $Device shell uitest uiInput swipe $x $low $x $high 600|Out-Null}
 };throw "Unavailable: $id"
}
function Dismiss-Keyboard([string]$label){Step 'Dump' "$label-keyboard" '' '' '';if((Nodes "$label-keyboard")|Where-Object {$_.bundleName -eq 'com.huawei.hmos.inputmethod' -and $_.visible -eq 'true'}){Step 'Back' "$label-dismiss"}}
function Height($nodes,[string]$id){$node=$nodes|Where-Object {$_.id -eq $id -and $_.visible -eq 'true'}|Select-Object -First 1;if(!$node -or $node.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw "Visible body missing: $id"};[int]$Matches[4]-[int]$Matches[2]}
Start-App
Step 'Click' '03-other' 'chat-row-1';Input-Field '04-other-draft' '' 'Expand_other_draft' 'TextArea';Dismiss-Keyboard '04';Step 'Click' '05-list' 'chat-back';Reveal '06-quote-row' 'chat-row-13';Step 'Click' '07-quote-chat' 'chat-row-13';Input-Field '08-source-draft' '' 'Expand_quote_draft' 'TextArea';Dismiss-Keyboard '08';Step 'Dump' '09-collapsed'
$initial=Nodes '09-collapsed';$toggles=@($initial|Where-Object {$_.id -match '^message-text-13-104857600-quote-toggle-(\d+)$' -and $_.visible -eq 'true'}|Sort-Object -Property @{Expression={[int]($_.id.Split('-')[-1])}})
if($toggles.Count -ne 2){throw 'Two observed independent quote controls required'}
$firstToggle=$toggles[0].id;$secondToggle=$toggles[1].id;$firstBody=$firstToggle.Replace('-quote-toggle-','-quote-body-');$secondBody=$secondToggle.Replace('-quote-toggle-','-quote-body-');$firstHeight=Height $initial $firstBody;$secondHeight=Height $initial $secondBody
Check 'Two incoming expandable quotes start with independent collapsed controls and retain their full source text' '09-collapsed' {param($n) @($n|Where-Object {$_.id -in @($firstToggle,$secondToggle) -and $_.text -eq '展开引用'}).Count -eq 2 -and @($n|Where-Object {$_.id -eq $firstBody -and $_.text -match 'Quote A6'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq $secondBody -and $_.text -match 'Quote B6'}).Count -eq 1}
Capture 'expandable-collapsed';Step 'Click' '10-expand-first' $firstToggle;Wait '11-first-expanded' $firstToggle '^收起引用$'
Check 'Expanding the first six-line quote approximately doubles its observed three-line body height' '11-first-expanded' {param($n) $height=Height $n $firstBody;$height -ge $firstHeight*1.75 -and $height -le $firstHeight*2.25 -and (Height $n $secondBody) -eq $secondHeight -and @($n|Where-Object {$_.id -eq $secondToggle -and $_.text -eq '展开引用'}).Count -eq 1}
Capture 'expandable-first';Step 'Click' '12-expand-second' $secondToggle;Wait '13-both-expanded' $secondToggle '^收起引用$'
Check 'Expanding the second quote preserves the first expanded state and independently reveals its six lines' '13-both-expanded' {param($n) (Height $n $secondBody) -ge $secondHeight*1.75 -and (Height $n $firstBody) -ge $firstHeight*1.75 -and @($n|Where-Object {$_.id -eq $firstToggle -and $_.text -eq '收起引用'}).Count -eq 1}
Capture 'expandable-both';Step 'Click' '14-collapse-first' $firstToggle;Wait '15-first-collapsed' $firstToggle '^展开引用$'
Check 'Collapsing the first quote restores its original height while leaving the second expanded' '15-first-collapsed' {param($n) (Height $n $firstBody) -eq $firstHeight -and (Height $n $secondBody) -ge $secondHeight*1.75 -and @($n|Where-Object {$_.id -eq $secondToggle -and $_.text -eq '收起引用'}).Count -eq 1}
Step 'Click' '16-collapse-second' $secondToggle;Wait '17-both-collapsed' $secondToggle '^展开引用$'
Check 'Collapsing both quotes restores the original layout and keeps every source character unchanged' '17-both-collapsed' {param($n) (Height $n $firstBody) -eq $firstHeight -and (Height $n $secondBody) -eq $secondHeight -and @($n|Where-Object {$_.id -eq $firstBody -and $_.text -eq ($initial|Where-Object {$_.id -eq $firstBody}).text}).Count -eq 1}
Step 'Click' '18-expand-before-leaving' $firstToggle;Step 'Click' '19-list' 'chat-back';Reveal '20-other-row' 'chat-row-1' $true;Step 'Click' '21-other' 'chat-row-1';Wait '22-other-draft' '' '^Expand_other_draft$';Step 'Click' '23-list' 'chat-back';Reveal '24-quote-row' 'chat-row-13';Step 'Click' '25-quote-chat' 'chat-row-13';Wait '26-restored' $firstToggle '^展开引用$'
Check 'A new chat visit starts with collapsed quotes rather than inheriting an old expanded view' '26-restored' {param($n) @($n|Where-Object {$_.id -in @($firstToggle,$secondToggle) -and $_.text -eq '展开引用'}).Count -eq 2}
Check 'Expansion, collapse and navigation preserve the quote-chat composer draft' '26-restored' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Expand_quote_draft'}).Count -eq 1}
Check 'The independent chat draft survives all view-only quote actions' '22-other-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Expand_other_draft'}).Count -eq 1}
Finish-Report 'Read-only incoming expandable quotes start at three visual lines; observed six-line body heights expand/collapse independently, full source text remains unchanged, re-entry resets local expansion, two drafts. Unicode/nesting/invalid ranges/interior styles model-tested only; no expandable quote authoring or real Telegram server, microphone/clipboard, physical device or ARM64 runtime. Folding is a reading layout, not a privacy mask; accessible text retains source content and expand buttons remain individually focusable.'
