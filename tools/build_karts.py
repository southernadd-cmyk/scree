"""Renders the 3D karts and track pieces side-on into small pixel sprites. Run: python tools/build_karts.py
Karts: Zsky's Modular Karts (CC BY 4.0). Track: Fertile Soil Productions (CC0). Makes assets/karts.png and js/karts.mjs."""
import json, math
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
from PIL import Image
from obj_render import load, render
root = Path(__file__).resolve().parent.parent
WHO = {'you': 'RedKart', 'ghoul': 'Kart5', 'lich': 'Kart3', 'kob1': 'OrangeKart', 'kob2': 'Kart2', 'imp': 'Kart1', 'king': 'YellowKart'}

def pixels(img, w, colours=14):
    """Shrink, limit the colours, and add the same dark outline the drivers have."""
    h = round(img.height * w / img.width); s = img.resize((w, h), Image.BOX)
    a = s.getchannel('A').point(lambda v: 255 if v > 110 else 0)
    r = s.convert('RGB').quantize(colours).convert('RGB').convert('RGBA')
    o = Image.new('RGBA', (w + 2, h + 2)); q = a.load(); p = o.load()
    for y in range(h):
        for x in range(w):
            if q[x, y]:
                for dx, dy in ((0, 1), (1, 0), (2, 1), (1, 2)): p[x + dx, y + dy] = (26, 20, 32, 255)
    o.paste(r, (1, 1), a); return o

def stone(_, k): return (k[0] * .62, k[1] * .5, k[2] * .66)
def job(item):
    name, path, yaw, pitch, w, track = item
    m = load((root / path).as_posix())
    img = render(m, w * 5, math.radians(yaw), math.radians(pitch), srgb=not track, tint=stone if track else None)
    return name, pixels(img, w, 8 if track else 14)

if __name__ == '__main__':
    todo = [(f'kart-{k}', f'assets/source/karts/{v}.obj', 90, 8, 40, False) for k, v in WHO.items()]
    todo += [('loop', 'assets/source/track/loop.obj', 0, 10, 70, True), ('wall', 'assets/source/track/default.obj', 90, 24, 46, True)]
    with ProcessPoolExecutor(5) as ex: got = list(ex.map(job, todo))
    sheet = Image.new('RGBA', (sum(i.width + 1 for _, i in got), max(i.height for _, i in got))); x = 0; at = {}
    for n, i in got: sheet.paste(i, (x, 0)); at[n] = [x, 0, i.width, i.height]; x += i.width + 1
    sheet.save(root / 'assets/karts.png', optimize=True)
    (root / 'js/karts.mjs').write_text('// Made by tools/build_karts.py: [x, y, width, height] in assets/karts.png\nexport const KARTS = ' + json.dumps(at) + ';\n', newline='\n')
    print(sheet.size, at)
