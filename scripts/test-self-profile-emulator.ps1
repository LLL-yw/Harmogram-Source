#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/self-profile-0.37.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.37.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Replace-Field([string]$label,[string]$id,[string]$value){
  Step 'Click' "$label-focus" $id
  # SDK @ohos.multimodalInput.keyCode: CTRL_LEFT=2072, A=2017, DEL=2055.
  & $hdcPath -t $Device shell uitest uiInput keyEvent 2072 2017|Out-Null
  & $hdcPath -t $Device shell uitest uiInput keyEvent 2055|Out-Null
  Step 'Dump' "$label-empty"
  if(!(Nodes "$label-empty"|Where-Object {$_.id -eq $id -and $_.text -ceq ''})){throw "Select-all/delete did not clear $id"}
  if($value){Input-Field $label $id $value}else{Copy-Item "$outputPath/$label-empty.json" "$outputPath/$label.json"}
}
function End-ProfileInput([string]$label){Step 'Click' $label 'profile-end-input'}
Start-App
Step 'Click' '03-source' 'chat-row-1'
Input-Field '04-chat-draft' '' 'Profile_chat_draft' 'TextArea'
Step 'Back' '05-chat-keyboard'
Step 'Click' '06-list' 'chat-back'
Step 'Click' '07-settings' 'open-settings'
Wait '08-profile-entry' 'settings-profile'
Check 'Authorized account exposes personal profile settings' '08-profile-entry' {param($n) @($n|Where-Object {$_.id -eq 'settings-profile' -and $_.enabled -eq 'true'}).Count -eq 1}
Step 'Click' '09-profile' 'settings-profile'
Wait '10-own-profile' 'profile-username' '^@harmogram_me$'
Check 'Self profile shows current name, bio and editable username with explicit offline scope' '10-own-profile' {param($n) @($n|Where-Object {$_.id -eq 'profile-name' -and $_.text -eq '我'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'profile-bio' -and $_.text -eq 'Harmogram 离线演示简介'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'profile-mode' -and $_.text -match '资料和用户名均为合成'}).Count -eq 1}
Capture 'own-profile'
Step 'Click' '11-edit-name' 'profile-edit-name'
Wait '12-name-editor' 'profile-first-name' '^我$'
Replace-Field '13-first-name' 'profile-first-name' 'Native'
Input-Field '14-last-name' 'profile-last-name' 'Demo'
End-ProfileInput '15-end-name-input'
Step 'Click' '16-save-name' 'profile-save'
Wait '17-name-saved' 'profile-name' '^Native Demo$'
Check 'Saving names updates only names and retains the current username' '17-name-saved' {param($n) @($n|Where-Object {$_.id -eq 'profile-notice' -and $_.text -match '更新请求已确认'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'profile-username' -and $_.text -eq '@harmogram_me'}).Count -eq 1}
Step 'Click' '18-edit-bio' 'profile-edit-bio'
Wait '19-bio-editor' 'profile-bio-input'
Replace-Field '20-bio' 'profile-bio-input' 'Profile_native_bio'
End-ProfileInput '21-end-bio-input'
Wait '22-bio-counter' 'profile-bio-counter' '^18 / 70 字'
Check 'Bio editor shows the server-derived limit and Unicode character count' '22-bio-counter' {param($n) @($n|Where-Object {$_.id -eq 'profile-bio-input' -and $_.text -eq 'Profile_native_bio'}).Count -eq 1}
Step 'Click' '23-save-bio' 'profile-save'
Wait '24-bio-saved' 'profile-bio' '^Profile_native_bio$'
Check 'Saving bio preserves names and reads the confirmed bio back' '24-bio-saved' {param($n) @($n|Where-Object {$_.id -eq 'profile-name' -and $_.text -eq 'Native Demo'}).Count -eq 1}
Step 'Click' '25-bio-unsaved' 'profile-edit-bio'
Replace-Field '26-unsaved-bio' 'profile-bio-input' 'Unsaved_profile'
End-ProfileInput '27-end-unsaved-input'
Step 'Back' '28-request-discard'
Wait '29-discard-confirm' 'profile-discard-title'
Check 'System Back requests a choice before discarding unsaved profile input' '29-discard-confirm' {param($n) @($n|Where-Object {$_.id -eq 'profile-discard-keep'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'profile-discard-confirm'}).Count -eq 1}
Step 'Click' '30-keep-editing' 'profile-discard-keep'
Wait '31-unsaved-kept' 'profile-bio-input' '^Unsaved_profile$'
Check 'Continue editing keeps the exact unsaved profile text' '31-unsaved-kept' {param($n) @($n|Where-Object {$_.id -eq 'profile-bio-input' -and $_.text -eq 'Unsaved_profile'}).Count -eq 1}
Step 'Back' '32-discard-again'
Wait '33-discard-ready' 'profile-discard-confirm'
Step 'Click' '34-discard' 'profile-discard-confirm'
Wait '35-bio-unchanged' 'profile-bio' '^Profile_native_bio$'
Check 'Confirmed discard leaves the previously saved bio unchanged' '35-bio-unchanged' {param($n) @($n|Where-Object {$_.id -eq 'profile-name' -and $_.text -eq 'Native Demo'}).Count -eq 1}
Step 'Click' '36-edit-username' 'profile-edit-username'
Replace-Field '37-invalid-name' 'profile-username-input' 'bad__name'
End-ProfileInput '38-end-invalid'
Step 'Click' '39-check-invalid' 'profile-check-username'
Wait '40-invalid-shape' 'profile-error' '^基础用户名需为 '
Check 'Invalid username shape is explained before server availability is used' '40-invalid-shape' {param($n) @($n|Where-Object {$_.id -eq 'profile-username-input' -and $_.text -eq 'bad__name'}).Count -eq 1}
Replace-Field '41-occupied' 'profile-username-input' 'alice_demo'
End-ProfileInput '42-end-occupied'
Step 'Click' '43-check-occupied' 'profile-check-username'
Wait '44-occupied-result' 'profile-username-status' '^此用户名已被占用$'
Check 'Occupied username result is distinct from available' '44-occupied-result' {param($n) @($n|Where-Object {$_.id -eq 'profile-username-status' -and $_.text -eq '此用户名已被占用'}).Count -eq 1}
Replace-Field '45-collectible' 'profile-username-input' 'collectible_demo'
End-ProfileInput '46-end-collectible'
Step 'Click' '47-check-collectible' 'profile-check-username'
Wait '48-purchasable-result' 'profile-username-status' '^这是可购买的收藏用户名'
Check 'Purchasable username is reported without a purchase action' '48-purchasable-result' {param($n) @($n|Where-Object {$_.id -eq 'profile-username-status' -and $_.text -match '当前客户端不办理购买'}).Count -eq 1}
Replace-Field '49-available' 'profile-username-input' 'harmogram_native_demo'
End-ProfileInput '50-end-available'
Step 'Click' '51-check-available' 'profile-check-username'
Wait '52-available-result' 'profile-username-status' '^当前可用，保存时会再次检查$'
Check 'Available result is tied to the exact current username input' '52-available-result' {param($n) @($n|Where-Object {$_.id -eq 'profile-username-input' -and $_.text -eq 'harmogram_native_demo'}).Count -eq 1}
Step 'Click' '53-review-username' 'profile-save'
Wait '54-username-confirm' 'profile-username-confirm-target' '^将更新为：@harmogram_native_demo$'
Check 'Username confirmation states the exact new identity and old public-link impact' '54-username-confirm' {param($n) @($n|Where-Object {$_.id -eq 'profile-username-confirm-title' -and $_.text -eq '确认更新用户名？'}).Count -eq 1 -and @($n|Where-Object {$_.text -match '^旧链接 https://t.me/harmogram_me 将失效'}).Count -eq 1}
Capture 'username-confirmation'
Step 'Click' '55-cancel-username-confirm' 'profile-username-confirm-back'
Wait '56-input-kept' 'profile-username-input' '^harmogram_native_demo$'
Check 'Returning from username confirmation keeps the editor and exact proposed name' '56-input-kept' {param($n) @($n|Where-Object {$_.id -eq 'profile-username-confirm-submit'}).Count -eq 0}
Step 'Click' '57-review-again' 'profile-save'
Wait '58-confirm-ready' 'profile-username-confirm-submit'
Step 'Click' '59-confirm-username' 'profile-username-confirm-submit'
Wait '60-username-saved' 'profile-username' '^@harmogram_native_demo$'
Check 'Confirmed username change refreshes aliases and preserves name and bio' '60-username-saved' {param($n) @($n|Where-Object {$_.id -eq 'profile-name' -and $_.text -eq 'Native Demo'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'profile-bio' -and $_.text -eq 'Profile_native_bio'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'profile-active-usernames' -and $_.text -eq '激活的用户名：@harmogram_native_demo'}).Count -eq 1}
Step 'Click' '61-edit-remove' 'profile-edit-username'
Replace-Field '62-empty-username' 'profile-username-input' ''
End-ProfileInput '63-end-remove'
Step 'Click' '64-review-removal' 'profile-save'
Wait '65-removal-confirm' 'profile-username-confirm-title' '^确认移除用户名？$'
Check 'Empty username produces an explicit removal confirmation' '65-removal-confirm' {param($n) @($n|Where-Object {$_.id -eq 'profile-username-confirm-target' -and $_.text -eq '将移除基础用户名'}).Count -eq 1}
Step 'Click' '66-confirm-remove' 'profile-username-confirm-submit'
Wait '67-username-removed' 'profile-username' '^尚未设置用户名$'
Check 'Confirmed removal leaves name and bio intact' '67-username-removed' {param($n) @($n|Where-Object {$_.id -eq 'profile-name' -and $_.text -eq 'Native Demo'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'profile-bio' -and $_.text -eq 'Profile_native_bio'}).Count -eq 1}
Step 'Click' '68-refresh-profile' 'profile-refresh'
Wait '69-refreshed' 'profile-username' '^尚未设置用户名$'
Capture 'profile-after-changes'
Step 'Back' '70-profile-to-settings'
Wait '71-settings' 'settings-profile'
Check 'System Back from the profile overview returns to settings' '71-settings' {param($n) @($n|Where-Object {$_.id -eq 'profile-name'}).Count -eq 0}
Step 'Back' '72-list'
Wait '73-chat-list' 'open-settings'
Step 'Click' '74-source' 'chat-row-1'
Wait '75-source-draft' '' '^Profile_chat_draft$'
Check 'Profile editing and confirmation never overwrite the chat draft' '75-source-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Profile_chat_draft'}).Count -eq 1}
Finish-Report 'Native synthetic self profile refresh, real name/bio text input and save, unsaved discard/keep, username invalid/occupied/purchasable/available states, exact change/removal confirmation/cancel/save, field isolation, aliases, system Back and chat-draft preservation. No real account profile or username changed.'
