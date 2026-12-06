#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/voice-0.65.0-final-run2',[string]$Device='127.0.0.1:5555',[string]$Version='0.65.0',[ValidateSet('aac','opus')][string]$PrimaryVoiceFormat='aac',[switch]$CheckRoundedDuration)
. "$PSScriptRoot/runtime-ui-common.ps1"
function Reveal([string]$label,[string]$id,[bool]$up=$false){
  for($i=0;$i -lt 10;$i++){
    Step 'Dump' "$label-$i";$n=Nodes "$label-$i"
    if($n|Where-Object {$_.id -eq $id -and $_.visible -eq 'true'}){return}
    if($n|Where-Object {$_.text -eq '加载更多会话' -and $_.visible -eq 'true' -and $_.enabled -eq 'true'}){Step 'Click' "$label-load-$i" '' '加载更多会话';continue}
    $region=$n|Where-Object {$_.visible -eq 'true' -and $_.type -in @('List','Scroll') -and $_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'}|Sort-Object -Property @{Expression={if($_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){[int]$Matches[4]-[int]$Matches[2]}else{0}}} -Descending|Select-Object -First 1
    if(!$region -or $region.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw 'No observed scroll area'}
    $cx=[int](([int]$Matches[1]+[int]$Matches[3])/2);$top=[int]$Matches[2];$height=[int]$Matches[4]-$top
    if($up){& $hdcPath -t $Device shell uitest uiInput swipe $cx ([int]($top+$height*0.25)) $cx ([int]($top+$height*0.82)) 600|Out-Null}else{& $hdcPath -t $Device shell uitest uiInput swipe $cx ([int]($top+$height*0.82)) $cx ([int]($top+$height*0.25)) 600|Out-Null}
  };throw "Unavailable: $id"
}
function System-Check([string]$label,[string]$pattern,[string]$absent=''){
  & $hdcPath -t $Device shell 'hidumper -s AVSessionService -a -show_metadata'|Set-Content -Encoding utf8 "$outputPath/$label.log"
  $value=Get-Content "$outputPath/$label.log" -Raw
  if($value -notmatch $pattern -or ($absent -and $value -match $absent)){throw "System metadata mismatch: $label"}
  $checks.Add(@{name=$label;passed=$true;evidence="$label.log"})
}
Start-App
Step 'Click' '03-source' 'chat-row-1';Input-Field '04-source' '' 'Voice_source_draft' 'TextArea';Step 'Click' '05-list' 'chat-back';Step 'Click' '06-chat' 'chat-row-2';Input-Field '07-chat-draft' '' 'Voice_chat_draft' 'TextArea'
Step 'Dump' '07a-keyboard-state' '' '' ''
if((Nodes '07a-keyboard-state')|Where-Object {$_.bundleName -eq 'com.huawei.hmos.inputmethod' -and $_.visible -eq 'true'}){Step 'Back' '07b-dismiss-observed-keyboard'}
Reveal '08-voice' 'media-download-201';Reveal '08a-voice-header' 'voice-listened-201' $true;Wait '09-unheard' 'voice-listened-201' '^未收听$'
Check 'An ordinary voice note exposes a real waveform and a server-provided unlistened badge' '09-unheard' {param($n) @($n|Where-Object {$_.id -eq 'voice-waveform' -and $_.visible -eq 'true'}).Count -ge 1}
Reveal '09a-download' 'media-download-201';Step 'Click' '10-download' 'media-download-201';Wait '11-ready' 'media-open-201'
Check 'Downloading a voice file does not mark its content heard or start the player' '11-ready' {param($n) @($n|Where-Object {$_.id -eq 'voice-listened-201' -and $_.text -eq '未收听'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'music-status' -and $_.visible -eq 'true'}).Count -eq 0}
Step 'Click' '12-play' 'media-open-201';Wait '13-playing' 'music-status' '^播放中 · [1-9]';Wait '14-voice-title' 'music-panel-title' '^语音播放$'
Check 'Explicit voice playback uses the real native player with a dedicated voice presentation' '14-voice-title' {param($n) @($n|Where-Object {$_.id -eq 'voice-waveform' -and $_.visible -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'music-mode' -and $_.visible -eq 'true'}).Count -eq 0}
Reveal '15-toggle' 'music-toggle' $true;Step 'Click' '16-pause' 'music-toggle';Wait '17-paused' 'music-status' '^已暂停'
Check 'Voice playback supports explicit pause with the downloaded-only voice queue' '17-paused' {param($n) @($n|Where-Object {$_.id -eq 'music-queue-count' -and $_.text -eq '当前语音队列 · 1 条'}).Count -eq 1}
if($CheckRoundedDuration){Check 'Forty-five-second voice duration uses a consistent rounded label' '17-paused' {param($n) @($n|Where-Object {$_.id -eq 'music-artist' -and $_.text -eq '45 秒语音'}).Count -eq 1}}
Reveal '18-system' 'music-system-privacy';Wait '19-system' 'music-system-privacy' '^系统标题已同步$'
Check 'Public voice audio attaches to the actual system session with confirmed metadata' '19-system' {param($n) @($n|Where-Object {$_.id -eq 'music-session-state' -and $_.text -eq '已接入系统媒体播控'}).Count -eq 1}
System-Check '20-public-os' '(?s)assetid\s*: 201.*title\s*: 语音消息'
Step 'Click' '20a-chat-return' 'music-back';Step 'Click' '20b-list' 'chat-back';Step 'Click' '20c-reopen-public' 'music-mini-open';Wait '20d-public-player' 'music-status' '^已暂停'
Check 'Public voice can reopen from the mini player without resuming playback' '20d-public-player' {param($n) @($n|Where-Object {$_.id -eq 'music-panel-title' -and $_.text -eq '语音播放'}).Count -eq 1}
Capture 'voice-player-public'
Step 'Click' '21-list' 'music-back';Wait '21a-chat-row' 'chat-row-2';Step 'Click' '21b-chat' 'chat-row-2';Reveal '22-listened' 'voice-listened-201';Wait '23-listened' 'voice-listened-201' '^已收听$'
Check 'Actual synthetic content-open updates change the original voice badge after real playback' '23-listened' {param($n) @($n|Where-Object {$_.id -eq 'voice-listened-201' -and $_.text -eq '已收听'}).Count -eq 1}
Wait '24-chat-draft' '' '^Voice_chat_draft$'
Check 'Voice playback and content-open updates preserve the current draft' '24-chat-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Voice_chat_draft'}).Count -eq 1}
Step 'Click' '25-stop-public' 'music-mini-stop';Step 'Click' '26-list' 'chat-back';Reveal '27-protected-row' 'chat-row-5';Step 'Click' '28-protected-chat' 'chat-row-5';Reveal '29-protected-download' 'media-download-202';Step 'Click' '30-protected-download' 'media-download-202';Wait '31-protected-file' 'media-open-202'
Check 'Protected voice retains its source export restriction' '31-protected-file' {param($n) @($n|Where-Object {$_.id -eq 'media-save-restricted-202'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'voice-listened-202' -and $_.text -eq '未收听'}).Count -eq 1}
Step 'Click' '32-protected-play' 'media-open-202';Wait '33-protected-playing' 'music-status' '^播放中 · [1-9]';Reveal '34-protected-system' 'music-system-privacy';Wait '35-protected-title' 'music-system-title' '^受保护的音频$'
Check 'Protected voice automatically redacts confirmed system metadata without changing the manual setting' '35-protected-title' {param($n) @($n|Where-Object {$_.id -eq 'music-system-privacy' -and $_.text -eq '系统标题已隐藏'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'music-system-artist' -and $_.text -eq 'Harmogram'}).Count -eq 1}
System-Check '36-private-os' '(?s)assetid\s*: harmogram-private-audio.*title\s*: 受保护的音频.*artist\s*: Harmogram' 'assetid\s*: 202|title\s*: 语音消息'
Capture 'voice-player-protected'
Reveal '37-pause-visible' 'music-toggle' $true;Step 'Click' '38-pause' 'music-toggle';Wait '39-protected-paused' 'music-status' '^已暂停';Step 'Click' '40-protected-chat' 'music-back';Wait '41-protected-heard' 'voice-listened-202' '^已收听$'
Check 'Protected voice reports server-driven listened status after native playback' '41-protected-heard' {param($n) @($n|Where-Object {$_.id -eq 'voice-listened-202' -and $_.text -eq '已收听'}).Count -eq 1}
Step 'Click' '42-list' 'chat-back';Wait '43-mini' 'music-mini-stop';Capture 'voice-list-with-protected-mini'
Check 'The protected voice remains available in one paused mini player on return' '43-mini' {param($n) @($n|Where-Object {$_.id -eq 'music-mini-surface' -and $_.visible -eq 'true'}).Count -eq 1}
Step 'Click' '44-stop' 'music-mini-stop';Step 'Click' '45-settings' 'open-settings';Wait '46-unprotected' 'settings-screen-privacy-status' '^窗口保护未开启$'
Check 'Stopping the protected voice releases automatic protection while manual protection remains off' '46-unprotected' {param($n) @($n|Where-Object {$_.id -eq 'settings-screen-privacy' -and $_.text -eq '开启屏幕保护'}).Count -eq 1}
Step 'Click' '47-list' 'settings-back';Capture 'voice-list-restored';Reveal '48-source-visible' 'chat-row-1' $true;Step 'Click' '49-source' 'chat-row-1';Wait '50-source-draft' '' '^Voice_source_draft$'
Check 'Public and protected voice flows preserve an unrelated source draft' '50-source-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Voice_source_draft'}).Count -eq 1}
$fileChecks=@()
$primaryName=if($PrimaryVoiceFormat -eq 'opus'){'voice-201.ogg'}else{'voice-201.m4a'}
$primaryResource=if($PrimaryVoiceFormat -eq 'opus'){'voice-201.ogg'}else{'music-103.m4a'}
foreach($item in @(@{id=201;name=$primaryName;original=$primaryResource},@{id=202;name='voice-202.m4a';original='music-104.m4a'})){
  $received=Join-Path $outputPath "received-$($item.name)"
  & $hdcPath -t $Device file recv "/data/app/el2/100/base/com.example.harmogram/haps/entry/files/media-demo/$($item.name)" $received|Out-Null
  $sha=(Get-FileHash -LiteralPath $received -Algorithm SHA256).Hash.ToLowerInvariant();$original=(Get-FileHash -LiteralPath (Join-Path $workspacePath "entry/src/main/resources/rawfile/media-demo/$($item.original)") -Algorithm SHA256).Hash.ToLowerInvariant()
  if($sha -ne $original){throw 'Voice cache bytes differ from the original synthetic AAC fixture'}
  $fileChecks+=@{id=$item.id;file=[IO.Path]::GetFileName($received);sha256=$sha;originalSha256=$original;bytes=(Get-Item -LiteralPath $received).Length;codec=$(if($item.id -eq 201 -and $PrimaryVoiceFormat -eq 'opus'){'Opus in Ogg'}else{'AAC LC in M4A'})}
}
$fileChecks|ConvertTo-Json -Depth 6|Set-Content -Encoding utf8 "$outputPath/voice-file-hashes.json"
$checks.Add(@{name='Both actual sandbox voice files match the original synthetic fixtures';passed=$true;evidence='voice-file-hashes.json'})
Finish-Report "Synthetic ordinary/protected voice notes with original quiet tones, primary format $PrimaryVoiceFormat and protected AAC, synthetic waveform metadata, actual native playback/pause/AVSession and service metadata readback, exact content-open synthetic updates, protected-window retention via mini player and stop release, source drafts and two actual sandbox file hashes. Only explicitly selected fixture formats; no human speech, real Telegram account/network, voice recording/send, lockscreen or physical-device/ARM64 run."
