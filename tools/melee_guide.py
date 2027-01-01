"""両手の近接攻撃の見本画像を作る。原画の上半身に、計算で動かした腕・脚・武器の向きを付ける。
使い方: python3 tools/melee_guide.py（要 pillow, numpy。リポジトリ直下で実行）"""
import math
import sys
from PIL import Image, ImageDraw

sys.argv, sys.path[0:0] = [""], ["tools"]
from run_guide import FAR, NEAR, SHIN, THIGH, upper_body  # noqa: E402

SS, S, CELL = 3, 1.15, 512
ARM = 60                              # 上腕と前腕の長さ
SHOULDER, FAR_SHOULDER = (-15, 70), (58, 62)   # 腰から見た肩
SLEEVE, SLEEVE_FAR = ((176, 100, 56), (74, 50, 40), (40, 24, 20)), ((104, 60, 40), (50, 36, 32), (26, 18, 16))
FEET = {"stand": ((-34, 12, 0), (44, 12, 0)), "back": ((-52, 12, 0), (40, 12, 0)), "step": ((-58, 14, -16), (66, 13, 6)), "lunge": ((-88, 20, -34), (84, 12, 0))}
# 上体の傾き, 腰の前後, 腰の高さ, 足, 手前の手の位置(腰から), 武器の角度, 奥の腕が体の前を通るか
SWING = [
    (4, 0, 104, "stand", (78, 34), 60, False),     # 1 構え
    (-2, -4, 104, "stand", (40, 66), 100, True),   # 2 引き上げる
    (-10, -14, 98, "back", (-34, 94), 132, True),  # 3 肩の後ろへ振りかぶる
    (6, 4, 104, "step", (86, 80), 52, False),      # 4 振り出す
    (14, 10, 94, "lunge", (108, 40), -8, False),   # 5 当たる
    (20, 14, 88, "lunge", (80, -12), -48, False),  # 6 振り抜く
]
SPEAR = [
    (4, 0, 104, "stand", (12, 22), 12, False),
    (-2, -6, 102, "stand", (-18, 20), 6, True),
    (-10, -18, 92, "back", (-58, 24), 3, True),
    (8, 6, 100, "step", (18, 36), 2, False),
    (18, 14, 90, "lunge", (100, 50), 0, False),
    (10, 6, 98, "step", (36, 32), 4, False),
]
KNIFE = [
    (4, 0, 104, "stand", (80, 24), 18, False),
    (-2, -4, 102, "stand", (42, 18), 8, True),
    (-6, -16, 90, "back", (2, 10), 2, True),
    (8, 6, 100, "step", (76, 38), 2, False),
    (18, 14, 90, "lunge", (122, 52), 0, False),
    (10, 6, 98, "step", (88, 30), 8, False),
]
# 名前: (動き, 奥の手の位置(手前の手から武器に沿って), 武器の線の長さ(後ろ, 前))
SHEETS = {"SWING": (SWING, -27, (44, 112)), "SPEAR": (SPEAR, 62, (40, 105)), "KNIFE": (KNIFE, -25, (36, 62))}


def turn(p, deg):
    t = math.radians(deg)
    return p[0] * math.cos(t) + p[1] * math.sin(t), p[1] * math.cos(t) - p[0] * math.sin(t)


def joint(a, b, l0, l1, side):
    """2本の骨の、間の関節。届かないときは端を縮める"""
    dx, dy = b[0] - a[0], b[1] - a[1]
    d = math.hypot(dx, dy) or 1
    r = min(d, (l0 + l1) * 0.995)
    b = a[0] + dx / d * r, a[1] + dy / d * r
    t = math.atan2(dy, dx) + side * math.acos(max(-1, min(1, (r * r + l0 * l0 - l1 * l1) / (2 * r * l0))))
    return (a[0] + math.cos(t) * l0, a[1] + math.sin(t) * l0), b, d - r


def tubes(d, parts, line):
    for grow in (3 * SS, 0):
        for p, q, r0, r1, col in parts:
            for i in range(41):
                g = i / 40
                x, y, r = p[0] + (q[0] - p[0]) * g, p[1] + (q[1] - p[1]) * g, (r0 + (r1 - r0) * g) * S * SS + grow
                d.ellipse((x - r, y - r, x + r, y + r), fill=line if grow else col)


def cell(body, pose, spec, name):
    lean, shift, height, feet, near, angle, front = pose
    gap, (back, ahead) = spec
    k = S * SS
    im = Image.new("RGBA", (CELL * SS, CELL * SS), (0, 255, 0, 255))
    d = ImageDraw.Draw(im)
    ground = 488 * SS
    hip = (190 + shift * S) * SS, ground - height * k
    at = lambda p: (hip[0] + p[0] * k, hip[1] - p[1] * k)  # noqa: E731

    def leg(foot, x, colors):
        cloth, boot, line = colors
        ankle = (foot[0] - shift, foot[1] - height)
        knee, ankle, short = joint((x, 0), ankle, THIGH, SHIN, 1)
        if short > 1:
            print(name, "脚が届かない", round(short))
        t = math.radians(foot[2])
        toe = ankle[0] + math.cos(t) * 24, ankle[1] + math.sin(t) * 24
        cuff = tuple(knee[i] + (ankle[i] - knee[i]) * 0.62 for i in (0, 1))
        tubes(d, [(at(ankle), at(toe), 11, 9, boot), (at((x, 0)), at(knee), 21, 17, cloth), (at(knee), at(ankle), 17, 13, cloth), (at(cuff), at(ankle), 14, 12, boot)], line)

    def arm(shoulder, hand, colors, side=-1):
        cloth, glove, line = colors
        elbow, hand, short = joint(shoulder, hand, ARM, ARM, side)
        if short > 1:
            print(name, "腕が届かない", round(short))
        wrist = tuple(elbow[i] + (hand[i] - elbow[i]) * 0.72 for i in (0, 1))
        tubes(d, [(at(shoulder), at(elbow), 19, 16, cloth), (at(elbow), at(wrist), 16, 14, cloth)], line)
        return hand, wrist

    def fist(hand, wrist, colors):
        tubes(d, [(at(wrist), at(hand), 10, 14, colors[1])], colors[2])

    way = math.cos(math.radians(angle)), math.sin(math.radians(angle))
    far = near[0] + way[0] * gap, near[1] + way[1] * gap
    s0, s1 = turn(SHOULDER, lean), turn(FAR_SHOULDER, lean)
    leg(FEET[feet][1], 10, FAR)
    if not front:
        far_hand = arm(s1, far, SLEEVE_FAR)
    leg(FEET[feet][0], -6, NEAR)
    big = Image.new("RGBA", im.size)
    big.alpha_composite(body.resize((round(336 * k), round(378 * k)), Image.LANCZOS), (round(hip[0] - 158 * k), round(hip[1] - 250 * k)))
    im.alpha_composite(big.rotate(-lean, Image.BICUBIC, center=hip))
    d = ImageDraw.Draw(im)
    if front:
        far_hand = arm(s1, far, SLEEVE_FAR, 1)
    bar = [at((near[0] - way[0] * back, near[1] - way[1] * back)), at((near[0] + way[0] * ahead, near[1] + way[1] * ahead))]
    d.line(bar, fill=(255, 0, 255, 255), width=round(9 * k))
    for x, y in bar:
        if not (0 < x < CELL * SS and 0 < y < CELL * SS):
            print(name, "武器の線がコマの外", round(x / SS), round(y / SS))
    near_hand = arm(s0, near, SLEEVE)
    fist(*far_hand, SLEEVE_FAR)
    fist(*near_hand, SLEEVE)
    return im.resize((CELL, CELL), Image.LANCZOS).convert("RGB")


def main():
    body = upper_body()
    for name, (poses, *spec) in SHEETS.items():
        sheet = Image.new("RGB", (CELL * 3, CELL * 2))
        for i, p in enumerate(poses):
            sheet.paste(cell(body, p, spec, f"{name} {i + 1}"), (i % 3 * CELL, i // 3 * CELL))
        sheet.save(f"docs/gemini/guide/MELEE-{name}.png", optimize=True)


if __name__ == "__main__":
    main()
