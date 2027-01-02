"""改修拳銃の下書きを assets-raw/draft/W-HG-2.png に作る。握りと引き金は廃材拳銃の絵を使い、上を削り出しの遊底に替える。
本番の絵が assets-raw/W-HG-2.png に入れば、そちらが使われる。使い方: python3 tools/draft_pistol.py"""
import random

from PIL import Image, ImageDraw

random.seed(7)
GREEN, INK = (0, 255, 0), (34, 30, 30)
src = Image.open("assets-raw/W-HG-1.png").convert("RGB")
out = Image.new("RGB", src.size, GREEN)
# 握り・機関部の下側・引き金は、前の銃から引き継ぐ。さびを落として少し青黒くする
part = src.crop((90, 300, 700, 670))
px = part.load()
for y in range(part.height):
    for x in range(part.width):
        r, g, b = px[x, y]
        if g - max(r, b) > 40:
            px[x, y] = GREEN
        elif x > 262 or y < 78:  # 鉄の部分だけ。木と布はそのまま
            v = (r + g + b) / 3
            px[x, y] = (int(v * 0.84), int(v * 0.86), int(v * 0.9))
out.paste(part, (90, 300))
d = ImageDraw.Draw(out)


def steel(x0, y0, x1, y1, top, low, cut=0):
    """上が明るい鉄の板。cut は右上の角を落とす大きさ。4pxの目で塗る"""
    for y in range(y0, y1, 4):
        t = (y - y0) / (y1 - y0)
        for x in range(x0, x1, 4):
            if cut and (x - (x1 - cut)) + (y0 + cut - y) > cut:
                continue
            n = random.choice((-6, 0, 0, 0, 5)) + (16 if y - y0 < 10 else 0)
            d.rectangle((x, y, x + 3, y + 3), fill=tuple(int(a + (b - a) * t) + n for a, b in zip(top, low)))
    d.line([(x0, y0), (x1 - cut, y0), (x1, y0 + cut), (x1, y1), (x0, y1), (x0, y0)], fill=INK, width=8)


steel(560, 290, 980, 352, (104, 106, 110), (62, 64, 70))  # 下の枠
steel(216, 296, 700, 380, (112, 112, 112), (66, 68, 72))  # 機関部
steel(208, 184, 1140, 304, (150, 152, 152), (82, 84, 90), 24)  # 遊底
steel(1140, 212, 1180, 276, (120, 120, 120), (58, 60, 64))  # 銃口
d.rectangle((1168, 226, 1184, 262), fill=(20, 18, 18))
for i in range(7):  # 引くための溝
    d.line((250 + i * 26, 204, 238 + i * 26, 288), fill=(58, 58, 62), width=9)
    d.line((258 + i * 26, 204, 246 + i * 26, 288), fill=(172, 172, 168), width=3)
d.rectangle((560, 196, 740, 236), fill=(44, 42, 44), outline=INK, width=6)  # 薬莢の出る窓
d.rectangle((580, 206, 716, 224), fill=(150, 116, 66))
for x, y in ((520, 340), (650, 338), (900, 320)):  # ねじ
    d.ellipse((x - 15, y - 15, x + 15, y + 15), fill=(158, 156, 148), outline=INK, width=5)
    d.line((x - 8, y + 6, x + 8, y - 6), fill=INK, width=4)
# 小さな照準器と照星
steel(410, 156, 540, 188, (96, 98, 100), (60, 62, 66))
d.polygon([(440, 156), (440, 100), (452, 88), (512, 88), (524, 100), (524, 156)], fill=(74, 76, 80), outline=INK, width=8)
d.rectangle((458, 106, 506, 148), fill=(196, 148, 78), outline=INK, width=4)
d.polygon([(1080, 184), (1092, 156), (1116, 156), (1116, 184)], fill=(110, 110, 110), outline=INK, width=6)
for _ in range(26):  # すり傷
    x, y = random.randint(470, 1100), random.randint(244, 292)
    d.line((x, y, x + random.randint(10, 34), y - random.randint(2, 9)), fill=random.choice(((186, 186, 180), (70, 70, 74))), width=3)
for _ in range(14):  # 少し残ったさび
    x, y = random.randint(230, 1120), random.choice((290, 372)) - random.randint(0, 12)
    if out.getpixel((min(x, 1100), y)) != GREEN:
        d.rectangle((x, y, x + random.randint(6, 18), y + 5), fill=(124, 84, 58))
out.save("assets-raw/draft/W-HG-2.png")
