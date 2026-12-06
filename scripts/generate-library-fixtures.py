"""Original small media-library fixtures, no external media or accounts."""
import hashlib
import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

root = Path(__file__).resolve().parent.parent
output = root / 'entry/src/main/resources/rawfile/media-demo'
catalog_path = root / 'entry/src/main/ets/core/DemoMediaCatalog.ts'
prefix, source = catalog_path.read_text(encoding='utf-8').split('export const DEMO_MEDIA: DemoMediaFixture[] = ', 1)
catalog = [item for item in json.loads(source.strip().removesuffix(';')) if item['id'] not in (105, 106, 107)]
manifest = {}
for file_id, color, label in [(105, '#1b9c89', 'LIBRARY / SECOND'), (106, '#8753bf', 'LIBRARY / THIRD')]:
    image = Image.new('RGB', (640, 400), color)
    draw = ImageDraw.Draw(image)
    for index in range(5):
        x = 32 + index * 120
        draw.ellipse((x, 50, x + 90, 140), fill=['#facc69', '#d7e7ff', '#fa94a8', '#9eead6', '#ffffff'][index])
    draw.text((32, 220), 'HARMOGRAM', fill='white', font=ImageFont.load_default(size=40))
    draw.text((32, 290), label, fill='white', font=ImageFont.load_default(size=24))
    target = output / f'photo-{file_id}.jpg'
    image.save(target, quality=94, subsampling=0)
    catalog.append(dict(id=file_id, rawfile=f'media-demo/{target.name}', kind='photo', width=640, height=400,
                        duration=0, fileName=target.name, size=target.stat().st_size))
target = output / 'library-notes.txt'
target.write_text('Harmogram original offline document.\nShared media and safe cache tests; no account data.\n', encoding='utf-8')
catalog.append(dict(id=107, rawfile=f'media-demo/{target.name}', kind='document', width=0, height=0, duration=0,
                    fileName=target.name, size=target.stat().st_size))
for item in catalog:
    data = (output / item['fileName']).read_bytes() if item['id'] >= 105 else None
    if data is not None:
        manifest[str(item['id'])] = dict(bytes=len(data), sha256=hashlib.sha256(data).hexdigest(), rawfile=item['rawfile'], originalSyntheticFixture=True)
catalog_path.write_text(prefix + 'export const DEMO_MEDIA: DemoMediaFixture[] = ' + json.dumps(catalog, ensure_ascii=False, indent=2) + ';\n', encoding='utf-8')
(root / 'dist/library-fixtures-0.16.0.json').write_text(json.dumps(manifest, indent=2), encoding='utf-8')
print(json.dumps(manifest, indent=2))
