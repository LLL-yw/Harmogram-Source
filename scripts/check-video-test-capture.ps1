#requires -Version 7.0
param([string]$Directory='dist/runtime-tests/video-controls-0.131.0-final')
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
function Walk-CaptureNode($node){$node.attributes;foreach($child in $node.children){Walk-CaptureNode $child}}
$nodes=@(Walk-CaptureNode (Get-Content -LiteralPath (Join-Path $Directory '32-slider-position.json') -Raw|ConvertFrom-Json))
$video=@($nodes|Where-Object {$_.type -eq 'Video' -and $_.visible -eq 'true'})
if($video.Count -ne 1 -or $video[0].bounds -ne $video[0].origBounds -or $video[0].bounds -notmatch '^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$'){throw 'Observed video surface is missing or clipped'}
$left=[int]$Matches[1];$top=[int]$Matches[2];$width=[int]$Matches[3]-$left;$height=[int]$Matches[4]-$top
foreach($id in @('media-viewer-back','video-status','video-speed')){$n=@($nodes|Where-Object {$_.id -eq $id -and $_.visible -eq 'true'});if($n.Count -ne 1 -or $n[0].bounds -ne $n[0].origBounds){throw 'Video control is clipped or missing'}}
if(@($nodes|Where-Object {$_.id -eq 'video-speed' -and $_.text -eq '2×'}).Count -ne 1){throw 'Expected selected native playback speed is missing'}
$file=Join-Path $Directory 'video-controls-double-paused.png';$bitmap=[Drawing.Bitmap]::new([IO.Path]::GetFullPath($file))
try{
 if($bitmap.Width -ne 1320 -or $bitmap.Height -ne 2848){throw 'Video capture dimensions changed'}
 $expected=@(@(1,0,0),@(0,1,0),@(1,1,0),@(0,0,1),@(1,0,1),@(0,1,1));$checks=@()
 for($bar=0;$bar -lt 6;$bar++){
  $matching=0;$sampled=0;$x=[int]($left+$width*($bar+0.5)/6)
  foreach($offset in @(-40,-20,0,20,40)){
   $y=[int]($top+$height/2+$offset);$pixel=$bitmap.GetPixel($x,$y);$channels=@($pixel.R,$pixel.G,$pixel.B);$pixelMatches=$true
   for($channel=0;$channel -lt 3;$channel++){if(($expected[$bar][$channel] -eq 1 -and $channels[$channel] -lt 160) -or ($expected[$bar][$channel] -eq 0 -and $channels[$channel] -gt 100)){$pixelMatches=$false}}
   if($pixelMatches){$matching++};$sampled++
  }
  if($matching -lt 1){throw "Local test-pattern color bar missing: $bar"};$checks+=@{bar=$bar;samples=$sampled;matching=$matching}
 }
 $item=@{file='video-controls-double-paused.png';sha256=(Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash.ToLowerInvariant();expectedBlack=$false;role='video-test-pattern';videoBounds=$video[0].bounds;colorBars=$checks;controlsFullyVisible=$true;passed=$true}
 @{passed=$true;checks=@($item);scope='Dark video page: observed full video surface, six local test-pattern color bars and fully visible status/speed/back controls. Not a bright-page privacy-restoration check or a frame-exact seek assertion.'}|ConvertTo-Json -Depth 10|Set-Content -LiteralPath (Join-Path $Directory 'capture-audit.json') -Encoding utf8
 Write-Output 'Video color-frame and control capture audit passed'
}finally{$bitmap.Dispose()}
