"""Compare only the observed synthetic composer preview; never read other windows."""
import hashlib
import json
import re
import sys
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw

directory = Path(sys.argv[1])
def nodes(node):
    yield node.get('attributes', {})
    for child in node.get('children', []):
        yield from nodes(child)

samples = [('07-preview', 'block-quote-preview'), ('09-bold-quote', 'block-quote-bold')]
crops, bodies, hashes = [], [], {}
for layout, screenshot in samples:
    tree = json.loads((directory / (layout + '.json')).read_text(encoding='utf-8-sig'))
    matches = [n for n in nodes(tree) if n.get('id') == 'composer-format-preview-quote-body-0' and n.get('visible') == 'true']
    assert len(matches) == 1, 'A unique visible preview is required'
    node = matches[0]
    bounds = tuple(map(int, re.findall(r'\d+', node['bounds'])))
    assert len(bounds) == 4 and bounds[2] > bounds[0] and bounds[3] > bounds[1]
    with Image.open(directory / (screenshot + '.png')) as source:
        assert source.size == (1320, 2848)
        crops.append(source.crop(bounds).convert('RGB'))
    bodies.append(node['text'])
    for name in [layout + '.json', screenshot + '.png']:
        hashes[name] = hashlib.sha256((directory / name).read_bytes()).hexdigest()
assert bodies[0] == bodies[1] == 'Quote_native_01', 'Both samples must contain the exact same synthetic text'
width, height = max(c.width for c in crops), max(c.height for c in crops)
masks = []
for crop in crops:
    mask = Image.new('L', (width, height))
    mask.paste(crop.convert('L').point(lambda x: 255 if x < 100 else 0), (0, 0))
    assert mask.histogram()[255] > 30, 'Visible text glyphs are required'
    masks.append(mask)
ratio = ImageChops.difference(*masks).histogram()[255] / (width * height)
assert ratio > 0.005, 'Quoted bold and plain glyph masks unexpectedly match'
canvas = Image.new('RGB', (width + 20, height * 2 + 80), 'white')
draw = ImageDraw.Draw(canvas)
for index, crop in enumerate(crops):
    y = index * (height + 40)
    draw.text((10, y + 5), 'quoted bold' if index else 'quoted plain', fill='black')
    canvas.paste(crop, (10, y + 30))
canvas.save(directory / 'quote-glyph-comparison.png')
(directory / 'quote-glyph-comparison.json').write_text(json.dumps({'identicalText': True, 'differentGlyphMasks': True,
    'changedPixelRatio': ratio, 'sourceHashes': hashes, 'scope': 'Observed synthetic whole-input preview only; no selected-subrange or physical-device proof.'}, indent=2), encoding='utf-8')
print('Quoted bold/plain preview glyph difference:', ratio)
