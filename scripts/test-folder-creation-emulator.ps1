#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/folder-creation-0.113.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.113.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Reveal([string]$label,[string]$id,[bool]$up=$false){
 for($attempt=0;$attempt -lt 16;$attempt++){
  Step 'Dump' "$label-$attempt";$n=Nodes "$label-$attempt";if($n|Where-Object {$_.id -eq $id -and $_.visible -eq 'true'}){return}
  $list=$n|Where-Object {$_.type -in @('List','Scroll') -and $_.visible -eq 'true' -and $_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'}|Sort-Object -Property @{Expression={if($_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){[int]$Matches[4]-[int]$Matches[2]}else{0}}} -Descending|Select-Object -First 1
  if(!$list -or $list.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw 'Observed scroll missing'}
  $x=[int](([int]$Matches[1]+[int]$Matches[3])/2);$top=[int]$Matches[2];$height=[int]$Matches[4]-$top;$high=[int]($top+$height*0.23);$low=[int]($top+$height*0.74)
  if($up){& $hdcPath -t $Device shell uitest uiInput swipe $x $high $x $low 600|Out-Null}else{& $hdcPath -t $Device shell uitest uiInput swipe $x $low $x $high 600|Out-Null}
 };throw "Unavailable: $id"
}
function Click-Visible([string]$label,[string]$id,[bool]$up=$false){Reveal "$label-visible" $id $up;Step 'Click' $label $id}
function Name([string]$label,[string]$value){Reveal "$label-input" 'folder-create-input' $true;Input-Field $label 'folder-create-input' $value 'TextInput';& $hdcPath -t $Device shell uitest uiInput keyEvent 2054|Out-Null;Step 'Dump' "$label-done"}
function Directory([string]$label){Step 'Click' "$label-open" 'open-chat-folders';Wait $label 'folder-create-open'}
function Creator([string]$label){Step 'Click' "$label-open" 'folder-create-open';Wait $label 'folder-create-input'}
function Back-Directory([string]$label){Step 'Click' "$label-back" 'folder-create-back';Wait $label 'folder-open-1'}
function Pid([string]$label){$raw=(& $hdcPath -t $Device shell pidof com.example.harmogram)-join '';Set-Content -Encoding utf8 "$outputPath/$label-pid.log" $raw;if($raw.Trim() -notmatch '^\d+$'){throw 'Exact application PID unavailable'};return [int]$raw.Trim()}
function Restart([string]$label){
 & $hdcPath -t $Device shell aa force-stop com.example.harmogram|Set-Content -Encoding utf8 "$outputPath/$label-stop.log"
 & $hdcPath -t $Device shell aa start -b com.example.harmogram -a EntryAbility|Set-Content -Encoding utf8 "$outputPath/$label-start.log"
 Wait "$label-welcome" '' '^体验离线演示$';Step 'Click' "$label-demo" '' '体验离线演示';Wait "$label-main" 'open-chat-folders'
}
Start-App
Step 'Click' '03-other' 'chat-row-1';Input-Field '04-other-draft' '' 'Create_native_other' 'TextArea';Step 'Click' '05-main' 'chat-back';Reveal '06-source-row' 'chat-row-8';Step 'Click' '07-source' 'chat-row-8';Input-Field '08-source-draft' '' 'Create_native_source' 'TextArea';Step 'Click' '09-main' 'chat-back'
Directory '10-directory'
Check 'Creation begins from the complete synchronized catalog of four folders' '10-directory' {param($n) @($n|Where-Object {$_.id -match '^folder-open-\d+$'}).Count -eq 4 -and @($n|Where-Object {$_.id -eq 'folder-create-open' -and $_.enabled -eq 'true'}).Count -eq 1}
Creator '11-empty'
Check 'Fresh form contains no name or implicit selected range and cannot review' '11-empty' {param($n) @($n|Where-Object {$_.id -eq 'folder-create-input' -and !$_.text}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-create-review' -and $_.enabled -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq '已选择'}).Count -eq 0}
Check 'Creation scope clearly identifies synthetic account isolation and type-only membership' '11-empty' {param($n) @($n|Where-Object {$_.id -eq 'folder-create-demo' -and $_.text -eq '合成演示 · 不修改真实账号'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-create-scope' -and $_.text -match '至少选择一种类型' -and $_.text -match '不移动或加入群聊'}).Count -eq 1}
Name '12-long' 'abcdefghijklmn';Reveal '13-invalid-visible' 'folder-create-review';Step 'Dump' '13-invalid'
Check 'Over-limit input is retained for correction and cannot be reviewed or confirmed' '13-invalid' {param($n) @($n|Where-Object {$_.id -eq 'folder-create-length' -and $_.text -eq '14 / 12字'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-create-review' -and $_.enabled -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-create-confirm'}).Count -eq 0}
Capture 'folder-create-invalid';Click-Visible '14-clear' 'folder-create-clear-name' $true;Name '15-name' 'Groups_new';Reveal '16-no-type-visible' 'folder-create-review';Step 'Dump' '16-no-type'
Check 'A valid name alone cannot create an empty-range folder' '16-no-type' {param($n) @($n|Where-Object {$_.id -eq 'folder-create-review' -and $_.enabled -eq 'false'}).Count -eq 1}
Click-Visible '17-groups' 'folder-create-groups' $true;Click-Visible '18-review' 'folder-create-review';Wait '19-review' 'folder-create-confirm'
Check 'Type selection leads to an explicit review without dispatching a creation' '19-review' {param($n) @($n|Where-Object {$_.id -eq 'folder-create-reviewed-kinds' -and $_.text -eq '按类型包含：群组'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-create-accepted'}).Count -eq 0}
Back-Directory '20-abandoned'
Check 'Abandoning review retains exactly the original four folder IDs' '20-abandoned' {param($n) @($n|Where-Object {$_.id -match '^folder-open-\d+$'}).Count -eq 4 -and @($n|Where-Object {$_.text -eq 'Groups_new'}).Count -eq 0}
Creator '21-empty-again';Name '22-name' 'Groups_new';Click-Visible '23-groups' 'folder-create-groups';Click-Visible '24-channels' 'folder-create-channels';Click-Visible '25-review' 'folder-create-review';Wait '26-review' 'folder-create-confirm'
Check 'Combined group/channel review retains empty fixed lists and identifies duplicate-name risk' '26-review' {param($n) @($n|Where-Object {$_.id -eq 'folder-create-reviewed-kinds' -and $_.text -eq '按类型包含：群组、频道'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-create-reviewed-lists' -and $_.text -eq '固定置顶 0 · 总是包含 0 · 总是排除 0'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-create-review-scope' -and $_.text -match '同名也会生成另一个文件夹'}).Count -eq 1}
Capture 'folder-create-review';Step 'Click' '27-confirm' 'folder-create-confirm';Wait '28-created' 'folder-create-accepted'
Check 'Explicit confirmation returns the exact new ID and complete-configuration readback result' '28-created' {param($n) @($n|Where-Object {$_.id -eq 'folder-create-accepted' -and $_.text -eq '文件夹已创建，完整配置已回读一致'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-create-id' -and $_.text -eq '新文件夹 ID：5'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-create-error'}).Count -eq 0}
Check 'A completed form exposes no duplicate confirmation or editable input' '28-created' {param($n) @($n|Where-Object {$_.id -in @('folder-create-input','folder-create-confirm')}).Count -eq 0}
Capture 'folder-create-accepted';Back-Directory '29-created-directory'
Check 'The actual catalog now has exactly one new ID under its chosen name' '29-created-directory' {param($n) @($n|Where-Object {$_.id -match '^folder-open-\d+$'}).Count -eq 5 -and @($n|Where-Object {$_.id -eq 'folder-open-5'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq 'Groups_new'}).Count -eq 1}
Click-Visible '30-members' 'folder-open-5';Reveal '31-protected-channel' 'folder-chat-5';Wait '31-members' 'folder-chat-5'
Check 'New synthetic members report ten loaded type matches and expose the protected channel under automatic privacy' '31-members' {param($n) @($n|Where-Object {$_.id -eq 'folders-filter-count' -and $_.text -eq '显示 10 / 已加载 10 个会话'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-chat-5'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 1}
Capture 'folder-create-protected-members';Step 'Click' '32-directory' 'folders-back';Wait '33-directory' 'folder-create-open';Step 'Click' '34-main' 'folders-back';Wait '35-main' 'open-global-search'
Check 'Returning from protected new-folder members releases their window scope' '35-main' {param($n) @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 0}
Reveal '36-source-row' 'chat-row-8';Step 'Click' '37-source' 'chat-row-8';Wait '38-source' '' '^Create_native_source$'
Check 'Creating and inspecting a folder retains the source-group composer' '38-source' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Create_native_source'}).Count -eq 1}
Step 'Click' '39-main' 'chat-back';Reveal '40-other-row' 'chat-row-1' $true;Step 'Click' '41-other' 'chat-row-1';Wait '42-other' '' '^Create_native_other$'
Check 'The unrelated Saved Messages composer also remains unchanged before process restart' '42-other' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Create_native_other'}).Count -eq 1}
Step 'Click' '43-main' 'chat-back';Directory '44-directory';Creator '45-empty';Click-Visible '46-unknown-example' 'folder-create-demo-unknown';Click-Visible '47-review-unknown' 'folder-create-review';Wait '48-reviewed-unknown' 'folder-create-confirm';Step 'Click' '49-confirm-unknown' 'folder-create-confirm';Wait '50-unknown' 'folder-create-unconfirmed'
Check 'Malformed receipt enters a durable unknown state with no old name, range or repeat-submit control' '50-unknown' {param($n) @($n|Where-Object {$_.id -eq 'folder-create-unconfirmed'}).Count -eq 1 -and @($n|Where-Object {$_.id -in @('folder-create-input','folder-create-confirm','folder-create-accepted','folder-create-id')}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'folder-create-error' -and $_.text -match '不会自动重试'}).Count -eq 1}
Capture 'folder-create-unconfirmed';Back-Directory '51-unknown-directory';Reveal '51-new-row-visible' 'folder-open-6';Step 'Dump' '51-unknown-directory'
Check 'Unknown sample actually created ID6; a same-name catalog row does not clear its gate' '51-unknown-directory' {param($n) @($n|Where-Object {$_.id -eq 'folders-filter-count' -and $_.text -eq '显示 6 / 已同步 6 个文件夹'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-open-6'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq '回执未确认演示'}).Count -eq 1}
Step 'Click' '52-reopen-unknown' 'folder-create-open';Wait '53-reopened-unknown' 'folder-create-unconfirmed'
Check 'Reopening in the same process preserves protection without restoring a private form' '53-reopened-unknown' {param($n) @($n|Where-Object {$_.id -eq 'folder-create-recovery-review'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-create-input'}).Count -eq 0}
$pidBefore=Pid '54-before';Restart '55-restart';Directory '56-reset-directory'
Check 'Offline restart visibly resets synthetic folders to their original four IDs' '56-reset-directory' {param($n) @($n|Where-Object {$_.id -match '^folder-open-\d+$'}).Count -eq 4 -and @($n|Where-Object {$_.id -in @('folder-open-5','folder-open-6')}).Count -eq 0}
Step 'Click' '57-restored-open' 'folder-create-open';Wait '58-restored' 'folder-create-unconfirmed';$pidRestored=Pid '59-restored'
Check 'A different process restores the production-purpose synthetic gate without reinstall or automatic replay' '58-restored' {param($n) $pidBefore -gt 0 -and $pidRestored -gt 0 -and $pidBefore -ne $pidRestored -and @($n|Where-Object {$_.id -eq 'folder-create-input'}).Count -eq 0}
Check 'Restored page explains separate marker persistence and same-name ambiguity' '58-restored' {param($n) @($n|Where-Object {$_.id -eq 'folder-create-demo-reset' -and $_.text -match '提交保护单独保留'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-create-recovery-scope' -and $_.text -match '同名不能证明'}).Count -eq 1}
Capture 'folder-create-restored';Step 'Click' '60-recovery-review' 'folder-create-recovery-review';Wait '61-recovery-review' 'folder-create-recovery-confirm'
Check 'Recovery requires another explicit confirmation explaining that clearing does not delete a folder' '61-recovery-review' {param($n) @($n|Where-Object {$_.id -eq 'folder-create-recovery-warning' -and $_.text -match '不删除已创建的文件夹' -and $_.text -match '另一个 ID'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-create-recovery-keep'}).Count -eq 1}
Capture 'folder-create-recovery-review';Step 'Click' '62-keep' 'folder-create-recovery-keep';Wait '63-kept' 'folder-create-recovery-review'
Check 'Keeping protection returns to the gate without enabling creation' '63-kept' {param($n) @($n|Where-Object {$_.id -eq 'folder-create-input'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'folder-create-unconfirmed'}).Count -eq 1}
Step 'Click' '64-review-again' 'folder-create-recovery-review';Wait '65-clear-ready' 'folder-create-recovery-confirm';Step 'Click' '66-clear' 'folder-create-recovery-confirm';Wait '67-cleared' 'folder-create-recovered'
Check 'Exact-token explicit clear confirms removal without automatically creating or deleting a folder' '67-cleared' {param($n) @($n|Where-Object {$_.id -eq 'folder-create-recovered' -and $_.text -eq '提交保护已解除'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-create-input'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'folder-create-error'}).Count -eq 0}
Capture 'folder-create-recovered';Step 'Click' '68-restart-form' 'folder-create-restart';Wait '69-blank' 'folder-create-input'
Check 'An explicitly restarted form rechecks capacity and starts blank with no selected types' '69-blank' {param($n) @($n|Where-Object {$_.id -eq 'folder-create-input' -and !$_.text}).Count -eq 1 -and @($n|Where-Object {$_.text -eq '已选择'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'folder-create-capacity' -and $_.text -eq '已同步 4 / 当前上限 10 个文件夹'}).Count -eq 1}
Restart '70-restart';Directory '71-final-directory';Creator '72-clear-restored';$pidCleared=Pid '73-cleared'
Check 'Clear persists in a third distinct process and does not automatically reserve again' '72-clear-restored' {param($n) $pidCleared -gt 0 -and $pidCleared -ne $pidRestored -and $pidCleared -ne $pidBefore -and @($n|Where-Object {$_.id -eq 'folder-create-input' -and !$_.text}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'folder-create-unconfirmed'}).Count -eq 0}
Check 'The clear-restored form still requires an explicit valid name and nonempty range' '72-clear-restored' {param($n) @($n|Where-Object {$_.id -eq 'folder-create-review' -and $_.enabled -eq 'false'}).Count -eq 1 -and @($n|Where-Object {$_.text -eq '已选择'}).Count -eq 0}
Back-Directory '74-final-directory';Step 'Click' '75-final-main' 'folders-back';Wait '76-final-main' 'open-global-search'
Check 'Ordinary offline Main remains usable and free of automatic privacy after all recovery steps' '76-final-main' {param($n) @($n|Where-Object {$_.id -eq 'screen-privacy-automatic'}).Count -eq 0 -and @($n|Where-Object {$_.id -eq 'open-global-search'}).Count -eq 1}
Capture 'folder-create-main'
@{pids=@($pidBefore,$pidRestored,$pidCleared);normalProcessRestartOnly=$true;reinstalledBetweenRestarts=$false;productionFolderPurpose='submission';syntheticOwnerOnly=$true;productionPollNamespaceTouched=$false;syntheticFolderResetOnRestart=$true;autoReplay=$false;realServerSyncConfirmed=$false}|ConvertTo-Json -Depth 5|Set-Content -Encoding utf8 "$outputPath/process-restarts.json"
Finish-Report 'Synthetic production-purpose folder creation: explicit nonempty group/channel types, review/abandon and single confirm, typed exact new ID/full config readback, actual member/automatic privacy and two ordinary drafts before restart. Malformed receipt really creates demo ID6 but no same-name/automatic retry; minimal ASSET marker survives two normal force-stop/start cycles across three PIDs, clear requires separate explicit review/confirm and persists. Demo folders themselves reset on restart; no real account/server sync, power-loss/multiprocess, physical/ARM runtime, microphone or clipboard.'
