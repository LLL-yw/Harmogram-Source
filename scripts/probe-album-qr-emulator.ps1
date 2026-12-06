#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/album-qr-0.15-probe',[string]$Device='127.0.0.1:5557',[string]$Version='0.15.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
Start-App
Step 'Click' '03-scan-page' '' '扫码加好友'
Wait '04-album-entry' 'social-scan-album'
Step 'Click' '05-demo-image' 'social-demo-qr-image'
Wait '06-demo-ready' 'qr-save-image'
Capture 'demo-image-before-save'
Step 'Click' '07-save-demo' 'qr-save-image'
Step 'Dump' '08-save-result-global' '' '' ''
Write-Host 'Probe paused after the save gesture; inspect actual global UI before continuing.'
