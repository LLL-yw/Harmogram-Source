"""Create labeled, full-height review sheets from existing capture audits.

This generates viewing aids only; it never records visual approval.
"""
import json
import sys
from pathlib import Path
from PIL import Image, ImageDraw

for argument in sys.argv[1:]:
    directory = Path(argument).resolve()
    audit = json.loads((directory / 'capture-audit.json').read_text(encoding='utf-8-sig'))
    files = [item['file'] for item in audit['checks']]
    for start in range(0, len(files), 2):
        sheet = Image.new('RGB', (1320, 1460), '#eeeeee')
        draw = ImageDraw.Draw(sheet)
        for column, name in enumerate(files[start:start + 2]):
            with Image.open(directory / name) as source:
                if source.size != (1320, 2848):
                    raise ValueError(f'Unexpected capture size: {name}')
                sheet.paste(source.convert('RGB').resize((660, 1424)), (column * 660, 36))
            draw.text((column * 660 + 8, 10), name, fill='black')
        target = directory / f'review-pair-{start // 2 + 1}.png'
        sheet.save(target)
        print(target)
