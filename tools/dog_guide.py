"""野犬のポーズ見本を作る。--stray を付けると、口を閉じた普通の犬の見本になる。使い方: python3 tools/dog_guide.py [--stray]（要 pillow。リポジトリ直下で実行）"""
import math
import sys
from PIL import Image, ImageDraw

SS, W, H, GROUND = 3, 480, 540, 440
BODY, HEAD, NEAR, FAR = (122, 98, 74), (140, 112, 84), (150, 120, 90), (70, 56, 46)
LINE, JAW, COLLAR = (36, 28, 24), (120, 44, 38), (170, 60, 48)
# 胴の中心x, 腰の高さ, 肩の高さ, 頭(前へ, 上へ), 口の開き, 尾の角度, 前脚(手前, 奥), 後脚(手前, 奥)。脚は胴の中心からの前後と地面からの高さ
POSES = [
    (225, 165, 170, (72, 42), 6, 140, ((78, 0), (100, 0)), ((-92, 0), (-68, 0))),        # 1 立つ
    (225, 160, 162, (76, 26), 10, 158, ((78, 0), (100, 0)), ((-92, 0), (-68, 0))),       # 2 息をする
    (225, 178, 172, (74, 22), 8, 165, ((30, 34), (52, 22)), ((-14, 26), (8, 40))),       # 3 脚を集める
    (225, 158, 184, (74, 34), 8, 172, ((104, 62), (122, 84)), ((-112, 0), (-88, 4))),    # 4 後脚で蹴る
    (225, 178, 182, (80, 28), 10, 180, ((150, 52), (172, 66)), ((-164, 54), (-144, 40))),  # 5 伸びきる
    (225, 184, 160, (74, 20), 8, 160, ((84, 0), (62, 10)), ((-74, 70), (-52, 58))),      # 6 前脚で着く
    (215, 168, 104, (78, 14), 24, 125, ((112, 0), (134, 0)), ((-96, 0), (-72, 0))),      # 7 身を低くする
    (225, 176, 226, (78, 34), 46, 196, ((142, 120), (164, 142)), ((-150, 36), (-128, 22))),  # 8 飛びかかる
]

STRAY = "--stray" in sys.argv
if STRAY:  # 攻撃の2コマのほかは口を閉じる
    POSES = [(*p[:4], [0, 0, 0, 2, 4, 0, 10, 34][i], *p[5:]) for i, p in enumerate(POSES)]
    JAW = HEAD


def capsule(d, p, q, r0, r1, col, grow=0):
    for i in range(41):
        f = i / 40
        x, y, r = p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, r0 + (r1 - r0) * f + grow
        d.ellipse([v * SS for v in (x - r, y - r, x + r, y + r)], fill=col)


def joint(a, b, l0, l1, side):
    dx, dy = b[0] - a[0], b[1] - a[1]
    n = min(math.hypot(dx, dy), (l0 + l1) * 0.999)
    n = max(n, abs(l0 - l1) + 1)
    t = math.atan2(dy, dx) + side * math.acos((l0**2 + n**2 - l1**2) / (2 * l0 * n))
    return a[0] + math.cos(t) * l0, a[1] + math.sin(t) * l0


def leg(d, top, paw, hind, col):
    foot = (paw[0], GROUND - 11 - paw[1])
    lift = min(1, paw[1] / 60)
    toe = (foot[0] + 14, foot[1] + 2 + 8 * lift)
    if hind:  # 膝は前、かかとは後ろへ曲がる
        hock = (foot[0] - 16 - 14 * lift, foot[1] - 44 + 22 * lift)
        knee = joint(top, hock, 62, 58, -1)
        parts = [(top, knee, 32, 19), (knee, hock, 18, 10), (hock, foot, 10, 9), (foot, toe, 10, 8)]
    else:
        elbow = joint(top, foot, 66, 82, 1)
        parts = [(top, elbow, 24, 16), (elbow, foot, 14, 9), (foot, toe, 10, 8)]
    for g in (3, 0):
        for p, q, a, b in parts:
            capsule(d, p, q, a, b, LINE if g else col, g)


def cell(p):
    cx, hip_h, sho_h, head, mouth, tail, front, back = p
    im = Image.new("RGB", (W * SS, H * SS), (0, 255, 0))
    d = ImageDraw.Draw(im)
    hip, sho = (cx - 80, GROUND - hip_h), (cx + 78, GROUND - sho_h)
    leg(d, (hip[0] + 14, hip[1] + 8), (cx + back[1][0], back[1][1]), True, FAR)
    leg(d, (sho[0] + 8, sho[1] + 14), (cx + front[1][0], front[1][1]), False, FAR)
    t = math.radians(tail)
    end = (hip[0] - 28 + math.cos(t) * 74, hip[1] - 14 - math.sin(t) * 74 + 30)
    skull = (sho[0] + head[0], sho[1] - head[1])
    a = math.radians(8)
    nose = (skull[0] + 58, skull[1] + 14)
    m = math.radians(12 + mouth)
    chin = (skull[0] + 6 + math.cos(m) * 50, skull[1] + 16 + math.sin(m) * 50)
    if STRAY and mouth < 9:
        chin = (skull[0] + 40, skull[1] + 24 + mouth)
    mid = ((hip[0] + sho[0]) / 2, (hip[1] + sho[1]) / 2 + 6)
    for g in (3, 0):
        c = lambda col: LINE if g else col
        capsule(d, (hip[0] - 20, hip[1] - 10), end, 11, 5, c(BODY), g)
        capsule(d, hip, mid, 40, 38, c(BODY), g)
        capsule(d, mid, sho, 38, 50, c(BODY), g)
        capsule(d, sho, skull, 42, 30, c(BODY), g)
        capsule(d, (skull[0] + 8, skull[1] + 16), chin, *((13, 8) if STRAY else (19, 13)), c(JAW), g)
        capsule(d, skull, nose, 33, 15, c(HEAD), g)
        capsule(d, (skull[0] - 14, skull[1] - 22), (skull[0] - 30, skull[1] - 50), 12, 4, c(HEAD), g)
    n0 = (sho[0] + head[0] * 0.42, sho[1] - head[1] * 0.42)
    nx, ny = -(skull[1] - sho[1]), skull[0] - sho[0]
    k = 36 / math.hypot(nx, ny)
    capsule(d, (n0[0] - nx * k, n0[1] - ny * k), (n0[0] + nx * k, n0[1] + ny * k), 6, 6, COLLAR)
    capsule(d, (skull[0] + 16, skull[1] - 8), (skull[0] + 17, skull[1] - 8), 5, 5, (240, 220, 150))
    leg(d, (hip[0], hip[1] + 6), (cx + back[0][0], back[0][1]), True, NEAR)
    leg(d, (sho[0] - 6, sho[1] + 14), (cx + front[0][0], front[0][1]), False, NEAR)
    return im.resize((W, H), Image.LANCZOS)


sheet = Image.new("RGB", (W * 4, H * 2))
for i, p in enumerate(POSES):
    sheet.paste(cell(p), (i % 4 * W, i // 4 * H))
sheet.save(f"docs/gemini/guide/{'STRAY' if STRAY else 'DOG'}-GUIDE.png")
