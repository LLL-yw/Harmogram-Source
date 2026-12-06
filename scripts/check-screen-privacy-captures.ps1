#requires -Version 7.0
param([string]$Directory='dist/runtime-tests/screen-privacy-0.50.0-final',
  [string[]]$BlackLabels=@('privacy-enabled','privacy-forum'),
  [string[]]$OrdinaryLabels=@('privacy-before','privacy-disabled','privacy-restarted'))
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$imageChecks=@()
foreach($label in @($BlackLabels)+@($OrdinaryLabels)){
  $file=Join-Path $Directory "$label.png"
  $bitmap=[System.Drawing.Bitmap]::new([IO.Path]::GetFullPath($file))
  try {
    if($bitmap.Width -ne 1320 -or $bitmap.Height -ne 2848){throw 'Capture resolution changed'}
    $black=0;$bright=0;$total=0
    for($y=320;$y -lt 2600;$y+=40){for($x=100;$x -lt 1220;$x+=40){
      $pixel=$bitmap.GetPixel($x,$y);$total++
      if($pixel.R -le 2 -and $pixel.G -le 2 -and $pixel.B -le 2){$black++}
      if($pixel.R -gt 90 -or $pixel.G -gt 90 -or $pixel.B -gt 90){$bright++}
    }}
    $expectedBlack=$label -in $BlackLabels
    if($expectedBlack -and $black -ne $total){throw "Protected capture contains non-black app samples: $label"}
    if(!$expectedBlack -and $bright/$total -lt 0.90){throw "Ordinary app capture was not restored: $label"}
    $imageChecks+=@{file="$label.png";sha256=(Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash.ToLowerInvariant();samples=$total;black=$black;bright=$bright;expectedBlack=$expectedBlack;passed=$true}
  } finally {$bitmap.Dispose()}
}
@{passed=$true;checks=$imageChecks;scope='Emulator app-region screenshot samples, margins and system bars excluded. This does not validate recording, recent-task thumbnails, accessibility privacy or physical devices.'}|ConvertTo-Json -Depth 8|Set-Content -Encoding utf8 (Join-Path $Directory 'capture-audit.json')
Write-Host "$($imageChecks.Count) screen capture audits passed"
