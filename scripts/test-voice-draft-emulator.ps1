#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/voice-draft-0.68.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.68.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Dismiss-Observed-Keyboard([string]$label){Step 'Dump' "$label-observe" '' '' '';if((Nodes "$label-observe")|Where-Object {$_.bundleName -eq 'com.huawei.hmos.inputmethod' -and $_.visible -eq 'true'}){Step 'Back' "$label-back"}}
Start-App
Step 'Click' '03-source' 'chat-row-1';Input-Field '04-caption' '' 'Voice_draft_caption' 'TextArea';Dismiss-Observed-Keyboard '05-keyboard'
Step 'Click' '06-menu' '' '+';Step 'Click' '07-recorder' 'open-voice-recorder';Wait '08-idle' 'voice-record-status' '^点按开始录音$'
Check 'The foreground recorder opens idle with an explicit start and no automatic capture or send' '08-idle' {param($n) @($n|Where-Object {$_.id -eq 'voice-record-start' -and $_.visible -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'voice-record-use' -or $_.id -eq 'voice-record-finish'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'voice-record-time' -and $_.text -eq '0 秒'}).Count -eq 1}
Capture 'voice-recorder-idle'
# Do not press Start: this suite has no authorization to capture a computer microphone.
Step 'Click' '09-cancel' 'voice-record-cancel';Wait '10-caption' '' '^Voice_draft_caption$'
Check 'Cancelling an idle recording preserves the original composer and creates no attachment' '10-caption' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Voice_draft_caption'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'attachment-name'}).Count -eq 0}
Step 'Click' '11-menu' '' '+';Step 'Click' '12-demo' 'demo-voice-attachment';Wait '13-voice-ready' 'attachment-name' '^demo-voice\.m4a$'
Check 'An original AAC fixture is prepared through actual native audio metadata as a voice draft' '13-voice-ready' {param($n) @($n|Where-Object {$_.text -match '^语音 · 45 秒 ·'}).Count -eq 1 -and @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Voice_draft_caption'}).Count -eq 1}
Capture 'voice-attachment-ready'
Step 'Click' '14-list' 'chat-back';Step 'Click' '15-other' 'chat-row-2';Input-Field '16-other-draft' '' 'Voice_unrelated_draft' 'TextArea';Step 'Click' '17-list' 'chat-back';Step 'Click' '18-source-return' 'chat-row-1';Wait '19-restored' 'attachment-name' '^demo-voice\.m4a$'
Check 'Voice attachment and caption remain bound to their original chat after another draft is edited' '19-restored' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Voice_draft_caption'}).Count -eq 1}
Step 'Click' '20-submit' '' '发送';Wait '21-uploaded' '' '^已上传'
Check 'Only explicit Send submits a synthetic voice message and clears that attachment draft' '21-uploaded' {param($n) @($n|Where-Object {$_.id -eq 'attachment-name'}).Count -eq 0 -and @($n|Where-Object {$_.text -eq 'Voice_draft_caption'}).Count -ge 1 -and @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq ''}).Count -eq 1}
$badge=(Nodes '21-uploaded')|Where-Object {$_.id -match '^voice-listened-(\d+)$'}|Select-Object -First 1
if(!$badge -or $badge.id -notmatch '^voice-listened-(\d+)$'){throw 'Outgoing voice file ID unavailable'};$voiceId=$Matches[1]
Check 'An outgoing synthetic voice exposes recipient-unheard direction rather than marking the local user heard' '21-uploaded' {param($n) @($n|Where-Object {$_.id -eq "voice-listened-$voiceId" -and $_.text -eq '接收方未收听'}).Count -eq 1}
Step 'Click' '22-play' "media-open-$voiceId";Wait '23-playing' 'music-status' '^播放中 · [1-9]';Step 'Click' '24-pause' 'music-toggle';Wait '25-paused' 'music-status' '^已暂停'
Check 'The uploaded synthetic M4A voice uses the real native voice player and normal-speed controls' '25-paused' {param($n) @($n|Where-Object {$_.id -eq 'music-panel-title' -and $_.text -eq '语音播放'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'voice-speed-state' -and $_.text -eq '播放速度 1×'}).Count -eq 1}
Capture 'sent-voice-paused'
Step 'Click' '26-return' 'music-back';Wait '27-recipient' "voice-listened-$voiceId" '^接收方未收听$'
Check 'Playing an outgoing voice locally cannot create a recipient listening receipt' '27-recipient' {param($n) @($n|Where-Object {$_.id -eq "voice-listened-$voiceId" -and $_.text -eq '接收方未收听'}).Count -eq 1}
Step 'Click' '28-stop' 'music-mini-stop';Step 'Click' '29-list' 'chat-back';Step 'Click' '30-other' 'chat-row-2';Wait '31-other-draft' '' '^Voice_unrelated_draft$'
Check 'Voice preparation, explicit send and playback preserve the unrelated draft' '31-other-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Voice_unrelated_draft'}).Count -eq 1}
$names=& $hdcPath -t $Device shell 'ls /data/app/el2/100/base/com.example.harmogram/haps/entry/files/outgoing'
$name=@($names|ForEach-Object {$_.Trim()}|Where-Object {$_ -match '^\d+-\d+-demo-voice\.m4a$'}|Sort-Object -Descending)|Select-Object -First 1
if(!$name){throw 'Submitted original voice attachment unavailable'}
$received=Join-Path $outputPath 'received-sent-voice.m4a';& $hdcPath -t $Device file recv "/data/app/el2/100/base/com.example.harmogram/haps/entry/files/outgoing/$name" $received|Out-Null
$sha=(Get-FileHash -LiteralPath $received -Algorithm SHA256).Hash.ToLowerInvariant();$original=(Get-FileHash -LiteralPath "$workspacePath/entry/src/main/resources/rawfile/media-demo/music-103.m4a" -Algorithm SHA256).Hash.ToLowerInvariant()
if($sha -ne $original){throw 'Submitted synthetic voice bytes changed'}
@{file='received-sent-voice.m4a';sha256=$sha;originalSha256=$original;bytes=(Get-Item -LiteralPath $received).Length;voiceFileId=$voiceId;scope='Original AAC tone copied to managed outgoing storage and used by synthetic upload; no microphone recording.'}|ConvertTo-Json|Set-Content -Encoding utf8 "$outputPath/voice-file-hash.json"
$checks.Add(@{name='The actual submitted sandbox voice file matches the original AAC fixture';passed=$true;evidence='voice-file-hash.json'})
Finish-Report 'Recorder idle/explicit start presentation and cancel only; microphone Start/permission/capture deliberately not invoked. Original AAC tone is actually inspected by native metadata extractor, attached with caption, chat-isolated, explicitly sent through synthetic voice upload and played by real AVPlayer, recipient-unheard survives own playback, unrelated draft and exact submitted-file hash. No real Telegram network/upload/account or microphone/physical-device run.'
