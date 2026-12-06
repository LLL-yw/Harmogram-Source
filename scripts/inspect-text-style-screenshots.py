"""Crop only this task's synthetic welcome messages for visual style comparison."""
import json
import re
import sys
import hashlib
from pathlib import Path
from PIL import Image, ImageDraw, ImageChops

directory = Path(sys.argv[1])
samples = [('04-rich-body', 'rich-welcome', 'message-text-4-104857600'), ('07-plain-body', 'plain-welcome', 'message-text-1-104857600')]
if len(sys.argv) == 6:
    samples = [(sys.argv[2], sys.argv[3], 'message-text-4-104857600'), (sys.argv[4], sys.argv[5], 'message-text-1-104857600')]
def nodes(node):
    yield node.get('attributes', {})
    for child in node.get('children', []):
        yield from nodes(child)
crops = []
texts = []
hashes = {}
for layout, screenshot, node_id in samples:
    tree = json.loads((directory / (layout + '.json')).read_text(encoding='utf-8-sig'))
    node = next(n for n in nodes(tree) if n.get('id') == node_id)
    bounds = tuple(map(int, re.findall(r'\d+', node['bounds'])))
    crop = Image.open(directory / (screenshot + '.png')).crop(bounds).convert('RGB')
    texts.append(node['text'])
    hashes[screenshot + '.png'] = hashlib.sha256((directory / (screenshot + '.png')).read_bytes()).hexdigest()
    print(screenshot, bounds, crop.size)
    crops.append((screenshot, crop))
canvas = Image.new('RGB', (max(c.width for _, c in crops) + 20, sum(c.height + 40 for _, c in crops)), 'white')
draw = ImageDraw.Draw(canvas)
top = 0
for label, crop in crops:
    draw.text((10, top + 5), label, fill='black')
    canvas.paste(crop, (10, top + 30))
    top += crop.height + 40
canvas.save(directory / 'comparison.png')
assert texts[0] == texts[1], 'Comparison must use identical message bodies'
assert crops[0][1].size == crops[1][1].size, 'Comparison text bounds differ'
masks = [crop.convert('L').point(lambda value: 255 if value < 100 else 0) for _, crop in crops]
diff = ImageChops.difference(*masks)
changed = diff.histogram()[255]
ratio = changed / (diff.width * diff.height)
assert ratio > 0.005, 'Styled and plain glyph masks unexpectedly match'
(directory / 'comparison.json').write_text(json.dumps({'identicalText': True, 'differentGlyphMasks': True, 'changedPixelRatio': ratio, 'screenshotHashes': hashes}, indent=2), encoding='utf-8')
print('Styled/plain glyph difference:', ratio)
