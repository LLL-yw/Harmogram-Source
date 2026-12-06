#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/recorder-demo-0.70.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.70.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Voice-Files {
  @((& $hdcPath -t $Device shell 'ls /data/app/el2/100/base/com.example.harmogram/haps/entry/files/outgoing')|ForEach-Object {$_.Trim()}|Where-Object {$_ -match '^\d+-\d+-voice-note\.m4a$'})
}
function Open-Recorder([string]$label){Step 'Click' "$label-menu" '' '+';Step 'Click' "$label-open" 'open-voice-recorder';Wait "$label-idle" 'voice-record-status' '^点按开始录音$'}
function Prepare-Sample([string]$label){
  $before=@(Voice-Files);Step 'Click' "$label-prepare" 'voice-record-demo';Wait "$label-ready" 'voice-record-status' '^演示语音已准备好$'
  $added=@((Voice-Files)|Where-Object {$_ -notin $before});if($added.Count -ne 1){throw 'Exactly one owned sample file required'}
  $script:sampleName=$added[0]
}
function File-State([string]$label,[string]$name,[bool]$expected){
  for($i=0;$i -lt 8;$i++){
    $names=@(Voice-Files);$present=$name -in $names
    if($present -eq $expected){@{name=$name;expectedPresent=$expected;actualPresent=$present;files=$names;scope='Actual managed outgoing directory from this emulator. Only exact original-demo voice filenames checked.'}|ConvertTo-Json -Depth 5|Set-Content -Encoding utf8 "$outputPath/$label.json";return}
    Start-Sleep -Milliseconds 200
  };throw "Unexpected owned file state: $label"
}
Start-App
Step 'Click' '03-source' 'chat-row-1';Input-Field '04-caption' '' 'Recorder_demo_caption' 'TextArea'
Step 'Dump' '04a-keyboard' '' '' '';if((Nodes '04a-keyboard')|Where-Object {$_.bundleName -eq 'com.huawei.hmos.inputmethod' -and $_.visible -eq 'true'}){Step 'Back' '04b-dismiss-keyboard'}
Open-Recorder '05-recorder'
Check 'Offline recorder presents separate explicit microphone and sample actions without starting either' '05-recorder-idle' {param($n) @($n|Where-Object {$_.id -in @('voice-record-start','voice-record-demo') -and $_.visible -eq 'true'}).Count -eq 2 -and @($n|Where-Object {$_.id -eq 'voice-record-use'}).Count -eq 0}
Prepare-Sample '06-first';$first=$sampleName
Check 'Sample readiness is explicitly synthetic with an actual duration and no recording controls' '06-first-ready' {param($n) @($n|Where-Object {$_.id -eq 'voice-record-synthetic' -and $_.text -eq '原创测试音 · 没有使用麦克风'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'voice-record-time' -and $_.text -eq '45 秒'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'voice-record-finish' -or $_.id -eq 'voice-record-start'}).Count -eq 0}
File-State '07-first-file' $first $true;$checks.Add(@{name='Preparing one explicit sample creates one actual managed outgoing file';passed=$true;evidence='07-first-file.json'})
Capture 'recorder-demo-ready'
Step 'Click' '08-preview' 'voice-record-preview';Wait '09-playing' 'music-status' '^播放中 · [1-9]'
Check 'Sample preview decodes through real AVPlayer while preserving its synthetic title' '09-playing' {param($n) @($n|Where-Object {$_.id -eq 'music-title' -and $_.text -eq '演示语音'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'music-panel-title' -and $_.text -eq '语音播放'}).Count -eq 1}
Step 'Click' '10-pause' 'music-toggle';Wait '11-paused' 'music-status' '^已暂停'
Check 'Sample preview supports explicit pause without changing the ready-file owner' '11-paused' {param($n) @($n|Where-Object {$_.id -eq 'music-back' -and $_.text -eq '返回录音'}).Count -eq 1}
Wait '12-public-metadata' 'music-system-title' '^演示语音$'
& $hdcPath -t $Device shell 'hidumper -s AVSessionService -a -show_metadata'|Set-Content -Encoding utf8 "$outputPath/13-preview-os.log"
$metadata=Get-Content "$outputPath/13-preview-os.log" -Raw
if($metadata -notmatch '(?s)assetid\s*: local-voice-preview-\d+-\d+.*title\s*: 演示语音' -or $metadata -match 'recording:|/outgoing/|/data/storage/|file://'){throw 'Local preview metadata must use an opaque asset ID without sandbox paths'}
$checks.Add(@{name='Actual public OS metadata publishes an opaque local-preview identifier with no sandbox path';passed=$true;evidence='13-preview-os.log'})
Capture 'recorder-demo-preview'
Step 'Click' '14-ready-return' 'music-back';Wait '15-ready-return' 'voice-record-status' '^演示语音已准备好$'
Check 'Returning from preview retains the ready sample without sending or creating a second full player' '15-ready-return' {param($n) @($n|Where-Object {$_.id -eq 'voice-record-use' -and $_.visible -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'music-player-surface' -and $_.visible -eq 'true'}).Count -eq 0}
Step 'Click' '16-cancel' 'voice-record-cancel';Wait '17-caption' '' '^Recorder_demo_caption$';File-State '18-first-released' $first $false
$checks.Add(@{name='Cancel after preview removes the exact unsubmitted managed sample file';passed=$true;evidence='18-first-released.json'})
Check 'Cancelling a prepared sample restores the original text and removes its preview player' '17-caption' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Recorder_demo_caption'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'attachment-name' -or $_.id -eq 'music-mini-open'}).Count -eq 0}
Open-Recorder '19-recorder';Prepare-Sample '20-second';$second=$sampleName
Step 'Home' '21-home' '' '' ''; & $hdcPath -t $Device shell aa start -b com.example.harmogram -a EntryAbility|Out-Null;Wait '22-background-cancel' 'voice-record-error' '^离开前台已丢弃未添加的语音'
Check 'Home and return discard an unadded ready sample without invoking microphone recording' '22-background-cancel' {param($n) @($n|Where-Object {$_.id -eq 'voice-record-use'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'voice-record-demo' -and $_.visible -eq 'true'}).Count -eq 1}
File-State '23-second-released' $second $false;$checks.Add(@{name='Background cancellation removes the exact second managed sample file';passed=$true;evidence='23-second-released.json'})
Capture 'recorder-demo-background-error'
Prepare-Sample '24-third';$third=$sampleName;Step 'Click' '25-use' 'voice-record-use';Wait '26-attached' 'attachment-name' '^voice-note\.m4a$';File-State '27-transferred-held' $third $true
Check 'Explicit Add hands the ready sample to the original caption draft without sending' '26-attached' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Recorder_demo_caption'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'voice-record-status'}).Count -eq 0}
$checks.Add(@{name='Closing the recording panel after Add preserves the transferred managed file';passed=$true;evidence='27-transferred-held.json'})
Capture 'recorder-demo-added'
Step 'Click' '28-list' 'chat-back';Step 'Click' '29-other' 'chat-row-2';Input-Field '30-other-draft' '' 'Recorder_other_draft' 'TextArea';Step 'Click' '31-list' 'chat-back';Step 'Click' '32-source' 'chat-row-1';Wait '33-retained' 'attachment-name' '^voice-note\.m4a$'
Check 'A transferred sample survives visiting another chat and keeps the original caption' '33-retained' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Recorder_demo_caption'}).Count -eq 1}
Step 'Click' '34-remove' '' '移除附件';File-State '35-third-released' $third $false;$checks.Add(@{name='Removing the transferred but unsubmitted attachment releases the exact third file';passed=$true;evidence='35-third-released.json'})
Step 'Dump' '36-no-attachment';Check 'Removing the attachment keeps the caption editable' '36-no-attachment' {param($n) @($n|Where-Object {$_.id -eq 'attachment-name'}).Count -eq 0 -and @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Recorder_demo_caption'}).Count -eq 1}
Open-Recorder '37-recorder';Prepare-Sample '38-fourth';$fourth=$sampleName;Step 'Click' '39-use' 'voice-record-use';Wait '40-attached' 'attachment-name' '^voice-note\.m4a$';Step 'Click' '41-send' '' '发送';Wait '42-uploaded' '' '^已上传'
Check 'The separate Send action submits the transferred sample as a synthetic outgoing voice' '42-uploaded' {param($n) @($n|Where-Object {$_.text -eq '接收方未收听'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'attachment-name'}).Count -eq 0}
File-State '43-submitted-protected' $fourth $true;$checks.Add(@{name='A submitted sample remains protected in managed storage after the panel is gone';passed=$true;evidence='43-submitted-protected.json'})
Capture 'recorder-demo-final-sent'
$received=Join-Path $outputPath 'received-submitted-sample.m4a';& $hdcPath -t $Device file recv "/data/app/el2/100/base/com.example.harmogram/haps/entry/files/outgoing/$fourth" $received|Out-Null
$sha=(Get-FileHash -LiteralPath $received -Algorithm SHA256).Hash.ToLowerInvariant();$original=(Get-FileHash -LiteralPath "$workspacePath/entry/src/main/resources/rawfile/media-demo/music-103.m4a" -Algorithm SHA256).Hash.ToLowerInvariant();if($sha -ne $original){throw 'Explicit sample bytes must remain the original AAC fixture'}
@{file='received-submitted-sample.m4a';sha256=$sha;originalSha256=$original;bytes=(Get-Item -LiteralPath $received).Length;scope='Original synthetic AAC fixture, not microphone recording.'}|ConvertTo-Json|Set-Content -Encoding utf8 "$outputPath/sample-file-hash.json"
$checks.Add(@{name='The actual submitted sample bytes match the original AAC fixture';passed=$true;evidence='sample-file-hash.json'})
Step 'Click' '44-list' 'chat-back';Step 'Click' '45-other' 'chat-row-2';Wait '46-other-draft' '' '^Recorder_other_draft$'
Check 'The full sample lifecycle leaves an unrelated draft unchanged' '46-other-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Recorder_other_draft'}).Count -eq 1}
Finish-Report 'Explicitly labelled original AAC sample through recording-panel prepare/actual AVPlayer preview, paused return, opaque system asset ID/no path, exact managed-file deletion on cancel/Home/removal, transfer to chat-scoped caption, separate synthetic Send and submitted-file retention/hash. Microphone Start/permission/capture deliberately not invoked. No real speech, microphone encoding, real Telegram account/upload/network or physical device.'

