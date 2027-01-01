"""散弾のアイコンの下書きを描く。本番の絵 assets-raw/IC-AMM-SG.png を置けば、そちらが使われる。"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

K, N = 4, 256
OUT = Path(__file__).parent.parent / "assets-raw/draft/IC-AMM-SG.png"


def tube(w, h, stops, y0=0, r=0):
    """左から光が当たった円筒。stops は (高さの割合, 色) で、下ほど後の色"""
    im = Image.new("RGBA", (w, h))
    px = im.load()
    for x in range(w):
        u = x / (w - 1)
        light = 0.45 + 0.75 * max(0, 1 - abs(u - 0.3) / 0.45) - 0.25 * max(0, u - 0.75)
        for y in range(h):
            c = next(c for t, c in reversed(stops) if y / h >= t)
            grain = 0.94 + 0.06 * (((x * 7 + y * 13) % 11) / 10)
            px[x, y] = (*[min(255, int(v * light * grain)) for v in c], 255)
    mask = Image.new("L", (w, h))
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, w - 1, h - 1), r, fill=255)
    im.putalpha(mask)
    return im


def shell():
    w, h = 62 * K, 150 * K
    im = Image.new("RGBA", (w + 12 * K, h + 8 * K))
    im.alpha_composite(tube(w, 112 * K, [(0, (150, 52, 40)), (0.1, (176, 60, 44))], r=9 * K), (6 * K, 0))
    d = ImageDraw.Draw(im)
    d.line((12 * K, 13 * K, w, 13 * K), fill=(84, 28, 24, 255), width=3 * K)  # 口を折った跡
    for x in (20, 34, 50):
        d.line((x * K, 2 * K, x * K, 12 * K), fill=(104, 34, 28, 255), width=2 * K)
    for box in ((16, 52, 30, 56), (40, 70, 56, 73), (22, 84, 27, 92)):  # すれ傷
        d.rectangle([v * K for v in box], fill=(206, 112, 92, 255))
    im.alpha_composite(tube(w, 42 * K, [(0, (206, 160, 76)), (0.3, (186, 140, 62)), (0.36, (150, 110, 48)), (0.42, (196, 150, 70))], r=3 * K), (6 * K, 100 * K))
    im.alpha_composite(tube(w + 12 * K, 13 * K, [(0, (190, 144, 66))], r=4 * K), (0, 138 * K))
    return im


def outline(im):
    pad = Image.new("RGBA", (im.width + 24, im.height + 24))
    pad.alpha_composite(im, (12, 12))
    edge = pad.getchannel("A").filter(ImageFilter.MaxFilter(17))
    out = Image.new("RGBA", pad.size, (34, 26, 22, 255))
    out.putalpha(edge)
    out.alpha_composite(pad)
    return out


art = Image.new("RGBA", (N * K, N * K))
for angle, x, y in ((-24, 166, 118), (14, 92, 136)):
    one = outline(shell()).rotate(angle, expand=True, resample=Image.BICUBIC)
    art.alpha_composite(one, (x * K - one.width // 2, y * K - one.height // 2))
art = art.resize((N, N), Image.LANCZOS)
alpha = art.getchannel("A").point(lambda v: 255 if v > 127 else 0)
back = Image.new("RGB", (N, N), (0, 255, 0))
back.paste(art.convert("RGB"), mask=alpha)
back.save(OUT, optimize=True)
