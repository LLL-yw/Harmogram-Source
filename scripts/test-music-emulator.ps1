#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/music-0.12.0-20261015-final-run2',[string]$Device='127.0.0.1:5557',[string]$Version='0.12.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function System-Session([string]$label){
  foreach($part in @('metadata','session_info','controller_info')){
    & $hdcPath -t $Device shell "hidumper -s AVSessionService -a -show_$part"|Set-Content -Encoding utf8 "$outputPath/$label-$part.log"
  }
}
function Check-Log([string]$name,[string]$file,[string]$pattern){
  if((Get-Content "$outputPath/$file" -Raw) -notmatch $pattern){throw "System evidence check failed: $name"}
  $checks.Add(@{name=$name;passed=$true;evidence=$file})
}
function Center([string]$label){
  & $hdcPath -t $Device shell uitest uiInput swipe 1180 10 1180 1600 500|Out-Null
  Step 'Dump' $label '' '' ''
  if(!(Nodes $label|Where-Object {$_.id -eq 'control_center_media_card_play_or_pause' -and $_.visible -eq 'true'})){throw 'System media card is not visible'}
}
function Position([string]$label){
  $status=(Nodes $label|Where-Object {$_.id -eq 'music-status'}|Select-Object -First 1).text
  if($status -notmatch '· ([\d.]+) /'){throw "Missing playback time: $label"};return [double]$Matches[1]
}
Start-App
Step 'Click' '03-chat' '' '鸿蒙开发交流 · 演示'
Step 'Click' '04-download-a' 'media-download-103'
Step 'Click' '05-download-b' 'media-download-104'
Wait '06-a-ready' 'media-open-103'
Wait '07-b-ready' 'media-open-104'
Check 'Two audio messages expose native play actions after download' '07-b-ready' {param($n) @($n|Where-Object {$_.id -in @('media-open-103','media-open-104')}).Count -eq 2}
foreach($id in @(103,104)){
  & $hdcPath -t $Device file recv "/data/app/el2/100/base/com.example.harmogram/haps/entry/files/media-demo/music-$id.m4a" "$outputPath/downloaded-$id.m4a"|Out-Null
  $fixtures=Get-Content "$workspacePath/dist/music-fixtures-0.12.0.json" -Raw|ConvertFrom-Json
  $actual=(Get-FileHash "$outputPath/downloaded-$id.m4a" -Algorithm SHA256).Hash.ToLowerInvariant()
  if($actual -ne $fixtures."music-$id.m4a".sha256){throw 'Downloaded AAC differs from original fixture'}
  $checks.Add(@{name="Actual downloaded AAC $id matches original SHA256";passed=$true;evidence="downloaded-$id.m4a";sha256=$actual})
}
Step 'Click' '08-open-a' 'media-open-103'
Wait '09-playing' 'music-status' '^播放中.*45.0 秒$'
Check 'Real AVPlayer prepares and starts the AAC file' '09-playing' {param($n) @($n|Where-Object {$_.id -eq 'music-title' -and $_.text -ceq 'Harmogram 音乐测试 A'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'music-error'}).Count -eq 0}
Step 'Dump' '10-time-advances'
if((Position '10-time-advances') -le (Position '09-playing')){throw 'Audio playback time did not advance'}
$checks.Add(@{name='Actual audio playback clock advances';passed=$true;evidence='10-time-advances.json';comparedWith='09-playing.json'})
Step 'Click' '11-pause-app' 'music-toggle'
Wait '12-paused-app' 'music-status' '^已暂停'
Check 'System media session is active with paused playback' '12-paused-app' {param($n) @($n|Where-Object {$_.id -eq 'music-session-state' -and $_.text -ceq '已接入系统媒体播控'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'music-background-state' -and $_.text -ceq '暂停时释放后台音频任务'}).Count -eq 1}
System-Session '13-paused'
Check-Log 'OS media metadata includes the current title' '13-paused-metadata.log' 'title\s*: Harmogram 音乐测试 A'
Check-Log 'OS media metadata includes the artist and duration' '13-paused-metadata.log' '(?s)artist\s*: 离线合成测试音.*duration\s*: 45000'
Check-Log 'OS AVSession belongs to Harmogram' '13-paused-session_info.log' 'com.example.harmogram'
Check-Log 'OS controller reflects paused AVPlayer state' '13-paused-controller_info.log' 'state\s*: paused'
Capture 'music-player-paused'
Center '14-control-center'
Check 'Actual control center displays the track title and artist' '14-control-center' {param($n) @($n|Where-Object {$_.id -eq 'MCC_Text_title' -and $_.text -ceq 'Harmogram 音乐测试 A'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'MCC_Text_artist' -and $_.text -ceq '离线合成测试音'}).Count -eq 1}
Step 'Click' '15-system-play' 'control_center_media_card_play_or_pause' '' ''
Step 'Back' '16-system-play-return' '' '' ''
Wait '17-system-playing' 'music-status' '^播放中'
Check 'System play command reaches AVPlayer and enables background audio' '17-system-playing' {param($n) @($n|Where-Object {$_.id -eq 'music-background-state' -and $_.text -ceq '后台音频任务已启用'}).Count -eq 1}
Center '18-control-center-again'
Step 'Click' '19-system-pause' 'control_center_media_card_play_or_pause' '' ''
Step 'Back' '20-system-pause-return' '' '' ''
Wait '21-system-paused' 'music-status' '^已暂停'
Check 'System pause command reaches the app and releases background audio' '21-system-paused' {param($n) @($n|Where-Object {$_.id -eq 'music-background-state' -and $_.text -ceq '暂停时释放后台音频任务'}).Count -eq 1}
System-Session '22-system-pause'
Check-Log 'System pause publishes paused state back to AVSession' '22-system-pause-controller_info.log' 'state\s*: paused'
Center '23-control-next'
Step 'Click' '24-system-next' 'control_center_media_card_next' '' ''
Step 'Back' '25-next-return' '' '' ''
Wait '26-track-b' 'music-title' '^Harmogram 音乐测试 B$'
Wait '27-b-playing' 'music-status' '^播放中'
Step 'Click' '28-b-pause' 'music-toggle'
Wait '29-b-paused' 'music-status' '^已暂停'
Check 'System next selects the second actual downloaded track' '29-b-paused' {param($n) @($n|Where-Object {$_.id -eq 'music-title' -and $_.text -ceq 'Harmogram 音乐测试 B'}).Count -eq 1}
System-Session '30-track-b'
Check-Log 'Changing tracks updates system metadata asset ID and title' '30-track-b-metadata.log' '(?s)assetid\s*: 104.*title\s*: Harmogram 音乐测试 B'
& "$PSScriptRoot/emulator-ui.ps1" -Device $Device -Action Seek -NodeId music-seek -Fraction 0.02 -Label '31-rewind-b' -OutputDirectory $OutputDirectory|Out-Null
Step 'Dump' '32-b-rewound'
if((Position '32-b-rewound') -ge 3){throw 'Seek did not rewind the paused track'}
Center '33-control-previous'
Step 'Click' '34-system-previous' 'control_center_media_card_previous' '' ''
Step 'Back' '35-previous-return' '' '' ''
Wait '36-track-a' 'music-title' '^Harmogram 音乐测试 A$'
Wait '37-a-playing' 'music-status' '^播放中'
Step 'Click' '38-a-pause' 'music-toggle'
Wait '39-a-paused' 'music-status' '^已暂停'
Check 'System previous returns to the preceding track' '39-a-paused' {param($n) @($n|Where-Object {$_.id -eq 'music-title' -and $_.text -ceq 'Harmogram 音乐测试 A'}).Count -eq 1}
& "$PSScriptRoot/emulator-ui.ps1" -Device $Device -Action Seek -NodeId music-seek -Fraction 0.4 -Label '40-seek' -OutputDirectory $OutputDirectory|Out-Null
Step 'Dump' '41-seek-ready'
if((Position '41-seek-ready') -lt 12 -or (Position '41-seek-ready') -gt 30){throw 'Native seek failed'}
$checks.Add(@{name='Native seek changes the actual paused playback position';passed=$true;evidence='41-seek-ready.json'})
System-Session '42-seek'
Check-Log 'Seek position is published to the OS media controller' '42-seek-controller_info.log' 'elapsed time\s*: (1[2-9]\d{3}|2\d{4})'
& "$PSScriptRoot/emulator-ui.ps1" -Device $Device -Action Seek -NodeId music-seek -Fraction 0.05 -Label '42b-rewind-for-background' -OutputDirectory $OutputDirectory|Out-Null
Step 'Click' '43-mini' 'music-back'
Check 'Closing full player preserves a subscribed mini player' '43-mini' {param($n) @($n|Where-Object {$_.id -eq 'music-mini-open'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'music-title'}).Count -eq 0}
Step 'Click' '44-mini-play' 'music-mini-toggle'
Step 'Click' '45-before-home' 'music-mini-open'
Wait '46-before-home-playing' 'music-status' '^播放中'
$beforeHome=Position '46-before-home-playing'
Step 'Click' '47-mini-again' 'music-back'
Step 'Home' '48-home' '' '' ''
Start-Sleep -Seconds 4
& $hdcPath -t $Device shell aa start -b com.example.harmogram -a EntryAbility|Out-Null
Wait '49-resumed-mini' 'music-mini-open'
Step 'Click' '50-resumed-player' 'music-mini-open'
Wait '51-resumed-playing' 'music-status' '^播放中'
if((Position '51-resumed-playing') -le $beforeHome+2){throw 'Background playback clock did not advance'}
$checks.Add(@{name='Audio continues across Home/background and return';passed=$true;evidence='51-resumed-playing.json';comparedWith='46-before-home-playing.json'})
Check 'Background audio remains registered after returning' '51-resumed-playing' {param($n) @($n|Where-Object {$_.id -eq 'music-background-state' -and $_.text -ceq '后台音频任务已启用'}).Count -eq 1}
Step 'Click' '52-stop' 'music-stop'
Wait '53-stopped' 'open-chat-search'
Check 'Stopping clears the mini player' '53-stopped' {param($n) @($n|Where-Object {$_.id -eq 'music-mini-open'}).Count -eq 0}
System-Session '54-stopped'
Check-Log 'Stopping destroys the OS media session' '54-stopped-session_info.log' 'Count\s*: 0'
Finish-Report 'Actual AAC downloads and AVPlayer decoding; OS AVSession metadata/control-center play pause next previous; native seek; mini-player and audio continuous task across Home; stop cleanup'
