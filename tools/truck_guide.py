"""回収車の見本を2枚作る。絵ができるまでは、ゲームの下書きにも使う。使い方: python3 tools/truck_guide.py（要 pillow。リポジトリ直下で実行）"""
import random
from PIL import Image, ImageChops, ImageDraw

SS, W, H, CX, GROUND = 2, 1920, 1080, 800, 900
LINE, TIRE, HUB, STEEL, DARK = (38, 30, 28), (46, 44, 44), (128, 124, 116), (112, 110, 106), (30, 28, 30)
CREAM, CREAM_D, BLUE, BLUE_D, RUST, RUST_D = (176, 168, 150), (142, 134, 120), (96, 110, 126), (74, 86, 100), (138, 82, 50), (98, 58, 40)
GLASS, GLASS_L, AMBER, HAZ, HOT = (52, 62, 72), (98, 112, 122), (224, 156, 60), (196, 158, 62), (226, 110, 48)
rnd = random.Random(4)


def layer():
    im = Image.new("RGBA", (W * SS, H * SS))
    return im, ImageDraw.Draw(im)


P = lambda *pts: [((CX + x) * SS, (GROUND - y) * SS) for x, y in pts]


def poly(d, col, *pts, line=5):
    d.polygon(P(*pts), fill=col)
    if line:
        d.line(P(*pts, pts[0], pts[1]), fill=LINE, width=line * SS, joint="curve")


def box(d, col, x0, y0, x1, y1, line=5):
    poly(d, col, (x0, y0), (x1, y0), (x1, y1), (x0, y1), line=line)


def disc(d, col, x, y, r, line=5):
    d.ellipse(P((x - r, y + r), (x + r, y - r))[0] + P((x - r, y + r), (x + r, y - r))[1], fill=col, outline=LINE, width=line * SS)


def weather(im, n, x0, y0, x1, y1):
    """さびの流れと、はげた塗装。描いてある所だけに乗せる"""
    over, d = layer()
    for _ in range(n):
        x, y = rnd.uniform(x0, x1), rnd.uniform(y0, y1)
        w, h = rnd.uniform(3, 16), rnd.uniform(3, 9)
        box(d, rnd.choice([RUST, RUST_D, (122, 112, 98)]) + (235,), x, y, x + w, y + h, line=0)
        if rnd.random() < 0.4:
            box(d, RUST + (110,), x + w * 0.3, y - rnd.uniform(14, 60), x + w * 0.6, y, line=0)
    over.putalpha(ImageChops.multiply(over.getchannel("A"), im.getchannel("A")))
    im.alpha_composite(over)


def body(tilt):
    im, d = layer()
    box(d, DARK, -610, 108, 690, 168)  # 車台
    for x in (-480, -130, 60, 250):
        box(d, STEEL, x, 84, x + 60, 124)
    box(d, BLUE_D, -90, 62, 190, 126)  # 横の巻き込み防止板
    for x in (-60, 20, 100):
        box(d, STEEL, x, 74, x + 50, 114, line=3)
    # 荷箱
    poly(d, CREAM, (-560, 168), (318, 168), (318, 610), (290, 640), (-500, 640), (-560, 600))
    box(d, BLUE, -556, 172, 314, 300, line=0)
    box(d, RUST_D, -556, 168, 314, 184, line=0)
    for x in (-430, -290, -150, -10, 130, 250):  # 補強の柱
        box(d, CREAM_D, x, 172, x + 24, 632, line=3)
    d.line(P((-556, 300), (314, 300)), fill=LINE, width=4 * SS)
    box(d, (194, 188, 172), -500, 618, 290, 634, line=0)
    # 後ろの積み込み口
    poly(d, BLUE, (-556, 150), (-556, 620), (-640, 606), (-742, 420), (-742, 196), (-700, 150))
    poly(d, DARK, (-584, 204), (-584, 392), (-716, 392), (-716, 214))
    poly(d, STEEL, (-590, 250), (-600, 372), (-690, 300), (-684, 274), line=4)  # 回転板
    for i in range(5):
        x = -736 + i * 36
        poly(d, HAZ if i % 2 == 0 else DARK, (x, 168), (x + 36, 168), (x + 36, 196), (x, 196), line=3)
    box(d, (150, 48, 40), -744, 400, -726, 440, line=3)
    weather(im, 190, -740, 150, 315, 640)
    for x in (-470, 250):
        disc(d, STEEL, x + 40, 560, 9, 3)
    if tilt:  # むき出しのエンジン
        box(d, (70, 66, 64), 372, 160, 640, 330)
        box(d, STEEL, 396, 250, 610, 392)
        for i in range(5):
            box(d, (150, 146, 138), 410 + i * 40, 300, 436 + i * 40, 420, line=3)
        box(d, HOT, 404, 262, 600, 284, line=3)
        disc(d, (88, 84, 80), 606, 242, 54)
        disc(d, STEEL, 606, 242, 18)
        for a, b in (((380, 440), (470, 470)), ((470, 470), (560, 430)), ((392, 210), (560, 200))):
            d.line(P(a, b), fill=LINE, width=24 * SS)
            d.line(P(a, b), fill=RUST, width=14 * SS)
    box(d, STEEL, 334, 150, 362, 470)  # 荷箱と運転席の間の柱
    return im


def cab():
    im, d = layer()
    poly(d, CREAM, (376, 128), (744, 128), (752, 330), (716, 590), (694, 612), (396, 612), (376, 590))
    poly(d, BLUE, (378, 130), (742, 130), (749, 300), (378, 300), line=0)
    d.line(P((378, 300), (749, 300)), fill=LINE, width=4 * SS)
    poly(d, GLASS, (560, 340), (716, 340), (690, 560), (560, 560))  # 横の窓
    poly(d, GLASS_L, (590, 352), (630, 352), (676, 546), (640, 546), line=0)
    poly(d, GLASS, (730, 346), (748, 336), (718, 560), (704, 566), line=4)  # 前の窓の縁
    poly(d, GLASS, (410, 380), (520, 380), (520, 550), (410, 550))
    for a, b in (((430, 540), (470, 470)), ((470, 470), (456, 400)), ((470, 470), (512, 440))):  # ひび
        d.line(P(a, b), fill=(150, 160, 166), width=3 * SS)
    d.line(P((540, 140), (540, 590)), fill=LINE, width=4 * SS)
    d.line(P((728, 140), (728, 330)), fill=LINE, width=4 * SS)
    box(d, STEEL, 560, 306, 606, 322, line=3)  # 取っ手
    poly(d, DARK, (376, 126), (376, 150), (390, 196), (430, 226), (510, 226), (560, 190), (574, 126), line=5)  # 車輪の上の切り欠き
    box(d, STEEL, 640, 104, 764, 148)  # バンパー
    box(d, AMBER, 720, 214, 754, 268, line=4)
    box(d, (250, 226, 160), 728, 222, 748, 260, line=0)
    box(d, (196, 110, 44), 722, 282, 752, 300, line=3)
    d.line(P((722, 520), (772, 500)), fill=LINE, width=8 * SS)  # 鏡
    box(d, DARK, 758, 420, 782, 510, line=4)
    weather(im, 90, 380, 130, 740, 610)
    # 屋根の黄色灯と、割れたスピーカー
    box(d, STEEL, 560, 612, 640, 626, line=4)
    poly(d, AMBER, (572, 626), (628, 626), (620, 668), (580, 668), line=4)
    for x, f in ((470, -1), (510, 1)):
        poly(d, CREAM_D, (x, 628), (x, 656), (x + 52 * f, 682), (x + 52 * f, 604 + 10), line=4)
        box(d, DARK, min(x + 46 * f, x + 58 * f), 614, max(x + 46 * f, x + 58 * f), 682, line=3)
    return im


def sheet(tilt):
    im = Image.new("RGBA", (W * SS, H * SS), (0, 255, 0, 255))
    back, d = layer()
    for x in (470, -330):
        disc(d, (34, 32, 34), x - 14, 104, 100)
    im.alpha_composite(back)
    im.alpha_composite(body(tilt))
    c = cab()
    if tilt:
        c = c.rotate(-46, Image.BICUBIC, center=P((716, 140))[0])
    im.alpha_composite(c)
    top, d = layer()
    for x in (470, -330):
        disc(d, TIRE, x, 104, 104)
        disc(d, HUB, x, 104, 58)
        disc(d, (92, 86, 80), x, 104, 24)
        for px, py in ((0, 40), (38, 12), (24, -32), (-24, -32), (-38, 12)):
            disc(d, DARK, x + px, 104 + py, 8, 2)
        for i in (-1, 1):
            d.line(P((x + 78 * i, 104 - 30), (x + 84 * i, 104 + 20)), fill=(78, 74, 72), width=6 * SS)
    im.alpha_composite(top)
    return im.resize((W, H), Image.LANCZOS).convert("RGB")


for name, tilt in (("TRUCK-GUIDE-A", False), ("TRUCK-GUIDE-B", True)):
    sheet(tilt).save(f"docs/gemini/guide/{name}.png")
