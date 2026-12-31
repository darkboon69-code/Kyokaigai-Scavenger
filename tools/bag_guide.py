"""リュック5段階の見本（大きさと形）を作る。1マス目は今のリュックの実物。使い方: python3 tools/bag_guide.py（要 pillow。先に tools/bag_temp.py と同じ場所で実行）"""
from PIL import Image, ImageDraw

W, H, BASE, BACK = 512, 512, 480, 330  # 底の高さと、背中に当たる線
LINE, A, B, C, D = (46, 34, 30), (140, 116, 82), (112, 92, 66), (168, 140, 100), (120, 112, 104)
s = Image.new("RGB", (W * 3, H * 2), (0, 255, 0))
d = ImageDraw.Draw(s)


def box(n, x0, y0, x1, y1, col, r=18):  # 背中の線からの左への距離と、底からの高さ
    ox, oy = n % 3 * W + BACK, n // 3 * H + BASE
    d.rounded_rectangle([ox - x0, oy - y1, ox - x1, oy - y0], r, fill=col, outline=LINE, width=6)


def roll(n, x, y, r, col=C):
    ox, oy = n % 3 * W + BACK - x, n // 3 * H + BASE - y
    for k, c in ((r, col), (r * 0.6, B), (r * 0.3, col)):
        d.ellipse([ox - k, oy - k, ox + k, oy + k], fill=c, outline=LINE, width=5)


ref = Image.open("assets-raw/PL-A0-REF.png").convert("RGB").crop((66, 405, 206, 802))
ref = ref.resize((round(ref.width * 0.75), round(ref.height * 0.75)), Image.LANCZOS)
s.paste(ref, (BACK - ref.width, BASE - ref.height))
box(1, 150, 0, 0, 250, A, 40); box(1, 172, 20, 80, 120, B); roll(1, 80, 285, 42)
box(2, 172, 0, 0, 290, A, 36); box(2, 205, 16, 110, 130, B); box(2, 196, 140, 110, 220, B); box(2, 176, 270, 0, 312, B, 14); roll(2, 90, 350, 44)
for x in (14, 168): box(3, x, 0, x - 14, 410, D, 6)
box(3, 190, 24, 4, 200, A, 30); box(3, 182, 204, 4, 320, B, 26); box(3, 216, 40, 130, 140, B); roll(3, 90, 364, 44)
box(4, 214, 0, 0, 350, A, 44); box(4, 250, 14, 130, 150, B); box(4, 240, 164, 130, 270, B); box(4, 218, 330, 0, 376, B, 14); roll(4, 110, 420, 46)
for x in (14, 208): box(5, x, 0, x - 14, 440, D, 6)
box(5, 236, 16, 4, 190, A, 30); box(5, 226, 194, 4, 300, C, 6); box(5, 214, 304, 4, 372, B, 26); box(5, 270, 30, 176, 130, B); box(5, 262, 150, 186, 250, D, 8); roll(5, 70, 410, 44); roll(5, 158, 410, 40, A)
s.save("docs/gemini/guide/BAG-GUIDE.png")
