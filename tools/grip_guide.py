"""拳銃の握りを両手で包んで持つ腕の見本を作る。out/grip.png は今の体と銃に重ねた確認用。
使い方: python3 tools/grip_guide.py（要 pillow, numpy。リポジトリ直下で実行）"""
import json
import math
import sys
from PIL import Image, ImageDraw

sys.path[0:0] = ["tools"]
from carry_guide import DARK, FORE, H, K, LIGHT, SS, UPPER, W, capsule  # noqa: E402
from melee_guide import joint  # noqa: E402

APART = 138       # 手前と奥の肩の間（腕の絵の単位）。両腕が見えるよう、奥の肩はコートの前端へ寄せる
TOPS = (130, 250), (200, 250)  # コマの中の肩の位置（手前の腕、奥の腕）
# 手前の肩から見た握りの位置, 銃の角度, 確認用の体のコマ
POSES = [
    ((244, 34), 0, "ACT.0"),      # 1 まっすぐ構える
    ((236, -62), 40, "ACT.0"),   # 2 斜め上を狙う
    ((176, 160), -38, "ACT.0"),   # 3 下ろして立つ
    ((204, 128), -26, "RUN.02"),  # 4 下ろして走る
]


def arm(target, angle, far, bg=(0, 0, 0, 0)):
    """手前は両手を重ねた形まで、奥は軽く握った手まで描く"""
    sleeve, cuff, glove, line = DARK if far else LIGHT
    top = TOPS[far]
    im = Image.new("RGBA", (W * SS, H * SS), bg)
    d = ImageDraw.Draw(im)
    elbow, hand, short = joint(top, (top[0] + target[0], top[1] + target[1]), UPPER, FORE, 1)
    assert short < 1, target
    u = (hand[0] - elbow[0]) / FORE, (hand[1] - elbow[1]) / FORE
    at = lambda f: (elbow[0] + u[0] * FORE * f, elbow[1] + u[1] * FORE * f)  # noqa: E731
    t = math.radians(-angle)
    on = lambda a, b: (hand[0] + a * math.cos(t) - b * math.sin(t), hand[1] + a * math.sin(t) + b * math.cos(t))  # noqa: E731
    groups = [[(top, elbow, 54, 46, sleeve), (elbow, at(0.62), 46, 42, sleeve)], [(at(0.58), at(0.66), 44, 44, cuff)], [(at(0.84), hand, 30, 36, glove)]]
    if not far:
        groups += [[(on(8, -24), on(62, -26), 12, 10, glove)]]  # 人さし指は銃に沿わせる
        groups += [[(on(38 - i * 4, 0 + i * 21), on(8 - i * 4, 4 + i * 21), 12, 11, DARK[2])] for i in range(3)]  # 奥の手の指が、前から回り込んで重なる
    for g in groups:
        for grow in (4, 0):
            for p, q, r0, r1, col in g:
                capsule(d, p, q, r0 + grow, r1 + grow, line if grow else col)
    return im.resize((W, H), Image.LANCZOS)


def preview():
    a = json.load(open("assets/player.json"))
    tex = Image.open("assets/player.webp").convert("RGBA")
    z, n, foot = 4, 170, (62, 150)

    def put(im, spr, pivot, scale, to, deg=0):
        s = spr.resize((max(1, round(spr.width * scale * z)), max(1, round(spr.height * scale * z))), Image.LANCZOS)
        layer = Image.new("RGBA", im.size)
        layer.paste(s, (round((to[0] - pivot[0] * scale) * z), round((to[1] - pivot[1] * scale) * z)))
        im.alpha_composite(layer.rotate(deg, Image.BICUBIC, center=(to[0] * z, to[1] * z)))

    def frame(name):
        x, y, w, h, ax, ay = a["frames"][name]
        return tex.crop((x, y, x + w, y + h)), (ax, ay), 1 / a["density"]

    out = Image.new("RGB", (n * z * 2, n * z * 2))
    for i, ((hx, hy), angle, pose) in enumerate(POSES):
        im = Image.new("RGBA", (n * z, n * z), (150, 146, 134, 255))
        s = foot[0], foot[1] + a["joints"][f"PL-A0-{pose}"]["shoulder"]
        put(im, *frame(f"PL-A0-{pose}.bag"), foot)
        put(im, *frame(f"PL-A0-{pose}"), foot)
        far = arm((hx - APART, hy), angle, True)  # 奥の腕は胸の前を通るので、体の手前に重ねる。肩の丸みは首巻きの下に隠す
        ImageDraw.Draw(far).rectangle((0, 0, W, TOPS[1][1] - 22), fill=(0, 0, 0, 0)) if hy > 0 else None
        put(im, far, TOPS[1], K, (s[0] + APART * K, s[1]))
        put(im, *frame("W-HG-1"), (s[0] + hx * K, s[1] + hy * K), angle)
        put(im, arm((hx, hy), angle, False), TOPS[0], K, s)
        out.paste(im.convert("RGB"), (i % 2 * n * z, i // 2 * n * z))
    out.save("out/grip.png")


sheet = Image.new("RGB", (W * 4, H * 2))
for i, ((hx, hy), angle, _) in enumerate(POSES):
    for far in (False, True):
        sheet.paste(arm((hx - APART if far else hx, hy), angle, far, (0, 255, 0, 255)).convert("RGB"), (i * W, far * H))
for x in range(W, W * 4, W):  # 腕がコマの端で切れていないか
    assert all(sheet.getpixel((x + k, y)) == (0, 255, 0) for k in (-1, 0) for y in range(H * 2)), x
sheet.save("docs/gemini/guide/GRIP-GUIDE.png", optimize=True)
preview()
