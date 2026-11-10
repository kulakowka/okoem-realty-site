# Вордмарк «Окоём» (30 §30.16.1): контуры SS4 opsz 48 / 400 → один path, линия горизонта на baseline + .12em с выносом .5em.
# Запуск: python -I wordmark.py src/assets/fonts/ss4-48-400.ttf > src/components/ui/brand/wordmark.svg (кернинг — по advance)
# Сжатие (30 §30.16.1 «≤ 2 КБ», ревью core r1 perf п. 6): python -I wordmark.py --compact wordmark.svg — координаты ×1/4
# (≈ 9 единиц на px при высоте 24: ошибка округления < 0,06 px), относительные команды, без лишних разделителей.
# Кернинг файла в git выправлен руками — сжимается сам файл, а не новый вывод из TTF.
import re
import sys

SCALE = 0.25


def num(v):
    s = f'{v:.1f}'.rstrip('0').rstrip('.')
    return '0' if s in ('-0', '') else s


def join(vals):
    out = ''
    for v in vals:
        t = num(v)
        out += t if (not out or t.startswith('-')) else ' ' + t
    return out


def compact(d, k=SCALE):
    # абсолютные M Q L H V Z → округлённые абсолютные ×k → относительные m q l h v z (дрейфа округления нет)
    toks = re.findall(r'[MQLHVZ]|-?\d+(?:\.\d+)?', d)
    out, i, cx, cy, sx, sy = [], 0, 0, 0, 0, 0
    r = lambda v: round(v * k)
    c = 'M'
    while i < len(toks):
        if toks[i].isalpha():
            c = toks[i]; i += 1
        elif c == 'M':
            c = 'L'  # координаты после M без буквы — неявный L
        if c == 'Z':
            out.append('z'); cx, cy = sx, sy; continue
        n = {'M': 2, 'L': 2, 'Q': 4, 'H': 1, 'V': 1}[c]
        a = [float(t) for t in toks[i:i + n]]; i += n
        if c == 'H':
            x = r(a[0]); out.append('h' + join([x - cx])); cx = x
        elif c == 'V':
            y = r(a[0]); out.append('v' + join([y - cy])); cy = y
        else:
            pts = [(r(a[j]), r(a[j + 1])) for j in range(0, n, 2)]
            out.append(c.lower() + join([v for (x, y) in pts for v in (x - cx, y - cy)]))
            cx, cy = pts[-1]
            if c == 'M':
                sx, sy = cx, cy
    return ''.join(out)


if sys.argv[1] == '--compact':
    src = open(sys.argv[2]).read()
    vb = [float(v) * SCALE for v in re.search(r'viewBox="([^"]+)"', src).group(1).split()]
    d = re.search(r' d="([^"]+)"', src).group(1)
    ry, rw, rh = (float(re.search(f'<rect[^>]* {a}="([^"]+)"', src).group(1)) * SCALE for a in ('y', 'width', 'height'))
    print(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{join(vb)}" fill="currentColor"><path d="{compact(d)}"/>'
          f'<rect y="{num(ry)}" width="{num(rw)}" height="{num(rh)}"/></svg>')
    sys.exit(0)

from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
f = TTFont(sys.argv[1])
gs = f.getGlyphSet(); cmap = f.getBestCmap(); upm = f['head'].unitsPerEm
text = 'Окоём'
x = 0; paths = []; ymax = 0
for ch in text:
    g = cmap[ord(ch)]
    bp = BoundsPen(gs); gs[g].draw(bp)
    if bp.bounds: ymax = max(ymax, bp.bounds[3])
    pen = SVGPathPen(gs, ntos=lambda v: str(round(v)))
    gs[g].draw(TransformPen(pen, (1, 0, 0, -1, x, 0)))
    paths.append(pen.getCommands())
    x += gs[g].width
width = x
top = ymax + 10
line_y = 0.12 * upm
# высота знака в px 24 ↔ top + line_y + thickness; толщина 1,5 px при высоте 24
H = top + line_y
thick = 1.5 / 24 * (H)
H = top + line_y + thick / 2
over = 0.5 * upm
W = width + over
d = ''.join(paths)
vb = f'0 {-top:.0f} {W:.0f} {H:.0f}'
svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}" fill="currentColor">'
       f'<path d="{d}"/><rect x="0" y="{line_y - thick/2:.1f}" width="{W:.0f}" height="{thick:.1f}"/></svg>')
print(svg)
print(len(svg), W, H, file=sys.stderr)
