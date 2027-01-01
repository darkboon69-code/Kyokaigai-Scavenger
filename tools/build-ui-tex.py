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
