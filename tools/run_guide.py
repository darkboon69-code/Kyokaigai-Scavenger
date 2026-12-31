"""走りの見本画像を作る。原画の上半身に、計算で動かした簡単な脚を付ける。
使い方: python3 tools/run_guide.py（要 pillow, numpy。リポジトリ直下で実行）"""
import math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SS, S, CELL = 3, 1.2, 512            # 描画時の拡大、原画からの倍率、1コマの大きさ
THIGH, SHIN = 60, 58
# 片足が着いてから、反対の足が着くまでの6ポーズ
# 腰の高さ, 着いている足(前後, 高さ, つま先の傾き), 振り出す足(前後, 高さ, つま先の傾き)
POSES = [
    (112, (60, 15, 18), (-84, 78, -78)),   # 1 接地
    (104, (30, 12, 0), (-58, 88, -88)),    # 2 沈み込み
    (109, (-2, 12, 0), (-8, 74, -52)),     # 3 通過
    (117, (-36, 17, -18), (42, 62, -18)),  # 4 蹴り出し
    (123, (-69, 32, -48), (72, 52, 4)),    # 5 離地
    (124, (-86, 58, -66), (76, 32, 14)),   # 6 滞空
]
NEAR = ((122, 104, 82), (138, 96, 62), (40, 28, 24))
FAR = ((66, 57, 50), (74, 52, 40), (26, 20, 18))


def upper_body():
    n = np.array(Image.open("docs/gemini/guide/RUN-BODY-A0.png").convert("RGB")).astype(float)[0:378, 672:1008]
    m = np.maximum(n[..., 0], n[..., 2])
    a = np.clip((100 - (n[..., 1] - m)) / 70, 0, 1)
    n[..., 1] = np.minimum(n[..., 1], m + 4)
    y, x = np.mgrid[:378, :336]
    coat = (n[..., 0] - n[..., 2] > 52) & (y < 292) & (x < 166)
    m = Image.fromarray(coat.astype("uint8") * 255).filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.MinFilter(9))
    a[(y > 258) & (np.array(m) == 0)] = 0
    return Image.fromarray(np.dstack([n, a * 255]).astype("uint8"), "RGBA")


def leg(d, hip, foot, colors, ground):
    cloth, boot, line = colors
    k = S * SS
    hx, hy = hip
    ax, ay = hx + foot[0] * k, ground - foot[1] * k
    dx, dy = ax - hx, ay - hy
    dist = min(math.hypot(dx, dy), (THIGH + SHIN) * k * 0.999)
    base = math.atan2(dy, dx)
    bend = math.acos((dist**2 + (THIGH * k) ** 2 - (SHIN * k) ** 2) / (2 * dist * THIGH * k))
    kx, ky = hx + math.cos(base - bend) * THIGH * k, hy + math.sin(base - bend) * THIGH * k
    t = math.radians(-foot[2])

    f = 0.62
    toe = (ax + math.cos(t) * 24 * k, ay + math.sin(t) * 24 * k)
    cuff = (kx + (ax - kx) * f, ky + (ay - ky) * f)
    limbs = [((ax, ay), toe, 11, 9, boot), ((hx, hy), (kx, ky), 21, 17, cloth),
             ((kx, ky), (ax, ay), 17, 13, cloth), (cuff, (ax, ay), 14, 12, boot)]
    for grow in (3 * SS, 0):  # 先に全体の縁、次に中身を塗り、関節に線を残さない
        for p, q, r0, r1, col in limbs:
            for i in range(41):
                g = i / 40
                x, y, r = p[0] + (q[0] - p[0]) * g, p[1] + (q[1] - p[1]) * g, (r0 + (r1 - r0) * g) * k + grow
                d.ellipse((x - r, y - r, x + r, y + r), fill=line if grow else col)


def cell(body, pose, near_leads, background=(0, 255, 0, 255)):
    hip, stance, swing = pose
    n = CELL * SS
    im = Image.new("RGBA", (n, n), background)
    d = ImageDraw.Draw(im)
    ground = 470 * SS
    x, y = 236 * SS, ground - hip * S * SS
    near, far = (stance, swing) if near_leads else (swing, stance)
    leg(d, (x + 10 * S * SS, y), far, FAR, ground)
    leg(d, (x - 6 * S * SS, y), near, NEAR, ground)
    k = S * SS
    up = body.resize((round(336 * k), round(378 * k)), Image.LANCZOS)
    im.alpha_composite(up, (round(x - 158 * k), round(y - 250 * k)))  # 原画の腰は (158, 250)
    return im.resize((CELL, CELL), Image.LANCZOS)


def main():
    body = upper_body()
    frames = []
    for name, near in (("A", True), ("B", False)):
        sheet = Image.new("RGB", (CELL * 3, CELL * 2))
        for i, p in enumerate(POSES):
            c = cell(body, p, near)
            sheet.paste(c.convert("RGB"), (i % 3 * CELL, i // 3 * CELL))
            frames.append(cell(body, p, near, (176, 174, 164, 255)).convert("RGB").resize((360, 360), Image.LANCZOS))
        sheet.save(f"docs/gemini/guide/RUN-GUIDE-{name}.png")
    seq = [f.quantize(128, dither=0) for f in frames]
    seq[0].save("out/run_guide.gif", save_all=True, append_images=seq[1:], duration=50, loop=0)


if __name__ == "__main__":
    main()
