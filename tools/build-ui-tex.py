"""拠点の画面に使う、紙とテープの絵を src/ui/tex/ に作る。使い方: python3 tools/build-ui-tex.py"""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

rng = np.random.default_rng(4)


def noise(w, h, cell, seed=None):
    """なめらかなむら（0〜1）"""
    g = (np.random.default_rng(seed) if seed is not None else rng).random((max(2, h // cell + 2), max(2, w // cell + 2)))
    return np.asarray(Image.fromarray((g * 255).astype("uint8")).resize((w, h), Image.BICUBIC)) / 255


def wander(n, step, amp):
    """ちぎれた縁の、ふぞろいな線"""
    k = np.interp(np.arange(n), np.arange(0, n + step, step), rng.normal(0, 1, len(np.arange(0, n + step, step))))
    f = np.interp(np.arange(n), np.arange(0, n + 5, 5), rng.normal(0, 1, len(np.arange(0, n + 5, 5))))
    return k * amp + f * amp * 0.35


def save(name, rgb, a, q=82):
    im = np.dstack([np.clip(rgb, 0, 255), np.clip(a, 0, 1) * 255]).astype("uint8")
    Image.fromarray(im, "RGBA").save(f"src/ui/tex/{name}.webp", quality=q, method=6, alpha_quality=90)


def paper(name, W, H, base, seed):
    """リングノートから破り取った方眼紙。左に穴、下はちぎれている"""
    yy, xx = np.mgrid[0:H, 0:W]
    v = np.ones((H, W)) + (noise(W, H, 300, seed) - 0.5) * 0.07 + (noise(W, H, 40, seed + 1) - 0.5) * 0.03 + (rng.random((H, W)) - 0.5) * 0.04
    for at, k in ((H * 0.47, 1), (H * 0.49, 0.35)):  # 折り目
        dist = yy - at - (noise(W, H, 120, seed + 9) - 0.5) * 7
        v += k * (-0.09 * np.exp(-((dist / 1.5) ** 2)) + 0.05 * np.exp(-(((dist - 4) / 3) ** 2)) - 0.03 * np.exp(-np.abs(dist) / 40))
    rgb = np.array(base, float)[None, None] * v[..., None]
    fade = 0.35 + 0.65 * noise(W, H, 160, seed + 2)  # 印刷のかすれ
    grid = (((xx - 70) % 30 < 1.6) & (xx > 66)) | ((yy - 22) % 30 < 1.6)
    rgb *= 1 - (grid * fade * 0.2)[..., None] * np.array([1, 0.55, 0.5])
    edge = np.minimum(W - 1 - xx, np.minimum(yy, H - 1 - yy)).astype(float)
    rgb *= 1 - (np.exp(-edge / 30) * noise(W, H, 90, seed + 3) * 0.28)[..., None]
    for cx, cy, r, k in ((W * 0.93, H * 0.9, 84, 0.34),):  # 飲み物の輪じみ
        dist = np.hypot(xx - cx, yy - cy) - r - (noise(W, H, 70, seed + 5) - 0.5) * 7
        ring = (np.exp(-((dist / 3) ** 2)) * (0.2 + noise(W, H, 50, seed + 6)) + 0.1 * (dist < 0)) * k
        rgb *= 1 - ring[..., None] * np.array([0.45, 0.62, 0.8])
    R, T, B = 4 + np.abs(wander(H, 200, 0.8)), 4 + np.abs(wander(W, 200, 0.8)), 10 + np.abs(wander(W, 46, 4.5))
    cut = np.minimum(np.minimum(xx - 5.0, W - 1 - xx - R[:, None]), np.minimum(yy - T[None], H - 1 - yy - B[None]))
    cut = np.minimum(cut, (W - xx) + (yy * 0.7) - 46 - wander(W, 22, 2.5)[None])  # 右上の角は折れて取れた
    for i, cy in enumerate(range(34, H - 20, 44)):  # リングの穴。いくつかは端まで破れている
        hole = np.hypot(xx - 30, yy - cy) - 9
        cut = np.minimum(cut, hole)
        if rng.random() < 0.72:
            cut = np.minimum(cut, np.maximum(np.abs(yy - cy - (30 - xx) * rng.uniform(-0.5, 0.5)) - rng.uniform(2, 6) - noise(W, H, 6, seed + i) * 3, xx - 30))
    rim = np.clip(1 - cut / 4, 0, 1)[..., None] * (yy > H - 40)[..., None]
    rgb = rgb * (1 - rim * 0.6) + np.array([244, 242, 234]) * rim * 0.6
    save(name, rgb, np.clip(cut + 0.5, 0, 1))


def tape(name, W, H, base, weave, alpha):
    """両端を手でちぎったテープ"""
    yy, xx = np.mgrid[0:H, 0:W]
    v = 1 + (noise(W, H, 50) - 0.5) * 0.14 + (rng.random((H, W)) - 0.5) * 0.05
    if weave:  # 布テープの織り目と、かすれ
        v += 0.05 * np.sin(xx * 2 * np.pi / 4) * np.sin(yy * 2 * np.pi / 4)
        v += (noise(W, H, 9) > 0.84) * 0.04
    else:  # 紙テープの、縦の細かいしわ
        creep = np.repeat(np.convolve(rng.normal(0, 1, W + 4), np.ones(5) / 5, "valid")[None], H, 0)
        v += creep * 0.035 * (0.3 + noise(W, H, 26)) + (noise(W, H, 5) - 0.5) * 0.06
    for _ in range(3):  # 貼ったときのしわ
        x = rng.uniform(0.15, 0.85) * W
        dist = xx - x - (yy - H / 2) * rng.uniform(-0.5, 0.5)
        v += 0.09 * np.exp(-((dist / 1.5) ** 2)) - 0.08 * np.exp(-(((dist - 3) / 2) ** 2))
    v += 0.05 * (yy < 4) - 0.1 * (yy > H - 5)
    teeth = lambda: 7 + 6 * np.abs((np.arange(H) * rng.uniform(0.075, 0.095) + rng.random()) % 1 * 2 - 1) + wander(H, 9, 2.2)
    top, bot = 2 + np.abs(wander(W, 60, 0.8)), 2 + np.abs(wander(W, 60, 0.8))
    cut = np.minimum(np.minimum(xx - teeth()[:, None], W - 1 - xx - teeth()[:, None]), np.minimum(yy - top[None], H - 1 - yy - bot[None]))
    save(name, np.array(base, float)[None, None] * v[..., None], np.clip(cut + 0.5, 0, 1) * alpha, 86)


paper("paper", 1520, 720, (212, 208, 189), 11)
tape("tape", 420, 92, (222, 205, 156), False, 0.96)
tape("tape-red", 420, 92, (164, 58, 42), True, 1)


def pen(name, W, H, strokes, color, dry, seed, under=None):
    """ペンや塗料で引いた線。strokes は (点の列, 太さの列) の並び。筆圧で太さが変わり、ところどころかすれる"""
    a = np.zeros((H, W))
    for pts, wide in strokes:
        pts, wide = np.array(pts, float), np.array(wide, float)
        im = Image.new("L", (W * 3, H * 3))
        d = ImageDraw.Draw(im)
        for (x, y), r in zip(pts * 3, wide * 1.5):
            d.ellipse((x - r, y - r, x + r, y + r), fill=255)
        ink = np.asarray(im.resize((W, H), Image.LANCZOS)) / 255
        a = a + ink * (1 - a) * 0.86  # 重なった所は濃くなる
    grain = noise(W, H, 3, seed) * 0.6 + noise(W, H, 9, seed + 1) * 0.4
    a = a * np.clip(1 - dry * np.clip((grain - 0.52) * 5, 0, 1), 0, 1)
    shade = 1 + (noise(W, H, 30, seed + 2) - 0.5) * 0.25
    rgb = np.array(color, float)[None, None] * shade[..., None]
    if under is not None:  # 下に敷く、すすけた色
        ua = under * (1 - a)
        out = a + ua
        rgb = (rgb * a[..., None] + np.array([17, 16, 14.0]) * ua[..., None]) / np.maximum(out, 1e-4)[..., None]
        a = out
    save(name, rgb, a, 84)


def loop(W, H, turns, start, w, seed, drift=0.07, pad=0.09):
    """ひと筆で囲んだ、いびつな輪。行き過ぎた終わりは少し外へ逃げる"""
    r = np.random.default_rng(seed)
    t = np.linspace(0, 1, 900)
    ang = start + t * turns * 2 * np.pi
    wob = sum(r.normal(0, 0.016) * np.sin(ang * f / 2 + r.uniform(0, 6.3)) for f in (1, 2, 3, 5))
    k = 1 - pad - drift * (1 - t) + wob + 0.05 * np.clip((t - 0.93) / 0.07, 0, 1) ** 2
    tilt = r.uniform(-0.07, 0.07)
    x, y = np.cos(ang) * k, np.sin(ang) * k
    press = w * (0.72 + 0.3 * np.sin(ang + r.uniform(0, 6.3)) + 0.12 * np.sin(ang * 3.1))
    press *= np.clip(t / 0.03, 0.4, 1) * np.clip((1 - t) / 0.1, 0.18, 1)
    return np.stack([W / 2 + (x + y * tilt) * W / 2, H / 2 + (y + x * tilt * 0.6) * H / 2], 1), np.maximum(press, w * 0.35)


def dash(x0, y0, x1, y1, w, seed, bow=0.0, amp=1.2, taper=0.5):
    """手で引いた線"""
    r = np.random.default_rng(seed)
    t = np.linspace(0, 1, 900)
    n = np.array([y0 - y1, x1 - x0], float) / max(1, np.hypot(x1 - x0, y1 - y0))
    off = bow * np.sin(t * np.pi) + sum(r.normal(0, amp) / f * np.sin(t * 2.4 * f * np.pi + r.uniform(0, 6.3)) for f in (1, 2, 4))
    p = np.stack([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t], 1) + n[None] * off[:, None]
    return p, w * (1 - taper * t**2) * (0.9 + 0.18 * np.sin(t * 9 + r.uniform(0, 6)))


RED, CHALK, INK, AMBER = (196, 32, 26), (233, 226, 208), (40, 36, 31), (240, 178, 84)
# 赤ペン
pen("red-a", 220, 220, [loop(220, 220, 1.22, -2.3, 11, 21)], RED, 0.55, 31)
pen("red-b", 220, 220, [loop(220, 220, 1.36, -1.5, 10.5, 25, 0.1)], RED, 0.55, 32)
pen("red-wide", 480, 170, [loop(480, 170, 1.24, -2.6, 13, 22, 0.1)], RED, 0.55, 33)
pen("red-wide2", 480, 170, [loop(480, 170, 1.2, 2.7, 13, 27, 0.12)], RED, 0.55, 34)
pen("red-bang", 70, 130, [dash(44, 10, 33, 84, 15, 5, 2, 1, 0.55), dash(28, 108, 31, 113, 14, 6, 0, 0.5, 0.2)], RED, 0.4, 35)
pen("red-tick", 140, 130, [(np.concatenate([dash(14, 66, 48, 112, 10, 7, -3, 1, -0.4)[0], dash(48, 112, 128, 12, 13, 8, 9, 1, 0.7)[0]]), np.concatenate([dash(14, 66, 48, 112, 10, 7, -3, 1, -0.4)[1], dash(48, 112, 128, 12, 13, 8, 9, 1, 0.7)[1]]))], RED, 0.45, 36)
pen("red-strike", 420, 40, [dash(6, 23, 414, 17, 7, 9, 3, 3, 0.45)], RED, 0.6, 37)
pen("red-under", 420, 40, [dash(6, 12, 412, 9, 7, 10, 3, 2.5, 0.4), dash(36, 27, 372, 23, 6, 11, -2, 2.5, 0.6)], RED, 0.6, 38)
# 黒いペンと鉛筆
pen("ink-under", 420, 36, [dash(5, 11, 414, 8, 7, 12, 3, 2.5, 0.45), dash(50, 25, 356, 21, 5, 13, -2, 2, 0.6)], INK, 0.5, 39)
pen("pencil-rule", 900, 16, [dash(4, 8, 896, 8, 4, 14, 0, 2.2, 0.2)], (82, 78, 68), 0.5, 40)
pen("pencil-ring", 200, 200, [loop(200, 200, 1.15, -2, 4.2, 23, 0.06)], (98, 93, 82), 0.9, 41)
pen("pencil-wide", 300, 130, [loop(300, 130, 1.15, -2.4, 4.6, 29, 0.08)], (70, 66, 57), 0.7, 42)


# 探索中の操作。すすけたレンズに、白い塗料で描いた輪
def smear(W, H, seed, k=0.56):
    yy, xx = np.mgrid[0:H, 0:W]
    d = np.hypot((xx - W / 2) / (W / 2), (yy - H / 2) / (H / 2)) + (noise(W, H, 24, seed) - 0.5) * 0.14
    return np.clip((0.9 - d) * 9, 0, 1) * (k + (noise(W, H, 18, seed + 1) - 0.5) * 0.3)


pen("pad-a", 228, 228, [loop(228, 228, 1.14, -2.2, 10, 51, 0.05)], CHALK, 0.85, 61, smear(228, 228, 71))
pen("pad-b", 228, 228, [loop(228, 228, 1.2, 1.1, 10, 52, 0.06)], CHALK, 0.85, 62, smear(228, 228, 73))
pen("pad-red", 260, 260, [loop(260, 260, 1.3, -2.4, 15, 53, 0.07)], (206, 62, 42), 0.8, 63, smear(260, 260, 75, 0.62))
pen("pad-amber", 228, 228, [loop(228, 228, 1.22, -1.9, 12, 54, 0.06)], AMBER, 0.8, 64, smear(228, 228, 77))
pen("pad-hold", 260, 260, [loop(260, 260, 1.04, -1.57, 20, 55, 0.01, 0.1)], (255, 255, 255), 0.6, 65)
scrawl = [dash(54 + i * 3, 74 + i * 19, 172 - i * 2, 46 + i * 19, 15, 80 + i, 3, 2, 0.3) for i in range(6)]
pen("pad-on", 228, 228, scrawl, AMBER, 0.75, 66)
pen("stick", 300, 300, [loop(300, 300, 1.16, 0.6, 9, 56, 0.04)], CHALK, 1.0, 67, smear(300, 300, 79, 0.3))
yy, xx = np.mgrid[0:140, 0:140]
blob = np.clip((0.86 - np.hypot(xx - 70, yy - 70) / 70 - (noise(140, 140, 20, 90) - 0.5) * 0.2) * 9, 0, 1) * (0.5 + 0.5 * noise(140, 140, 5, 91))
save("knob", np.ones((140, 140, 3)) * np.array(CHALK), blob * 0.8)


def brush(name, color, seed, alpha, dry):
    """刷毛でひと塗りした帯。体力などの目盛りに使う"""
    W, H = 480, 56
    yy, xx = np.mgrid[0:H, 0:W]
    top, bottom = 7 + np.abs(wander(W, 60, 2)), 7 + np.abs(wander(W, 60, 2))
    left, right = 4 + np.abs(wander(H, 7, 5)), 4 + np.abs(wander(H, 7, 9))
    cut = np.minimum(np.minimum(yy - top[None], H - 1 - yy - bottom[None]), np.minimum(xx - left[:, None], W - 1 - xx - right[:, None]))
    hair = np.repeat(np.random.default_rng(seed).random((H // 2, 1)), 2, 0) * 0.6 + np.asarray(Image.fromarray((np.random.default_rng(seed + 1).random((H // 2, 9)) * 255).astype("uint8")).resize((W, H), Image.BICUBIC)) / 255 * 0.7
    a = np.clip(cut / 2 + 0.5, 0, 1) * (1 - dry * np.clip((hair - 0.72) * 3, 0, 1)) * alpha
    save(name, np.array(color, float)[None, None] * (0.78 + hair * 0.34)[..., None], a)


brush("bar-back", (20, 18, 16), 101, 0.8, 0.25)
brush("bar-red", (201, 56, 38), 103, 1, 0.55)
brush("bar-pale", (214, 196, 128), 105, 0.95, 0.6)

# 左上の目盛りの下に敷く、すすけた汚れ
save("soot", np.ones((120, 420, 3)) * np.array([16, 15, 13.0]), smear(420, 120, 121, 0.62))

# 絵記号や字に重ねて抜く、塗料のかすれ
g = noise(160, 160, 3, 111) * 0.55 + noise(160, 160, 11, 112) * 0.45
save("grain", np.zeros((160, 160, 3)), 1 - 0.75 * np.clip((g - 0.6) * 6, 0, 1))
