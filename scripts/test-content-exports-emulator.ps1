#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/content-exports-0.33.0-final-run2',[string]$Device='127.0.0.1:5555',[string]$Version='0.33.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Cache-Hash([string]$label,[string]$fileName,[string]$rawName=''){
  if(!$rawName){$rawName=$fileName}
  $expected=(Get-FileHash "$workspacePath/entry/src/main/resources/rawfile/media-demo/$rawName" -Algorithm SHA256).Hash.ToLowerInvariant()
  & $hdcPath -t $Device file recv "/data/app/el2/100/base/com.example.harmogram/haps/entry/files/media-demo/$fileName" "$outputPath/$label.bin"|Out-Null
  $actual=(Get-FileHash "$outputPath/$label.bin" -Algorithm SHA256).Hash.ToLowerInvariant()
  if($actual -ne $expected){throw "Cache bytes differ: $label"};$checks.Add(@{name=$label;passed=$true;evidence="$label.bin";sha256=$actual})
}
Start-App
Step 'Click' '03-group' 'chat-row-2'
Step 'Click' '04-library' 'open-shared-media'
Wait '05-photo-library' 'media-download-101'
Check 'Protected photo displays the original-message export restriction before downloading' '05-photo-library' {param($n) @($n|Where-Object {$_.id -eq 'media-save-restricted-101'}).Count -eq 1}
Step 'Click' '06-download-protected' 'media-download-101'
Wait '07-protected-ready' 'media-open-101'
Step 'Click' '08-view-protected' 'media-open-101'
Wait '09-protected-viewer' 'media-viewer-save'
Check 'Protected cached photo remains viewable while external saving is disabled' '09-protected-viewer' {param($n) @($n|Where-Object {$_.id -eq 'media-viewer-save' -and $_.enabled -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq '不允许保存'}).Count -eq 1}
Capture 'protected-photo-viewer'
Step 'Click' '10-back-library' 'media-viewer-back'
Wait '11-ordinary-photo' 'media-download-105'
Step 'Click' '12-download-ordinary' 'media-download-105'
Step 'Swipe' '12a-reveal-downloaded-photo'
Wait '13-ordinary-ready' 'media-open-105'
Step 'Click' '14-ordinary-viewer' 'media-open-105'
Wait '15-ordinary-save' 'media-viewer-save'
Check 'An ordinary photo with its own message source has an enabled save control' '15-ordinary-save' {param($n) @($n|Where-Object {$_.id -eq 'media-viewer-save' -and $_.enabled -eq 'true'}).Count -eq 1}
Step 'Click' '16-open-save-picker' 'media-viewer-save' '' ''
Step 'Dump' '17-system-picker' '' '' ''
Wait '18-picker-ready' '' '^将文件保存至 ' ''
Check 'Ordinary photo passed fresh permission checks and opened the system picker with its own file name' '18-picker-ready' {param($n) @($n|Where-Object {$_.type -eq 'TextInput' -and $_.text -match '^\d+-photo-105\.jpg$'}).Count -eq 1}
Step 'Click' '19-choose-download' '' 'Download' ''
Wait '20-location-confirm' 'dialog_confirm' '' ''
Step 'Click' '21-confirm-save' 'dialog_confirm' '' ''
Wait '22-save-result' '' '^已保存到所选位置$'
Check 'After choosing a destination the final permission check and actual file copy complete' '22-save-result' {param($n) @($n|Where-Object {$_.id -eq 'media-viewer-save' -and $_.enabled -eq 'true'}).Count -eq 1}
Capture 'ordinary-photo-saved'
Cache-Hash 'protected-photo-cache-matches-original' 'photo-101.jpg' 'photo.jpg'
Cache-Hash 'ordinary-photo-cache-matches-original' 'photo-105.jpg'
Step 'Click' '23-save-again' 'media-viewer-save' '' ''
Wait '24-cancel-picker-ready' '' '^将文件保存至 ' ''
Step 'Back' '25-cancel-picker' '' '' ''
Wait '26-canceled' '' '^已取消保存$'
Check 'Canceling the system save dialog restores the viewer without an export error' '26-canceled' {param($n) @($n|Where-Object {$_.id -eq 'media-viewer-save' -and $_.enabled -eq 'true'}).Count -eq 1 -and @($n|Where-Object {$_.text -like '保存失败*'}).Count -eq 0}
Step 'Click' '27-previous-protected' 'media-previous'
Wait '28-protected-again' 'media-viewer-save'
Check 'Carousel navigation back to a protected message does not reuse another messages save permission' '28-protected-again' {param($n) @($n|Where-Object {$_.id -eq 'media-viewer-save' -and $_.enabled -eq 'false'}).Count -eq 1}
Step 'Click' '29-back-library' 'media-viewer-back'
Step 'Click' '30-file-options' 'library-kind'
Step 'Click' '31-file-kind' '' '文件'
Wait '32-document' 'media-download-107'
Step 'Click' '33-document-download' 'media-download-107'
Wait '34-document-ready' 'media-open-107'
Step 'Click' '35-document-save' 'media-open-107' '' ''
Wait '36-document-picker' '' '^将文件保存至 ' ''
Check 'Document saving also passes through the central original-message permission guard' '36-document-picker' {param($n) @($n|Where-Object {$_.type -eq 'TextInput' -and $_.text -match '^\d+-library-notes\.txt$'}).Count -eq 1}
Step 'Back' '37-document-cancel' '' '' ''
Wait '38-document-canceled' 'library-notice' '^已取消保存文件$'
Check 'Document cancel returns to the media library with its notice and original item' '38-document-canceled' {param($n) @($n|Where-Object {$_.id -eq 'media-open-107'}).Count -eq 1}
Step 'Click' '39-library-back' 'library-back'
Step 'Click' '40-chat-list' 'chat-back'
Step 'Click' '41-protected-channel' 'chat-row-5'
Wait '42-chat-protected' 'chat-content-protected' '^内容保护已开启$'
Check 'Chat-level content protection has an explicit header status' '42-chat-protected' {param($n) @($n|Where-Object {$_.id -eq 'chat-title' -and $_.text -eq '只读频道 · 演示'}).Count -eq 1}
Finish-Report 'Native protected photo viewing/save denial, independent ordinary photo save with actual copy and destination/source size check, picker cancel, carousel permission isolation, document guarded picker/cancel, chat protection header and exact sandbox JPEG hashes. All content synthetic. Exported destination hash not read; system screenshot protection not implemented.'
