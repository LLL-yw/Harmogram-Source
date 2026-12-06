"""Generate original QR test images using ReportLab encoder and Pillow; no downloaded images."""
import hashlib
import json
from pathlib import Path
from PIL import Image, ImageDraw
from reportlab.graphics.barcode import qrencoder

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'entry/src/main/resources/rawfile/qr-demo'
OUT.mkdir(parents=True, exist_ok=True)
VALUES = {'alice': 'https://t.me/contact/demo-alice', 'group': 'https://t.me/+harmogram-demo', 'invalid': 'https://example.com/not-telegram'}

def qr(value, label, color):
    code = qrencoder.QRCode(None, qrencoder.QRErrorCorrectLevel.M)
    code.addData(value)
    code.make()
    scale, quiet = 12, 6
    size = (code.moduleCount + quiet * 2) * scale
    result = Image.new('RGB', (size, size + 60), 'white')
    draw = ImageDraw.Draw(result)
    draw.rectangle((0, 0, size, 42), fill=color)
    draw.text((20, 14), label, fill='white')
    for row, values in enumerate(code.modules):
        for column, filled in enumerate(values):
            if filled:
                x, y = (column + quiet) * scale, (row + quiet) * scale + 60
                draw.rectangle((x, y, x + scale - 1, y + scale - 1), fill='black')
    return result

images = {name: qr(value, f'Harmogram {name.upper()} QR', color) for (name, value), color in zip(VALUES.items(), ['#187CFF', '#268451', '#B87923'])}
width = images['alice'].width + images['group'].width
multiple = Image.new('RGB', (width, max(images['alice'].height, images['group'].height)), 'white')
multiple.paste(images['alice'], (0, 0)); multiple.paste(images['group'], (images['alice'].width, 0))
images['multiple'] = multiple
empty = Image.new('RGB', (640, 640), '#EBF3FC')
draw = ImageDraw.Draw(empty)
draw.ellipse((140, 140, 500, 500), fill='#E76767')
draw.text((210, 540), 'Harmogram NO QR fixture', fill='#233650')
images['empty'] = empty
manifest = {}
for name, picture in images.items():
    target = OUT / f'{name}.png'
    picture.save(target)
    content = target.read_bytes()
    manifest[name] = {'bytes': len(content), 'sha256': hashlib.sha256(content).hexdigest(), 'width': picture.width, 'height': picture.height,
                      'values': [VALUES[name]] if name in VALUES else [VALUES['alice'], VALUES['group']] if name == 'multiple' else []}
(ROOT / 'dist/qr-fixtures-0.15.0.json').write_text(json.dumps(manifest, indent=2), encoding='utf8')
print(f'Generated {len(images)} original QR/negative images.')
