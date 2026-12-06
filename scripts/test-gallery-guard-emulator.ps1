#requires -Version 7.0
param([string]$OutputDirectory='dist/runtime-tests/gallery-guard-0.143.0-final',[string]$Device='127.0.0.1:5555',[string]$Version='0.143.0')
. "$PSScriptRoot/runtime-ui-common.ps1"
function Reveal([string]$label,[string]$id,[bool]$up=$false){
 for($attempt=0;$attempt -lt 18;$attempt++){
  Step 'Dump' "$label-$attempt";$n=Nodes "$label-$attempt";if($n|Where-Object {$_.id -eq $id -and $_.visible -eq 'true' -and $_.bounds -eq $_.origBounds}){return}
  $list=$n|Where-Object {$_.type -in @('List','Scroll','Grid') -and $_.visible -eq 'true' -and $_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'}|Sort-Object -Property @{Expression={if($_.bounds -match '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){[int]$Matches[4]-[int]$Matches[2]}else{0}}} -Descending|Select-Object -First 1
  if(!$list -or $list.bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw 'Observed scroll container missing'}
  $x=[int](([int]$Matches[1]+[int]$Matches[3])/2);$top=[int]$Matches[2];$height=[int]$Matches[4]-$top;$high=[int]($top+$height*0.25);$low=[int]($top+$height*0.72)
  if($up){& $hdcPath -t $Device shell uitest uiInput swipe $x $high $x $low 600|Out-Null}else{& $hdcPath -t $Device shell uitest uiInput swipe $x $low $x $high 600|Out-Null}
 };throw "Unavailable: $id"
}
function Ensure-Downloaded([string]$label,[int]$id,[bool]$up=$false){
 for($i=0;$i -lt 18;$i++){
  Step 'Dump' "$label-probe-$i";$nodes=Nodes "$label-probe-$i"
  $open=$nodes|Where-Object {$_.id -eq "media-open-$id" -and $_.visible -eq 'true' -and $_.bounds -eq $_.origBounds}
  if($open){Copy-Item "$outputPath/$label-probe-$i.json" "$outputPath/$label.json";return}
  $download=$nodes|Where-Object {$_.id -eq "media-download-$id" -and $_.visible -eq 'true' -and $_.bounds -eq $_.origBounds}
  if($download){Step 'Click' "$label-download" "media-download-$id";Wait $label "media-open-$id";return}
  # Reveal either action without assuming a cold or warm original fixture cache.
  $target=if($nodes|Where-Object {$_.id -eq "media-open-$id"}){"media-open-$id"}else{"media-download-$id"}
  Reveal "$label-reveal-$i" $target $up
 };throw 'Original animation download unavailable'
}
Start-App
Step 'Click' '03-chat' 'chat-row-2';Input-Field '04-draft' '' 'Library_draft_stays' 'TextArea';Step 'Click' '05-library' 'open-shared-media';Wait '06-first-page' 'library-count' '^已加载 2 / 3$'
Check 'Photo first page shows exactly two original loaded results' '06-first-page' {param($n) @($n|Where-Object {$_.id -like 'library-item-*'}).Count -eq 2}
Capture 'gallery-before-protected';Reveal '07-footer-visible' 'library-more';Step 'Dump' '07-footer'
Check 'The actual scrolled footer exposes the returned next page action' '07-footer' {param($n) @($n|Where-Object {$_.id -eq 'library-more' -and $_.visible -eq 'true' -and $_.enabled -eq 'true'}).Count -eq 1}
Step 'Click' '08-more' 'library-more';Wait '09-three' 'library-count' '^已加载 3 / 3$'
Reveal '10-photo101' 'library-item-419430400' $true;Step 'Dump' '10-photo101';Reveal '11-photo105' 'library-item-739246080';Step 'Dump' '11-photo105';Reveal '12-photo106' 'library-item-740294656';Step 'Dump' '12-photo106'
Check 'Virtualized pages contain all three distinct original photo identities across observed views' '12-photo106' {param($n) @(Nodes '10-photo101'|Where-Object {$_.id -eq 'library-item-419430400'}).Count -eq 1 -and @(Nodes '11-photo105'|Where-Object {$_.id -eq 'library-item-739246080'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'library-item-740294656'}).Count -eq 1}
Ensure-Downloaded '13-download101' 101 $true;Ensure-Downloaded '14-download105' 105;Reveal '15-open101-visible' 'media-open-101' $true;Step 'Click' '15-open101' 'media-open-101';Wait '16-loaded' '' '^图片已加载$'
Check 'The guarded original photo actually decodes and retains its no-save restriction' '16-loaded' {param($n) @($n|Where-Object {$_.text -eq '图片已加载'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'media-viewer-save' -and $_.enabled -eq 'false'}).Count -eq 1}
Check 'Downloaded photo preview keeps its next endpoint available' '16-loaded' {param($n) @($n|Where-Object {$_.id -eq 'media-next' -and $_.enabled -eq 'true'}).Count -eq 1}
Step 'Click' '17-next' 'media-next';Wait '18-second' '' '^共享媒体图片 105'
Check 'Next photo uses its own source and exposes the previous endpoint' '18-second' {param($n) @($n|Where-Object {$_.id -eq 'media-previous' -and $_.enabled -eq 'true'}).Count -eq 1}
Step 'Click' '19-previous' 'media-previous';Wait '20-first-again' '' '^图片样例：'
Check 'Previous returns to the original photo without a stale next callback' '20-first-again' {param($n) @($n|Where-Object {$_.id -eq 'media-previous' -and $_.enabled -eq 'false'}).Count -eq 1}
Step 'Click' '21-list' 'media-viewer-back';Wait '22-retained' 'library-count' '^已加载 3 / 3$';Reveal '23-first-retained' 'media-open-101' $true;Step 'Dump' '23-first-retained';Reveal '24-second-retained' 'media-open-105';Step 'Dump' '24-second-retained'
Check 'Returning preserves pagination and both downloaded photo actions across visible views' '24-second-retained' {param($n) @(Nodes '23-first-retained'|Where-Object {$_.id -eq 'media-open-101'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'media-open-105'}).Count -eq 1 -and @($n|Where-Object {$_.id -eq 'library-count' -and $_.text -eq '已加载 3 / 3'}).Count -eq 1}
Ensure-Downloaded '25-spoiler' 106
Check 'The downloaded spoiler stays covered inside the photo gallery' '25-spoiler' {param($n) @($n|Where-Object {$_.text -eq '含剧透，打开后查看'}).Count -eq 1}
Capture 'gallery-after-protected';Step 'Click' '26-chat' 'library-back';Wait '27-draft' 'open-scheduled-messages'
Check 'Photo preview source protection preserves the unrelated composer draft' '27-draft' {param($n) @($n|Where-Object {$_.type -eq 'TextArea' -and $_.text -eq 'Library_draft_stays'}).Count -eq 1}
Step 'Click' '28-main' 'chat-back';Wait '29-main' 'open-global-search';Capture 'gallery-main-final'
Finish-Report 'Synthetic photo gallery guard regression: actual virtualized footer/pagination and three distinct original identities across scrolled views, downloads/native image decode/no-save restriction, previous/next endpoints/retained gallery/spoiler/draft/main. First old assumption of an unrendered footer failed and is archived. No product change or native event injection for source mutation; no account/server/physical/ARM/MIC/clipboard.'
