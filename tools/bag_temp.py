"""リュックの仮の絵（assets-raw/PL-BAG.png）を、主人公の見本 PL-A0-REF から作る。本番の絵が届いたら使わない。使い方: python3 tools/bag_temp.py"""
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance

W, H, BASE = 512, 512, 480
ref = np.array(Image.open("assets-raw/PL-A0-REF.png").convert("RGB")).astype(int)
r, g, b = ref[..., 0], ref[..., 1], ref[..., 2]
keep = ~((g > 150) & (r < 120) & (b < 120)) & ~((r - g > 48) & (r > 110))  # 背景と上着を除く
area = Image.new("L", (ref.shape[1], ref.shape[0]))
ImageDraw.Draw(area).polygon([(60, 405), (252, 405), (244, 470), (206, 520), (186, 640), (196, 800), (60, 800)], fill=1)
keep &= np.array(area) > 0
px = np.dstack([ref, keep * 255]).astype("uint8")
strip = Image.fromarray(px).crop((66, 405, 256, 802))
roll, body = strip.crop((30, 0, 190, 128)), strip.crop((0, 112, 126, 397))


def pack(level):
    k = 0.75 * (1 + 0.07 * level)
    tone = [(1, 1), (1.12, 0.75), (0.95, 1.15), (0.82, 0.6), (0.9, 0.7), (0.85, 1.25)][level]
    paint = lambda im: ImageEnhance.Color(ImageEnhance.Brightness(im).enhance(tone[0])).enhance(tone[1])
    size = lambda im, a, c=None: im.resize((round(im.width * a), round(im.height * (c or a))), Image.NEAREST)
    cell = Image.new("RGBA", (W, H))
    main = paint(size(body, k * (1 + 0.07 * level), k))
    right = 330
    side = main.transpose(Image.FLIP_LEFT_RIGHT).crop((0, 0, main.width // 2, main.height))
    cell.alpha_composite(side, (right - 8, BASE - main.height))  # 体に隠れる側を埋める
    cell.alpha_composite(main, (right - main.width, BASE - main.height))
    if level >= 2:
        pocket = paint(size(body.crop((0, 110, 110, 240)), k * 0.8))
        cell.alpha_composite(pocket, (right - main.width - 22, BASE - pocket.height - 10))
        if level >= 4:
            cell.alpha_composite(pocket, (right - main.width - 4, BASE - pocket.height * 2 - 4))
    y = BASE - main.height - round(90 * k)
    for i in range([1, 1, 1, 2, 2, 2][level]):
        one = paint(size(roll, k))
        cell.alpha_composite(one, (right - round(120 * k) - i * 8, max(0, y)))
        y -= round(74 * k)
    return cell


sheet = Image.new("RGBA", (W * 3, H * 2), (0, 255, 0, 255))
for n in range(6):
    sheet.alpha_composite(pack(n), (n % 3 * W, n // 3 * H))
sheet.convert("RGB").save("assets-raw/PL-BAG.png")
