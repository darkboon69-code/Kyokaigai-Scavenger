"""敵対スカベンジャーの姿勢の見本を作る。使い方: python3 tools/raider_guide.py（要 pillow。リポジトリ直下で実行）"""
import math
from PIL import Image, ImageDraw

SS, W, H, GROUND = 3, 480, 540, 484
COAT, COAT_FAR, HOOD, MASK = (92, 104, 118), (58, 66, 76), (104, 116, 130), (206, 200, 186)
PANTS, PANTS_FAR, BOOT, BOOT_FAR = (112, 100, 84), (64, 57, 50), (84, 66, 50), (50, 40, 34)
GLOVE, GLOVE_FAR, WOOD, STEEL, LINE = (150, 112, 74), (92, 68, 48), (128, 88, 54), (132, 130, 126), (36, 28, 26)
X = 196
# 腰の高さ, 上体の傾き(前が正), 手前の足(前後, 高さ, つま先), 奥の足, 銃の握り(肩から前へ, 下へ), 銃の角度(上が正)
POSES = [
    (134, 4, (-26, 0, 0), (30, 0, 0), (44, 66), -22),      # 1 立つ
    (129, 7, (-26, 0, 0), (30, 0, 0), (45, 69), -25),      # 2 息をする
    (128, 9, (62, 4, 14), (-66, 12, -34), (44, 66), -20),  # 3 手前の足が前に着く
    (137, 8, (-2, 0, 0), (-20, 40, -34), (45, 63), -18),   # 4 奥の足を運ぶ
    (128, 9, (-66, 12, -34), (62, 4, 14), (44, 66), -20),  # 5 奥の足が前に着く
    (137, 8, (-20, 40, -34), (-2, 0, 0), (45, 63), -18),   # 6 手前の足を運ぶ
    (118, 10, (-58, 0, 0), (56, 0, 0), (50, 10), 0),       # 7 構えて狙う
    (118, -4, (-58, 0, 0), (56, 0, 0), (42, 6), 5),        # 8 撃った反動
]


def capsule(d, p, q, r0, r1, col, grow=0):
    for i in range(41):
        f = i / 40
        x, y, r = p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, r0 + (r1 - r0) * f + grow
        d.ellipse([v * SS for v in (x - r, y - r, x + r, y + r)], fill=LINE if grow else col)


def joint(a, b, l0, l1, side):
    dx, dy = b[0] - a[0], b[1] - a[1]
    n = max(min(math.hypot(dx, dy), (l0 + l1) * 0.999), abs(l0 - l1) + 1)
    t = math.atan2(dy, dx) + side * math.acos((l0**2 + n**2 - l1**2) / (2 * l0 * n))
    return a[0] + math.cos(t) * l0, a[1] + math.sin(t) * l0


def draw(d, parts):
    for g in (3, 0):
        for p in parts:
            capsule(d, *p, g)


def leg(d, hip, foot, cloth, boot):
    a = (X + foot[0], GROUND - 15 - foot[1])
    t = math.radians(-foot[2])
    toe = (a[0] + math.cos(t) * 30, a[1] + math.sin(t) * 30 + 2)
    k = joint(hip, a, 66, 64, -1)
    mid = ((k[0] + a[0]) / 2, (k[1] + a[1]) / 2)
    draw(d, [(hip, k, 25, 20, cloth), (k, a, 20, 16, cloth), (mid, a, 17, 15, boot), (a, toe, 14, 11, boot)])


def cell(p):
    hip_h, lean, near, far, grip, deg = p
    im = Image.new("RGB", (W * SS, H * SS), (0, 255, 0))
    d = ImageDraw.Draw(im)
    hip = (X, GROUND - hip_h)
    s, c = math.sin(math.radians(lean)), math.cos(math.radians(lean))
    up = lambda x, y: (hip[0] + x * c + y * s, hip[1] + x * s - y * c)  # 腰を原点に、上体の座標（前, 上）
    sho = up(-4, 104)
    g0 = (sho[0] + grip[0], sho[1] + grip[1])
    t = math.radians(-deg)
    at = lambda x, y=0: (g0[0] + x * math.cos(t) - y * math.sin(t), g0[1] + x * math.sin(t) + y * math.cos(t))
    fore = at(74, 4)
    # 奥の腕と脚、体、頭、銃、手前の腕の順
    s2 = up(20, 100)
    e2 = joint(s2, fore, 58, 56, 1)
    leg(d, (hip[0] + 12, hip[1]), far, PANTS_FAR, BOOT_FAR)
    draw(d, [(s2, e2, 21, 17, COAT_FAR), (e2, fore, 17, 13, COAT_FAR)])
    leg(d, (hip[0] - 8, hip[1]), near, PANTS, BOOT)
    draw(d, [(up(-42, 20), up(-38, 58), 20, 17, WOOD)])  # 腰の後ろの袋
    draw(d, [(up(-2, 90), up(0, 10), 44, 48, COAT), (up(-16, -18), up(18, -18), 33, 31, COAT)])
    head = up(8, 178)
    draw(d, [((head[0] - 8, head[1]), (head[0] + 4, head[1] - 4), 72, 68, HOOD)])
    draw(d, [((head[0] + 40, head[1] - 4), (head[0] + 42, head[1] + 22), 31, 28, (150, 118, 92))])
    draw(d, [((head[0] + 48, head[1] + 26), (head[0] + 60, head[1] + 24), 23, 19, MASK)])
    capsule(d, (head[0] + 52, head[1] - 10), (head[0] + 53, head[1] - 10), 6, 6, LINE)
    draw(d, [(at(-52, 12), at(-6, 2), 13, 9, WOOD), (at(-6), at(62), 10, 10, WOOD), (at(30, -8), at(150, -8), 7, 7, STEEL), (at(4, 4), at(-4, 22), 8, 7, WOOD)])
    draw(d, [(fore, at(82, 2), 14, 13, GLOVE_FAR)])
    hand = at(0, 10)
    e1 = joint(sho, hand, 56, 54, 1)
    draw(d, [(sho, e1, 25, 20, HOOD), (e1, hand, 20, 15, HOOD)])
    draw(d, [(hand, at(6, 8), 15, 14, GLOVE)])
    return im.resize((W, H), Image.LANCZOS)


sheet = Image.new("RGB", (W * 4, H * 2))
for i, p in enumerate(POSES):
    sheet.paste(cell(p), (i % 4 * W, i // 4 * H))
sheet.save("docs/gemini/guide/RAIDER-GUIDE.png")
