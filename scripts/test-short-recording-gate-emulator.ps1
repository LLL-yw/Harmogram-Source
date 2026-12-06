#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/short-recording-gate-0.76.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.76.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Cache-Voices {@((& $hdcPath -t $Device shell 'ls /data/app/el2/100/base/com.example.harmogram/haps/entry/cache')|ForEach-Object {$_.Trim()}|Where-Object {$_ -match '^harmogram-voice-\d+-\d+\.m4a$'})}
function Prepare-Gate([string]$label){
 $before=@(Cache-Voices);Step 'Click' "$label-menu" '' '+';Step 'Click' "$label-recorder" 'open-voice-recorder';Wait "$label-idle" 'voice-record-short';Step 'Click' "$label-prepare" 'voice-record-short';Wait "$label-ready" 'voice-record-short-confirm'
 $added=@((Cache-Voices)|Where-Object {$_ -notin $before});if($added.Count -ne 1){throw 'One prepared cache file required'};$script:preparedName=$added[0]
 & $hdcPath -t $Device shell 'hidumper -s PlayerDistributedService -a recorder'|Set-Content -Encoding utf8 "$outputPath/$label-server.log"
 & $hdcPath -t $Device file recv /data/app/el2/100/base/com.example.harmogram/haps/entry/cache/harmogram-voice-diagnostic.json "$outputPath/$label-audit.json"|Out-Null
 $audit=@(Get-Content "$outputPath/$label-audit.json" -Raw|ConvertFrom-Json);if(@($audit|Where-Object {$_.stage -eq 'start-requested'}).Count -ne 0 -or @($audit|Where-Object {$_.stage -eq 'prepared' -and $_.state -eq 'prepared' -and $_.elapsedMs -eq 0}).Count -ne 1){throw 'Prepared-only diagnostic required, capture must not start'}
}
function Released([string]$label,[string]$name){
 $present=$true;for($i=0;$i -lt 8;$i++){$present=$name -in (Cache-Voices);if(!$present){break};Start-Sleep -Milliseconds 200};if($present){throw 'Prepared cache file retained'}
 & $hdcPath -t $Device shell 'hidumper -s PlayerDistributedService -a recorder'|Set-Content -Encoding utf8 "$outputPath/$label-server.log"
 $dump=Get-Content "$outputPath/$label-server.log" -Raw;if($dump -match 'In RecorderServer::DumpInfo'){throw 'Prepared native recorder still exists'}
 @{name=$name;presentAfterCancel=$false;nativeRecorderReleased=$true;captureStarted=$false}|ConvertTo-Json|Set-Content -Encoding utf8 "$outputPath/$label.json"
}
Start-App
Step 'Click' '03-source' 'chat-row-1';Input-Field '04-caption' '' 'Short_gate_no_capture' 'TextArea';Step 'Dump' '04-keyboard' '' '' '';if((Nodes '04-keyboard')|Where-Object {$_.bundleName -eq 'com.huawei.hmos.inputmethod' -and $_.visible -eq 'true'}){Step 'Back' '04-dismiss-keyboard'}
Prepare-Gate '05-first';$first=$preparedName
Check 'Short recording prepares behind a separate explicit confirmation without exposing a ready voice' '05-first-ready' {param($n) @($n|Where-Object {$_.id -eq 'voice-record-status' -and $_.text -eq '短录已就绪，尚未采集'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'voice-record-use' -or $_.id -eq 'voice-record-finish'}).Count -eq 0}
$pidValue=((& $hdcPath -t $Device shell 'pidof com.example.harmogram') -join '').Trim();$server=Get-Content "$outputPath/05-first-server.log" -Raw
if($pidValue -notmatch '^\d+$' -or $server -notmatch "#0: pid = $pidValue\b" -or $server -notmatch 'RecorderServer maxDuration is: 2\b' -or $server -notmatch 'RecorderServer current state is: 2\b'){throw 'Owned prepared native cap mismatch'}
$checks.Add(@{name='Actual owned RecorderServer remains prepared with a two-second cap before any capture';passed=$true;evidence='05-first-server.log'})
$checks.Add(@{name='Backend diagnostic confirms prepared state and zero elapsed time without a start request';passed=$true;evidence='05-first-audit.json'})
Step 'Dump' '06-still-waiting';Check 'Waiting at confirmation never starts a timer or microphone capture' '06-still-waiting' {param($n) @($n|Where-Object {$_.id -eq 'voice-record-time' -and $_.text -eq '0 秒'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'voice-record-short-confirm'}).Count -eq 1}
Capture 'short-prepared-not-capturing';Step 'Click' '07-cancel' 'voice-record-cancel';Wait '08-caption' '' '^Short_gate_no_capture$';Released '09-first-released' $first
$checks.Add(@{name='Cancelling the prepared gate deletes its exact temporary file and releases the native recorder';passed=$true;evidence='09-first-released.json'})
Check 'Cancelling preparation preserves the caption without a voice attachment or player' '08-caption' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Short_gate_no_capture'}).Count -eq 1 -and @($n|Where-Object {$_.id -in @('attachment-name','music-mini-open')}).Count -eq 0}
Prepare-Gate '10-second';$second=$preparedName;Step 'Home' '11-home' '' '' '';& $hdcPath -t $Device shell aa start -b com.example.harmogram -a EntryAbility|Out-Null;Wait '12-background-cancelled' 'voice-record-error' '^离开前台已丢弃未添加的语音';Released '13-second-released' $second
Check 'Leaving the foreground cancels a pending confirmation without capture or a ready file' '12-background-cancelled' {param($n) @($n|Where-Object {$_.id -in @('voice-record-short-confirm','voice-record-use')}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'voice-record-short'}).Count -eq 1}
$checks.Add(@{name='Foreground cancellation removes the second prepared file and native recorder without any start';passed=$true;evidence='13-second-released.json'})
Step 'Click' '14-cancel' 'voice-record-cancel';Wait '15-final-caption' '' '^Short_gate_no_capture$'
Finish-Report 'Two preparation-only native short-recording gates: actual prepared cap=2, no native start in diagnostics, zero elapsed time, explicit Cancel and Home rejection, exact temporary-file and native-recorder release and untouched caption. Capture confirmation was never clicked, no microphone audio collected, no send. Earlier separate authorized capture failed saving and is not a passing microphone result.'
