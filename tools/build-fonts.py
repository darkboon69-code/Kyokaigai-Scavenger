"""手書きの書体から、ゲームで使う字だけを抜き出す。出力: assets/font-marker.woff2、assets/font-pen.woff2

使い方: python3 tools/build-fonts.py <YuseiMagic_400Regular.ttf> <KleeOne_600SemiBold.ttf>
元の書体は npm の @expo-google-fonts/yusei-magic と @expo-google-fonts/klee-one（0.4.2）にある。fonttools と brotli が必要。
文言を足して新しい字が増えたら作り直す（足りない字は npm run check:data が知らせる）。
"""
import glob
import json
import sys

from fontTools import subset
from fontTools.ttLib import TTFont

text = "".join(open(f, encoding="utf8").read() for f in ["src/data/text.ja.json", *glob.glob("src/ui/*.ts")])
chars = {c for c in text if ord(c) > 0x2000} | {chr(c) for c in range(0x20, 0x7F)} | {chr(c) for r in ((0x3041, 0x3097), (0x30A1, 0x30FD)) for c in range(*r)} | set("×−→±°")
have = None
for src, out in zip(sys.argv[1:3], ("marker", "pen")):
    font = TTFont(src)
    cmap = font.getBestCmap()
    print(out, "書体にない字:", "".join(sorted(c for c in chars if ord(c) not in cmap)))
    have = chars & {chr(c) for c in cmap} if have is None else have & {chr(c) for c in cmap}
    opt = subset.Options(flavor="woff2", layout_features=["kern", "palt"], hinting=False, name_IDs=[0, 1, 2, 13, 14])
    s = subset.Subsetter(opt)
    s.populate(unicodes=[ord(c) for c in chars])
    s.subset(font)
    subset.save_font(font, f"assets/font-{out}.woff2", opt)
json.dump({"chars": "".join(sorted(have))}, open("assets/fonts.json", "w", encoding="utf8"), ensure_ascii=False)
