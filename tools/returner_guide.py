"""エリア3のボス「カエリビト」の姿勢の見本を作る。使い方: python3 tools/returner_guide.py（要 pillow。リポジトリ直下で実行）"""
import math
from PIL import Image, ImageDraw

SS, W, H, GROUND, ZOOM = 3, 480, 540, 470, 0.88
COAT, COAT_FAR, HOOD, FACE = (92, 104, 118), (56, 64, 74), (108, 120, 134), (70, 62, 58)
PANTS, PANTS_FAR, BOOT, BOOT_FAR = (112, 100, 84), (62, 55, 48), (84, 66, 50), (48, 38, 32)
SKIN, GLOVE_FAR, STEEL, WOOD, LINE = (96, 72, 100), (92, 68, 48), (132, 130, 126), (128, 88, 54), (36, 28, 26)
CRYSTAL = (190, 160, 245)
# 腰, 胸, 頭, 手前の手（異物の爪）, 奥の手（銃）, 手前の足, 奥の足, 銃の角度（上が正）。数は x と、地面からの高さ
MOVE = [
    ((190, 118), (246, 190), (300, 236), (318, 62), (322, 120), (158, 0), (226, 0), -18),   # 1 前かがみで構える
    ((188, 108), (246, 176), (302, 218), (322, 46), (324, 106), (158, 0), (226, 0), -24),   # 2 沈んで息をする
    ((168, 140), (252, 160), (312, 196), (204, 48), (246, 34), (262, 0), (300, 8), -4),   # 3 四つ足の走り：脚を前へ引き寄せる
    ((172, 126), (262, 176), (322, 216), (366, 96), (352, 140), (84, 6), (124, 0), -10),    # 4 後ろ脚で蹴る
    ((170, 180), (264, 190), (328, 220), (404, 176), (384, 206), (56, 132), (84, 160), 0),  # 5 伸びきって宙を飛ぶ
    ((158, 178), (246, 146), (304, 172), (318, 48), (290, 34), (112, 92), (160, 72), -4),   # 6 前の手から着く
    ((166, 104), (270, 128), (336, 146), (148, 66), (176, 140), (54, 24), (122, 0), 172),   # 7 高速移動：地をはう姿勢で、腕を後ろへ流す
    ((150, 92), (186, 176), (236, 222), (290, 46), (272, 170), (262, 0), (118, 0), 24),      # 8 爪を地面に立てて急に止まる
]
ATTACK = [
    ((178, 112), (232, 180), (282, 226), (268, 50), (350, 176), (132, 0), (232, 0), 0),      # 1 片手で銃を向ける
    ((168, 112), (210, 184), (252, 236), (256, 50), (322, 200), (132, 0), (232, 0), 14),     # 2 撃った反動
    ((196, 128), (206, 216), (256, 262), (92, 330), (262, 140), (132, 0), (262, 0), -50),   # 3 爪を振りかぶる
    ((206, 112), (276, 174), (330, 212), (424, 96), (212, 120), (112, 0), (272, 0), -150),  # 4 爪を前へ振り抜く
    ((190, 210), (238, 276), (290, 318), (322, 404), (348, 300), (124, 122), (222, 116), 20),  # 5 跳びかかる（宙）
    ((170, 104), (256, 136), (308, 164), (372, 42), (262, 70), (118, 0), (226, 0), -30),     # 6 爪を地面へ叩きつける
    ((170, 70), (226, 124), (284, 118), (312, 36), (262, 20), (96, 12), (130, 12), -12),    # 7 膝をついて動けない（背中の異物が上を向く）
    ((170, 34), (262, 34), (338, 36), (410, 30), (356, 14), (58, 12), (76, 12), 0),         # 8 うつぶせに倒れた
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


def spike(d, base, deg, size):
    t = math.radians(deg)
    tip = (base[0] + math.cos(t) * size, base[1] - math.sin(t) * size)
    s = (math.sin(t) * 9, math.cos(t) * 9)
    d.polygon([(v[0] * SS, v[1] * SS) for v in ((base[0] + s[0], base[1] + s[1]), tip, (base[0] - s[0], base[1] - s[1]))], fill=CRYSTAL, outline=LINE, width=3 * SS)


def leg(d, hip, foot, cloth, boot):
    a = (foot[0], foot[1] - 13)
    k = joint(hip, a, 64, 62, -1)
    draw(d, [(hip, k, 23, 18, cloth), (k, a, 18, 14, cloth), (((k[0] + a[0]) / 2, (k[1] + a[1]) / 2), a, 15, 13, boot), (a, (a[0] + 25, a[1] + 2), 12, 10, boot)])


def cell(pose):
    hip, chest, head, claw, hand, near, far = ((x, GROUND - y) for x, y in pose[:7])
    im = Image.new("RGB", (W * SS, H * SS), (0, 255, 0))
    d = ImageDraw.Draw(im)
    lying = pose is ATTACK[7]
    # 奥の脚、銃、奥の腕
    leg(d, (hip[0] + 10, hip[1]), far, PANTS_FAR, BOOT_FAR)
    t = math.radians(-pose[7])
    at = lambda x, y=0: (hand[0] + x * math.cos(t) - y * math.sin(t), hand[1] + x * math.sin(t) + y * math.cos(t))
    shoulder = (chest[0] + 8, chest[1] - 2)
    e = joint(shoulder, hand, 56, 54, 1)
    draw(d, [(shoulder, e, 20, 16, COAT_FAR), (e, hand, 16, 12, COAT_FAR)])
    draw(d, [(at(-16, 2), at(34), 9, 9, WOOD), (at(14, -6), at(82, -6), 7, 7, STEEL)])
    draw(d, [(hand, at(5, 4), 14, 13, GLOVE_FAR)])
    leg(d, (hip[0] - 6, hip[1]), near, PANTS, BOOT)
    # 背中の異物、体、頭
    a = math.degrees(math.atan2(hip[1] - chest[1], chest[0] - hip[0]))
    mid = ((hip[0] + chest[0] * 2) / 3, (hip[1] + chest[1] * 2) / 3)
    back = math.radians(a + 90)
    root = (mid[0] + math.cos(back) * 30, mid[1] - math.sin(back) * 30)
    for turn, size in ((48, 46), (-34, 44), (24, 66), (-8, 76)):
        spike(d, root, a + 90 + turn, size)
    draw(d, [(hip, chest, 34, 43, COAT)])
    draw(d, [((head[0] - 8, head[1]), (head[0] + 4, head[1] - 3), 56, 53, HOOD)])
    draw(d, [((head[0] + 32, head[1] + 2), (head[0] + 36, head[1] + 18), 23, 20, FACE)])
    if not lying:
        capsule(d, (head[0] + 40, head[1] - 2), (head[0] + 42, head[1] - 2), 6, 6, CRYSTAL)
    # 手前の腕：異物で太くなった爪
    shoulder = (chest[0] - 8, chest[1] + 4)
    e = joint(shoulder, claw, 74, 74, 1)
    draw(d, [(shoulder, e, 27, 24, HOOD), (e, claw, 26, 30, SKIN)])
    out = math.degrees(math.atan2(e[1] - claw[1], claw[0] - e[0]))
    for turn in (-34, 0, 34):
        s = math.radians(out + turn)
        spike(d, (claw[0] + math.cos(s) * 20, claw[1] - math.sin(s) * 20), out + turn, 34)
    small = im.resize((int(W * ZOOM), int(H * ZOOM)), Image.LANCZOS)  # となりのコマとの間を空ける
    out = Image.new("RGB", (W, H), (0, 255, 0))
    out.paste(small, ((W - small.width) // 2, H - small.height - 20))
    return out


for name, poses in (("MOV", MOVE), ("ATK", ATTACK)):
    sheet = Image.new("RGB", (W * 4, H * 2))
    for i, p in enumerate(poses):
        sheet.paste(cell(p), (i % 4 * W, i // 4 * H))
    sheet.save(f"docs/gemini/guide/RETURNER-{name}.png")
