"""銃を下ろして持つ腕と、品を拾う動きの見本を作る。out/carry.png は今の体に重ねた確認用。
使い方: python3 tools/carry_guide.py（要 pillow, numpy。リポジトリ直下で実行）"""
import json
import math
import sys
from PIL import Image, ImageDraw

sys.path[0:0] = ["tools"]
from melee_guide import ARM, CELL, FAR_SHOULDER, SHOULDER, SLEEVE, SLEEVE_FAR, S, SS, joint, tubes, turn  # noqa: E402
from run_guide import FAR, NEAR, SHIN, THIGH, upper_body  # noqa: E402

W, H, TOP = 480, 540, (240, 130)     # 腕の1コマの大きさと、肩の位置
UPPER, FORE, K = 128, 142, 0.1425    # K は PL-A0-ARM と同じ縮小率
LIGHT = ((160, 88, 48), (120, 62, 36), (84, 58, 42), (44, 28, 22))
DARK = ((104, 60, 40), (78, 44, 32), (52, 38, 33), (26, 18, 16))
# 肩から見た手の位置, 手の形, 奥の腕か
ARMS = [
    ((92, 212), "grip", False),    # 1 立つ：銃を下げて持つ
    ((124, 180), "grip", False),   # 2 走る：銃の手が前
    ((-22, 196), "grip", False),   # 3 走る：銃の手が後ろ
    ((62, 168), "grip", False),    # 4 長い銃：腰の横で握る
    ((72, 224), "open", True),     # 5 立つ：何も持たない手
    ((150, 118), "fist", True),    # 6 走る：前
    ((-96, 176), "fist", True),    # 7 走る：後ろ
    ((150, 190), "palm", True),    # 8 長い銃：先台を下から支える
]
KNEEL = ((-62, 16, -50), (52, 12, 0))
STAND = ((-34, 12, 0), (44, 12, 0))
# 上体の傾き, 腰の前後, 腰の高さ, 足, 拾う手, 銃を持つ奥の手（どちらも腰から）, 拾う手の肘の向き
PICK = [
    (10, 0, 98, STAND, (52, 0), (92, 22), -1),      # 1 かがみ始める
    (24, 2, 76, KNEEL, (68, -32), (108, 12), -1),    # 2 片ひざを落として手を伸ばす
    (32, 6, 62, KNEEL, (76, -38), (118, 14), -1),    # 3 床の品をつかむ
    (18, 2, 76, KNEEL, (66, 30), (108, 8), -1),    # 4 胸の前へ持ち上げる
    (4, -4, 94, STAND, (-66, 78), (92, 20), 1),     # 5 肩ごしに背中の荷物へ入れる
    (4, 0, 110, STAND, (30, 6), (88, 14), -1),      # 6 立ち直る
]


def capsule(d, p, q, r0, r1, col):
    for i in range(41):
        f = i / 40
        x, y, r = p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, r0 + (r1 - r0) * f
        d.ellipse([v * SS for v in (x - r, y - r, x + r, y + r)], fill=col)


def arm_cell(spec, bg):
    (hx, hy), shape, far = spec
    sleeve, cuff, glove, line = DARK if far else LIGHT
    im = Image.new("RGBA", (W * SS, H * SS), bg)
    d = ImageDraw.Draw(im)
    elbow, hand, short = joint(TOP, (TOP[0] + hx, TOP[1] + hy), UPPER, FORE, 1)
    assert short < 1, spec
    u = (hand[0] - elbow[0]) / FORE, (hand[1] - elbow[1]) / FORE
    at = lambda f, side=0: (elbow[0] + u[0] * FORE * f - u[1] * side, elbow[1] + u[1] * FORE * f + u[0] * side)  # noqa: E731
    groups = [[(TOP, elbow, 54, 46, sleeve), (elbow, at(0.62), 46, 42, sleeve)], [(at(0.6), at(0.7), 44, 44, cuff)]]
    if shape == "palm":    # 手のひらを上に、指を前へ
        groups.append([(at(0.86), at(1.02, 6), 30, 26, glove), (at(1.05, 14), at(1.4, 4), 13, 10, glove), (at(1.0, -12), at(1.14, -32), 11, 9, glove)])
    elif shape == "open":  # 力を抜いた手
        groups.append([(at(0.86), hand, 30, 30, glove), (at(1.05, 6), at(1.36, 12), 16, 12, glove), (at(0.95, -18), at(1.16, -28), 11, 9, glove)])
    else:
        groups.append([(at(0.86), hand, 31, 36, glove)])
        if shape == "grip":  # 引き金の上に伸ばした人さし指
            groups.append([(at(1.05, -20), at(1.42, -22), 12, 10, glove)])
    for g in groups:
        for grow in (4, 0):
            for p, q, r0, r1, col in g:
                capsule(d, p, q, r0 + grow, r1 + grow, line if grow else col)
    return im.resize((W, H), Image.LANCZOS)


def pick_cell(body, pose, bg=(0, 255, 0, 255), name=""):
    """拾う動きの1コマと、銃を持つ手・拾う手の画素の位置"""
    lean, shift, height, feet, near, far, side = pose
    k = S * SS
    im = Image.new("RGBA", (CELL * SS, CELL * SS), bg)
    hip = (200 + shift * S) * SS, (488 - height * S) * SS
    at = lambda p: (hip[0] + p[0] * k, hip[1] - p[1] * k)  # noqa: E731

    def leg(foot, x, colors, kneel):
        cloth, boot, line = colors
        ankle = (foot[0] - shift, foot[1] - height)
        knee, ankle, short = joint((x, 0), ankle, THIGH, SHIN, 1)
        if short > 1:
            print(name, "脚が届かない", round(short))
        if knee[1] + height < 12:
            print(name, "ひざが床の下", round(knee[1] + height))
        t = math.radians(foot[2])
        toe = ankle[0] + math.cos(t) * 24, ankle[1] + math.sin(t) * 24
        cuff = tuple(knee[i] + (ankle[i] - knee[i]) * 0.62 for i in (0, 1))
        tubes(ImageDraw.Draw(im), [(at(ankle), at(toe), 11, 9, boot), (at((x, 0)), at(knee), 21, 17, cloth), (at(knee), at(ankle), 17, 13, cloth), (at(cuff), at(ankle), 14, 12, boot)], line)

    def arm(shoulder, hand, colors, way):
        cloth, glove, line = colors
        elbow, hand, short = joint(shoulder, hand, ARM, ARM, way)
        if short > 1:
            print(name, "腕が届かない", round(short))
        wrist = tuple(elbow[i] + (hand[i] - elbow[i]) * 0.72 for i in (0, 1))
        d = ImageDraw.Draw(im)
        tubes(d, [(at(shoulder), at(elbow), 19, 16, cloth), (at(elbow), at(wrist), 16, 14, cloth)], line)
        tubes(d, [(at(wrist), at(hand), 10, 14, glove)], line)
        return at(hand)

    far_hand = arm(turn(FAR_SHOULDER, lean), far, SLEEVE_FAR, -1)
    leg(feet[1], 10, FAR, False)
    leg(feet[0], -6, NEAR, feet is KNEEL)
    big = Image.new("RGBA", im.size)
    big.alpha_composite(body.resize((round(336 * k), round(378 * k)), Image.LANCZOS), (round(hip[0] - 158 * k), round(hip[1] - 250 * k)))
    im.alpha_composite(big.rotate(-lean, Image.BICUBIC, center=hip))
    near_hand = arm(turn(SHOULDER, lean), near, SLEEVE, side)
    return im.resize((CELL, CELL), Image.LANCZOS), [tuple(v / SS for v in p) for p in (far_hand, near_hand)]


def preview(body):
    """今の体・走り・実際の銃に重ね、腕と銃の位置を確かめる"""
    a = json.load(open("assets/player.json"))
    tex = Image.open("assets/player.webp").convert("RGBA")
    z, n, foot = 3, 150, (62, 138)

    def put(im, spr, pivot, scale, to, deg=0):
        s = spr.resize((max(1, round(spr.width * scale * z)), max(1, round(spr.height * scale * z))), Image.LANCZOS)
        layer = Image.new("RGBA", im.size)
        layer.paste(s, (round((to[0] - pivot[0] * scale) * z), round((to[1] - pivot[1] * scale) * z)))
        im.alpha_composite(layer.rotate(deg, Image.BICUBIC, center=(to[0] * z, to[1] * z)))

    def frame(name):
        x, y, w, h, ax, ay = a["frames"][name]
        return tex.crop((x, y, x + w, y + h)), (ax, ay), 1 / a["density"]

    def shot(pose, near, far, gun, angle):
        im = Image.new("RGBA", (n * z, n * z), (150, 146, 134, 255))
        s = foot[0], foot[1] + a["joints"][f"PL-A0-{pose}"]["shoulder"]
        put(im, arm_cell(ARMS[far], (0, 0, 0, 0)), TOP, K, (s[0] + 14, s[1]))
        put(im, *frame(f"PL-A0-{pose}.bag"), foot)
        put(im, *frame(f"PL-A0-{pose}"), foot)
        h = ARMS[near][0]
        put(im, *frame(gun), (s[0] + h[0] * K, s[1] + h[1] * K), angle)
        put(im, arm_cell(ARMS[near], (0, 0, 0, 0)), TOP, K, s)
        return im.convert("RGB")

    shots = [shot("ACT.0", 0, 4, "W-HG-1", -48), shot("RUN.00", 2, 5, "W-HG-1", -62), shot("RUN.06", 1, 6, "W-HG-1", -32), shot("ACT.5", 0, 4, "W-HG-1", -40),
             shot("ACT.0", 3, 7, "W-SG-1", -28), shot("RUN.00", 3, 7, "W-SG-1", -20), shot("RUN.06", 3, 7, "W-SG-1", -20), shot("ACT.2", 0, 4, "W-HG-1", -40)]
    q = 120 / 325 / S  # 見本の1画素は、ゲームで何画素か
    for i, p in enumerate(PICK):
        c, (gun_at, item_at) = pick_cell(body, p, (150, 146, 134, 255))
        im = Image.new("RGBA", (n * z, n * z), (150, 146, 134, 255))
        put(im, c, (200, 488), q, foot)
        put(im, *frame("W-HG-1"), tuple(foot[j] + (gun_at[j] - (200, 488)[j]) * q for j in (0, 1)), -25)
        if 1 < i < 4:
            d, c0 = ImageDraw.Draw(im), [(foot[j] + (item_at[j] - (200, 488)[j]) * q) * z for j in (0, 1)]
            d.rectangle((c0[0] + 2, c0[1] - 14, c0[0] + 30, c0[1] + 16), fill=(196, 172, 128), outline=(44, 28, 22), width=3)
        shots.append(im.convert("RGB"))
    out = Image.new("RGB", (n * z * 4, n * z * 4), (40, 36, 32))
    for i, f in enumerate(shots):
        out.paste(f, (i % 4 * n * z, i // 4 * n * z))
    out.save("out/carry.png")


def main():
    body = upper_body()
    sheet = Image.new("RGB", (W * 4, H * 2))
    for i, a in enumerate(ARMS):
        sheet.paste(arm_cell(a, (0, 255, 0, 255)).convert("RGB"), (i % 4 * W, i // 4 * H))
    sheet.save("docs/gemini/guide/CARRY-GUIDE.png", optimize=True)
    sheet = Image.new("RGB", (CELL * 3, CELL * 2))
    for i, p in enumerate(PICK):
        sheet.paste(pick_cell(body, p, name=f"拾う {i + 1}")[0].convert("RGB"), (i % 3 * CELL, i // 3 * CELL))
    sheet.save("docs/gemini/guide/PICKUP-GUIDE.png", optimize=True)
    preview(body)


if __name__ == "__main__":
    main()
