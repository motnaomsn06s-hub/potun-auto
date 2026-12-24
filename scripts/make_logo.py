#!/usr/bin/env python3
"""ロゴを作る（文字は形に変えて入れるので、どの端末でも同じに見える）。
  python3 scripts/make_logo.py BarlowCondensed-ExtraBold.ttf frame/logo.mjs [FRAME NAR]
中央版は最後に BORDER JRA を付ける。書体は Barlow Condensed ExtraBold（SIL Open Font License 1.1）。要 fonttools。"""
import math, sys
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
font, out, last, sub = (sys.argv[1:] + ["FRAME", "NAR"])[:4]
WHITE, GOLD, LOW, BG = "#F4F1EA", "#F3D58A", "#6E685C", "#0A0908"
f = TTFont(font); cm, gs, unit = f.getBestCmap(), f.getGlyphSet(), f["head"].unitsPerEm; num = lambda v: f"{v:.2f}".rstrip("0").rstrip(".")
def text(s, x, y, size, track):
    k, d = size / unit, []
    for i, c in enumerate(s):
        p = SVGPathPen(gs, num); gs[cm[ord(c)]].draw(TransformPen(p, (k, 0, 0, -k, x, y))); d.append(p.getCommands()); x += gs[cm[ord(c)]].width * k + (track if i < len(s) - 1 else 0)
    return "".join(d), x
def P(r, a, c=20): t = math.radians(a - 90); return f"{num(c + r * math.cos(t))} {num(c + r * math.sin(t))}"
def wedge(r0, r1, a0, a1): return f"M{P(r1, a0)}A{r1} {r1} 0 0 1 {P(r1, a1)}L{P(r0, a1)}A{r0} {r0} 0 0 0 {P(r0, a0)}Z"
X = 47                                                               # 記号（40×40）の右から文字まで
a, x = text("ODDS SCOPE", X, 19, 24, .6); b, x2 = text(last, x + 7, 19, 24, .6); c, x3 = text(sub, X + 6, 35.15, 13, 4.2); w = x3 + 6 - X
t0 = X + w + 6.5; end = x2 - .8; n = round((end - t0) / 4 / 5) * 5; step = (end - t0) / n
ticks = lambda big: "".join(f"M{num(t0 + i * step)} 36V{29 if big else 33}" for i in range(n + 1) if (i % 5 == 0) == big)
mark = "".join(f'<path d="{wedge(8.2, 19.6 if i == 1 else 13.8, i * 45 + 2.5, i * 45 + 42.5)}" fill="{GOLD if i == 1 else WHITE}"/>' for i in range(8))
W = math.ceil(x2 + .5)
svg = (f'<svg class="mk" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} 40" width="{W}" height="40" role="img" aria-label="ODDS SCOPE {last} {sub}">{mark}<path d="{a}" fill="{WHITE}"/><path d="{b}" fill="{GOLD}"/>'
       f'<rect x="{X}" y="24" width="{num(w)}" height="13" rx="1.5" fill="{GOLD}"/><path d="{c}" fill="{BG}"/><path d="{ticks(False)}" stroke="{LOW}"/><path d="{ticks(True)}" stroke="{GOLD}"/></svg>')
open(out, "w").write(svg if out.endswith(".svg") else "// scripts/make_logo.py が作る\nexport const LOGO = '" + svg.replace(' xmlns="http://www.w3.org/2000/svg"', "") + "';\n"); print(out, W, "x 40", len(svg))
