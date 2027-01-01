"""手書きの書体を作る。出力: assets/font-hand.woff2、assets/fonts.json

使い方: python3 tools/build-fonts.py <ZenKurenaido_400Regular.ttf>
元の書体は npm の @expo-google-fonts/zen-kurenaido（0.4.2、OFL 1.1）にある。fonttools と brotli が必要。
使う字だけを抜き出し、1字ずつ傾き・大きさ・高さ・線を少し崩す。かなと英数字は形を2つ持ち、同じ並びでも
判で押したように見えないよう、続く字で交互に使う（calt）。
文言を足して新しい字が増えたら作り直す（足りない字は npm run check:data が知らせる）。
"""
import glob
import json
import math
import random
import sys

from fontTools import subset
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

text = "".join(open(f, encoding="utf8").read() for f in ["src/data/text.ja.json", *glob.glob("src/ui/*.ts")])
chars = {c for c in text if ord(c) > 0x2000} | {chr(c) for c in range(0x20, 0x7F)} | {chr(c) for r in ((0x3041, 0x3097), (0x30A1, 0x30FD)) for c in range(*r)} | set("×−→±°")
font = TTFont(sys.argv[1])
cmap = font.getBestCmap()
print("書体にない字:", "".join(sorted(c for c in chars if ord(c) not in cmap)))
em = font["head"].unitsPerEm
glyphs, glyf, hmtx = font.getGlyphSet(), font["glyf"], font["hmtx"]


def shaky(name, seed, k):
    """字をひとつ崩す"""
    r = random.Random(seed)
    rec = DecomposingRecordingPen(glyphs)
    glyphs[name].draw(rec)
    pts = [p for _, a in rec.value for p in a if p]
    if not pts:
        return None
    cx = (min(p[0] for p in pts) + max(p[0] for p in pts)) / 2
    cy = (min(p[1] for p in pts) + max(p[1] for p in pts)) / 2
    turn, sx, sy, dy = math.radians(r.uniform(-3, 2.4) * k), 1 + r.uniform(-0.05, 0.05) * k, 1 + r.uniform(-0.06, 0.05) * k, r.uniform(-0.022, 0.022) * em * k
    a, b, f, g = r.uniform(0, 6.3), r.uniform(0, 6.3), r.uniform(5, 9) / em, r.uniform(5, 9) / em

    def move(p):
        x, y = (p[0] - cx) * sx, (p[1] - cy) * sy
        x, y = x * math.cos(turn) - y * math.sin(turn), x * math.sin(turn) + y * math.cos(turn)
        x, y = x + math.sin(y * f + a) * 0.009 * em * k, y + math.sin(x * g + b) * 0.009 * em * k
        return round(x + cx), round(y + cy + dy)

    pen = TTGlyphPen(None)
    for op, args in rec.value:
        getattr(pen, op)(*[p and move(p) for p in args])
    return pen.glyph()


pairs, made = [], {}
for c in sorted(chars):
    name = cmap.get(ord(c))
    if name is None or name in made:
        continue
    kana = ord(c) < 0x7F or 0x3041 <= ord(c) <= 0x30FD
    made[name] = shaky(name, c, 1)
    if kana and made[name] and c not in "ー・":
        made[f"{name}.alt"] = shaky(name, c + "'", 1.5)
        pairs.append(name)
for name, g in made.items():
    if g is None:
        continue
    if name.endswith(".alt"):
        font.setGlyphOrder([*font.getGlyphOrder(), name])
        hmtx[name] = hmtx[name[:-4]]
        if "vmtx" in font:
            font["vmtx"][name] = font["vmtx"][name[:-4]]
    glyf.glyphs[name] = g
    g.recalcBounds(glyf)
    hmtx[name] = (hmtx[name][0], getattr(g, "xMin", 0))
fea = f"languagesystem DFLT dflt; languagesystem kana dflt; languagesystem hani dflt; languagesystem latn dflt;\n@A=[{' '.join(pairs)}]; @B=[{' '.join(p + '.alt' for p in pairs)}];\nfeature calt {{ sub @A @A' by @B; }} calt;"
addOpenTypeFeaturesFromString(font, fea, tables=["GSUB"])
for rec in font["name"].names:
    if rec.nameID in (1, 3, 4, 6, 16):
        rec.string = "ScavengerHand" if rec.nameID == 6 else "Scavenger Hand"
opt = subset.Options(flavor="woff2", layout_features=["kern", "calt"], hinting=False, name_IDs=[0, 1, 2, 13, 14])
s = subset.Subsetter(opt)
s.populate(unicodes=[ord(c) for c in chars])
s.subset(font)
subset.save_font(font, "assets/font-hand.woff2", opt)
json.dump({"chars": "".join(sorted(c for c in chars if ord(c) in cmap))}, open("assets/fonts.json", "w", encoding="utf8"), ensure_ascii=False)
