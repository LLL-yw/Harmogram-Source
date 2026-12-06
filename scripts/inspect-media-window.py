"""Verify the captured full-window safe-area backdrop, independently of ArkUI node colors."""
import hashlib
import json
import statistics
import sys
from pathlib import Path
from PIL import Image

directory = Path(sys.argv[1])
path = directory / 'protected-photo-viewer.png'
image = Image.open(path).convert('RGB')
assert image.size == (1320, 2848), f'Unexpected capture size: {image.size}'
# The current default-density emulator has a 153 px top avoidance inset. Exclude
# app content and sample the entire status strip, including real system icons.
top = list(image.crop((0, 0, image.width, 140)).getdata())
luminances = [0.2126*r + 0.7152*g + 0.0722*b for r, g, b in top]
median = statistics.median(luminances)
dark_ratio = sum(value < 80 for value in luminances) / len(luminances)
bright_ratio = sum(value > 190 for value in luminances) / len(luminances)
assert median < 80 and dark_ratio > 0.90, 'Nested media status strip must have a dark root backdrop'
assert 0.001 < bright_ratio < 0.08, 'Expected visible light system icons over the dark strip'
report = {'screenshot': path.name, 'sha256': hashlib.sha256(path.read_bytes()).hexdigest(),
          'captureSize': list(image.size), 'topStrip': [0, 0, image.width, 140],
          'medianLuminance': median, 'darkPixelRatio': dark_ratio, 'lightPixelRatio': bright_ratio,
          'passed': True, 'scope': 'Default-density x86_64 native screenshot only; no physical device measurement'}
(directory / 'window-contrast.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
print(f'Nested media system-bar contrast passed: median {median:.1f}, dark {dark_ratio:.2%}, light {bright_ratio:.2%}')
