# Вордмарк «Окоём» (30 §30.16.1): контуры SS4 opsz 48 / 400 → один path, линия горизонта на baseline + .12em с выносом .5em.
# Запуск: python -I wordmark.py src/assets/fonts/ss4-48-400.ttf > src/components/ui/brand/wordmark.svg (кернинг — по advance)
import sys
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
