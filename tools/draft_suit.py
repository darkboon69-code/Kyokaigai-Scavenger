"""補強作業服に付ける肩当てと膝当ての下書きを assets-raw/draft/PL-A1-PRT.png に作る。
本番の絵が assets-raw/PL-A1-PRT.png に入れば、そちらが使われる。使い方: python3 tools/draft_suit.py"""
import random

from PIL import Image, ImageDraw

random.seed(3)
INK, STEEL, DARK, LEATHER, RUST = (34, 27, 25), (150, 152, 146), (92, 92, 90), (104, 68, 44), (134, 82, 52)
im = Image.new("RGB", (352, 192), (0, 255, 0))
d = ImageDraw.Draw(im)


def plate(pts, lit, dark):
    """左上が明るい鉄板"""
    m = Image.new("L", im.size)
    ImageDraw.Draw(m).polygon(pts, fill=255)
    x0, y0, x1, y1 = m.getbbox()
    for y in range(y0, y1):
        for x in range(x0, x1):
            if m.getpixel((x, y)):
                t, n = min(1, ((x - x0) / (x1 - x0) * 0.6 + (y - y0) / (y1 - y0) * 0.7)), random.choice((-9, 0, 0, 7))
                im.putpixel((x, y), tuple(int(a + (b - a) * t) + n for a, b in zip(lit, dark)))
    d.line([*pts, pts[0]], fill=INK, width=4, joint="curve")


def rivet(x, y):
    d.ellipse((x - 4, y - 4, x + 4, y + 4), fill=(186, 184, 172), outline=INK, width=2)


def stain(x, y, w, h, n):
    for _ in range(n):
        a, b = random.randint(x, x + w), random.randint(y, y + h)
        if im.getpixel((a, b)) not in ((0, 255, 0), INK):
            d.ellipse((a, b, a + random.randint(3, 8), b + random.randint(3, 7)), fill=random.choice((RUST, (112, 70, 48))))


# 肩当て：3枚重ねの鉄板。革ひもで留める
plate([(66, 118), (126, 118), (122, 166), (72, 166)], LEATHER, (70, 46, 32))
plate([(36, 96), (138, 96), (146, 136), (118, 148), (60, 148), (28, 134)], (132, 130, 122), (76, 74, 72))
plate([(34, 62), (142, 62), (148, 104), (120, 114), (56, 114), (26, 102)], (148, 148, 140), (90, 88, 86))
plate([(44, 72), (52, 40), (78, 22), (106, 24), (130, 44), (138, 72), (114, 82), (62, 82)], (176, 176, 166), (108, 106, 102))
for p in ((58, 62), (122, 64), (46, 94), (128, 95), (48, 128), (130, 128)):
    rivet(*p)
stain(40, 60, 90, 80, 26)
# 膝当て：丸い皿と、上下の板。革の帯で巻く
plate([(206, 52), (300, 44), (302, 62), (208, 72)], LEATHER, (70, 46, 32))
plate([(206, 128), (300, 126), (300, 144), (210, 148)], LEATHER, (70, 46, 32))
plate([(232, 24), (286, 22), (296, 62), (288, 76), (232, 78), (224, 62)], (146, 146, 138), (92, 90, 86))
plate([(230, 118), (290, 116), (288, 156), (272, 172), (244, 172), (232, 156)], (136, 134, 126), (80, 78, 76))
plate([(222, 78), (238, 60), (282, 58), (304, 78), (308, 104), (292, 126), (240, 130), (220, 108)], (182, 182, 170), (106, 104, 100))
for p in ((244, 36), (276, 34), (236, 94), (292, 92), (246, 156), (272, 156)):
    rivet(*p)
stain(226, 60, 74, 90, 26)
im.resize((1408, 768), 0).save("assets-raw/draft/PL-A1-PRT.png", optimize=True)
