#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/video-controls-0.62.0-final-run2',[string]$Device='127.0.0.1:5555',[string]$Version='0.62.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Reveal([string]$label,[string]$id){
  for($i=0;$i -lt 8;$i++){
    Step 'Dump' "$label-$i";$n=Nodes "$label-$i"
    if($n|Where-Object {$_.id -eq $id -and $_.visible -eq 'true'}){return}
    $region=$n|Where-Object {$_.visible -eq 'true' -and $_.type -in @('List','Scroll') -and $_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'}|Sort-Object -Property @{Expression={if($_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){[int]$Matches[4]-[int]$Matches[2]}else{0}}} -Descending|Select-Object -First 1
    if(!$region -or $region.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw 'No observed scroll area'}
    $cx=[int](([int]$Matches[1]+[int]$Matches[3])/2);$top=[int]$Matches[2];$height=[int]$Matches[4]-$top
    & $hdcPath -t $Device shell uitest uiInput swipe $cx ([int]($top+$height*0.82)) $cx ([int]($top+$height*0.25)) 600|Out-Null
  };throw "Control unavailable: $id"
}
function Set-Speed([string]$label,[string]$value){
  for($i=0;$i -lt 8;$i++){
    Step 'Dump' "$label-$i"
    if((Nodes "$label-$i")|Where-Object {$_.id -eq 'video-speed' -and $_.text -ceq $value}){Copy-Item "$outputPath/$label-$i.json" "$outputPath/$label.json";return}
    Step 'Click' "$label-click-$i" 'video-speed'
  };throw "Speed unavailable: $value"
}
function Measure-Playback([string]$label,[double]$rate){
  Step 'Dump' "$label-before"
  $toggle=(Nodes "$label-before")|Where-Object {$_.id -eq 'video-toggle' -and $_.visible -eq 'true'}|Select-Object -First 1
  if(!$toggle -or $toggle.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw 'Observed video toggle missing'}
  $cx=[int](([int]$Matches[1]+[int]$Matches[3])/2);$cy=[int](([int]$Matches[2]+[int]$Matches[4])/2)
  $clock=[Diagnostics.Stopwatch]::StartNew()
  & $hdcPath -t $Device shell uitest uiInput click $cx $cy|Out-Null
  # Native onUpdate reports coarse seconds; a half-speed sample needs enough wall time to cross a full second.
  Start-Sleep -Milliseconds $(if($rate -lt 1){3600}else{1600})
  & $hdcPath -t $Device shell uitest uiInput click $cx $cy|Out-Null
  $clock.Stop();Wait $label 'video-status' '^已暂停'
  $status=((Nodes $label)|Where-Object {$_.id -eq 'video-status'}|Select-Object -First 1).text
  if($status -notmatch '^已暂停 · ([\d.]+) /'){throw 'Paused native position unavailable'}
  $position=[double]::Parse($Matches[1],[Globalization.CultureInfo]::InvariantCulture);$ratio=$position/$clock.Elapsed.TotalSeconds
  $measurement=@{requestedRate=$rate;wallSeconds=$clock.Elapsed.TotalSeconds;nativeSeconds=$position;observedRatio=$ratio;measurement='Observed native position after a bounded pair of UITest clicks; includes command latency, not a precision benchmark.'}
  $measurement|ConvertTo-Json|Set-Content -Encoding utf8 "$outputPath/$label-measurement.json"
  if($rate -eq 0.5){$valid=$ratio -gt 0.2 -and $ratio -lt 0.85}else{$valid=$ratio -gt 1.15 -and $ratio -lt 2.6}
  if(!$valid){throw "Native speed evidence outside tolerance: $label ($ratio)"}
  $checks.Add(@{name="Native playback advances at the expected $rate rate within command-latency tolerance";passed=$true;evidence="$label-measurement.json"})
}
Start-App
Step 'Click' '03-source' 'chat-row-1';Input-Field '04-source-draft' '' 'Video_controls_source' 'TextArea';Step 'Click' '05-source-back' 'chat-back'
Step 'Click' '06-scanner' '' '扫码加好友';Wait '07-scanner' 'social-link-input';Input-Field '08-url' 'social-link-input' 'https://t.me/media_demo/500?t=5'
Reveal '09-confirm-visible' 'social-preview-link';Step 'Click' '10-preview' 'social-preview-link';Wait '11-preview' 'deep-link-video-open'
Check 'Timed preview remains a separate video action with main navigation disabled' '11-preview' {param($n) @($n|Where-Object {$_.id -eq 'deep-link-open' -and $_.enabled -eq 'false'}).Count -eq 1}
Step 'Click' '12-target' 'deep-link-video-open';Wait '13-card' 'linked-video-back';Step 'Dump' '14-cache'
if((Nodes '14-cache')|Where-Object {$_.id -eq 'media-download-102' -and $_.visible -eq 'true'}){Step 'Click' '15-download' 'media-download-102'}
Wait '16-file-ready' 'media-open-102';Step 'Click' '17-player' 'media-open-102';Wait '18-linked-five' 'video-status' '^已暂停 · 5\.'
Check 'The linked native video opens paused at five seconds with one-times speed' '18-linked-five' {param($n) @($n|Where-Object {$_.id -eq 'video-speed' -and $_.text -eq '1×'}).Count -eq 1}
Step 'Click' '19-change-speed' 'video-speed';Wait '20-speed-retains-position' 'video-speed' '^1\.25×$'
Check 'Changing native speed keeps the linked paused position instead of reapplying or resetting the source' '20-speed-retains-position' {param($n) @($n|Where-Object {$_.id -eq 'video-status' -and $_.text -match '^已暂停 · 5\.'}).Count -eq 1}
Step 'Click' '21-back-ten' 'video-skip-back';Wait '22-zero' 'video-status' '^已暂停 · 0\.'
Check 'Backward skip clamps to zero and disables further backward seeking' '22-zero' {param($n) @($n|Where-Object {$_.id -eq 'video-skip-back' -and $_.enabled -eq 'false'}).Count -eq 1}
Set-Speed '23-half-speed' '0.5×';Measure-Playback '24-half-measured' 0.5
Check 'Half-speed playback remains explicitly paused after measurement' '24-half-measured' {param($n) @($n|Where-Object {$_.id -eq 'video-status' -and $_.text -match '^已暂停'}).Count -eq 1}
Step 'Click' '25-rewind' 'video-skip-back';Wait '26-zero' 'video-status' '^已暂停 · 0\.';Set-Speed '27-double-speed' '2×';Measure-Playback '28-double-measured' 2
Check 'Double-speed playback remains paused and retains the selected rate' '28-double-measured' {param($n) @($n|Where-Object {$_.id -eq 'video-speed' -and $_.text -eq '2×'}).Count -eq 1}
Step 'Click' '29-forward-ten' 'video-skip-forward';Wait '30-end' 'video-status' '^(已暂停|播放结束) · [78]\.'
Check 'Forward skip clamps to the local video duration' '30-end' {param($n) @($n|Where-Object {$_.id -eq 'video-status' -and $_.text -match '· [78]\.\d / 8\.0 秒$'}).Count -eq 1}
& "$PSScriptRoot/emulator-ui.ps1" -Device $Device -Action Seek -Fraction 0.25 -Label '31-slider' -OutputDirectory $OutputDirectory|Out-Null
Wait '32-slider-position' 'video-status' '^已暂停 · [1-3]\.'
Check 'Manual seeking still works after speed changes and boundary skips' '32-slider-position' {param($n) @($n|Where-Object {$_.id -eq 'video-speed' -and $_.text -eq '2×'}).Count -eq 1}
Capture 'video-controls-double-paused'
Step 'Click' '33-card' 'media-viewer-back';Wait '34-card' 'media-open-102';Step 'Click' '35-reopen' 'media-open-102';Wait '36-reopened-five' 'video-status' '^已暂停 · 5\.'
Check 'A fresh viewer resets speed to normal and applies its explicit link position once' '36-reopened-five' {param($n) @($n|Where-Object {$_.id -eq 'video-speed' -and $_.text -eq '1×'}).Count -eq 1}
Step 'Click' '37-card' 'media-viewer-back';Wait '38-card' 'linked-video-back';Step 'Click' '39-preview' 'linked-video-back';Wait '40-preview' 'deep-link-video-open'
Check 'Player controls preserve the independent message preview' '40-preview' {param($n) @($n|Where-Object {$_.id -eq 'deep-link-open' -and $_.enabled -eq 'false'}).Count -eq 1}
Step 'Click' '41-scanner' 'deep-link-back';Wait '42-scanner' 'social-link-input';Step 'Click' '43-list' 'social-back';Wait '44-list' 'chat-row-1';Step 'Click' '45-source' 'chat-row-1';Wait '46-source-draft' '' '^Video_controls_source$'
Check 'Speed and skip operations leave an unrelated draft untouched' '46-source-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Video_controls_source'}).Count -eq 1}
Finish-Report 'Actual local H264 video speed controls, command-latency-tolerant native elapsed-time evidence for 0.5x and 2x, bounded ten-second skips, paused state, slider, per-view reset and linked return/draft preservation. Default HarmonyOS 7/API26 x86 emulator only; no real Telegram network, sound-track/HDR/other-codec speed test or physical device.'
