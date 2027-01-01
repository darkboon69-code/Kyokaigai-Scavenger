"""解析機・調理コンロ・未鑑定品の下書きの絵を、手持ちの素材と図形から assets-raw/draft/ に作る。
本番の絵が assets-raw/ に入れば、そちらが使われる。使い方: python3 tools/draft_hub.py"""
import math
import random
from pathlib import Path

from PIL import Image, ImageDraw

OUT = Path("assets-raw/draft")
GREEN = (0, 255, 0)
INK = (38, 28, 24, 255)
random.seed(7)


def sheet(name):
    im = Image.open(f"assets-raw/{name}").convert("RGB")
    a = Image.new("L", im.size)
    a.putdata([0 if g > max(r, b) + 60 else 255 for r, g, b in im.get_flattened_data()])
    im = im.convert("RGBA")
    im.putalpha(a)
    return im


BNC, PCR, MISC = sheet("HB-BNC.jpg"), sheet("HB-PCR.jpg"), sheet("IC-ITM-07.jpg")


def cut(im, *box):
    return im.crop(box)


class Art:
    """半分の大きさで描いて2倍にし、ほかの素材と同じ粗さにする"""

    def __init__(self, w, h):
        self.im = Image.new("RGBA", (w, h))
        self.d = ImageDraw.Draw(self.im)

    def poly(self, pts, c, c2=None):
        m = Image.new("L", self.im.size)
        ImageDraw.Draw(m).polygon(pts, fill=255)
        x0, y0, x1, y1 = m.getbbox()
        px, mk, c2 = self.im.load(), m.load(), c2 or c
        for y in range(y0, y1):
            for x in range(x0, x1):
                if mk[x, y]:
                    t, n = (x - x0) / max(1, x1 - x0), random.choice((-7, 0, 0, 5))
                    px[x, y] = tuple(max(0, min(255, int(a + (b - a) * t) + n)) for a, b in zip(c, c2)) + (255,)
        self.d.line([*pts, pts[0]], fill=INK)

    def box(self, x, y, w, h, dep, c):
        """正面と上面が見える箱。(x, y) は正面の左下"""
        lit, dark = tuple(min(255, v + 26) for v in c), tuple(int(v * 0.72) for v in c)
        self.poly([(x, y - h), (x + dep, y - h - dep // 2), (x + w + dep // 2, y - h - dep // 2), (x + w, y - h)], lit)
        self.poly([(x, y - h), (x + w, y - h), (x + w, y), (x, y)], c, dark)

    def oval(self, x0, y0, x1, y1, c):
        self.d.ellipse((x0, y0, x1, y1), fill=(*c, 255), outline=INK)

    def pot(self, cx, y, w, h, c, lid=True):
        k = max(3, w // 7)
        self.oval(cx - w // 2, y - 2 * k, cx + w // 2, y, tuple(int(v * 0.7) for v in c))
        self.poly([(cx - w // 2, y - h), (cx + w // 2, y - h), (cx + w // 2, y - k), (cx + w // 2 - 3, y - 2), (cx - w // 2 + 3, y - 2), (cx - w // 2, y - k)], tuple(min(255, v + 30) for v in c), tuple(int(v * 0.6) for v in c))
        for s in (-1, 1):
            self.d.rectangle((cx + s * w // 2 - (4 if s < 0 else 0), y - h + 5, cx + s * w // 2 + (4 if s > 0 else 0), y - h + 8), fill=(62, 54, 50, 255), outline=INK)
        self.oval(cx - w // 2, y - h - k, cx + w // 2, y - h + k, tuple(min(255, v + 18) for v in c) if lid else (150, 84, 44))
        if lid:
            self.oval(cx - 4, y - h - k - 4, cx + 4, y - h - k + 3, (70, 58, 50))

    def grate(self, cx, y, w):
        self.oval(cx - w // 2, y - 5, cx + w // 2, y + 3, (48, 44, 42))
        for i in range(-2, 3):
            self.d.line((cx + i * w // 6, y - 4, cx + i * w // 6, y - 7), fill=(238, 158, 66, 255))
            self.d.point((cx + i * w // 6, y - 8), fill=(255, 222, 140, 255))

    def knobs(self, x, y, n, step, lamp=True):
        for i in range(n):
            self.oval(x + i * step - 3, y - 3, x + i * step + 3, y + 3, (58, 50, 46))
        if lamp:
            self.d.rectangle((x + n * step - 2, y - 2, x + n * step + 1, y + 1), fill=(244, 176, 84, 255))

    def big(self):
        return self.im.resize((self.im.width * 2, self.im.height * 2), 0)


def cell(base, clear=None):
    c = Image.new("RGBA", (512, 512))
    c.alpha_composite(base)
    return c


def steel():
    """道具のない鉄の台"""
    c = cut(BNC, 0, 512, 512, 1024).copy()
    c.paste((0, 0, 0, 0), (369, 185, 512, 312))
    strip = cut(BNC, 200, 512 + 216, 320, 512 + 312)
    c.paste(strip, (348, 216))
    px = c.load()
    for y in range(216, 268):  # 右端の斜めの縁
        edge = 430 + (y - 216)
        for x in range(edge, 512):
            px[x, y] = (0, 0, 0, 0)
        for x in range(edge - 3, edge):
            px[x, y] = INK
    for y in range(268, 286):
        for x in range(468, 512):
            px[x, y] = (0, 0, 0, 0)
    c.paste((0, 0, 0, 0), (476, 260, 512, 312))
    c.paste(cut(BNC, 426, 512 + 286, 458, 512 + 312), (426, 286))
    return c


def wood():
    """道具をどけた木の台"""
    c = cut(BNC, 512, 0, 1024, 512).copy()
    a = Art(256, 256)
    a.poly([(50, 103), (222, 103), (241, 133), (35, 133)], (134, 98, 64), (112, 78, 50))
    for i, y in enumerate((110, 118, 126)):
        a.d.line((47 - i * 4, y, 227 + i * 5, y), fill=(70, 46, 30, 255))
    c.paste((0, 0, 0, 0), (40, 185, 512, 212))
    c.alpha_composite(a.big())
    return c


def crate():
    c = cut(PCR, 0, 0, 512, 512).copy()
    c.paste((0, 0, 0, 0), (100, 100, 400, 258))
    a = Art(256, 256)
    a.poly([(66, 133), (86, 126), (172, 126), (192, 139), (113, 148)], (138, 102, 68), (112, 80, 52))
    a.d.line((76, 138, 180, 131), fill=(74, 50, 32, 255))
    c.alpha_composite(a.big())
    return c


def put(base, piece, x, bottom, scale=1.0, flip=False):
    """piece の絵のある部分を、左端 x・下端 bottom に置く"""
    p = piece.crop(piece.getbbox())
    if scale != 1:
        p = p.resize((round(p.width * scale), round(p.height * scale)), Image.LANCZOS)
    if flip:
        p = p.transpose(Image.FLIP_LEFT_RIGHT)
    base.alpha_composite(p, (x, bottom - p.height))


def layer(base, draw):
    a = Art(256, 256)
    draw(a)
    base.alpha_composite(a.big())
    return base


crt, tower = cut(PCR, 106, 616, 262, 738), cut(PCR, 326, 706, 412, 760)
scopes, rack = cut(PCR, 766, 606, 888, 730), cut(BNC, 812, 662, 912, 744)
arm, jar, cans = cut(BNC, 590, 578, 745, 756), cut(BNC, 770, 696, 786 + 26, 744), cut(BNC, 756, 304, 800, 388)


def stove0(a):
    a.box(92, 138, 74, 15, 12, (118, 124, 118))
    a.knobs(152, 131, 1, 9)
    a.grate(122, 119, 40)
    a.pot(122, 114, 48, 30, (128, 104, 84))


def stove1(a):
    a.box(66, 127, 112, 20, 14, (120, 112, 100))
    a.knobs(108, 117, 3, 12)
    a.grate(96, 104, 38)
    a.grate(150, 104, 38)
    a.pot(96, 99, 46, 30, (112, 118, 116))
    a.poly([(128, 90), (172, 90), (167, 99), (133, 99)], (64, 58, 54))
    a.oval(128, 86, 172, 94, (92, 62, 40))
    a.poly([(172, 88), (200, 82), (201, 86), (173, 92)], (74, 52, 38))


def stove2(a):
    a.box(60, 130, 120, 40, 16, (142, 138, 126))
    a.poly([(72, 99), (136, 99), (136, 125), (72, 125)], (60, 54, 50), (44, 40, 38))
    a.d.line((76, 96, 132, 96), fill=(200, 196, 184, 255), width=2)
    a.knobs(148, 104, 2, 12)
    a.grate(92, 85, 38)
    a.grate(150, 85, 38)
    a.pot(92, 80, 48, 34, (150, 92, 58))
    a.pot(150, 80, 34, 22, (128, 130, 126))
    a.poly([(166, 66), (178, 56), (181, 59), (167, 73)], (110, 112, 108))


def stove3(a):
    a.poly([(66, 22), (150, 22), (176, 46), (40, 46)], (150, 148, 138), (98, 94, 88))
    a.poly([(96, 0), (122, 0), (122, 22), (96, 22)], (132, 130, 122), (88, 84, 80))
    for x in (46, 168):
        a.d.rectangle((x, 46, x + 3, 126), fill=(92, 88, 84, 255), outline=INK)
    for x, n in ((62, 15), (82, 22), (102, 18), (124, 24), (146, 16)):
        a.d.line((x, 46, x, 46 + n), fill=(170, 166, 156, 255), width=2)
        a.oval(x - 5, 44 + n, x + 5, 52 + n, (128, 116, 102))
    a.box(44, 130, 128, 30, 14, (134, 130, 122))
    a.knobs(70, 114, 5, 14)
    for x in (72, 114, 154):
        a.grate(x, 95, 34)
    a.pot(72, 90, 42, 26, (160, 96, 60))
    a.pot(114, 90, 34, 18, (126, 130, 128), False)
    a.pot(154, 90, 28, 22, (96, 104, 92))


def lab0(a):
    a.poly([(70, 132), (78, 100), (96, 84), (122, 90), (150, 80), (176, 96), (186, 132), (168, 128), (150, 136), (126, 128), (100, 136)], (128, 116, 92), (88, 80, 64))
    for p in ((96, 84, 90, 128), (122, 90, 128, 124), (150, 80, 146, 130), (174, 98, 168, 124)):
        a.d.line(p, fill=(74, 64, 50, 255))
    a.d.line((72, 118, 186, 112), fill=(168, 142, 92, 255), width=2)


def arch(a, x, y, w, h, c, core):
    cx = x + w // 2
    a.box(x, y, w, 10, 8, tuple(int(v * 0.8) for v in c))
    a.oval(x, y - h, x + w, y - 6, c)
    a.oval(x + 5, y - h + 4, x + w - 3, y - 8, tuple(int(v * 0.75) for v in c))
    a.oval(x + w // 5, y - h + h // 5, x + w - w // 5, y - h // 5, (34, 32, 32))
    a.oval(cx - 7, y - h // 2 - 5, cx + 7, y - h // 2 + 7, (142, 118, 84))
    for i in range(6):
        t = i * math.pi / 3
        px, py = cx + math.cos(t) * w * 0.4, y - h / 2 - 3 + math.sin(t) * h * 0.37
        a.d.rectangle((px - 2, py - 2, px + 1, py + 1), fill=(*core, 255))


def lab3(a):
    a.box(78, 130, 66, 14, 10, (98, 100, 100))
    a.poly([(86, 50), (134, 50), (134, 114), (86, 114)], (62, 158, 150), (30, 92, 94))
    a.d.line((92, 54, 92, 110), fill=(168, 226, 214, 255), width=2)
    a.poly([(102, 92), (106, 76), (114, 70), (120, 82), (117, 96)], (150, 130, 92), (96, 80, 60))
    a.box(82, 52, 54, 10, 8, (118, 120, 118))
    a.poly([(100, 38), (120, 38), (120, 20), (100, 20)], (88, 86, 82))
    for y in (66, 84, 102):
        a.d.line((86, y, 134, y), fill=(54, 74, 74, 255))


s0, s1, s2, s3 = layer(crate(), stove0), layer(wood(), stove1), layer(steel(), stove2), cut(BNC, 512, 512, 1024, 1024).copy()
put(s1, cans, 400, 262)
put(s2, jar, 400, 262)
s3.paste((0, 0, 0, 0), (0, 0, 512, 232))
top = steel().crop((40, 214, 480, 286))
s3.alpha_composite(top, (66, 214))
s3.alpha_composite(layer(Image.new("RGBA", (512, 512)), stove3), (10, 0))
put(s3, rack, 384, 262, 0.95)
l0, l1, l2, l3 = (steel() for _ in range(4))
layer(l0, lab0)
layer(l1, lambda a: arch(a, 46, 130, 74, 62, (126, 92, 66), (244, 176, 84)))
put(l1, tower, 262, 256, 1.1)
put(l1, cans, 380, 262, 0.9)
layer(l2, lambda a: arch(a, 40, 130, 92, 88, (172, 168, 152), (244, 176, 84)))
put(l2, crt, 290, 262)
put(l3, arm, 52, 258, 0.85)
layer(l3, lab3)
put(l3, scopes, 318, 262)


def save(name, cells, cols, size):
    im = Image.new("RGBA", (1024, 1024), (*GREEN, 255))
    for i, c in enumerate(cells):
        im.alpha_composite(c, (i % cols * size, i // cols * size))
    im.convert("RGB").save(OUT / f"{name}.png", optimize=True)


OUT.mkdir(parents=True, exist_ok=True)
save("HB-STV", (s0, s1, s2, s3), 2, 512)
save("HB-ANL", (l0, l1, l2, l3), 2, 512)


def icon(piece, size):
    c, p = Image.new("RGBA", (256, 256)), piece.crop(piece.getbbox())
    k = size / max(p.size)
    p = p.resize((round(p.width * k), round(p.height * k)), Image.LANCZOS)
    c.alpha_composite(p, ((256 - p.width) // 2, (256 - p.height) // 2))
    return c


cloth = cut(MISC, 0, 0, 256, 256).copy()
ImageDraw.Draw(cloth).polygon([(158, 50), (256, 50), (256, 256), (176, 256), (150, 196), (166, 130)], fill=(0, 0, 0, 0))
save("IC-ITM-04", (icon(cloth, 190), icon(cut(BNC, 62, 356, 212, 462), 200), icon(cut(MISC, 768, 768, 1024, 1024), 205)), 4, 256)
