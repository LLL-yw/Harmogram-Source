#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/chat-activity-0.31.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.31.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Wait-NoActivity([string]$label){
  for($attempt=0;$attempt -lt 12;$attempt++){
    Step 'Dump' "$label-$attempt"
    if(@(Nodes "$label-$attempt"|Where-Object {$_.id -eq 'chat-activity' -and $_.visible -eq 'true'}).Count -eq 0){Copy-Item "$outputPath/$label-$attempt.json" "$outputPath/$label.json";return}
  };throw "Activity did not clear: $label"
}
Start-App
Step 'Click' '03-group' 'chat-row-2'
Wait '04-incoming-typing' 'chat-activity' '正在输入'
Check 'Group header displays the synthetic incoming user typing state' '04-incoming-typing' {param($n) @($n|Where-Object {$_.id -eq 'chat-activity' -and $_.text -match '小雨 林正在输入'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'chat-title' -and $_.text -eq '鸿蒙开发交流 · 演示'}).Count -eq 1}
Capture 'incoming-typing'
Wait '05-recording-voice' 'chat-activity' '阿明正在录音'
Check 'A different sender recording voice replaces the canceled typing user' '05-recording-voice' {param($n) @($n|Where-Object {$_.id -eq 'chat-activity' -and $_.text -match '阿明正在录音' -and $_.text -notmatch '小雨'}).Count -eq 1}
Capture 'incoming-recording'
Wait-NoActivity '06-activity-expired'
Check 'Canceled or expired activity disappears while chat status stays available' '06-activity-expired' {param($n) @($n|Where-Object {$_.id -eq 'chat-activity'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'chat-subtitle' -and $_.text -eq '3 位成员 · 离线演示'}).Count -eq 1}
Input-Field '07-group-draft' '' 'Activity_draft_stays' 'TextArea'
Step 'Back' '08-dismiss-keyboard'
Step 'Click' '09-list' 'chat-back'
Step 'Click' '10-private' 'chat-row-4'
Wait '11-private-ready' 'message-text-4-629145600'
Check 'Changing chats does not carry the group activity or source draft into private chat' '11-private-ready' {param($n) @($n|Where-Object {$_.id -eq 'chat-activity'}).Count -eq 0 -and @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text}).Count -eq 0}
Input-Field '12-private-draft' '' 'Private_activity_draft' 'TextArea'
Step 'Back' '13-private-keyboard-dismissed'
& $hdcPath -t $Device shell uitest uiInput keyEvent Home|Out-Null
& $hdcPath -t $Device shell aa start -b com.example.harmogram -a EntryAbility|Set-Content "$outputPath/resume.log"
Wait '14-resumed-private' '' '^Private_activity_draft$'
Check 'Home and resume keep the private draft and do not revive unrelated activity' '14-resumed-private' {param($n) @($n|Where-Object {$_.id -eq 'chat-activity'}).Count -eq 0 -and @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Private_activity_draft'}).Count -eq 1}
Step 'Click' '15-list' 'chat-back'
Step 'Click' '16-original-group' 'chat-row-2'
Wait '17-group-draft-restored' '' '^Activity_draft_stays$'
Check 'Returning to the group restores only its own original draft' '17-group-draft-restored' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Activity_draft_stays'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq 'Private_activity_draft'}).Count -eq 0}
Step 'Click' '18-actions' 'message-actions-742391808'
Wait '19-menu' 'message-select-start'
Step 'Click' '20-multi' 'message-select-start'
Wait '21-selection' 'selection-count' '^已选择 1 / 100 条$'
Check 'Entering selection removes the editable composer without discarding text' '21-selection' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.visible -eq 'true'}).Count -eq 0}
Step 'Click' '22-cancel-multi' 'selection-cancel'
Wait '23-composer-restored' '' '^Activity_draft_stays$'
Step 'Click' '24-send-draft' '' '发送'
Wait '25-sent-message' 'message-text-2-1049624576' '^Activity_draft_stays$'
Check 'Submitting the restored draft sends exactly its text and clears the composer' '25-sent-message' {param($n) @($n|Where-Object {$_.id -eq 'message-text-2-1049624576' -and $_.text -eq 'Activity_draft_stays'}).Count -eq 1 -and @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text}).Count -eq 0}
Finish-Report 'Native synthetic incoming typing/voice state, cancel/expiry, header, actual input, chat/Home/draft/selection/send isolation. No actual voice recording; sendChatAction fields/throttle/ordering verified by core tests, not claimed as real Telegram delivery.'
