"""解析機・調理コンロ・冷蔵庫・シャワー・未鑑定品・アクセサリーの下書きの絵を、手持ちの素材と図形から assets-raw/draft/ に作る。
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

# ---- アクセサリー（使っている9種だけ） ----

METAL, RUST, LEATHER, CLOTH, DARK = (150, 150, 142), (126, 82, 54), (112, 76, 48), (134, 122, 92), (62, 58, 54)


def small(draw):
    a = Art(128, 128)
    draw(a)
    return icon(a.big(), 196)


def dogtag(a):
    for i in range(22):  # 玉鎖
        t = math.pi * (0.95 + 1.1 * i / 21)
        x, y = 64 + math.cos(t) * 40, 62 + math.sin(t) * 46
        a.oval(x - 2, y - 2, x + 2, y + 2, METAL)
    a.poly([(50, 58), (78, 54), (86, 62), (92, 98), (84, 108), (58, 112), (48, 104), (42, 68)], (172, 170, 160), (116, 112, 104))
    a.oval(60, 60, 70, 69, DARK)
    for y in (78, 86, 94):
        a.d.line((54, y + 2, 80, y - 2), fill=(112, 104, 94, 255), width=2)


def gloves(a):
    for x, c in ((44, (96, 88, 66)), (4, (126, 112, 80))):
        a.poly([(x + 22, 114), (x + 20, 78), (x + 6, 62), (x + 8, 52), (x + 16, 52), (x + 26, 62), (x + 24, 30), (x + 31, 26), (x + 36, 31), (x + 38, 22), (x + 45, 20), (x + 49, 27), (x + 52, 24), (x + 59, 26), (x + 60, 34), (x + 66, 32), (x + 71, 38), (x + 68, 82), (x + 62, 114)], c, tuple(int(v * 0.68) for v in c))
        for u in range(3):
            for v in range(3):
                a.oval(x + 31 + u * 11, 52 + v * 10, x + 36 + u * 11, 57 + v * 10, (66, 54, 42))
        a.poly([(x + 20, 100), (x + 65, 100), (x + 63, 110), (x + 21, 110)], LEATHER)


def belt(a):
    a.poly([(10, 66), (118, 44), (118, 62), (10, 86)], LEATHER, (78, 52, 34))
    for x in (22, 50, 78):
        y = 90 - (x - 22) * 0.2
        a.poly([(x + 3, y - 44), (x + 20, y - 47), (x + 20, y - 28), (x + 3, y - 26)], DARK, (40, 38, 36))
        a.poly([(x, y - 32), (x + 24, y - 36), (x + 24, y + 6), (x, y + 10)], (122, 112, 78), (82, 74, 52))
        a.poly([(x - 1, y - 32), (x + 25, y - 36), (x + 25, y - 18), (x + 12, y - 11), (x - 1, y - 14)], (140, 128, 92), (100, 90, 62))
        a.oval(x + 10, y - 19, x + 15, y - 14, METAL)


def scope(a):
    a.box(26, 104, 72, 14, 10, DARK)
    a.poly([(34, 90), (46, 90), (46, 76), (34, 76)], METAL)
    a.poly([(78, 90), (90, 90), (90, 76), (78, 76)], METAL)
    a.oval(24, 20, 100, 84, (116, 112, 104))
    a.oval(32, 27, 92, 77, (190, 176, 140))
    a.d.line((62, 28, 62, 76), fill=(70, 52, 40, 255))
    a.d.line((33, 52, 91, 52), fill=(70, 52, 40, 255))
    a.oval(59, 49, 65, 55, (206, 88, 48))


def boots(a):
    for x, y, c in ((58, 12, (98, 88, 72)), (20, 18, (150, 126, 88))):
        a.poly([(x + 12, y), (x + 26, y - 4), (x + 38, y + 8), (x + 38, y + 30), (x + 32, y + 50), (x + 33, y + 74), (x + 28, y + 88), (x + 16, y + 90), (x + 8, y + 80), (x + 8, y + 56), (x + 2, y + 30), (x + 3, y + 10)], c, tuple(int(v * 0.7) for v in c))
        a.oval(x + 12, y + 68, x + 28, y + 84, (184, 160, 116))
        for i in range(4):
            a.d.line((x + 9, y + 14 + i * 7, x + 32, y + 11 + i * 7), fill=(80, 64, 46, 255))


def charm(a):
    a.d.line([(64, 34), (48, 10), (64, 4), (80, 10), (64, 34)], fill=(196, 176, 128, 255), width=3)
    a.poly([(44, 30), (84, 30), (94, 44), (94, 116), (34, 116), (34, 44)], (150, 62, 46), (98, 38, 32))
    a.poly([(50, 54), (78, 54), (78, 104), (50, 104)], (212, 192, 142), (168, 144, 98))
    a.oval(56, 68, 72, 84, (150, 62, 46))
    a.d.line((40, 42, 88, 42), fill=(212, 184, 116, 255), width=3)


def ring(a):
    a.oval(22, 34, 104, 110, (156, 146, 124))
    a.oval(36, 48, 92, 98, (82, 74, 62))
    m = Image.new("L", a.im.size)
    ImageDraw.Draw(m).ellipse((42, 52, 90, 96), fill=255)
    a.im.paste((0, 0, 0, 0), (0, 0), m)
    a.d.ellipse((42, 52, 90, 96), outline=INK)
    a.poly([(50, 26), (78, 22), (88, 36), (76, 48), (52, 48), (42, 38)], (176, 164, 136), (120, 108, 86))
    a.d.line((28, 84, 40, 90), fill=(214, 204, 176, 255), width=2)


def wallet(a):
    for i, c in enumerate(((196, 182, 142), (170, 158, 120), (204, 190, 150))):
        a.poly([(24 + i * 5, 32 + i * 4), (98 + i * 3, 24 + i * 4), (100 + i * 3, 52), (26 + i * 3, 52)], c)
    a.poly([(14, 50), (106, 40), (116, 54), (116, 96), (106, 108), (20, 112), (12, 100)], (124, 80, 50), (82, 52, 34))
    a.poly([(82, 64), (118, 61), (120, 84), (84, 87)], (142, 96, 62), (100, 64, 42))
    a.oval(88, 70, 98, 80, METAL)
    a.d.line((18, 104, 78, 101), fill=(184, 138, 92, 255))


def plate(a):
    for x in (34, 82):
        a.poly([(x, 4), (x + 12, 4), (x + 12, 34), (x, 34)], LEATHER)
    a.poly([(28, 26), (50, 22), (64, 32), (78, 22), (100, 26), (108, 48), (102, 94), (64, 118), (26, 94), (20, 48)], (158, 154, 144), (96, 92, 86))
    a.d.line((64, 34, 64, 112), fill=(190, 186, 174, 255), width=2)
    a.d.line((26, 62, 102, 62), fill=(74, 68, 62, 255), width=2)
    for x, y in ((32, 36), (96, 36), (34, 88), (94, 88)):
        a.oval(x - 3, y - 3, x + 3, y + 3, RUST)
    a.poly([(72, 74), (90, 70), (84, 88), (74, 90)], RUST)


EMPTY = Image.new("RGBA", (256, 256))
acc = {0: dogtag, 1: gloves, 2: belt, 3: scope, 4: boots, 5: charm, 6: ring, 8: wallet, 10: plate}
save("IC-ITM-06", [small(acc[i]) if i in acc else EMPTY for i in range(16)], 4, 256)

# ---- 冷蔵庫とシャワー ----

WHITE, CREAM, TIN = (186, 184, 170), (176, 164, 132), (134, 138, 132)


def rust(a, x0, y0, x1, y1, n):
    for _ in range(n):
        x, y = random.randint(x0, x1), random.randint(y0, y1)
        a.d.ellipse((x, y, x + random.randint(2, 7), y + random.randint(2, 5)), fill=(*random.choice((RUST, (104, 68, 46), (146, 98, 62))), 255))


def fridge0(a):
    for i in range(3):  # 木箱の台
        a.box(70, 214 - i * 13, 104, 11, 14, (128 - i * 6, 94 - i * 4, 62))
    a.box(80, 174, 82, 36, 14, CREAM)  # 発泡の保冷箱
    a.box(76, 138, 90, 9, 16, WHITE)
    a.poly([(112, 118), (136, 118), (136, 172), (112, 172)], (122, 84, 52))
    a.d.line((84, 168, 104, 160, 98, 150), fill=(104, 94, 74, 255))


def fridge1(a):
    for x in (80, 150):
        a.d.rectangle((x, 208, x + 8, 214), fill=(*DARK, 255))
    a.box(74, 208, 92, 88, 18, CREAM)
    a.poly([(78, 126), (162, 126), (162, 202), (78, 202)], (190, 180, 150), (140, 128, 100))
    a.poly([(84, 148), (89, 148), (89, 176), (84, 176)], METAL)
    a.d.line((120, 150, 130, 164, 126, 178), fill=(108, 94, 72, 255), width=2)
    rust(a, 84, 186, 152, 198, 14)
    a.pot(122, 110, 30, 20, (120, 92, 70))


def fridge2(a):
    for x in (70, 156):
        a.d.rectangle((x, 208, x + 8, 214), fill=(*DARK, 255))
    a.box(64, 208, 108, 158, 20, (150, 156, 146))
    a.poly([(68, 54), (168, 54), (168, 100), (68, 100)], (172, 176, 164), (128, 132, 122))
    a.poly([(68, 105), (168, 105), (168, 203), (68, 203)], (168, 172, 160), (120, 124, 116))
    for y, h in ((70, 20), (118, 34)):
        a.poly([(74, y), (80, y), (80, y + h), (74, y + h)], METAL)
    for x, y, c in ((116, 124, (196, 178, 132)), (136, 132, (186, 150, 104)), (122, 148, (160, 84, 56))):
        a.poly([(x, y), (x + 15, y + 1), (x + 14, y + 15), (x, y + 14)], c)
    rust(a, 72, 182, 160, 198, 18)
    a.box(96, 46, 44, 16, 10, (132, 98, 64))


def fridge3(a):
    for x in (54, 176):
        a.d.rectangle((x, 208, x + 9, 214), fill=(*DARK, 255))
    a.box(48, 208, 142, 176, 20, (188, 188, 178))
    for x0, x1 in ((52, 117), (121, 186)):
        a.poly([(x0, 38), (x1, 38), (x1, 148), (x0, 148)], (206, 206, 196), (158, 158, 148))
    a.poly([(52, 153), (186, 153), (186, 203), (52, 203)], (200, 200, 190), (150, 150, 140))
    for x in (108, 125):
        a.poly([(x, 72), (x + 5, 72), (x + 5, 120), (x, 120)], METAL, (98, 98, 92))
    a.poly([(92, 162), (146, 162), (146, 167), (92, 167)], METAL, (98, 98, 92))
    a.poly([(66, 62), (92, 62), (92, 80), (66, 80)], DARK)
    a.d.rectangle((70, 69, 78, 72), fill=(244, 176, 84, 255))
    a.poly([(142, 60), (164, 62), (162, 86), (141, 84)], (196, 178, 132))


def tray(a, x, w, c=TIN):
    a.box(x, 214, w, 8, 22, c)


def shower0(a):
    tray(a, 76, 84, (122, 94, 66))
    for x in (78, 164):
        a.d.rectangle((x, 58, x + 5, 205), fill=(112, 78, 50, 255), outline=INK)
    a.d.rectangle((70, 54, 178, 62), fill=(126, 90, 58, 255), outline=INK)
    a.pot(122, 54, 52, 38, TIN, False)
    a.oval(98, 12, 146, 22, (84, 104, 108))
    a.d.line([(132, 52), (134, 84), (126, 100), (126, 112)], fill=(66, 58, 52, 255), width=4)
    a.poly([(119, 112), (133, 112), (138, 122), (114, 122)], METAL)


def frame(a, x0, x1, top):
    for x in (x0, x1 - 5):
        a.d.rectangle((x, top, x + 5, 206), fill=(*METAL, 255), outline=INK)
    a.d.rectangle((x0 - 4, top - 4, x1 + 4, top + 3), fill=(*METAL, 255), outline=INK)


def head(a, x, y):
    a.d.line([(x + 26, y - 14), (x, y - 14), (x, y)], fill=(112, 82, 58, 255), width=4)
    a.poly([(x - 6, y), (x + 6, y), (x + 13, y + 9), (x - 13, y + 9)], METAL)


def shower1(a):
    tray(a, 66, 104)
    a.poly([(74, 50), (172, 50), (172, 200), (74, 200)], (96, 98, 92), (70, 70, 66))
    head(a, 104, 60)
    frame(a, 68, 178, 42)
    for i in range(6):
        x = 124 + i * 9
        a.poly([(x, 46), (x + 9, 46), (x + 10, 192 + i % 2 * 4), (x - 1, 196 - i % 2 * 4)], (178, 158, 118) if i % 2 else (154, 134, 98), (128, 110, 80))
    a.poly([(140, 120), (158, 118), (159, 138), (141, 140)], (142, 96, 62))


def shower2(a):
    tray(a, 60, 118)
    a.box(60, 206, 118, 166, 20, (128, 130, 122))
    a.poly([(74, 52), (160, 52), (160, 198), (74, 198)], (66, 66, 62), (48, 46, 44))
    head(a, 106, 64)
    a.oval(100, 120, 112, 132, (160, 84, 56))
    a.poly([(124, 52), (160, 52), (160, 198), (124, 198)], (156, 156, 146), (116, 114, 104))
    a.poly([(129, 118), (134, 118), (134, 142), (129, 142)], DARK)
    rust(a, 64, 176, 170, 198, 20)
    rust(a, 126, 56, 154, 70, 8)


def shower3(a):
    tray(a, 52, 112, WHITE)
    a.box(52, 206, 112, 170, 20, (190, 190, 180))
    a.poly([(62, 46), (154, 46), (154, 200), (62, 200)], (168, 160, 140), (132, 124, 106))
    for y in range(62, 200, 16):
        a.d.line((63, y, 153, y), fill=(122, 114, 98, 255))
    for x in range(78, 154, 16):
        a.d.line((x, 47, x, 199), fill=(122, 114, 98, 255))
    head(a, 86, 62)
    a.oval(82, 118, 94, 130, METAL)
    a.poly([(110, 46), (154, 46), (154, 200), (110, 200)], (196, 200, 192), (150, 154, 148))
    a.d.line((120, 176, 144, 74), fill=(226, 228, 220, 255), width=2)
    a.poly([(115, 110), (119, 110), (119, 138), (115, 138)], DARK)
    a.oval(174, 54, 206, 68, WHITE)  # 湯沸かし
    a.poly([(174, 61), (206, 61), (206, 146), (174, 146)], WHITE, (136, 134, 124))
    a.oval(184, 84, 196, 96, DARK)
    a.d.rectangle((188, 126, 191, 129), fill=(244, 176, 84, 255))
    a.d.line([(190, 146), (190, 176), (168, 176)], fill=(150, 92, 58, 255), width=4)


for name, arts in (("HB-FRG", (fridge0, fridge1, fridge2, fridge3)), ("HB-SHW", (shower0, shower1, shower2, shower3))):
    save(name, [layer(Image.new("RGBA", (512, 512)), f) for f in arts], 2, 512)
