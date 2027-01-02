"""ボス戦の曲。「回収車」は、回収車のスピーカーが流す「収集の曲」の節を、ホ短調の重い曲に仕立て直したもの。
「カエリビト」は、半音でにじり寄る低い節に、割れたガラスの刻み、遠い鐘、獣のうなりを重ねた、少し速い曲。

このゲームのために作った曲で、旋律と和音はすべて計算で作る。太鼓と金物は、効果音と同じ録音（CC0）を使う。
build-audio.py から呼ばれる。32小節で、終わりが始めにつながる。
"""
import numpy as np

SR = 44100
BEAT = 19200  # 1拍の長さ（約138BPM）。整数にして、つなぎ目をずらさない
STEP = BEAT // 4
BARS = 32
N = BARS * 4 * BEAT
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
# 収集の曲の節（音の高さ、拍）。2度目は終わりを半音で締める
TUNE = [(67, 1), (71, 1), (74, 2), (72, 1), (69, 1), (71, 2), (67, 1), (64, 1), (69, 2), (66, 1), (62, 1), (64, 2)]
TUNE2 = TUNE[:9] + [(66, 1), (63, 1), (64, 2)]
ROOTS = [40, 45, 48, 50, 40, 45, 48, 47]  # 節に合わせた、8小節の低音


# カエリビト：ハ短調。下から這い上がって、半音で戻る節
BEAST = [(60, 3), (61, 1), (63, 2), (62, 1), (61, 1), (60, 3), (56, 1), (55, 4)]
BEAST2 = [(67, 3), (68, 1), (66, 2), (63, 2), (62, 2), (61, 2), (60, 4)]
CREEP = [(36, 3), (37, 3), (39, 2), (36, 3), (42, 3), (41, 2)]


def compose(src, band, drive, thump, norm, fade, beast=False):
    global BEAT, STEP, N
    BEAT = 16800 if beast else 19200  # カエリビトは約158BPM
    STEP, N = BEAT // 4, BARS * 4 * BEAT
    TUNE, TUNE2, ROOTS = (BEAST, BEAST2, [36, 36, 44, 43, 36, 41, 37, 43]) if beast else (globals()["TUNE"], globals()["TUNE2"], globals()["ROOTS"])
    rng = np.random.default_rng(21)
    buses = {k: np.zeros((2, N)) for k in ("drum", "bass", "gtr", "lead", "pad", "fx")}

    def put(bus, x, at, v=1.0, pan=0.0):
        """at は16分音符の番号。終わりからはみ出す響きは、始めに回す"""
        idx = (np.arange(len(x)) + int(at * STEP)) % N
        for c, g in enumerate((np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4))):
            np.add.at(buses[bus][c], idx, x * g * v * 1.414)

    def saw(f, n, detune=0.0, wob=0.0):
        """倍音を足して作る、折り返し雑音のないのこぎり波"""
        t = np.arange(n) / SR
        ph = 2 * np.pi * (f * (1 + detune) * t + wob * np.sin(2 * np.pi * 5.2 * t) * np.minimum(1, t / 0.4)) + rng.uniform(0, 6.28)
        return sum(np.sin(k * ph) / k for k in range(1, max(2, int(min(40, 9000 / f)))))

    # ---- 太鼓と金物
    punch = lambda i: src(f"impact-sounds/impactSoft_heavy_00{i}")
    kick = norm(pad_mix((thump(165, 44, 0.26), 1), (drive(punch(0), 3)[:int(0.16 * SR)], 0.45)))
    noise = band(rng.standard_normal(int(0.24 * SR)), 900, 8000) * np.exp(-np.linspace(0, 6.5, int(0.24 * SR)))
    snare = norm(pad_mix((norm(noise), 0.7), (thump(230, 150, 0.12), 0.55), (src("impact-sounds/impactPlate_medium_001")[:int(0.25 * SR)], 0.6), (src("opengameart/hammer-5")[:int(0.2 * SR)], 0.3)))
    tick = [fade(norm(band(rng.standard_normal(int(d * SR)), 5500, 13000) * np.exp(-np.linspace(0, 6, int(d * SR)))), 0.0005, 0.01) for d in (0.05, 0.045, 0.16)]
    clang = [fade(src(f"opengameart/clang-{i}", 0, 0.9), 0.001, 0.5) for i in (1, 2, 3)]
    if beast:  # 金物の代わりに、低い鐘と、ガラスを引っかく刻み
        clang = [fade(src(f"impact-sounds/impactBell_heavy_00{i}", 0, 1.4, 0.55), 0.001, 0.8) for i in (0, 2, 3)]
        tick = [fade(norm(band(src(f"impact-sounds/impactGlass_light_00{i}", rate=r)[:int(0.08 * SR)], 1200, 11000)), 0.0005, 0.03) for i, r in ((0, 1.5), (2, 1.35), (3, 1.1))]
    tom = [norm(pad_mix((thump(f * 1.5, f, 0.34), 1), (drive(punch(3), 2)[:int(0.2 * SR)], 0.4))) for f in (62, 82, 108)]
    boom = norm(pad_mix((src("opengameart/car_crash-1", 0, 1.6), 0.7), (src("impact-sounds/impactPlate_heavy_000", rate=0.6), 0.8), (thump(90, 30, 0.6), 1)))

    def drums(bar, kind):
        s = bar * 16
        if kind == "half":  # 間の部分：重くゆっくり
            for k in (0, 10):
                put("drum", kick, s + k, 0.95)
            put("drum", snare, s + 8, 0.8)
            for k in range(0, 16, 4):
                put("drum", tick[2], s + k, 0.13, 0.3)
            put("drum", clang[bar % 3], s + 4, 0.16, -0.5)
            return
        for k in (0, 3, 6, 10) if bar % 2 else (0, 3, 8, 11):
            put("drum", kick, s + k, 1.0 if k == 0 else 0.85)
        for k in (4, 12):
            put("drum", snare, s + k, 0.85)
        for k in range(0, 16, 1 if kind == "full" else 2):
            put("drum", tick[2] if k % 8 == 6 else tick[k % 2], s + k, (0.24 if k % 4 == 2 else 0.14) * rng.uniform(0.85, 1.1), 0.3)
        put("drum", clang[bar % 3], s + (14 if bar % 2 else 6), 0.2, 0.55 if bar % 2 else -0.55)
        if kind == "full":
            put("drum", clang[(bar + 1) % 3], s + 2, 0.12, 0.6)

    def fill(bar):  # 次の部分へ転がり込む
        for i, k in enumerate((8, 10, 11, 12, 13, 14, 15)):
            put("drum", tom[2 - i * 3 // 7], bar * 16 + k, 0.55 + i * 0.05, 0.5 - i * 0.16)

    # ---- 低音と、歪んだ刻み
    RIFF = [(0, 0), (2, 0), (3, 0), (4, 12), (6, 0), (7, 0), (8, 0), (10, 0), (11, 3), (12, 0), (14, -2), (15, 0)]

    def bass(bar, root, busy=True):
        for i, (k, up) in enumerate(RIFF if busy else [(0, 0), (8, 0)]):
            end = (RIFF[i + 1][0] if i + 1 < len(RIFF) else 16) if busy else k + 8
            n = int((end - k) * STEP * (0.92 if busy else 1.03))
            f = hz(root - 12 + up)
            x = saw(f, n) * (0.55 + 0.45 * np.exp(-np.arange(n) / SR * 9))
            put("bass", fade(band(drive(x, 1.8), 34, 950), 0.003, 0.02), bar * 16 + k, 0.5)

    def chord(root, n, mute):
        out = []
        for d in (-0.0035, 0.0035):  # 左右で別に弾き、幅を出す
            x = sum(saw(hz(root + up), n, d * s) for up, s in ((0, 1), (7, -1), (12, 0.6)))
            x = drive(x * 0.9, 3.2)
            x = band(x, 110, 1500 if mute else 3400)
            out.append(fade(x * np.exp(-np.arange(n) / SR * (15 if mute else 1.3)), 0.002, 0.02))
        return out

    def guitar(bar, root, hold=False):
        hits = [(0, 16.6, False)] if hold else [(0, 3, False), (3, 1, True), (4, 2, True), (6, 2, False), (8, 1, True), (9, 1, True), (10, 1, True), (11, 3, False), (14, 1, True), (15, 1, True)]
        for k, long, mute in hits:
            for x, pan in zip(chord(root, int(long * STEP * 0.95), mute), (-0.8, 0.8)):
                put("gtr", x, bar * 16 + k, 0.34 if mute else 0.3, pan)

    # ---- 旋律
    def brass(note, beats, at, v):
        n = int(beats * BEAT * 0.96)
        t = np.arange(n) / SR
        x = sum(saw(hz(note + o), n, d, 0.012) * g for o, d, g in ((0, -0.004, 1), (0, 0.004, 1), (-12, 0, 0.8)))
        x = band(drive(x * 0.5, 1.6), 160, 3000) * np.minimum(1, t / 0.025) * (0.72 + 0.28 * np.exp(-t * 4))
        put("lead", fade(x, 0.002, 0.06), at, v, -0.12)

    def legs(at, n, v, pan):  # 左右へ走り抜ける、爪の音
        for i in range(n):
            put("fx", tick[i % 2], at + i * 0.5, v * (0.4 + 0.6 * i / n) * rng.uniform(0.7, 1.1), pan * (1 - 2 * i / n))

    def bell(note, beats, at, v, pan=0.25):  # 回収車のスピーカーと同じ、割れたオルゴールの音
        t = np.arange(int(1.3 * SR)) / SR
        ph = 2 * np.pi * np.cumsum(hz(note) * (1 + 0.006 * np.sin(2 * np.pi * 0.9 * t))) / SR
        x = (np.sin(ph) + 0.5 * np.sin(2 * ph) * np.exp(-t * 3) + 0.35 * np.sin(4.02 * ph) * np.exp(-t * 7)) * np.exp(-t * 2.8) * np.minimum(1, t / 0.004)
        x = fade(band(drive(x, 2.6), 480, 3400), 0.001, 0.1)
        put("lead", x, at, v, pan)
        put("lead", x, at + 3, v * 0.35, -pan * 2.4)  # こだま

    def sing(voice, bar, v, up=0, notes=TUNE + TUNE2):
        at = bar * 16
        for note, beats in notes:
            voice(note + up, beats, at, v)
            at += beats * 4

    def strings(bar, notes, v, bars=1):
        n = int((bars * 4 + 0.3) * BEAT)
        env = np.minimum(1, np.arange(n) / SR / 0.35)
        for i, m in enumerate(notes):
            for d, pan in ((-0.005, -0.6), (0.005, 0.6)):
                put("pad", fade(band(saw(hz(m), n, d, 0.008), 180, 1900) * env, 0.01, 0.3), bar * 16, v, pan * (1 - i * 0.2))

    CHORDS = {36: (60, 63, 67), 37: (61, 65, 68), 41: (60, 65, 68), 43: (59, 62, 67), 44: (60, 63, 68)} if beast else {40: (59, 64, 67), 45: (60, 64, 69), 48: (60, 64, 67), 50: (57, 62, 66), 47: (59, 63, 66)}
    for bar in range(BARS):
        part, root = bar // 8, ROOTS[bar % 8]
        if part == 0:  # 1：刻みだけで押す。低い半音の動き
            r = [36, 36, 37, 36, 36, 36, 42, 41][bar] if beast else [40, 40, 41, 40, 40, 40, 43, 41][bar]
            drums(bar, "beat"); bass(bar, r); guitar(bar, r)
        elif part == 1:  # 2：割れたオルゴールが節を鳴らす
            drums(bar, "beat"); bass(bar, root); guitar(bar, root); strings(bar, CHORDS[root], 0.05)
        elif part == 2:  # 3：いったん落ちて、せり上がる
            r = [36, 36, 37, 37, 41, 41, 43, 43][bar - 16] if beast else [40, 40, 36, 36, 45, 45, 47, 47][bar - 16]
            drums(bar, "half" if bar < 22 else "beat"); bass(bar, r, bar >= 20); guitar(bar, r, True)
            if bar % 2 == 0:
                strings(bar, CHORDS[r] if beast else {40: (59, 64, 67), 36: (60, 64, 67), 45: (60, 64, 69), 47: (59, 63, 69)}[r], 0.1, 2)
        else:  # 4：節を金管で歌い上げる
            drums(bar, "full"); bass(bar, root); guitar(bar, root); strings(bar, [m + 12 for m in CHORDS[root]], 0.06)
    for bar in (7, 15, 23, 31):
        fill(bar)
    for bar, v in ((0, 0.6), (8, 0.4), (16, 0.6), (24, 0.7)):
        put("fx", boom, bar * 16, v)
    if beast:
        for bar in range(0, 32, 2):
            legs(bar * 16 + 20, 20, 0.28, 0.9 if bar % 4 else -0.9)
        growl = fade(norm(band(drive(src("opengameart/roar-4", rate=0.5), 2), 50, 1400)), 0.15, 0.6)
        for bar in (0, 7, 15, 22, 23):  # 曲の節目で、うなりがせり上がる
            put("fx", growl, bar * 16 + 4, 0.22, 0.3 if bar % 2 else -0.3)
        for bar in (0, 4):  # 低い金管が、床下から這い上がる
            sing(brass, bar, 0.42, 0, CREEP[:3] + [(36, 8)])
        sing(brass, 8, 0.26)
        for at, note in ((16, 72), (18, 73), (20, 77), (22, 74)):
            strings(at, (note, note + 1), 0.05, 2)  # 擦れる半音
        sing(brass, 24, 0.34)
        sing(brass, 24, 0.14, 12)
    if not beast:
        sing(bell, 8, 0.5)
        sing(bell, 16, 0.3, 0, [(71, 2), (67, 2), (64, 4), (72, 2), (67, 2), (64, 4)])
        sing(brass, 24, 0.34)
        sing(bell, 24, 0.2, 12)
    # 警報：3つ目の部分の終わりに、回収車の後退音と同じ高さの音がせり上がる
    for i in range(0 if beast else 16):
        t = np.arange(int(0.12 * SR)) / SR
        put("fx", fade(band(drive(np.sin(2 * np.pi * hz(83) * t), 2), 600, 4000), 0.003, 0.02), 22 * 16 + i * 2, 0.03 + i * 0.006, 0.4 if i % 2 else -0.4)
    n = int(2 * 4 * BEAT)
    rise = band(rng.standard_normal(n), 700, 7000) * np.linspace(0, 1, n) ** 2.5
    put("fx", fade(norm(rise), 0.01, 0.01), 22 * 16, 0.3)

    # 太鼓が鳴る瞬間、低音と刻みをわずかに引っ込める
    hit = np.abs(buses["drum"]).max(axis=0)
    hit = np.maximum.reduceat(hit, np.arange(0, N, 256))
    level, duck = 0.0, np.zeros(len(hit))
    for _ in range(2):  # 2周して、始めと終わりをそろえる
        for i, h in enumerate(hit):
            level = max(h, level * 0.93)
            duck[i] = level
    duck = 1 - 0.3 * np.clip(np.interp(np.arange(N) / 256, np.arange(len(duck)), duck, period=len(duck)), 0, 1)
    gains = {"drum": 1.2, "bass": 0.5, "gtr": 0.8, "lead": 1.0, "pad": 1.0, "fx": 0.8}
    parts = {k: b * gains[k] * (duck if k in ("bass", "gtr", "pad") else 1) for k, b in buses.items()}
    out = sum(parts.values())
    # 小さなスピーカーでも輪郭が出るよう、低音を少し削り、中高音を持ち上げる
    out = np.stack([ring(band, c, 45, 15000) + 1.3 * ring(band, c, 1500, 9000) for c in out])
    return np.tanh(out * 1.15 / np.quantile(np.abs(out), 0.995)) * 0.9, parts


def ring(band, x, lo, hi):
    """前後に余分を付けて絞り、つなぎ目に段差を作らない"""
    p = SR
    return band(np.concatenate([x[-p:], x, x[:p]]), lo, hi)[p:p + len(x)]


def pad_mix(*layers):
    out = np.zeros(max(len(x) for x, _ in layers))
    for x, g in layers:
        out[:len(x)] += x * g
    return out
