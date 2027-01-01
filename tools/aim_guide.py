"""両腕を前へ伸ばして拳銃を撃つ姿の見本を作る。両腕と両手で1枚の絵。out/aim.png は今の体と銃に重ねた確認用。
使い方: python3 tools/aim_guide.py（要 pillow, numpy。リポジトリ直下で実行）"""
import json
import math
import sys
from PIL import Image, ImageDraw

sys.path[0:0] = ["tools"]
from carry_guide import DARK, FORE, H, K, LIGHT, SS, UPPER, W, capsule  # noqa: E402
from melee_guide import joint  # noqa: E402

FAR = 62, 72       # 手前の肩から見た奥の肩。下へずらし、手前の腕の下に奥の腕が見えるようにする
# 手前の肩のコマ内の位置, 腕の角度, 銃の角度, 肩から手までの長さ
POSES = [
    ((84, 250), 0, 0, 268),     # 1 まっすぐ
    ((84, 300), 16, 40, 268),   # 2 斜め上。腕は低めに保ち、手首で銃を上げる（銃が顔に重ならない）
    ((84, 340), 32, 65, 268),   # 3 急な上
    ((84, 170), -30, -30, 268),  # 4 斜め下
    ((84, 250), 3, 9, 264),     # 5〜8 撃った瞬間。腕は伸ばしたまま、手と銃だけ跳ね上がる
    ((84, 300), 19, 49, 264),
    ((84, 340), 35, 74, 264),
    ((84, 170), -27, -21, 264),
]


def arms(pose, bg=(0, 0, 0, 0)):
    top, lift, angle, reach = pose
    im = Image.new("RGBA", (W * SS, H * SS), bg)
    d = ImageDraw.Draw(im)
    a = math.radians(-lift)
    hand = top[0] + reach * math.cos(a), top[1] + reach * math.sin(a)
    t = math.radians(-angle)
    on = lambda u, v: (hand[0] + u * math.cos(t) - v * math.sin(t), hand[1] + u * math.sin(t) + v * math.cos(t))  # noqa: E731

    def draw(groups, line):
        for g in groups:
            for grow in (4, 0):
                for p, q, r0, r1, col in g:
                    capsule(d, p, q, r0 + grow, r1 + grow, line if grow else col)

    def arm(root, to, colors, scale):
        sleeve, cuff, glove, line = colors
        elbow, end, _ = joint(root, to, UPPER * scale, FORE * scale, 1)
        at = lambda f: (elbow[0] + (end[0] - elbow[0]) * f, elbow[1] + (end[1] - elbow[1]) * f)  # noqa: E731
        draw([[(root, elbow, 50, 44, sleeve), (elbow, at(0.62), 44, 40, sleeve)], [(at(0.56), at(0.66), 42, 42, cuff)], [(at(0.82), end, 30, 34, glove)]], line)

    c, s = math.cos(a), math.sin(a)
    far = top[0] + FAR[0] * c - FAR[1] * s, top[1] + FAR[0] * s + FAR[1] * c
    low = on(6, 40)
    arm(far, low, DARK, math.dist(far, low) / 266)
    draw([[(on(22, 44 - i * 17), on(52, 36 - i * 17), 11, 10, DARK[2])] for i in range(3)], DARK[3])  # 奥の手の指は、下と前から添える
    arm(top, hand, LIGHT, 1)
    draw([[(on(8, -24), on(64, -26), 12, 10, LIGHT[2])]], LIGHT[3])  # 人さし指は銃に沿わせる
    draw([[(on(14, -2 + i * 17), on(26, -1 + i * 17), 10, 9, LIGHT[2])] for i in range(3)], LIGHT[3])  # 手の甲の側から見た、握った指の付け根。指先は見えない
    return im.resize((W, H), Image.LANCZOS), hand


def preview():
    a = json.load(open("assets/player.json"))
    tex = Image.open("assets/player.webp").convert("RGBA")
    z, n, foot = 4, 130, (36, 122)

    def put(im, spr, pivot, scale, to, deg=0):
        s = spr.resize((max(1, round(spr.width * scale * z)), max(1, round(spr.height * scale * z))), Image.LANCZOS)
        layer = Image.new("RGBA", im.size)
        layer.paste(s, (round((to[0] - pivot[0] * scale) * z), round((to[1] - pivot[1] * scale) * z)))
        im.alpha_composite(layer.rotate(deg, Image.BICUBIC, center=(to[0] * z, to[1] * z)))

    def frame(name):
        x, y, w, h, ax, ay = a["frames"][name]
        return tex.crop((x, y, x + w, y + h)), (ax, ay), 1 / a["density"]

    out = Image.new("RGB", (n * z * 4, n * z * 2))
    for i, pose in enumerate(POSES):
        im = Image.new("RGBA", (n * z, n * z), (150, 146, 134, 255))
        s = foot[0], foot[1] + a["joints"]["PL-A0-ACT.0"]["shoulder"]
        put(im, *frame("PL-A0-ACT.0.bag"), foot)
        put(im, *frame("PL-A0-ACT.0"), foot)
        spr, hand = arms(pose)
        put(im, *frame("W-HG-1"), (s[0] + (hand[0] - pose[0][0]) * K, s[1] + (hand[1] - pose[0][1]) * K), pose[2])
        put(im, spr, pose[0], K, s)
        out.paste(im.convert("RGB"), (i % 4 * n * z, i // 4 * n * z))
    out.save("out/aim.png")


sheet = Image.new("RGB", (W * 4, H * 2))
for i, pose in enumerate(POSES):
    cell = arms(pose, (0, 255, 0, 255))[0].convert("RGB")
    edge = [cell.getpixel(p) for p in [(x, y) for x in range(W) for y in (0, H - 1)] + [(x, y) for y in range(H) for x in (0, W - 1)]]
    assert set(edge) == {(0, 255, 0)}, i + 1  # 腕がコマの端で切れていないか
    sheet.paste(cell, (i % 4 * W, i // 4 * H))
sheet.save("docs/gemini/guide/AIM-GUIDE.png", optimize=True)
preview()
