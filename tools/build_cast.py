"""Packs the drivers and the manticore into assets/cast.png and js/cast.mjs. Run: python tools/build_cast.py"""
from pathlib import Path
from PIL import Image
import json
root = Path(__file__).resolve().parent.parent
who = ['you', 'king', 'ghoul', 'lich', 'kob1', 'kob2', 'imp', 'midge', 'tozz']
pieces = {}
for w in who:
    a = Image.open(root / f'assets/source/{w}.png').convert('RGBA')
    k = a.width // 4  # rows: front, left, back, right
    for name, row in (('front', 0), ('side', 3)):
        c = a.crop((0, row * k, k, row * k + k))
        pieces[f'{w}-{name}'] = c.crop(c.getbbox())
m = Image.open(root / 'assets/source/manticore.png').convert('RGBA')
n = 20  # the picture is about 20 art pixels wide, blown up to 128
small = Image.new('RGBA', (n, n))
for y in range(n):
    for x in range(n):
        small.putpixel((x, y), m.getpixel((min(127, int((x + .5) * 6.4)), min(127, int((y + .5) * 6.4)))))
pieces['manticore'] = small.crop(small.getbbox()).resize([v * 2 for v in small.crop(small.getbbox()).size], 0)
W = sum(p.width + 1 for p in pieces.values()); H = max(p.height for p in pieces.values())
sheet = Image.new('RGBA', (W, H)); x = 0; at = {}
for k, p in pieces.items():
    sheet.paste(p, (x, 0)); at[k] = [x, 0, p.width, p.height]; x += p.width + 1
sheet.save(root / 'assets/cast.png', optimize=True)
(root / 'js/cast.mjs').write_text('// Made by tools/build_cast.py: [x, y, width, height] in assets/cast.png\nexport const CAST = ' + json.dumps(at) + ';\n', newline='\n')
print(sheet.size, len(at))
