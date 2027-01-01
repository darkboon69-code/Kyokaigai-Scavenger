"""拳銃を下ろして両手で持つ腕の見本を作る。out/twohand.png は今の体に重ねた確認用、out/twohand.gif は走りの確認用。
使い方: python3 tools/twohand_guide.py（要 pillow, numpy。リポジトリ直下で実行）"""
import json
import math
import sys
from PIL import Image, ImageDraw

sys.path[0:0] = ["tools"]
from carry_guide import DARK, FORE, H, K, LIGHT, SS, UPPER, W, capsule  # noqa: E402
from melee_guide import joint  # noqa: E402

APART = 98      # 手前と奥の肩の間（腕の絵の単位）
TOP = (180, 130)  # コマの中の肩の位置
GRIP = (148, -24)  # 銃を握る手から見た、前側をつかむ手の位置（銃に沿って、銃の下へ）
# 手前の肩から見た銃を握る手, 銃の角度
HANDS = [
    ((92, 150), -36),  # 1 立つ
    ((78, 160), -40),  # 2 走る：着地して沈む
    ((74, 142), -34),  # 3 走る：引き寄せる
    ((114, 126), -24),  # 4 走る：浮いて前へ上がる
]


def arm(target, far, angle=0, bg=(0, 0, 0, 0)):
    sleeve, cuff, glove, line = DARK if far else LIGHT
    im = Image.new("RGBA", (W * SS, H * SS), bg)
    d = ImageDraw.Draw(im)
    elbow, hand, short = joint(TOP, (TOP[0] + target[0], TOP[1] + target[1]), UPPER, FORE, 1)
    assert short < 1, target
    u = (hand[0] - elbow[0]) / FORE, (hand[1] - elbow[1]) / FORE
    at = lambda f, side=0: (elbow[0] + u[0] * FORE * f - u[1] * side, elbow[1] + u[1] * FORE * f + u[0] * side)  # noqa: E731
    groups = [[(TOP, elbow, 54, 46, sleeve), (elbow, at(0.62), 46, 42, sleeve)], [(at(0.6), at(0.7), 44, 44, cuff)]]
    if far:  # 銃の前側をつかむ、閉じた手
        groups += [[(at(0.86), hand, 31, 36, glove)]]
    else:
        t = math.radians(-angle)  # 人さし指は銃に沿わせる
        tip = lambda a, b: (hand[0] + a * math.cos(t) - b * math.sin(t), hand[1] + a * math.sin(t) + b * math.cos(t))  # noqa: E731
        groups += [[(at(0.86), hand, 31, 36, glove)], [(tip(10, -20), tip(60, -22), 12, 10, glove)]]
    for g in groups:
        for grow in (4, 0):
            for p, q, r0, r1, col in g:
                capsule(d, p, q, r0 + grow, r1 + grow, line if grow else col)
    return im.resize((W, H), Image.LANCZOS)


def far_of(i):
    (x, y), angle = HANDS[i]
    t, (along, under) = math.radians(-angle), GRIP
    return x - APART + along * math.cos(t) - under * math.sin(t), y + along * math.sin(t) + under * math.cos(t)


def preview():
    a = json.load(open("assets/player.json"))
    tex = Image.open("assets/player.webp").convert("RGBA")
    z, n, foot = 3, 150, (62, 138)

    def put(im, spr, pivot, scale, to, deg=0):
        s = spr.resize((max(1, round(spr.width * scale * z)), max(1, round(spr.height * scale * z))), Image.LANCZOS)
        layer = Image.new("RGBA", im.size)
        layer.paste(s, (round((to[0] - pivot[0] * scale) * z), round((to[1] - pivot[1] * scale) * z)))
        im.alpha_composite(layer.rotate(deg, Image.BICUBIC, center=(to[0] * z, to[1] * z)))

    def frame(name):
        x, y, w, h, ax, ay = a["frames"][name]
        return tex.crop((x, y, x + w, y + h)), (ax, ay), 1 / a["density"]

    def shot(pose, i):
        im = Image.new("RGBA", (n * z, n * z), (150, 146, 134, 255))
        s = foot[0], foot[1] + a["joints"][f"PL-A0-{pose}"]["shoulder"]
        (hx, hy), angle = HANDS[i]
        put(im, arm(far_of(i), True), TOP, K, (s[0] + APART * K, s[1]))
        put(im, *frame(f"PL-A0-{pose}.bag"), foot)
        put(im, *frame(f"PL-A0-{pose}"), foot)
        put(im, *frame("W-HG-1"), (s[0] + hx * K, s[1] + hy * K), angle)
        fist, (fx, fy) = arm(far_of(i), True), (TOP[0] + far_of(i)[0], TOP[1] + far_of(i)[1])
        mask = Image.new("L", fist.size)
        ImageDraw.Draw(mask).ellipse((fx - 42, fy - 42, fx + 42, fy + 42), fill=255)
        put(im, Image.composite(fist, Image.new("RGBA", fist.size), mask), TOP, K, (s[0] + APART * K, s[1]))
        put(im, arm(HANDS[i][0], False, angle), TOP, K, s)
        return im.convert("RGB")

    order = [1, 2, 2, 2, 3, 3] * 2
    runs = [shot(f"RUN.{i:02}", order[i]) for i in range(12)]
    shots = [shot("ACT.0", 0), runs[0], runs[2], runs[4], shot("ACT.2", 3), runs[6], runs[8], runs[10]]
    out = Image.new("RGB", (n * z * 4, n * z * 2))
    for i, f in enumerate(shots):
        out.paste(f, (i % 4 * n * z, i // 4 * n * z))
    out.save("out/twohand.png")
    seq = [f.quantize(128, dither=0) for f in runs]
    seq[0].save("out/twohand.gif", save_all=True, append_images=seq[1:], duration=60, loop=0)


sheet = Image.new("RGB", (W * 4, H * 2))
for i, (hand, angle) in enumerate(HANDS):
    for far in (False, True):
        sheet.paste(arm(far_of(i) if far else hand, far, angle, (0, 255, 0, 255)).convert("RGB"), (i * W, far * H))
sheet.save("docs/gemini/guide/TWOHAND-GUIDE.png", optimize=True)
preview()
