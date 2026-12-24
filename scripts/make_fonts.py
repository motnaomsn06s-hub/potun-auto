#!/usr/bin/env python3
"""アプリで配る書体を作る（開発のときだけ使う）。 python3 scripts/make_fonts.py 元のTTFのフォルダ
元は Google Fonts の Barlow Condensed と Zen Kaku Gothic New（どちらも SIL Open Font License 1.1）。
日本語は「画面でいつも使う字」と、馬名や人名の漢字（JIS第1・第2水準）に分け、必要な字の束だけがスマホに届く。"""
import pathlib, re, sys
from fontTools import subset
from fontTools.ttLib import TTFont

src, root = pathlib.Path(sys.argv[1]), pathlib.Path(__file__).resolve().parent.parent / "frame"; out = root / "fonts"
ascii_ = set(range(0x20, 0x7f)) | {ord(c) for c in "−×÷±〜～・…―–—°%→←↑↓▼▲●○◎°"}
kana = set(range(0x3000, 0x3100)) | set(range(0xff01, 0xffa0))


def jis(rows): return {ord(bytes([0xa0 + r, 0xa0 + c]).decode("euc_jp", "ignore") or " ") for r in rows for c in range(1, 95)} - {32}


def save(ttf, name, codes):
    f = TTFont(ttf); codes = codes & set(f.getBestCmap()); o = subset.Options(); o.flavor = "woff2"; o.layout_features = ["*"]; o.hinting = False
    s = subset.Subsetter(o); s.populate(unicodes=codes); s.subset(f); f.flavor = "woff2"; f.save(out / name); print(name, len(codes), (out / name).stat().st_size // 1024, "KB"); return codes


used = {ord(c) for p in root.glob("*.mjs") for c in p.read_text(encoding="utf-8")} | {ord(c) for c in "浦和船橋大井川崎枠連単勝複馬番組"}
save(src / "barlowcondensed_BarlowCondensed-SemiBold.ttf", "barlow-600.woff2", ascii_); save(src / "barlowcondensed_BarlowCondensed-ExtraBold.ttf", "barlow-800.woff2", ascii_)
core = ascii_ | kana | {c for c in used if c >= 0x2000}; one, two = jis(range(16, 48)) - core, jis(range(48, 85)) - core; one_ = sorted(one); parts = [core]
n = -(-len(one_) // 3); parts += [set(one_[i:i + n]) for i in range(0, len(one_), n)] + [two]
css = []
for w, file in ((500, "zenkakugothicnew_ZenKakuGothicNew-Medium.ttf"), (900, "zenkakugothicnew_ZenKakuGothicNew-Black.ttf")):
    for i, codes in enumerate(parts):
        got = sorted(save(src / file, f"zen-{w}-{i}.woff2", codes)); runs = []
        for c in got:
            if runs and c == runs[-1][1] + 1: runs[-1][1] = c
            else: runs.append([c, c])
        rng = ",".join(f"U+{a:X}" if a == b else f"U+{a:X}-{b:X}" for a, b in runs)
        css.append(f'@font-face{{font-family:"Zen Kaku Gothic New";font-weight:{"100 500" if w == 500 else "600 900"};font-display:swap;src:url(/frame/fonts/zen-{w}-{i}.woff2) format("woff2");unicode-range:{rng}}}')
(root / "fonts.css").write_text("/* scripts/make_fonts.py が作る */\n" + "\n".join(css) + "\n", encoding="utf-8")
