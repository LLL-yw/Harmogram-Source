#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/media-progress-links-0.72.0-final-run2',[string]$Device='127.0.0.1:5555',[string]$Version='0.72.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Reveal([string]$label,[string]$id){
 for($i=0;$i -lt 8;$i++){
  Step 'Dump' "$label-$i";$n=Nodes "$label-$i";if($n|Where-Object {$_.id -eq $id -and $_.visible -eq 'true'}){return}
  $r=$n|Where-Object {$_.visible -eq 'true' -and $_.type -in @('List','Scroll') -and $_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'}|Sort-Object -Property @{Expression={if($_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){[int]$Matches[4]-[int]$Matches[2]}else{0}}} -Descending|Select-Object -First 1
  if(!$r -or $r.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw 'No observed scroll area'}
  $x=[int](([int]$Matches[1]+[int]$Matches[3])/2);$top=[int]$Matches[2];$height=[int]$Matches[4]-$top
  & $hdcPath -t $Device shell uitest uiInput swipe $x ([int]($top+$height*0.8)) $x ([int]($top+$height*0.25)) 600|Out-Null
 };throw "Not visible: $id"
}
function Open-Link([string]$label,[string]$url){
 Step 'Click' "$label-scanner" '' '扫码加好友';Wait "$label-input" 'social-link-input'
 # Quote only this tightly allowlisted repo-owned fixture URI; ampersand must stay in one remote argument.
 if($url -notmatch '^https://t\.me/(media_demo|protected_demo)/(703|801|802)\?(single&)?t=(12|5)$'){throw 'Unexpected fixture URI'}
 Step 'Dump' "$label-field";$f=Nodes "$label-field"|Where-Object {$_.id -eq 'social-link-input' -and $_.visible -eq 'true'}|Select-Object -First 1
 if(!$f -or $f.text -or $f.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw 'Empty observed link field required'}
 $x=[int](([int]$Matches[1]+[int]$Matches[3])/2);$y=[int](([int]$Matches[2]+[int]$Matches[4])/2)
 & $hdcPath -t $Device shell "uitest uiInput inputText $x $y '$url'"|Out-Null
 Step 'Dump' "$label-url";if(!(Nodes "$label-url"|Where-Object {$_.id -eq 'social-link-input' -and $_.text -ceq $url})){throw 'URI input mismatch'}
 Reveal "$label-button" 'social-preview-link';Step 'Click' "$label-preview" 'social-preview-link';Wait "$label-ready" 'deep-link-title'
}
function Prepare([string]$label,[string]$kind,[int]$file){
 Step 'Click' "$label-card" "deep-link-$kind-open";Step 'Dump' "$label-download-state"
 if(Nodes "$label-download-state"|Where-Object {$_.id -eq "media-download-$file" -and $_.visible -eq 'true'}){Step 'Click' "$label-download" "media-download-$file"}
 Wait "$label-open" "media-open-$file";Step 'Click' "$label-prepare" "media-open-$file";Wait "$label-paused" 'music-status' '^已暂停'
}
function Leave([string]$label){Step 'Click' "$label-stop" 'music-stop';Wait "$label-card" 'linked-audio-back';Step 'Click' "$label-link" 'linked-audio-back';Wait "$label-preview" 'deep-link-back';Step 'Click' "$label-back" 'deep-link-back';Wait "$label-input" 'social-link-input';Step 'Click' "$label-list" 'social-back';Wait "$label-ready" 'chat-row-1'}
Start-App
Step 'Click' '03-source' 'chat-row-1';Input-Field '04-draft' '' 'Progress_link_source' 'TextArea';Step 'Click' '05-list' 'chat-back'
Open-Link '06-audio' 'https://t.me/media_demo/703?t=12';Prepare '07-audio' 'audio' 103
Check 'Audio prepares paused at twelve before generating a progress link' '07-audio-paused' {param($n) @($n|Where-Object {$_.id -eq 'music-status' -and $_.text -match '^已暂停 · 12\.'}).Count -eq 1}
Reveal '08-create' 'media-link-create';Step 'Click' '09-generate' 'media-link-create';Reveal '09-generated-reveal' 'media-link-value';Wait '10-generated' 'media-link-value' '^https://t.me/media_demo/703\?single&t=12$'
Check 'Native audio progress generation uses the actual synthetic message with TDLib single timestamp syntax' '10-generated' {param($n) @($n|Where-Object {$_.id -eq 'media-link-value' -and $_.text -ceq 'https://t.me/media_demo/703?single&t=12'}).Count -eq 1}
Reveal '11-preview' 'media-link-close';Step 'Dump' '12-preview'
Check 'Audio link preview labels its exact time and public access scope' '12-preview' {param($n) @($n|Where-Object {$_.id -eq 'media-link-seconds' -and $_.text -eq '链接起点 12 秒'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'media-link-classification' -and $_.text -eq '公开链接'}).Count -eq 1}
Check 'Synthetic progress links explicitly state that no online message is represented' '12-preview' {param($n) @($n|Where-Object {$_.id -eq 'media-link-demo' -and $_.text -eq '离线示例链接，仅供本地验证，不代表线上消息'}).Count -eq 1}
Check 'Copy is an explicit separate action and no automatic copied notice is shown' '12-preview' {param($n) @($n|Where-Object {$_.id -eq 'media-link-copy' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'media-link-notice'}).Count -eq 0}
Capture 'audio-progress-link-preview';Step 'Click' '13-collapse' 'media-link-close';Step 'Dump' '14-collapsed'
Check 'Collapsing clears the generated URI and copy action' '14-collapsed' {param($n) @($n|Where-Object {$_.id -in @('media-link-value','media-link-copy')}).Count -eq 0}
Leave '15-audio'
Open-Link '16-roundtrip' 'https://t.me/media_demo/703?single&t=12';Prepare '17-roundtrip' 'audio' 103
Check 'Generated single timestamp audio URI can be reopened to the same actual native paused position' '17-roundtrip-paused' {param($n) @($n|Where-Object {$_.id -eq 'music-status' -and $_.text -match '^已暂停 · 12\.'}).Count -eq 1}
Leave '18-roundtrip'
Open-Link '19-voice' 'https://t.me/media_demo/801?single&t=12';Prepare '20-voice' 'voice' 201
Check 'Official single syntax retains the distinct voice action and native paused seek' '20-voice-paused' {param($n) @($n|Where-Object {$_.id -eq 'music-panel-title' -and $_.text -eq '语音播放'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'music-status' -and $_.text -match '^已暂停 · 12\.'}).Count -eq 1}
Reveal '21-voice-create' 'media-link-create';Step 'Click' '22-voice-generate' 'media-link-create';Reveal '22-generated-reveal' 'media-link-value';Wait '23-voice-generated' 'media-link-value' '^https://t.me/media_demo/801\?single&t=12$';Reveal '24-voice-preview' 'media-link-close';Step 'Dump' '25-voice-preview'
Check 'Detached native voice generates only its own exact source progress URI' '25-voice-preview' {param($n) @($n|Where-Object {$_.id -eq 'media-link-value' -and $_.text -ceq 'https://t.me/media_demo/801?single&t=12'}).Count -eq 1}
Capture 'voice-progress-link-preview';Step 'Click' '26-voice-back' 'music-back';Wait '27-voice-unheard' 'voice-listened-201' '^未收听$'
Check 'Generating a voice progress link never opens its content or marks it listened' '27-voice-unheard' {param($n) @($n|Where-Object {$_.id -eq 'voice-listened-201' -and $_.text -eq '未收听'}).Count -eq 1}
Step 'Click' '28-voice-player' 'media-open-201';Wait '29-voice-paused' 'music-status' '^已暂停';Leave '30-voice'
Open-Link '31-protected' 'https://t.me/protected_demo/802?single&t=5';Prepare '32-protected' 'voice' 202;Reveal '33-restricted' 'media-link-restricted';Step 'Dump' '34-restricted'
Check 'Protected voice exposes the restriction without generation, URI or copy controls' '34-restricted' {param($n) @($n|Where-Object {$_.id -eq 'media-link-restricted'}).Count -eq 1 -and @($n|Where-Object {$_.id -in @('media-link-create','media-link-copy','media-link-value')}).Count -eq 0}
Capture 'protected-progress-link';Leave '35-protected';Step 'Click' '36-source' 'chat-row-1';Wait '37-draft' '' '^Progress_link_source$'
Check 'Progress previews, generated URI roundtrip and protected refusal preserve the unrelated draft' '37-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Progress_link_source'}).Count -eq 1}
Finish-Report 'Synthetic audio and voice progress-link preview with real native AVPlayer paused at twelve, TDLib single syntax roundtrip, public/time/demo labels, collapse, unheard voice, protected refusal and source draft. Copy was deliberately not clicked; clipboard write unverified. No microphone, real account/server link generation, browser dispatch or physical-device/ARM64 execution.'
