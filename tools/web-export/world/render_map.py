"""Draw network.json as a map image (terrain hillshade, river, roads by type, bridges, junctions).

usage: python render_map.py network.json out.png [x0 z0 x1 z1]
"""
import json, sys, math
import numpy as np
from PIL import Image, ImageDraw

net = json.load(open(sys.argv[1]))
out = sys.argv[2]
box = [float(v) for v in sys.argv[3:7]] if len(sys.argv) >= 7 else [-2000, -2000, 2000, 2000]
S = 1600
x0, z0, x1, z1 = box
sc = S / max(x1 - x0, z1 - z0)
P = lambda x, z: ((x - x0) * sc, (z - z0) * sc)

T = net['terrain']; n = T['n']; H = np.array(T['h'], dtype=np.float32).reshape(n, n)
# hillshade
gx, gz = np.gradient(H, T['d'])
shade = np.clip(.75 - (gx * .6 + gz * .6) * 1.2, .25, 1)
lo, hi = H.min(), H.max()
t = (H - lo) / max(1e-3, hi - lo)
col = np.stack([.35 + .35 * t, .52 + .28 * t, .30 + .2 * t], -1) * shade[..., None]
water = H < -10.5
col[water] = [.25, .42, .62]
img = Image.fromarray((np.clip(col, 0, 1) * 255).astype(np.uint8))
# terrain covers T['x0'].. ; resample into the view box
tx0, tz0, tsz = T['x0'], T['z0'], T['d'] * (n - 1)
img = img.resize((int(tsz * sc), int(tsz * sc)), Image.BILINEAR)
canvas = Image.new('RGB', (S, S), (40, 40, 40))
ox, oz = P(tx0, tz0)
canvas.paste(img, (int(ox), int(oz)))
d = ImageDraw.Draw(canvas)
for b in net['blocks']:
    k = b['k']; pts = [P(k[i], k[i + 1]) for i in range(0, len(k), 2)]
    d.polygon(pts, fill=(150, 150, 140) if not b['plaza'] else (190, 180, 150), outline=(90, 90, 90))
colors = {'mw': (60, 110, 230), 'ramp': (120, 170, 255), 'country': (240, 240, 240), 'over': (255, 220, 120), 'town': (230, 230, 210)}
for e in net['edges']:
    p = e['p']; pts = [P(p[i], p[i + 1]) for i in range(0, len(p), 3)]
    w = max(1, int(e['half'] * 2 * sc * 1.6))
    d.line(pts, fill=colors.get(e['kind'], (255, 0, 255)), width=w)
    # bridges
    S_ = [0]
    for i in range(3, len(p), 3): S_.append(S_[-1] + math.hypot(p[i] - p[i - 3], p[i + 1] - p[i - 2]))
    for b0, b1 in e['br']:
        seg = [pts[i] for i in range(len(pts)) if b0 <= S_[i] <= b1]
        if len(seg) > 1: d.line(seg, fill=(255, 60, 60), width=w + 3)
for nd in net['nodes']:
    x, z = P(nd['x'], nd['z']); r = max(2, nd['H'] * sc)
    c = {'j': (255, 255, 0), 'gate': (0, 255, 0), 'merge': (0, 255, 255), 'diverge': (255, 0, 255), 'end': (255, 120, 0), 'bend': (180, 180, 180)}.get(nd['kind'], (255, 255, 255))
    if 'light' in nd['ctl']: c = (255, 40, 40)
    d.ellipse([x - r, z - r, x + r, z + r], outline=c, width=2)
canvas.save(out)
print('saved', out, 'terrain range', round(float(lo), 1), round(float(hi), 1))
