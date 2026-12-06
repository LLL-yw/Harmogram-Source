#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/microphone-short-0.75.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.75.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
if(!(Test-Path "$outputPath/capture-attempt.json")){throw 'No authorized single attempt recorded'}
$attempt=Get-Content "$outputPath/capture-attempt.json" -Raw|ConvertFrom-Json
if($attempt.nativeCapSeconds -ne 2 -or $attempt.packageSha256 -ne $manifest.sha256){throw 'Attempt/package/cap mismatch'}
function Voice-Files {@((& $hdcPath -t $Device shell 'ls /data/app/el2/100/base/com.example.harmogram/haps/entry/files/outgoing')|ForEach-Object {$_.Trim()}|Where-Object {$_ -match '^\d+-\d+-voice-note\.m4a$'})}
Check 'The offline recorder exposes a separate explicitly two-second microphone action' '05-idle' {param($n) @($n|Where-Object {$_.id -eq 'voice-record-short' -and $_.text -eq '本地短录测试（2 秒）'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'voice-record-use'}).Count -eq 0}
Wait '08-ready' 'voice-record-status' '^语音已准备好$'
Check 'One real recorder completion produces a ready local voice without synthetic-source labelling' '08-ready' {param($n) @($n|Where-Object {$_.id -eq 'voice-record-use'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'voice-record-synthetic'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'voice-record-description' -and $_.text -match '原生限时 2 秒'}).Count -eq 1}
$server=Get-Content "$outputPath/07-native-cap-confirmed.log" -Raw
if($server -notmatch 'RecorderServer maxDuration is: 2\b'){throw 'Native server two-second pre-capture cap missing'}
$checks.Add(@{name='An independent native RecorderServer dump confirms the two-second cap before the sole explicit capture confirmation';passed=$true;evidence='07-native-cap-confirmed.log'})
$baseline=Get-Content "$outputPath/05-file-baseline.json" -Raw|ConvertFrom-Json
$added=@((Voice-Files)|Where-Object {$_ -notin @($baseline.outgoing)})
if($added.Count -ne 1){throw 'One new owned recording file required'}
$name=$added[0];$received=Join-Path $outputPath 'local-capture.m4a'
& $hdcPath -t $Device file recv "/data/app/el2/100/base/com.example.harmogram/haps/entry/files/outgoing/$name" $received|Set-Content -Encoding utf8 "$outputPath/10-receive.log"
$bytes=[IO.File]::ReadAllBytes($received)
if($bytes.Length -lt 100 -or [Text.Encoding]::ASCII.GetString($bytes,4,4) -ne 'ftyp'){throw 'Actual M4A container required'}
$ffmpeg=Join-Path $workspacePath 'native-deps/media-tools/imageio_ffmpeg/binaries/ffmpeg-win-x86_64-v7.1.exe'
& $ffmpeg -hide_banner -i $received -af astats=metadata=1:reset=0 -f null NUL *> "$outputPath/11-audio-inspection.log"
if($LASTEXITCODE -ne 0){throw 'Captured audio failed full local decode'}
$inspection=Get-Content "$outputPath/11-audio-inspection.log" -Raw
if($inspection -notmatch 'Duration: (\d+):(\d+):(\d+\.\d+)'){throw 'Actual container duration missing'}
$duration=3600*[int]$Matches[1]+60*[int]$Matches[2]+[double]$Matches[3]
if($duration -lt 1 -or $duration -gt 3 -or $inspection -notmatch 'Audio: aac \(LC\).*48000 Hz, mono'){throw 'Captured codec/channel/duration differs from authorized local test'}
$hash=(Get-FileHash -LiteralPath $received -Algorithm SHA256).Hash.ToLowerInvariant()
$sample=(Get-FileHash -LiteralPath "$workspacePath/entry/src/main/resources/rawfile/media-demo/music-103.m4a" -Algorithm SHA256).Hash.ToLowerInvariant()
if($hash -eq $sample){throw 'A synthetic fixture is not microphone capture evidence'}
$rms=if($inspection -match 'RMS level dB: ([^\r\n]+)'){$Matches[1].Trim()}else{'unavailable'}
@{managedName=$name;bytes=$bytes.Length;sha256=$hash;durationSeconds=$duration;codec='AAC LC';channels=1;sampleRate=48000;rmsDb=$rms;oneCaptureAttempt=$true;rawLocalCopyDeleted=$false;nativeCapSeconds=2;realTelegramAccountTested=$false;hostPhysicalMicrophoneRoutingVerified=$false;scope='Actual emulator AVRecorder output; no synthetic sample. Local decode only, no transcription or sending. Signal may originate from the emulator audio input; physical host routing is not independently proven.'}|ConvertTo-Json -Depth 5|Set-Content -Encoding utf8 "$outputPath/12-capture-metadata.json"
$checks.Add(@{name='One actual managed M4A differs from the synthetic fixture and locally decodes as mono AAC at 48 kHz within three seconds';passed=$true;evidence='12-capture-metadata.json'})
Capture 'microphone-short-ready'
Step 'Click' '13-preview' 'voice-record-preview';Wait '14-native-preview' 'music-status' '^(播放中|播放结束|已暂停) · .+ / [123]\.'
Check 'The recorded file prepares through real native AVPlayer as a local voice' '14-native-preview' {param($n) @($n|Where-Object {$_.id -eq 'music-title' -and $_.text -eq '待发送语音'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'music-panel-title' -and $_.text -eq '语音播放'}).Count -eq 1}
& $hdcPath -t $Device shell 'hidumper -s AVSessionService -a -show_metadata'|Set-Content -Encoding utf8 "$outputPath/15-preview-os.log"
$metadata=Get-Content "$outputPath/15-preview-os.log" -Raw
if($metadata -notmatch 'assetid\s*: local-voice-preview-\d+-\d+' -or $metadata -match 'recording:|/outgoing/|/data/storage/|file://'){throw 'Recorded preview leaked a sandbox identifier'}
$checks.Add(@{name='Actual system preview metadata retains an opaque identifier without a recording path';passed=$true;evidence='15-preview-os.log'})
Step 'Click' '16-return' 'music-back';Wait '17-ready-return' 'voice-record-status' '^语音已准备好$'
Check 'Returning from local preview keeps the ready voice in its recorder instead of attaching or sending it' '17-ready-return' {param($n) @($n|Where-Object {$_.id -eq 'voice-record-use'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'attachment-name'}).Count -eq 0}
Step 'Click' '18-cancel' 'voice-record-cancel';Wait '19-caption' '' '^Microphone_local_only$'
$present=$true;for($i=0;$i -lt 8;$i++){$present=$name -in (Voice-Files);if(!$present){break};Start-Sleep -Milliseconds 200};if($present){throw 'Cancelled recording file retained'}
@{managedName=$name;presentAfterCancel=$false;rawCopyName='local-capture.m4a';scope='Exact managed recording removed after cancellation; no chat attachment transfer.'}|ConvertTo-Json|Set-Content -Encoding utf8 "$outputPath/20-file-released.json"
$checks.Add(@{name='Cancellation removes the exact unsubmitted managed microphone file';passed=$true;evidence='20-file-released.json'})
Check 'Cancellation preserves the original caption without an attachment or active voice preview' '19-caption' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Microphone_local_only'}).Count -eq 1 -and @($n|Where-Object {$_.id -in @('attachment-name','music-mini-open')}).Count -eq 0}
# The input file is sensitive local test material. Retain only metadata, hash and local decoder log.
Remove-Item -LiteralPath $received
$record=Get-Content "$outputPath/12-capture-metadata.json" -Raw|ConvertFrom-Json;$record.rawLocalCopyDeleted=$true;$record|ConvertTo-Json -Depth 5|Set-Content -Encoding utf8 "$outputPath/12-capture-metadata.json"
if(Test-Path -LiteralPath $received){throw 'Temporary host copy still exists'}
$checks.Add(@{name='The temporary computer-side capture copy is deleted after local inspection';passed=$true;evidence='12-capture-metadata.json'})
Finish-Report 'One user-authorized local short microphone attempt, native two-second configuration readback before capture, actual mono AAC/48kHz file below three seconds and full local decode, actual AVPlayer/AVSession opaque preview, cancel/exact managed file removal, preserved caption, no attachment transfer or send, temporary computer copy deleted. Physical host microphone routing and real account/upload not proven.'
