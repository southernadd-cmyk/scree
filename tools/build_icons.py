"""Makes the icons from Rivet's own face. Run: python tools/build_icons.py"""
import json, re
from pathlib import Path
from PIL import Image
root = Path(__file__).resolve().parent.parent
at = json.loads(re.search(r'\{.*\}', (root / 'js/cast.mjs').read_text()).group())['you-front']
x0, y0 = at[0], at[1]
face = Image.open(root / 'assets/cast.png').convert('RGBA').crop((x0, y0, x0 + at[2], y0 + 18))
N = 20; icon = Image.new('RGBA', (N, N), '#ffcf3f'); cut = (face.width - N) // 2
icon.alpha_composite(face.crop((cut, 0, cut + N, 18)), (0, 2))
rows = []
for y in range(N):
    x = 0
    while x < N:
        c = icon.getpixel((x, y)); w = 1
        while x + w < N and icon.getpixel((x + w, y)) == c: w += 1
        rows.append((c, x, y, w)); x += w
by = {}
for c, x, y, w in rows: by.setdefault('#%02x%02x%02x' % c[:3], []).append(f'M{x} {y}h{w}v1h-{w}z')
(root / 'favicon.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {N} {N}" shape-rendering="crispEdges">' + ''.join(f'<path fill="{c}" d="{"".join(p)}"/>' for c, p in by.items()) + '</svg>\n', newline='\n')
for name, size in (('favicon-48.png', 48), ('apple-touch-icon.png', 180), ('icon-512.png', 512)): icon.convert('RGB').resize((size, size), 0).save(root / name, optimize=True)
