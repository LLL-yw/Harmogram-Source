#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/account-devices-0.36.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.36.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Reveal-Control([string]$label,[string]$id){
  for($attempt=0;$attempt -lt 5;$attempt++){
    Step 'Dump' "$label-$attempt"
    $node=Nodes "$label-$attempt"|Where-Object {$_.id -eq $id -and $_.visible -eq 'true'}|Select-Object -First 1
    if($node -and $node.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$' -and ([int]$Matches[4]-[int]$Matches[2]) -gt 30){Copy-Item "$outputPath/$label-$attempt.json" "$outputPath/$label.json";return}
    Step 'Swipe' "$label-scroll-$attempt"
  };throw "Device control not visible: $id"
}
Start-App
Step 'Click' '03-source' 'chat-row-1'
Input-Field '04-source-draft' '' 'Devices_draft_stays' 'TextArea'
Step 'Back' '05-dismiss-keyboard'
Step 'Click' '06-list' 'chat-back'
Step 'Click' '07-settings' 'open-settings'
Wait '08-device-entry' 'settings-devices'
Check 'Authorized offline account exposes the device-management entry' '08-device-entry' {param($n) @($n|Where-Object {$_.id -eq 'settings-devices' -and $_.enabled -eq 'true'}).Count -eq 1}
Step 'Click' '09-devices' 'settings-devices'
Wait '10-device-list' 'devices-count' '^登录会话：3 个$'
Check 'Device list shows its exact count, auto-end period and explicit synthetic scope' '10-device-list' {param($n) @($n|Where-Object {$_.id -eq 'devices-ttl' -and $_.text -eq '连续 180 天未使用的会话将由 Telegram 自动结束'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'devices-mode' -and $_.text -match '所有设备、IP 与机器人均为合成'}).Count -eq 1}
Check 'Connected business bot is displayed separately above devices' '10-device-list' {param($n) @($n|Where-Object {$_.id -eq 'devices-business-bot' -and $_.text -eq '已连接企业机器人'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'devices-bot-remove' -and $_.enabled -eq 'true'}).Count -eq 1}
Capture 'device-list'
Reveal-Control '11-current-visible' 'device-detail-9223372036854775807'
Step 'Click' '12-current-details' 'device-detail-9223372036854775807'
Wait '13-current-details' 'device-detail-model' '^鸿蒙模拟器 · 演示$'
Check 'Current session has its details and no terminate-current control' '13-current-details' {param($n) @($n|Where-Object {$_.id -eq 'device-detail-status' -and $_.text -eq '当前设备'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'device-detail-ip' -and $_.text -eq 'IP：192.0.2.1'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'device-terminate-one'}).Count -eq 0}
Capture 'current-device-details'
Step 'Back' '14-system-back-details'
Wait '15-list-after-back' 'devices-count' '^登录会话：3 个$'
Check 'System Back from a device detail returns to devices inside settings' '15-list-after-back' {param($n) @($n|Where-Object {$_.id -eq 'devices-terminate-others'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'settings-devices'}).Count -eq 0}
Reveal-Control '16-desktop-visible' 'device-detail-9007199254740993'
Step 'Click' '17-desktop-detail' 'device-detail-9007199254740993'
Wait '18-desktop-details' 'device-detail-model' '^桌面设备 · 演示$'
Check 'Exact int64 desktop ID opens its own IP and location details' '18-desktop-details' {param($n) @($n|Where-Object {$_.id -eq 'device-detail-ip' -and $_.text -eq 'IP：198.51.100.2'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'device-detail-location' -and $_.text -eq '位置：演示区域 B'}).Count -eq 1}
Reveal-Control '19-one-control' 'device-terminate-one'
Step 'Click' '20-prepare-one' 'device-terminate-one'
Wait '21-one-confirm' 'devices-confirm-submit'
Check 'Single-session confirmation identifies the exact device and preserves current-session scope' '21-one-confirm' {param($n) @($n|Where-Object {$_.id -eq 'devices-confirm-title' -and $_.text -eq '结束此设备会话？'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq '桌面设备 · 演示 · Telegram Desktop · 演示区域 B'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'devices-confirm-scope' -and $_.text -match '仅结束下方设备'}).Count -eq 1}
Step 'Click' '22-cancel-one' 'devices-confirm-cancel'
Wait '23-canceled-details' 'device-detail-model' '^桌面设备 · 演示$'
Check 'Canceling a single-session confirmation keeps the session and returns to its detail' '23-canceled-details' {param($n) @($n|Where-Object {$_.id -eq 'device-terminate-one' -and $_.enabled -eq 'true'}).Count -eq 1}
Step 'Click' '24-prepare-one-again' 'device-terminate-one'
Wait '25-one-ready' 'devices-confirm-submit'
Step 'Click' '26-confirm-one' 'devices-confirm-submit'
Wait '27-after-one' 'devices-count' '^登录会话：2 个$'
Check 'Confirmed single termination refreshes the list while preserving the business connection' '27-after-one' {param($n) @($n|Where-Object {$_.id -eq 'devices-notice' -and $_.text -match '结束会话请求已确认'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'device-detail-9007199254740993'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'devices-business-bot'}).Count -eq 1}
Step 'Click' '28-prepare-others' 'devices-terminate-others'
Wait '29-others-confirm' 'devices-confirm-scope' '^当前列表有 1 个其他会话'
Check 'All-other confirmation states current device retention and independent bot scope' '29-others-confirm' {param($n) @($n|Where-Object {$_.id -eq 'devices-confirm-scope' -and $_.text -match '当前设备保留。企业机器人连接需单独断开。'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq '平板设备 · 演示 · Telegram · 演示区域 C'}).Count -eq 1}
Capture 'terminate-others-confirmation'
Step 'Back' '30-cancel-others-system-back'
Wait '31-others-canceled' 'devices-count' '^登录会话：2 个$'
Check 'System Back cancels all-other confirmation without ending any session' '31-others-canceled' {param($n) @($n|Where-Object {$_.id -eq 'devices-confirm-submit'}).Count -eq 0}
Step 'Click' '32-prepare-others-again' 'devices-terminate-others'
Wait '33-others-ready' 'devices-confirm-submit'
Step 'Click' '34-confirm-others' 'devices-confirm-submit'
Wait '35-current-only' 'devices-count' '^登录会话：1 个$'
Check 'All-other termination retains current exact ID, disables further termination and leaves the bot connected' '35-current-only' {param($n) @($n|Where-Object {$_.id -eq 'device-status-9223372036854775807' -and $_.text -eq '当前设备'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'devices-terminate-others' -and $_.enabled -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'devices-business-bot'}).Count -eq 1}
Step 'Click' '36-prepare-bot' 'devices-bot-remove'
Wait '37-bot-confirm' 'devices-confirm-title' '^断开企业机器人？$'
Check 'Business disconnect has its own confirmation and does not terminate device sessions' '37-bot-confirm' {param($n) @($n|Where-Object {$_.id -eq 'devices-confirm-scope' -and $_.text -eq '将断开企业机器人 ID 9000，不结束设备会话。'}).Count -eq 1}
Step 'Click' '38-cancel-bot' 'devices-confirm-cancel'
Wait '39-bot-kept' 'devices-business-bot'
Step 'Click' '40-prepare-bot-again' 'devices-bot-remove'
Wait '41-bot-ready' 'devices-confirm-submit'
Step 'Click' '42-confirm-bot' 'devices-confirm-submit'
Wait '43-bot-disconnected' 'devices-no-bot'
Check 'Confirmed business disconnect refreshes to no bot while retaining the current session' '43-bot-disconnected' {param($n) @($n|Where-Object {$_.id -eq 'devices-count' -and $_.text -eq '登录会话：1 个'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'devices-bot-remove'}).Count -eq 0}
Capture 'current-only-no-bot'
Step 'Click' '44-refresh' 'devices-refresh'
Wait '45-refreshed' 'devices-count' '^登录会话：1 个$'
Check 'Manual refresh preserves confirmed results and enables no duplicate destructive action' '45-refreshed' {param($n) @($n|Where-Object {$_.id -eq 'devices-terminate-others' -and $_.enabled -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'devices-no-bot'}).Count -eq 1}
Step 'Back' '46-devices-to-settings'
Wait '47-settings' 'settings-devices'
Check 'System Back from the device list returns to settings' '47-settings' {param($n) @($n|Where-Object {$_.id -eq 'devices-count'}).Count -eq 0}
Step 'Back' '48-settings-to-chat-list'
Wait '49-list' 'open-settings'
Step 'Click' '50-source' 'chat-row-1'
Wait '51-source-draft' '' '^Devices_draft_stays$'
Check 'Device management and system navigation preserve chat drafts' '51-source-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Devices_draft_stays'}).Count -eq 1}
Finish-Report 'Native synthetic account device list/details/current-session protection/int64 IDs, single and all-other fresh confirmations/cancel/termination/list refresh, independent business bot cancel/disconnect, system Back and draft preservation. No real account or real device session revoked.'
