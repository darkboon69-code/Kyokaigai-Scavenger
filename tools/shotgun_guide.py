"""水道管散弾銃の下書き（Geminiに渡す形の見本）を、廃材拳銃の部品を組み替えて作る。使い方: python3 tools/shotgun_guide.py"""
from PIL import Image, ImageDraw, ImageEnhance

SRC = Image.open("assets-raw/W-HG-1.png").convert("RGB")
GREEN = (0, 255, 0)


def cut(box, size=None, tint=None):
    """部品を切り出し、緑を透明にする"""
    p = SRC.crop(box).convert("RGBA")
    px = p.load()
    for y in range(p.height):
        for x in range(p.width):
            r, g, b, _ = px[x, y]
            if g - max(r, b) > 40:
                px[x, y] = (0, 0, 0, 0)
    if tint:
        a = p.getchannel("A")
        p = ImageEnhance.Brightness(p.convert("RGB")).enhance(tint).convert("RGBA")
        p.putalpha(a)
    return p.resize(size, Image.NEAREST) if size else p


out = Image.new("RGBA", (1344, 756), (*GREEN, 255))
k = 0.74  # 機関部と握りは拳銃より小さく見える
body = cut((90, 130, 700, 660))
body = body.resize((round(body.width * k), round(body.height * k)), Image.NEAREST)
pipe = cut((945, 190, 1245, 300))
OX, OY = 70, 190
y = OY + 45
# 筒の弾倉（下）と銃身（上）
for i in range(3):
    out.alpha_composite(pipe.resize((230, 62), Image.NEAREST), (430 + i * 215, y + 92))
for i in range(3):
    out.alpha_composite(pipe.resize((270, 96), Image.NEAREST), (440 + i * 250, y))
out.alpha_composite(cut((840, 175, 950, 312), (90, 128)), (640, y - 14))  # 継ぎ手の六角
out.alpha_composite(cut((800, 170, 850, 305), (52, 176)), (1010, y - 8))  # 2本の筒を留める帯
out.alpha_composite(cut((1140, 145, 1250, 305), (90, 140)), (1155, y - 38))  # 照星と銃口
out.alpha_composite(body, (OX, OY))
# 木の先台
d = ImageDraw.Draw(out)
d.rounded_rectangle((545, y + 84, 835, y + 176), 22, fill=(104, 70, 44), outline=(45, 30, 22), width=8)
for i in range(5):
    d.line((585 + i * 52, y + 98, 577 + i * 52, y + 162), fill=(70, 46, 30), width=9)
d.line((563, y + 99, 817, y + 99), fill=(142, 102, 66), width=6)
out.convert("RGB").save("docs/gemini/guide/SHOTGUN-GUIDE.png")
