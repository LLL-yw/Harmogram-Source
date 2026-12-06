#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/album-qr-0.16.0-final',[string]$Device='127.0.0.1:5557',[string]$Version='0.16.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Save-Fixture([string]$kind,[string]$option){
  Step 'Click' "$kind-image-page" 'social-demo-qr-image'
  Wait "$kind-image-ready" 'qr-save-image'
  if($kind -ne 'alice'){Step 'Click' "$kind-options" 'qr-demo-kind';Step 'Click' "$kind-selected" '' $option}
  Capture "$kind-original-image"
  Save-Current $kind
  Step 'Click' "$kind-return-scan" 'social-back'
  Wait "$kind-scan-ready" 'social-scan-album'
}
function Save-Current([string]$label){
  for($attempt=0;$attempt -lt 12;$attempt++){
    Step 'Dump' "$label-save-ready-$attempt"
    if(Nodes "$label-save-ready-$attempt"|Where-Object {$_.id -eq 'social-error'}){throw "Image preparation failed: $label"}
    if(Nodes "$label-save-ready-$attempt"|Where-Object {$_.id -eq 'qr-save-image' -and $_.enabled -eq 'true'}){break}
  }
  Step 'Click' "$label-save" 'qr-save-image'
  Step 'Dump' "$label-save-permission" '' '' ''
  if((Nodes "$label-save-permission")|Where-Object {$_.id -eq 'advanced_dialog_button_1' -and $_.text -eq '允许'}){
    # Routine system per-gesture media write permission, not a service agreement.
    Step 'Click' "$label-native-allow" 'advanced_dialog_button_1' '' ''
  }
  Wait "$label-saved" 'social-notice' '图片已保存到相册'
  Check "$label native SaveButton writes an image to the system album" "$label-saved" {param($n) @($n|Where-Object {$_.id -eq 'social-error'}).Count -eq 0}
}
function Pick-Fixture([string]$kind,[string]$label,[string]$prefix='Harmogram-demo-'){
  Step 'Click' "$label-open-picker" 'social-scan-album'
  $asset=$null
  for($attempt=0;$attempt -lt 12;$attempt++){
    Step 'Dump' "$label-picker-$attempt" '' '' ''
    $asset=Nodes "$label-picker-$attempt"|Where-Object {$_.type -eq 'CachedImage' -and $_.id -like "*${prefix}${kind}*" -and $_.visible -eq 'true'}|Sort-Object id -Descending|Select-Object -First 1
    if($asset){
      $parent=Nodes "$label-picker-$attempt"|Where-Object {$_.id -like 'ImageGridItem_Column_*' -and $_.bounds -eq $asset.bounds}|Select-Object -First 1
      if(!$parent){continue}
      try { Step 'Click' "$label-selected-$attempt" $parent.id '' ''; break }
      catch { if($_.Exception.Message -notmatch 'Text not found:'){throw}; $asset=$null }
    }
  }
  if(!$asset){throw "Saved fixture not visible in native picker: $kind"}
  # Retain the observed selected URI, never guess grid positions or browse unrelated images.
  $asset.id|Set-Content -Encoding utf8 "$outputPath/$label-selected-image.txt"
  Wait "$label-preview" 'Complete' '' ''
  Step 'Click' "$label-confirm-image" 'Complete' '' ''
}
Start-App
Step 'Click' '03-scan' '' '扫码加好友'
Wait '04-album-entry' 'social-scan-album'
Save-Fixture 'alice' '联系人码'
Pick-Fixture 'alice-' 'alice'
Wait 'alice-profile' 'social-add-contact'
Check 'Actual album PNG decodes to the expected contact preview without adding it' 'alice-profile' {param($n) @($n|Where-Object {$_.text -eq '@alice_demo'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq '已在 Telegram 联系人中'}).Count -eq 0}
Capture 'alice-profile'
Step 'Click' 'alice-cancel' 'social-back'
Wait 'alice-returned' 'social-scan-album'
Check 'Contact preview cancels back to scanning' 'alice-returned' {param($n) @($n|Where-Object {$_.id -eq 'social-add-contact'}).Count -eq 0}
Save-Fixture 'group' '群邀请'
Pick-Fixture 'group-' 'group'
Wait 'group-preview' 'social-confirm-join'
Check 'Actual group QR requires explicit join confirmation' 'group-preview' {param($n) @($n|Where-Object {$_.id -eq 'social-preview-title' -and $_.text -match '鸿蒙'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'social-confirm-join' -and $_.enabled -eq 'true'}).Count -eq 1}
Step 'Click' 'group-cancel' 'social-back'
Wait 'group-returned' 'social-scan-album'
Save-Fixture 'multiple' '两个二维码'
Pick-Fixture 'multiple-' 'multiple'
Wait 'multiple-choices' 'qr-choose-again'
Check 'ScanKit finds both original QR codes and shows safe candidate labels' 'multiple-choices' {param($n) $c=@($n|Where-Object {$_.id -like 'qr-choice-*'}); $c.Count -eq 2 -and @($c|Where-Object {$_.text -match '(https?://|tg://|demo-alice|harmogram-demo)'}).Count -eq 0}
$contact=Nodes 'multiple-choices'|Where-Object {$_.id -like 'qr-choice-*' -and $_.text -match '· 联系人资料$'}|Select-Object -First 1
if(!$contact){throw 'Contact candidate absent'}
Step 'Click' 'multiple-contact' $contact.id
Wait 'multiple-contact-preview' 'social-add-contact'
Check 'Explicit contact selection opens the expected profile' 'multiple-contact-preview' {param($n) @($n|Where-Object {$_.text -eq '@alice_demo'}).Count -eq 1}
Step 'Click' 'multiple-back' 'social-back'
Wait 'multiple-preserved' 'qr-choose-again'
Check 'Returning from a candidate preserves the two-code list' 'multiple-preserved' {param($n) @($n|Where-Object {$_.id -like 'qr-choice-*'}).Count -eq 2}
$group=Nodes 'multiple-preserved'|Where-Object {$_.id -like 'qr-choice-*' -and $_.text -match '· 群邀请$'}|Select-Object -First 1
if(!$group){throw 'Group candidate absent'}
Step 'Click' 'multiple-group' $group.id
Wait 'multiple-group-preview' 'social-confirm-join'
Check 'Explicit group candidate selection still requires confirmation' 'multiple-group-preview' {param($n) @($n|Where-Object {$_.id -eq 'social-confirm-join' -and $_.enabled -eq 'true'}).Count -eq 1}
Step 'Click' 'multiple-back-again' 'social-back'
Step 'Click' 'multiple-close' 'social-back'
Wait 'multiple-scan' 'social-scan-album'
Save-Fixture 'invalid' '非 Telegram 链接'
Pick-Fixture 'invalid-' 'invalid'
Wait 'invalid-rejected' 'social-error'
Check 'Decoded non-Telegram URL is rejected without opening a contact or group' 'invalid-rejected' {param($n) @($n|Where-Object {$_.id -in @('social-add-contact','social-confirm-join')}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'social-error' -and $_.text -notmatch 'example.com'}).Count -eq 1}
Save-Fixture 'empty' '无二维码图片'
Pick-Fixture 'empty-' 'empty'
Wait 'empty-rejected' 'social-error'
Check 'Actual image with no QR yields an actionable error and allows another selection' 'empty-rejected' {param($n) @($n|Where-Object {$_.id -eq 'social-scan-album' -and $_.enabled -eq 'true'}).Count -eq 1}
Input-Field 'cancel-draft' 'social-link-input' 'https://t.me/contact/demo-alice'
Step 'Click' 'cancel-open-picker' 'social-scan-album'
Wait 'cancel-picker-ready' 'Third_Select_PickerClose' '' ''
Step 'Click' 'cancel-picker' 'Third_Select_PickerClose' '' ''
Wait 'cancel-returned' 'social-scan-album'
Check 'Native picker cancellation preserves the pasted link and has no error' 'cancel-returned' {param($n) @($n|Where-Object {$_.id -eq 'social-link-input' -and $_.text -eq 'https://t.me/contact/demo-alice'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'social-error'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'social-scan-album' -and $_.enabled -eq 'true'}).Count -eq 1}
Step 'Click' 'my-code' '' '我的二维码'
Wait 'my-code-ready' 'qr-save-image'
Save-Current 'my-code'
Capture 'my-code-saved'
Step 'Click' 'my-code-back' 'social-back'
Pick-Fixture '' 'personal' 'Harmogram-QR-'
Wait 'personal-decoded' 'social-start-chat'
Check 'The generated saved personal PNG decodes back to the expected self profile' 'personal-decoded' {param($n) @($n|Where-Object {$_.text -eq '@harmogram_me'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'social-add-contact'}).Count -eq 0}
Finish-Report 'Actual system SaveButton, PhotoPicker URI selection and ScanKit pixel decoding: single contact/group, two QR candidates, safe explicit previews, invalid/empty images, cancellation/draft preservation, generated personal QR save. Telegram data synthetic; physical camera untested.'
