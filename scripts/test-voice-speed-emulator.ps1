#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/voice-speed-0.67.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.67.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Reveal([string]$label,[string]$id,[bool]$up=$false){
  for($i=0;$i -lt 10;$i++){
    Step 'Dump' "$label-$i";$n=Nodes "$label-$i"
    if($n|Where-Object {$_.id -eq $id -and $_.visible -eq 'true'}){return}
    $r=$n|Where-Object {$_.visible -eq 'true' -and $_.type -in @('List','Scroll') -and $_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'}|Sort-Object -Property @{Expression={if($_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){[int]$Matches[4]-[int]$Matches[2]}else{0}}} -Descending|Select-Object -First 1
    if(!$r -or $r.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw 'No observed scroll region'}
    $x=[int](([int]$Matches[1]+[int]$Matches[3])/2);$top=[int]$Matches[2];$height=[int]$Matches[4]-$top
    if($up){& $hdcPath -t $Device shell uitest uiInput swipe $x ([int]($top+$height*0.25)) $x ([int]($top+$height*0.82)) 600|Out-Null}else{& $hdcPath -t $Device shell uitest uiInput swipe $x ([int]($top+$height*0.82)) $x ([int]($top+$height*0.25)) 600|Out-Null}
  };throw "Unavailable: $id"
}
function Position([string]$label){
  $value=((Nodes $label)|Where-Object {$_.id -eq 'music-status'}|Select-Object -First 1).text
  if($value -notmatch '^已暂停 · ([\d.]+) /'){throw "Paused time unavailable: $label"}
  return [double]::Parse($Matches[1],[Globalization.CultureInfo]::InvariantCulture)
}
function Set-Rate([string]$label,[double]$rate){
  Reveal "$label-control" "voice-speed-$rate" $true
  Step 'Click' "$label-click" "voice-speed-$rate";Wait $label 'voice-speed-state' "^播放速度 $([regex]::Escape("$rate"))×$"
  Check "Native speedDone confirms $rate without leaving pause" $label {param($n) @($n|Where-Object {$_.id -eq 'music-status' -and $_.text -match '^已暂停'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'music-speed-error'}).Count -eq 0}
}
function System-Rate([string]$label,[double]$rate){
  foreach($part in @('session_info','controller_info')){& $hdcPath -t $Device shell "hidumper -s AVSessionService -a -show_$part"|Set-Content -Encoding utf8 "$outputPath/$label-$part.log"}
  $sessions=Get-Content "$outputPath/$label-session_info.log" -Raw;$controllers=Get-Content "$outputPath/$label-controller_info.log" -Raw
  # Check the active app's session; unrelated system controllers often retain 1x.
  $owned=[regex]::Match($sessions,'(?is)current session id\s*:\s*([^\s]+)(?:(?!current session id\s*:).)*bundle name\s*:\s*com\.example\.harmogram')
  if(!$owned.Success){throw 'Owned Harmogram session ID unavailable'}
  $id=$owned.Groups[1].Value;$idPattern=[regex]::Escape($id) -replace '(\\\*)+','[A-Fa-f0-9]+'
  $blocks=[regex]::Matches($controllers,'(?is)curretn controller pid\s*:.*?Related Sessionid\s*:[^\r\n]*')
  $matching=@($blocks|Where-Object {$_.Value -match "Related Sessionid\s*:\s*$idPattern\s*$"})
  if(!$matching.Count){throw 'No controller bound to the owned session'}
  foreach($block in $matching){$match=[regex]::Match($block.Value,'speed\s*:\s*([\d.]+)');if(!$match.Success -or [double]::Parse($match.Groups[1].Value,[Globalization.CultureInfo]::InvariantCulture) -ne $rate){throw 'Owned controller speed mismatch'}}
  @{sessionId=$id;speed=$rate;controllers=$matching.Count}|ConvertTo-Json|Set-Content -Encoding utf8 "$outputPath/$label-owned-speed.json"
  $checks.Add(@{name="Owned OS AVSession controller reports confirmed speed $rate [$label]";passed=$true;evidence="$label-owned-speed.json"})
}
function Measure-Playback([string]$label,[double]$rate){
  Step 'Dump' "$label-before";$before=Position "$label-before"
  $toggle=(Nodes "$label-before")|Where-Object {$_.id -eq 'music-toggle' -and $_.visible -eq 'true'}|Select-Object -First 1
  if(!$toggle -or $toggle.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw 'Observed toggle unavailable'}
  $x=[int](([int]$Matches[1]+[int]$Matches[3])/2);$y=[int](([int]$Matches[2]+[int]$Matches[4])/2)
  $clock=[Diagnostics.Stopwatch]::StartNew();& $hdcPath -t $Device shell uitest uiInput click $x $y|Out-Null
  Start-Sleep -Milliseconds 5000
  & $hdcPath -t $Device shell uitest uiInput click $x $y|Out-Null;$clock.Stop()
  Wait $label 'music-status' '^已暂停';$after=Position $label;$ratio=($after-$before)/$clock.Elapsed.TotalSeconds
  @{requestedRate=$rate;beforeSeconds=$before;afterSeconds=$after;wallSeconds=$clock.Elapsed.TotalSeconds;observedRatio=$ratio;scope='Coarse native AVPlayer time updates with bounded UITest latency; not a precision benchmark.'}|ConvertTo-Json|Set-Content -Encoding utf8 "$outputPath/$label-measurement.json"
  $minimum=if($rate -eq 1.5){1.10}else{1.45};$maximum=if($rate -eq 1.5){1.85}else{2.4}
  if($ratio -le $minimum -or $ratio -ge $maximum){throw "Native rate outside tolerance: $rate ($ratio)"}
  $checks.Add(@{name="Actual native playback advances at $rate within command-latency tolerance [$label]";passed=$true;evidence="$label-measurement.json"})
}
function Pause-Voice([string]$label){Reveal "$label-toggle" 'music-toggle' $true;Wait "$label-playing" 'music-status' '^播放中';Step 'Click' "$label-pause" 'music-toggle';Wait $label 'music-status' '^已暂停'}
Start-App
Step 'Click' '03-source' 'chat-row-1';Input-Field '04-draft' '' 'Voice_speed_source' 'TextArea';Step 'Click' '05-list' 'chat-back';Step 'Click' '06-chat' 'chat-row-2'
Reveal '07-download-voice' 'media-download-201';Step 'Click' '08-download' 'media-download-201';Wait '09-file' 'media-open-201';Step 'Click' '10-play' 'media-open-201';Pause-Voice '11-pause'
Check 'A new downloaded Opus voice starts at confirmed normal speed with all supported controls' '11-pause' {param($n) @($n|Where-Object {$_.id -eq 'voice-speed-state' -and $_.text -eq '播放速度 1×'}).Count -eq 1 -and @($n|Where-Object {$_.id -in @('voice-speed-1','voice-speed-1.5','voice-speed-2') -and $_.visible -eq 'true'}).Count -eq 3}
Set-Rate '12-one-half' 1.5;System-Rate '13-opus-system' 1.5;Measure-Playback '14-opus-measured' 1.5
Set-Rate '15-double' 2;System-Rate '16-opus-double-system' 2;Measure-Playback '17-opus-double-measured' 2
Step 'Click' '18-chat' 'music-back';Step 'Click' '19-list' 'chat-back';Wait '20-mini' 'music-mini-open'
Check 'Paused voice speed is retained in the mini player' '20-mini' {param($n) @($n|Where-Object {$_.text -eq '语音 · 2×'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'music-mini-toggle' -and $_.text -eq '播放'}).Count -eq 1}
Step 'Click' '21-reopen' 'music-mini-open';Wait '22-restored' 'voice-speed-state' '^播放速度 2×$'
Check 'Reopening the full player retains pause and confirmed speed' '22-restored' {param($n) @($n|Where-Object {$_.id -eq 'music-status' -and $_.text -match '^已暂停'}).Count -eq 1}
Capture 'voice-speed-opus-paused'
Step 'Click' '23-chat-list' 'music-back';Reveal '24-protected-row' 'chat-row-5';Step 'Click' '25-protected' 'chat-row-5';Reveal '26-aac-download' 'media-download-202';Step 'Click' '27-aac-download' 'media-download-202';Wait '28-aac-ready' 'media-open-202';Step 'Click' '29-aac-play' 'media-open-202';Pause-Voice '30-aac-pause'
Wait '31-aac-speed' 'voice-speed-state' '^播放速度 2×$'
Check 'The next selected protected AAC voice restores the voice preference before playback' '31-aac-speed' {param($n) @($n|Where-Object {$_.id -eq 'music-status' -and $_.text -match '^已暂停'}).Count -eq 1}
System-Rate '32-aac-system' 2;Measure-Playback '33-aac-measured' 2
Reveal '34-privacy' 'music-system-title';Wait '35-private-title' 'music-system-title' '^受保护的音频$'
Check 'Changing speed preserves protected voice system metadata' '35-private-title' {param($n) @($n|Where-Object {$_.id -eq 'music-system-privacy' -and $_.text -eq '系统标题已隐藏'}).Count -eq 1}
Capture 'voice-speed-protected'
Reveal '36-back-visible' 'music-back' $true;Step 'Click' '37-protected-chat' 'music-back';Step 'Click' '38-list' 'chat-back';Step 'Click' '39-chat-two' 'chat-row-2';Reveal '40-music-download' 'media-download-103' $true;Step 'Click' '41-download-music' 'media-download-103';Wait '42-music-ready' 'media-open-103';Step 'Click' '43-music-play' 'media-open-103'
Wait '44-music-playing' 'music-status' '^播放中';Step 'Click' '45-music-pause' 'music-toggle';Wait '46-music-paused' 'music-status' '^已暂停'
Check 'Selecting ordinary music restores its own normal speed and presentation' '46-music-paused' {param($n) @($n|Where-Object {$_.id -eq 'music-title' -and $_.text -eq 'Harmogram 音乐测试 A'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'voice-speed-state'}).Count -eq 0}
System-Rate '47-music-normal-system' 1
Step 'Click' '48-stop-music' 'music-stop';Step 'Click' '48a-list' 'chat-back';Step 'Click' '48b-reopen-chat' 'chat-row-2';Reveal '49-voice-open' 'media-open-201';Step 'Click' '50-voice-return' 'media-open-201';Pause-Voice '51-voice-pause';Wait '52-voice-retained' 'voice-speed-state' '^播放速度 2×$'
Check 'Voice preference survives a music selection and explicit stop in the same connection' '52-voice-retained' {param($n) @($n|Where-Object {$_.id -eq 'music-panel-title' -and $_.text -eq '语音播放'}).Count -eq 1}
Set-Rate '53-reset-normal' 1;System-Rate '54-normal-system' 1
Step 'Click' '55-stop' 'music-stop';Step 'Click' '56-list' 'chat-back';Step 'Click' '57-settings' 'open-settings';Wait '58-unprotected' 'settings-screen-privacy-status' '^窗口保护未开启$'
Check 'Stopping releases automatic screen protection after all speed transitions' '58-unprotected' {param($n) @($n|Where-Object {$_.id -eq 'settings-screen-privacy' -and $_.text -eq '开启屏幕保护'}).Count -eq 1}
Step 'Click' '59-list' 'settings-back';Capture 'voice-speed-list-restored';Reveal '60-source' 'chat-row-1' $true;Step 'Click' '61-source' 'chat-row-1';Wait '62-source-draft' '' '^Voice_speed_source$'
Check 'Voice speed, music changes and protection preserve an unrelated source draft' '62-source-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Voice_speed_source'}).Count -eq 1}
Finish-Report 'Synthetic Opus and protected AAC voice sources with actual native speedDone confirmation, 1/1.5/2x selection while paused, coarse elapsed-time rate measurements, owned AVSession controller speed dumps, mini/full state, voice/music preferences and stop/privacy/draft restoration. System setSpeed dispatch only core-tested; no real account/network, human speech, lockscreen/earphones, ARM64 or physical device.'
