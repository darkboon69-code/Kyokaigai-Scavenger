"""装填の腕の見本と、動きの確認用アニメを作る。使い方: python3 tools/reload_guide.py（要 pillow。リポジトリ直下で実行）"""
import json
import math
from PIL import Image, ImageDraw

SS, W, H, SHOULDER = 3, 480, 540, (105, 215)
UPPER, FORE, K = 128, 142, 0.1425  # K は PL-A0-ARM と同じ縮小率
SLEEVE, CUFF, GLOVE, LINE = (160, 88, 48), (120, 62, 36), (84, 58, 42), (44, 28, 22)
STEEL, TAPE = (128, 128, 122), (196, 172, 128)
WELL = (243, -28)  # 銃の差し込み口。肩からの位置
# 手の位置, 弾倉の中心と傾き（なければ None）, 見せる時間(ms)
POSES = [
    ((232, 40), ((241, 6), 6), 130),     # 1 弾倉をつかむ
    ((206, 112), ((222, 76), 22), 150),  # 2 引き抜く
    ((122, 178), None, 90),              # 3 手を下ろす
    ((52, 208), None, 200),              # 4 腰の袋に手を入れる
    ((158, 122), ((174, 82), 20), 140),  # 5 新しい弾倉を持ち上げる
    ((240, 30), ((244, -14), 4), 220),     # 6 下から押し込む
    ((172, -62), None, 150),             # 7 上のレバーを引く
]


def capsule(d, p, q, r0, r1, col, g):
    for i in range(41):
        f = i / 40
        x, y, r = p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, r0 + (r1 - r0) * f + g
        d.ellipse([v * SS for v in (x - r, y - r, x + r, y + r)], fill=LINE if g else col)


def magazine(d, c, deg, s=1.0):
    t = math.radians(deg)
    pt = lambda x, y: ((c[0] + (x * math.cos(t) - y * math.sin(t)) * s) * SS, (c[1] + (x * math.sin(t) + y * math.cos(t)) * s) * SS)
    box = lambda x0, y0, x1, y1, col: d.polygon([pt(x0, y0), pt(x1, y0), pt(x1, y1), pt(x0, y1)], fill=col)
    box(-27, -48, 27, 48, LINE)
    box(-23, -44, 23, 44, STEEL)
    box(-23, 4, 23, 24, TAPE)
    box(-14, -58, 16, -46, (190, 140, 70))


def cell(i, bg):
    im = Image.new("RGBA", (W * SS, H * SS), bg)
    d = ImageDraw.Draw(im)
    if i == 7:
        magazine(d, (W / 2, H / 2), 0, 2.4)
        return im.resize((W, H), Image.LANCZOS)
    hand, mag, _ = POSES[i]
    sx, sy = SHOULDER
    h = (sx + hand[0], sy + hand[1])
    n = min(math.hypot(*hand), (UPPER + FORE) * 0.999)
    t = math.atan2(hand[1], hand[0]) + math.acos((UPPER**2 + n**2 - FORE**2) / (2 * UPPER * n))
    elbow = (sx + math.cos(t) * UPPER, sy + math.sin(t) * UPPER)
    dx, dy = (h[0] - elbow[0]) / FORE, (h[1] - elbow[1]) / FORE
    at = lambda f: (elbow[0] + dx * FORE * f, elbow[1] + dy * FORE * f)
    if mag:
        magazine(d, (sx + mag[0][0], sy + mag[0][1]), mag[1])
    for g in (4, 0):
        capsule(d, SHOULDER, elbow, 54, 46, SLEEVE, g)
        capsule(d, elbow, at(0.62), 46, 42, SLEEVE, g)
    for g in (4, 0):
        capsule(d, at(0.6), at(0.7), 44, 44, CUFF, g)
    for g in (4, 0):
        capsule(d, at(0.86), h, 31, 34, GLOVE, g)
    if mag:  # 弾倉の手前にかかる親指
        for g in (3, 0):
            capsule(d, (h[0] - 8, h[1] - 6), (h[0] + 14, h[1] - 28), 12, 10, GLOVE, g)
    return im.resize((W, H), Image.LANCZOS)


def preview():
    a = json.load(open("assets/player.json"))
    tex = Image.open("assets/player.webp").convert("RGBA")
    D, Z = a["density"], 4
    size = (150 * Z, 150 * Z)
    foot = (55, 140)
    sh = a["joints"]["PL-A0-ACT.0"]["shoulder"]

    def put(im, spr, pivot, scale, to, deg=0):
        s = spr.resize((max(1, round(spr.width * scale * Z)), max(1, round(spr.height * scale * Z))), Image.LANCZOS)
        px, py = pivot[0] * scale * Z, pivot[1] * scale * Z
        layer = Image.new("RGBA", size)
        o = (round(to[0] * Z - px), round(to[1] * Z - py))
        layer.paste(s, o)
        im.alpha_composite(layer.rotate(deg, Image.BICUBIC, center=(to[0] * Z, to[1] * Z)))

    def frame(name):
        x, y, w, h, ax, ay = a["frames"][name]
        return tex.crop((x, y, x + w, y + h)), (ax, ay), 1 / D

    def shot(arm, tilt, grip, near):
        im = Image.new("RGBA", size, (150, 146, 134, 255))
        s = (foot[0], foot[1] + sh)
        put(im, *frame("PL-A0-ARM.far2"), (s[0] + a["suits"]["PL-A0"]["farOffset"], s[1]), 0)
        put(im, *frame("PL-A0-ACT.0"), foot)
        put(im, *frame("W-HG-1"), (s[0] + grip[0], s[1] + grip[1]), tilt)
        if near:
            put(im, *frame("PL-A0-ARM.near1"), s)
        else:
            put(im, arm, SHOULDER, K, s)
        return im.convert("RGB")

    aim = shot(None, 0, a["suits"]["PL-A0"]["hand"]["near1"], True)
    out, ms = [aim], [700]
    for i, (_, _, t) in enumerate(POSES):
        out.append(shot(cell(i, (0, 0, 0, 0)), 14 if i < 6 else 6, (15, 5), False))
        ms.append(t)
    out[0].save("out/reload.gif", save_all=True, append_images=out[1:], duration=ms, loop=0)
    strip = Image.new("RGB", (size[0] * 4, size[1] * 2))
    for i, f in enumerate(out):
        strip.paste(f, (i % 4 * size[0], i // 4 * size[1]))
    strip.save("out/reload.png")


sheet = Image.new("RGB", (W * 4, H * 2))
for i in range(8):
    sheet.paste(cell(i, (0, 255, 0, 255)).convert("RGB"), (i % 4 * W, i // 4 * H))
sheet.save("docs/gemini/guide/RELOAD-GUIDE.png")
preview()
