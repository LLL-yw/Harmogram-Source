#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/personal-qr-0.16-probe',[string]$Device='127.0.0.1:5557',[string]$Version='0.16.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
Start-App
Step 'Click' '03-scan' '' '扫码加好友'
Step 'Click' '04-my-code' '' '我的二维码'
for($attempt=0;$attempt -lt 12;$attempt++){
  Step 'Dump' "05-generated-$attempt"
  if(Nodes "05-generated-$attempt"|Where-Object {$_.id -eq 'social-error'}){throw 'QR generation failed; inspect numeric-safe UI result'}
  if(Nodes "05-generated-$attempt"|Where-Object {$_.id -eq 'qr-save-image' -and $_.enabled -eq 'true'}){break}
}
Step 'Click' '06-save' 'qr-save-image'
Wait '07-saved' 'social-notice' '图片已保存到相册'
Capture 'personal-qr-saved'
Write-Host 'Personal QR generation and native save succeeded.'
