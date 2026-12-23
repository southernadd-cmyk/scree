"""Packs the karts and track pieces into one small file for the 3D engine. Run: python tools/build_models.py
Every model ends up facing +x, standing on y = 0. Makes assets/models.bin and js/models.mjs.
Layout: 9 int16 per triangle (1/2000 of a unit), then 3 colour bytes per triangle."""
import json, struct
from pathlib import Path
from obj_render import load
from build_karts import WHO, stone
root = Path(__file__).resolve().parent.parent

def pack(path, turn, axis, target, track):
    V, F, M = load((root / path).as_posix())
    P = [((z, y, -x) if turn else (x, y, z)) for x, y, z in V]
    used = {i for f in F for i in f[:3]}
    lo = [min(P[i][k] for i in used) for k in range(3)]; hi = [max(P[i][k] for i in used) for k in range(3)]
    s = target / (hi[axis] - lo[axis]); mid = [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]
    pos, col = [], []
    for a, b, c, m in F:
        for i in (a, b, c): pos += [round((P[i][k] - mid[k]) * s * 2000) for k in range(3)]
        k = M.get(m, (.6, .6, .6))
        k = stone(m, k) if track else [q ** (1 / 2.2) for q in k]
        col += [max(0, min(255, round(q * 255))) for q in k]
    return pos, col, [round((hi[k] - lo[k]) * s, 3) for k in range(3)]

if __name__ == '__main__':
    todo = {k: (f'assets/source/karts/{v}.obj', True, 0, 3, False) for k, v in WHO.items()}
    todo['loop'] = ('assets/source/track/loop.obj', False, 0, 9, True)
    todo['track'] = ('assets/source/track/default.obj', True, 2, 14.4, True)
    pos, col, at = [], [], {}
    for n, a in todo.items():
        p, c, size = pack(*a); at[n] = [len(col) // 3, len(c) // 3, size]; pos += p; col += c
    (root / 'assets/models.bin').write_bytes(struct.pack(f'<{len(pos)}h', *pos) + bytes(col))
    (root / 'js/models.mjs').write_text('// Made by tools/build_models.py: [first triangle, triangles, size] in assets/models.bin\nexport const TRIANGLES = %d;\nexport const MODELS = %s;\n' % (len(col) // 3, json.dumps(at)), newline='\n')
    print(at, (root / 'assets/models.bin').stat().st_size)
