"""録音（assets-raw/sound、すべてCC0）を切り出し、重ねて、ゲーム用の音にまとめる。

使い方: python3 tools/build-audio.py [元の音の置き場所]
置き場所を渡すと、使う録音だけを assets-raw/sound へ写してから作る。
出力: assets/sounds.bin（MP3を並べたもの）と assets/sounds.json（位置と長さ）
"""
import json
import os
import shutil
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

import numpy as np

from boss_music import compose

SR = 44100
RAW = "assets-raw/sound"
FROM = sys.argv[1] if len(sys.argv) > 1 else None
rng = np.random.default_rng(7)
cache = {}
used = set()


def src(name, at=0.0, dur=None, rate=1.0):
    """録音の一部を取り出す。rate は速さと高さ"""
    if name not in cache:
        path = f"{RAW}/{name}.mp3"
        if FROM and not os.path.exists(path):
            os.makedirs(os.path.dirname(path), exist_ok=True)
            shutil.copy(f"{FROM}/{name}.mp3", path)
        out = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
        x = np.frombuffer(out, np.float32).astype(np.float64)
        cache[name] = x / np.abs(x).max()
        used.add(name)
    x = cache[name][int(at * SR):]
    if dur is not None:
        x = x[:int(dur * SR)]
    if rate != 1:
        x = np.interp(np.arange(0, len(x) - 1, rate), np.arange(len(x)), x)
    x = norm(x)
    return fade(x, 0.002, min(0.08, len(x) / SR / 3))


def norm(x, peak=1.0):
    return x * (peak / max(1e-9, np.abs(x).max()))


def fade(x, a=0.002, b=0.05):
    x = x.copy()
    n, m = int(a * SR), int(b * SR)
    if n:
        x[:n] *= np.linspace(0, 1, n)
    if m:
        x[-m:] *= np.linspace(1, 0, m) ** 1.5
    return x


def band(x, lo=0, hi=0, soft=2):
    """なだらかな帯域通過"""
    n = len(x) + SR // 5
    f = np.maximum(np.fft.rfftfreq(n, 1 / SR), 1e-3)
    g = np.ones_like(f)
    if lo:
        g /= np.sqrt(1 + (lo / f) ** (2 * soft))
    if hi:
        g /= np.sqrt(1 + (f / hi) ** (2 * soft))
    return np.fft.irfft(np.fft.rfft(x, n) * g, n)[:len(x)]


def drive(x, k):
    """つぶして倍音を足す。スマホの小さなスピーカーでも低音の芯が聞こえるようにする"""
    return np.tanh(x * k) / np.tanh(k)


def mix(*layers):
    """(音, 音量, 遅れ秒) を重ねる"""
    layers = [(v + (0,))[:3] if len(v) < 3 else v for v in layers]
    n = max(int(d * SR) + len(x) for x, _, d in layers)
    out = np.zeros(n)
    for x, g, d in layers:
        i = int(d * SR)
        out[i:i + len(x)] += x * g
    return out


def grit(dur, count, tail=0.3, lo=900, hi=7500):
    """砂利と砂が踏まれて散る音。ごく短い雑音の粒を並べる"""
    out = np.zeros(int(dur * SR))
    for _ in range(count):
        at = int(min(0.98, rng.beta(1, 1 / tail)) * len(out))
        n = int(rng.uniform(0.0015, 0.009) * SR)
        grain = rng.standard_normal(n) * np.exp(-np.linspace(0, 5, n)) * rng.uniform(0.15, 1) ** 2
        out[at:at + n] += grain[:len(out) - at]
    return norm(band(out, lo, hi))


def swish(dur, lo, hi, peak=0.45):
    """物を振る風切り音。中心の高さが速さにつれて上がって下がる"""
    n = int(dur * SR)
    t = np.linspace(0, 1, n)
    speed = np.where(t < peak, t / peak, (1 - t) / (1 - peak)) ** 1.6
    white = rng.standard_normal(n)
    bands = [band(white, c * 0.75, c * 1.35, 3) for c in np.geomspace(lo, hi, 6)]
    pos = speed * 5
    out = sum(b * np.exp(-((pos - i) ** 2) / 0.9) for i, b in enumerate(bands))
    return norm(out * speed ** 1.4)


def thump(f0, f1, dur):
    n = int(dur * SR)
    f = np.geomspace(f0, f1, n)
    return fade(np.sin(np.cumsum(2 * np.pi * f / SR)) * np.exp(-np.linspace(0, 5, n)), 0.0005, 0.02)


def far(x, hi=1100, tail=1.8, wet=0.8):
    """遠くの音。高い音が空気に吸われ、廃ビルに何度も跳ね返って届く"""
    n = int(tail * SR)
    ir = rng.standard_normal(n) * np.exp(-np.linspace(0, 6.5, n)) * 0.03
    for d, g in ((0.11, 0.5), (0.19, 0.38), (0.31, 0.3), (0.47, 0.2)):
        ir[int(d * SR)] += g
    m = len(x) + n
    y = np.fft.irfft(np.fft.rfft(band(x, 60, hi), m) * np.fft.rfft(ir, m), m)
    return fade(mix((band(x, 60, hi), 1 - wet * 0.5), (band(y, 60, hi * 0.8), wet)), 0.01, 0.5)


def loop(x, cross):
    """終わりを始めに重ねて、つなぎ目のない繰り返しにする"""
    n = int(cross * SR)
    t = np.linspace(0, np.pi / 2, n)
    out = x[:-n].copy()
    out[:n] = out[:n] * np.sin(t) + x[-n:] * np.cos(t)
    return out


mask = lambda x: band(x, 260, 2400, 3)  # ガスマスク越しの息
S = {}  # 名前 → 音
LOOPS = set()


def add(name, *variants, peak=0.95):
    for i, x in enumerate(variants):
        S[f"{name}.{i}"] = norm(x, peak)


I, G, F, P, F2 = "impact-sounds/", "opengameart/", "freesound/", "rpg-audio/", "sci-fi-sounds/"

# ---- 銃：実射の録音を1発ずつ切り出す
shot = lambda n, at, d: fade(mix((drive(src(G + n, at - 0.002, d), 2.6), 1), (thump(150, 46, 0.12), 0.35)), 0.0003, d * 0.5)
add("shot", shot("gunshot-1", 2.06, 1.0), shot("gunshot-1", 3.435, 0.95), shot("gunshot-1", 0.002, 1.0), shot("gunshot-2", 1.415, 0.6))
add("casing", *[band(src(F + n, a, d), 1500) for n, a, d in (("casing-1", 0.87, 0.6), ("casing-1", 0.38, 0.45), ("casing-2", 0.65, 0.6), ("casing-2", 1.37, 0.6), ("casing-2", 2.15, 0.6))])
add("dry", src(G + "lever-1"))
add("rel.out", mix((src(G + "unlock-4", 0.09), 1), (src(G + "reload-2", 0.88, 0.2), 0.5, 0.03)))
add("rel.drop", mix((src(I + "impactMetal_light_004"), 0.8), (src(F + "casing-3", 0.36, 0.5), 0.6, 0.06), (grit(0.2, 12), 0.2)))
add("rel.pouch", mix((src(P + "handleSmallLeather2"), 1), (src(P + "clothBelt", 0, 0.4), 0.5)))
add("rel.in", mix((src(G + "reload-3"), 1), (src(I + "impactMetal_medium_001"), 0.6, 0.028), (src(P + "metalClick", 0.13, 0.12), 0.6, 0.05)))
add("rel.rack", mix((src(G + "reload-4"), 1), (src(G + "lever-2"), 0.4, 0.17)))

# ---- 体の動き
sole = lambda i: drive(src(f"{I}footstep_concrete_00{i}"), 3)
boot = lambda i: band(src(f"{P}footstep0{i}"), 250)
STONE = [(0, 0), (1, 1), (2, 2), (3, 7), (4, 8)]
add("step.stone", *[mix((sole(a), 0.8), (boot(b), 0.55, 0.004), (grit(0.16, 34), 0.42, 0.012)) for a, b in STONE])
add("step.metal", *[mix((sole(i), 0.55), (src(f"{I}impactPlate_light_00{i}"), 0.75), (src(f"{I}impactTin_medium_00{i}"), 0.5, 0.006), (boot(5), 0.25, 0.03)) for i in range(5)])
drop = mix((drive(src(I + "impactSoft_heavy_000"), 3), 0.7), (sole(1), 0.7), (sole(3), 0.6, 0.035), (src(P + "dropLeather", 0.05), 0.4, 0.02))
add("land.stone", mix((drop, 1), (grit(0.35, 90), 0.5, 0.01)), mix((drop, 1), (boot(8), 0.4, 0.02), (grit(0.3, 70), 0.45, 0.02)))
add("land.metal", mix((drop, 0.7), (src(I + "impactPlate_heavy_000"), 0.7), (src(I + "impactPlate_medium_001"), 0.5, 0.03)))
add("cloth", *[src(f"{P}cloth{i}") for i in (1, 2, 3, 4)])
add("gear", band(src(P + "clothBelt"), 500), band(src(P + "beltHandle2"), 500), band(src(P + "clothBelt2"), 500))
add("roll", mix((src(P + "cloth3"), 0.7), (src(P + "dropLeather"), 0.6, 0.08), (drive(src(I + "impactSoft_medium_001"), 3), 0.5, 0.14), (grit(0.4, 130, 0.8), 0.45, 0.06), (src(P + "clothBelt2"), 0.25, 0.1)))
rasp = band(rng.standard_normal(int(0.6 * SR)), 500, 3800) * np.interp(np.arange(int(0.6 * SR)) / SR, (0, 0.05, 0.3, 0.6), (0, 1, 0.6, 0)) * (0.6 + 0.4 * np.abs(band(rng.standard_normal(int(0.6 * SR)), 5, 40)) / 0.05).clip(0, 1.4)
add("slide", mix((norm(rasp), 0.55), (grit(0.65, 420, 1), 0.7), (src(P + "cloth1", 0.03), 0.5), (sole(2), 0.6), (src(P + "clothBelt2"), 0.2, 0.1)))
jet = band(np.random.default_rng(11).standard_normal(int(0.42 * SR)), 260, 5200) * np.interp(np.arange(int(0.42 * SR)) / SR, (0, 0.012, 0.09, 0.24, 0.42), (0, 1, 0.75, 0.28, 0))
add("boost", mix((norm(jet), 0.8), (thump(150, 55, 0.16), 0.55), (band(src(G + "campfire-1", 11.55, 0.4), 80), 0.5, 0.02), (src(P + "metalClick"), 0.35), (src(I + "impactPlate_light_001"), 0.2, 0.01)))
breath = src(G + "breath-3")
add("breath", fade(mask(breath[:int(1.6 * SR)]), 0.05, 0.2), fade(mask(breath[int(1.6 * SR):]), 0.05, 0.2))
add("heart", drive(band(src(G + "heartbeat-1", 0.2, 0.5), 30, 300), 5))
hit = lambda i: drive(src(f"{I}impactPunch_heavy_00{i}"), 2.5)
add("hurt", mix((hit(0), 1), (src(P + "cloth4", 0.05), 0.4), (mask(src(F + "gasp-1", 0.05)), 0.8, 0.05)), mix((hit(2), 1), (src(P + "clothBelt2"), 0.3), (mask(src(F + "gasp-2")), 0.8, 0.04)))
add("die", mix((mask(src(F + "gasp-3", 0.05, 0.7)), 0.7), (drop, 0.9, 0.45), (src(P + "clothBelt2"), 0.4, 0.5), (sole(4), 0.7, 0.72), (grit(0.4, 60), 0.3, 0.5), (mask(breath[int(1.7 * SR):int(3 * SR)]), 0.35, 0.9)))

# ---- 近接
add("swing.light", *[mix((swish(d, 700, 4200), 1), (src(P + "cloth2", 0.05), 0.12)) for d in (0.17, 0.2)])
add("swing.mid", *[mix((swish(d, 320, 2300), 1), (src(G + "whoosh-5"), 0.4, 0.06), (src(P + "cloth4", 0.05), 0.15)) for d in (0.27, 0.3)])
add("swing.heavy", mix((swish(0.45, 130, 1300), 1), (src(G + "whoosh-2", rate=0.6), 0.6, 0.12), (src(P + "clothBelt2"), 0.15)))
wet = lambda i: src(f"{G}squish-{i}")
add("flesh.blade", *[mix((src(P + "chop", 0.02), 0.8), (src(P + n, a, 0.2), 0.4), (hit(i), 0.55), (wet(w), 0.45, 0.015)) for i, n, a, w in ((1, "knifeSlice", 0.2, 4), (3, "knifeSlice2", 0.24, 5))])
add("flesh.blunt", *[mix((hit(i), 1), (src(I + f"impactPunch_medium_00{i}", 0.02), 0.5), (src(G + "clang-3", 0, 0.35), 0.16), (wet(3), 0.22, 0.01)) for i in (0, 2, 4)])
add("flesh.heavy", mix((src(G + "ground_slam-4", 0.03), 0.8), (hit(4), 1), (thump(110, 38, 0.2), 0.5), (wet(1), 0.3, 0.02), (grit(0.4, 60), 0.25, 0.05)))
add("metal.hit", *[mix((src(f"{I}impactMetal_medium_00{i}"), 0.8), (src(f"{I}impactPlate_medium_00{i}"), 0.7), (src(G + f"clang-{c}", 0, 0.7), 0.4), (src(G + "hammer-5"), 0.25)) for i, c in ((0, 1), (1, 2), (3, 3))])

# ---- 着弾
add("bullet.flesh", *[mix((drive(src(f"{I}impactPunch_medium_00{i}", 0.02), 2), 1), (wet(w), 0.45)) for i, w in ((0, 3), (1, 4), (3, 5))])
add("bullet.stone", *[mix((src(G + h), 0.6), (drive(src(f"{I}impactMining_00{i}"), 3), 0.8), (grit(0.5, 70, 0.6), 0.45, 0.03)) for h, i in (("hammer-3", 0), ("hammer-4", 1), ("hammer-3", 2), ("hammer-4", 3))])
add("bullet.metal", *[mix((src(f"{I}impactMetal_light_00{i}"), 0.9), (src(G + "hammer-5"), 0.5), (src(G + "clang-4"), 0.25)) for i in (0, 2, 3)])

add("ignite", mix((src(F + "matchstick-1", 0, 0.7), 0.8), (band(src(G + "campfire-1", 11.55, 0.5), 80), 0.7, 0.05)))
add("burn", *[band(src(G + "campfire-1", a, 0.5), 80) for a in (3.3, 4.6, 10.35)])

# ---- 敵
add("dog.bark", *[src(f"{G}dog-{i}", rate=0.88) for i in (1, 2, 3, 5)])
add("dog.growl", src(G + "roar-4", rate=1.15))
add("dog.yelp", src(G + "dog-2", rate=1.45), src(G + "dog-5", rate=1.35))
add("dog.die", mix((src(G + "roar-5", rate=1.1), 0.8), (drive(src(I + "impactSoft_heavy_003"), 3), 0.7, 0.4), (grit(0.3, 50), 0.3, 0.42)))
add("dog.step", *[mix((boot(i)[:int(0.12 * SR)], 0.8), (grit(0.09, 14), 0.5)) for i in (5, 7, 8)])
rotor = src(G + "helicopter-2", rate=1.75)
S["drone.loop"] = norm(loop(band(mix((rotor, 1), (band(rng.standard_normal(len(rotor)), 1500, 5000) * np.abs(band(np.abs(rotor), 0, 40)), 0.5)), 90), 0.25), 0.9)
add("drone.spot", mix((src(G + "lever-2"), 0.6), (src(G + "drill-3", 0.05, 0.35, 1.3), 0.6, 0.04)))
add("drone.charge", fade(src(G + "drill-1", 0.02, 0.66, 1.1), 0.05, 0.06))
add("drone.fire", mix((drive(src(G + "gunshot-4", 1.6, 0.26, 1.25), 2), 0.9), (src(G + "reload-3", 0.02), 0.5, 0.05)))
add("drone.die", mix((src(G + "car_crash-1"), 0.9), (src(F2 + "lowFrequency_explosion_000", 0, 1.0), 0.6), (src(G + "electric-1", 0.4, 0.5), 0.35, 0.1), (src(I + "impactPlate_heavy_002"), 0.6, 0.6), (src(F + "casing-3", 0.35, 0.8), 0.25, 0.75)))

# ---- 物と設備
add("pick", mix((src(P + "handleSmallLeather"), 1), (src(P + "metalClick", 0.12, 0.15), 0.3, 0.08)), mix((src(P + "handleSmallLeather2"), 0.9), (src(P + "handleCoins2", 0.03, 0.15), 0.3, 0.06)), mix((src(P + "cloth4", 0.05), 0.8), (src(P + "beltHandle1"), 0.3, 0.05)))
add("bag.open", mix((src(G + "zipper-1", 0.6, 0.6), 1), (src(P + "clothBelt2"), 0.5, 0.1)))
add("bag.close", mix((src(G + "zipper-1", 2.4, 0.4), 1), (src(P + "clothBelt"), 0.4, 0.2)))
add("swap", mix((src(P + "drawKnife3", 0.05), 0.5), (src(P + "clothBelt2", 0, 0.4), 0.8), (src(P + "metalClick", 0.12, 0.15), 0.5, 0.18)))
add("heal", mix((src(G + "paper-5"), 0.7), (src(P + "cloth2"), 0.6, 0.35), (mask(breath[int(1.7 * SR):int(3 * SR)]), 0.5, 0.6)))
add("gate", mix((src(G + "lever-1"), 0.5), (src(F + "gate-1", 0.42, 2.0), 0.9, 0.15), (src(F + "gate-1", 4.36, 0.6), 1, 1.7), (band(src(F + "generator-1", 0, 3.4), 60, 2500), 0.4, 1.9)))
add("crate", mix((src(P + "metalLatch", 0.02), 0.9), (src(P + "creak2"), 0.4, 0.2), (src(I + "impactMetal_medium_003"), 0.5, 0.75)))
add("analyze", mix((src(G + "lever-1"), 0.7), (fade(src(F + "fridge-1", 0, 2.4), 0.3, 0.5), 0.9, 0.2), (src(G + "electric-1", 0.2, 0.5), 0.25, 0.5), (src(G + "electric-1", 0.5, 0.5), 0.3, 1.3), (src(P + "metalLatch", 0.02), 0.9, 2.3), (src(P + "creak2"), 0.3, 2.5)))
add("cook", mix((src(F + "matchstick-1", 0, 0.7), 0.7), (fade(band(src(G + "campfire-1", 3.3, 1.9), 1500, 9000), 0.15, 0.6), 0.9, 0.5), (src(I + "impactTin_medium_001"), 0.35, 0.75), (src(I + "impactPlate_light_002"), 0.35, 1.35), (src(I + "impactTin_medium_003"), 0.3, 1.9)))
knock = lambda *n: mix(*[(src(f"{G}hammer-{1 + i % 2}"), 0.8 + 0.2 * (i % 2), i * 0.3) for i in range(*n)])
add("build", mix((src(P + "cloth1"), 0.9), (src(P + "cloth3"), 0.8, 0.4), (knock(3), 0.8, 0.75), (src(P + "clothBelt2"), 0.5, 1.6)))
add("upgrade", mix((src(G + "wrench-2", 0.05, 0.9), 0.6), (knock(3), 0.9, 0.7), (src(I + "impactMetal_heavy_001"), 0.6, 1.55)))
add("craft", mix((src(F + "casing-3", 0.3, 0.8), 0.6), (src(G + "lever-1"), 0.8, 0.35), (src(G + "lever-2"), 0.8, 0.7), (src(F + "casing-2", 0.65, 0.4), 0.4, 0.85)))
add("ammo", mix((src(F + "casing-3", 0.3, 0.5), 0.5), (src(P + "handleSmallLeather2"), 0.8), (src(P + "metalClick", 0.12, 0.15), 0.5, 0.2)))
add("coins", src(P + "handleCoins", 0.02, 0.45), src(P + "handleCoins2"))
add("rest", mix((src(P + "cloth1"), 0.7), (src(P + "dropLeather"), 0.6, 0.3), (fade(mask(breath), 0.1, 0.4), 0.7, 0.6)))
add("tap", src("ui-audio/switch1", 0, 0.12), src("ui-audio/switch7", 0.01, 0.12))

# ---- 環境：ときどき聞こえる音
add("far.crow", far(mix((src(G + "crow-1"), 1), (src(G + "crow-1", rate=0.95), 0.8, 0.75), (src(G + "crow-1", rate=1.04), 0.5, 1.7)), 2600, 1.4, 0.5))
add("far.metal", far(src(G + "clang-3", rate=0.6), 900, 2.6), far(mix((src(F + "gate-1", 0.4, 2.2, 0.8), 1),), 1500, 2.2), far(mix((src(I + "impactPlate_heavy_004", rate=0.55), 1), (src(I + "impactPlate_heavy_001", rate=0.5), 0.6, 0.35)), 1000, 2.6))
add("far.shot", far(src(G + "gunshot-1", 2.055, 1.2), 650, 3.0, 0.9), far(mix(*[(src(G + "gunshot-4", a, 0.4), g, d) for a, g, d in ((0.45, 0.8, 0), (0.81, 1, 0.42), (1.6, 0.9, 1.5))]), 520, 2.8, 0.9))
add("far.dog", far(mix(*[(src(f"{G}dog-{i}", rate=0.92), g, d) for i, g, d in ((3, 1, 0), (1, 0.8, 0.45), (4, 0.9, 1.3))]), 1000, 2.0, 0.8))
add("far.thunder", band(src(G + "thunder-1"), 40, 700))
heli = src(G + "helicopter-1", 1.0, 13.5)
add("far.heli", fade(band(heli, 50, 700) * np.interp(np.linspace(0, 1, len(heli)), (0, 0.55, 1), (0.05, 1, 0)), 1.5, 3))
add("far.wolf", far(src(F + "wolf_howl-2"), 900, 2.4, 0.7))
rubble = lambda i: mix((drive(src(f"{I}impactMining_00{i}"), 2), 0.7), (grit(1.1, 120, 0.7), 0.6, 0.05), (sole(i), 0.4, 0.4))
add("rubble", far(rubble(0), 3500, 0.9, 0.4), far(rubble(4), 3000, 0.9, 0.4))
cave = lambda x: far(x, 5000, 1.3, 0.55)
add("drip", cave(src(F + "drip-2", 1.55, 0.3)), cave(src(F + "drip-4", 2.81, 0.5)), cave(src(F + "drip-1", 4.35, 0.4)))
add("litter", band(src(G + "leaves-4"), 300, 6000), band(src(G + "leaves-2"), 300, 6000), band(src(G + "plastic-3"), 300, 6000))
add("flap", *[band(src(f"{P}cloth{i}", rate=0.75), 0, 2600) for i in (1, 3, 4)])
add("creak", far(src(P + "creak1", rate=0.6), 2200, 1.2, 0.4), far(src(P + "creak3", rate=0.5), 1800, 1.2, 0.4))
add("gust", band(src(G + "wind-1", 0.8, 5.0), 120), band(src(G + "wind-2", 0.8, 5.0), 120))

# ---- 高架と倉庫：ワイヤー、動く棚、きしむ高架、ツタの葉ずれ、遠くの倉庫の機械
reel = lambda r: fade(mix((band(src(G + "drill-3", 0.1, 0.5, r), 500, 6000), 0.45), (swish(0.4, 900, 5200, 0.3), 0.6), (src(P + "metalClick", 0.12, 0.15), 0.8)), 0.003, 0.2)
add("wire", reel(1.25), reel(1.35))
add("wire.hit", mix((src(I + "impactMetal_medium_001", rate=1.25), 0.9), (src(P + "metalClick", 0.12, 0.15, 0.8), 0.6, 0.03)), mix((src(I + "impactMetal_medium_003", rate=1.2), 0.9), (src(P + "metalClick", 0.12, 0.15, 0.7), 0.6, 0.03)))
add("lift.go", mix((src(G + "lever-1", rate=0.7), 0.7), (fade(band(src(G + "drill-1", 0.1, 1.2, 0.5), 60, 1500), 0.15, 0.6), 0.6, 0.1)))
add("lift.stop", mix((src(I + "impactPlate_heavy_001", rate=0.8), 0.8), (src(G + "lever-2", rate=0.75), 0.5, 0.05)))
add("far.girder", far(mix((src(P + "creak1", rate=0.34), 1), (src(I + "impactMetal_heavy_001", rate=0.38), 0.4, 1.2)), 1300, 2.6, 0.75), far(mix((src(P + "creak3", rate=0.32), 1), (src(P + "creak2", rate=0.4), 0.6, 1.0)), 1200, 2.6, 0.75))
add("vines", *[fade(mix((band(src(G + a, rate=0.7), 250, 5200), 1), (band(src(G + b, rate=0.6), 250, 4200), 0.8, 0.5)), 0.05, 0.4) for a, b in (("leaves-4", "leaves-2"), ("leaves-2", "leaves-4"))])
add("far.sorter", far(mix((fade(band(src(G + "drill-1", 0.1, 1.6, 0.42), 50, 900), 0.3, 0.6), 0.9), (src(G + "lever-1", rate=0.6), 0.7, 1.5), (src(I + "impactPlate_heavy_002", rate=0.6), 0.7, 1.9)), 1300, 2.2, 0.7))

# ---- 水：浅瀬を歩く、飛び込む、流れる、水門を回す
wade = lambda n, at, d, r=1.0: fade(band(src(G + n, at, d, r), 120, 7000), 0.006, d * 0.5)
add("step.water", mix((wade("splash-2", 0.14, 0.34, 0.9), 1), (sole(0), 0.16)), mix((wade("splash-5", 0.08, 0.34, 0.85), 1), (sole(2), 0.16)), mix((wade("splash-2", 0.1, 0.36, 1.08), 1), (sole(3), 0.16)), mix((wade("splash-4", 0.06, 0.24, 0.8), 0.9), (wade("splash-5", 0.12, 0.3, 1.05), 0.6)))
add("splash", mix((fade(band(src(G + "splash-3", 0.75, 1.3), 90), 0.01, 0.6), 1), (src(G + "splash-1"), 0.6), (thump(120, 50, 0.18), 0.4)), mix((fade(band(src(G + "splash-3", 0.35, 1.1, 0.9), 90), 0.01, 0.5), 1), (src(G + "splash-5"), 0.6), (thump(120, 50, 0.18), 0.4)))
add("valve", mix((src(G + "wrench-2", 0.05, 0.9, 0.7), 0.6), (src(P + "creak2", rate=0.7), 0.7, 0.25), (src(P + "creak3", rate=0.7), 0.6, 0.75), (src(F + "gate-1", 0.42, 1.4, 0.8), 0.6, 1.0), (fade(band(src(G + "water_flow-2", 0.2, 3.6, 0.8), 60, 5000), 1.0, 1.6), 0.8, 1.1)))
add("choke", mask(src(F + "gasp-1", 0.05)), mask(src(F + "gasp-2")))
# 放水：管が鳴り、しずくが増え、水の柱が落ちて水面を叩く
add("fall.warn", fade(mix((band(src(P + "creak3", rate=0.45), 40, 1600), 0.9), (cave(src(F + "drip-2", 1.55, 0.3)), 0.7, 0.15), (cave(src(F + "drip-4", 2.81, 0.5)), 0.7, 0.45), (fade(band(src(G + "water_flow-1", 0.3, 1.2, 0.9), 200, 5000), 1.0, 0.1), 0.5)), 0.02, 0.25))
deluge = lambda r, a: fade(mix((band(src(G + "water_flow-3", 0.2, 3.2 * r, r), 60, 7000), 1), (band(src(G + "water_flow-2", a, 3.2 * r * 0.8, r * 0.8), 50, 3800), 1), (band(rng.standard_normal(int(SR * 3.0)), 45, 420) * 0.35, 0.8), (band(src(G + "splash-3", 0.35, 1.3, 0.6), 50, 5000), 1.1, 0.18), (thump(90, 32, 0.5), 0.9, 0.18)), 0.08, 0.7)
add("fall.on", deluge(0.75, 0.3), deluge(0.68, 1.6))
S["stream"] = norm(loop(band(src(G + "water_flow-2", 0.2, 8.2), 90, 6500), 1.2), 0.85)

# ---- 水辺の生き物：泡、ドロハミ、ドロツツキ、遠くの気配
bub = lambda n, at=0.0, d=None, r=1.0: band(src(G + n, at, d, r), 90, 5000)
add("mud.bubble", mix((bub("bubbles-2", r=0.8), 1)), mix((bub("bubbles-3", r=0.75), 1), (bub("bubbles-5", r=0.9), 0.5, 0.12)), bub("bubbles-5", r=0.75))
add("mud.boil", fade(mix((bub("bubbles-1", 0.1, 1.0, 0.85), 1), (bub("bubbles-2", r=0.7), 0.8), (bub("bubbles-5", r=0.65), 0.8, 0.2), (band(src(G + "roar-4", rate=0.62), 40, 700), 0.7)), 0.02, 0.2))
maw = lambda r: mix((drive(src(G + "roar-5", rate=r), 2), 0.9), (src(G + "frog-2", rate=0.6), 0.5), (src(G + "squish-4", rate=0.7), 0.5, 0.04))
add("mud.maw", maw(0.72), maw(0.66))
add("mud.die", mix((src(G + "roar-5", rate=0.55), 0.8), (src(G + "frog-1", rate=0.55), 0.6, 0.15), (drive(src(I + "impactSoft_heavy_003", rate=0.8), 3), 0.8, 0.45)))
add("mud.step", *[mix((src(f"{G}squish-{i}", rate=0.9), 0.7), (drive(src(I + "impactSoft_heavy_000", rate=0.8), 2), 0.4)) for i in (1, 3)])
add("bird.cluck", fade(src(F + "chicken-2", 0, 0.6, 0.85), 0.01, 0.15), fade(src(F + "chicken-4", 0.0, 0.8, 0.82), 0.01, 0.2), fade(src(F + "chicken-4", 2.2, 0.8, 0.85), 0.01, 0.2))
add("bird.alarm", fade(src(F + "chicken-1", 0, 1.0, 0.9), 0.005, 0.25), fade(src(F + "chicken-3", 0, 1.0, 0.88), 0.005, 0.25))
add("bird.flap", src(G + "wing_flap-2", rate=0.9), fade(src(G + "wing_flap-1", 0, 0.7), 0.005, 0.2))
add("far.frog", *[far(mix((src(f"{G}frog-{a}", rate=0.8), 1), (src(f"{G}frog-{a}", rate=0.78), 0.8, 0.9), (src(f"{G}frog-{b}", rate=0.75), 0.5, 1.5)), 2200, 1.4, 0.45) for a, b in ((1, 2), (2, 3))])
add("far.bird", *[far(src(f"{G}bird-{i}", 0, 1.8, 0.8), 2600, 1.6, 0.5) for i in (2, 4)])
add("far.pipe", far(mix((src(P + "creak2", rate=0.42), 1), (src(I + "impactMetal_heavy_001", rate=0.5), 0.5, 0.7)), 1400, 2.4, 0.7), far(mix((src(I + "impactPlate_heavy_002", rate=0.45), 1), (src(I + "impactMetal_heavy_001", rate=0.42), 0.6, 1.1)), 1100, 2.6, 0.8))

# ---- 環境：鳴り続ける音
wind = loop(src(G + "wind-4", 0.2, 14.4), 2.0)
S["wind"] = np.stack([norm(wind, 0.9), norm(np.roll(wind, len(wind) // 2), 0.9)])
town = loop(band(src(F + "traffic-3", 0.3, 14.0, 0.7), 35, 260), 3.0)[:int(12 * SR)]
S["town"] = norm(loop(town, 1.5), 0.9)
S["generator"] = norm(loop(src(F + "generator-2", 0.5, 7.0), 1.0), 0.8)
S["fridge"] = norm(loop(src(F + "fridge-1", 1.0, 7.0), 1.0), 0.8)
LOOPS = {"wind", "town", "generator", "fridge", "drone.loop", "stream"}
PAD = 0.15  # MP3は前後に無音が付くので、繰り返す音は両側に余分を持たせる


# ---- 散弾銃：実射を低く太くし、腹に響く芯と、少し長い余韻を重ねる
wide = lambda n, at, d: fade(mix((drive(src(G + n, at - 0.002, d, 0.74), 3.4), 1), (drive(src(G + "gunshot-2", 1.413, 0.5, 0.86), 2), 0.45, 0.004), (thump(105, 32, 0.26), 0.75)), 0.0003, d * 0.6)
add("shot.wide", wide("gunshot-1", 2.06, 1.25), wide("gunshot-1", 3.435, 1.2), wide("gunshot-1", 0.002, 1.25))
add("shell.in", mix((src(G + "reload-3", 0, 0.3, 1.18), 0.9), (src(P + "metalClick", 0.13, 0.12, 0.8), 0.7, 0.07)), mix((src(G + "reload-3", 0, 0.3, 1.08), 0.9), (src(P + "metalClick", 0.13, 0.12, 0.88), 0.7, 0.06)))
add("shell.pump", mix((src(G + "reload-4", 0, 0.5, 0.86), 1), (src(G + "lever-2", 0, 0.3, 0.9), 0.6, 0.16), (src(I + "impactMetal_medium_001", 0, 0.2, 0.9), 0.35, 0.2)))


# ---- 小銃：実射を短く切り、乾いた高い音を足す。続けて鳴っても、1発ずつ聞こえるようにする
auto = lambda n, at, r: fade(mix((drive(src(G + n, at - 0.002, 0.42, r), 3), 1), (band(src(G + n, at - 0.002, 0.12, r * 1.3), 2200), 0.5), (thump(130, 48, 0.1), 0.45)), 0.0003, 0.26)
add("shot.auto", auto("gunshot-1", 2.06, 0.9), auto("gunshot-1", 3.435, 0.92), auto("gunshot-1", 0.002, 0.88), auto("gunshot-1", 2.06, 0.94))


# ---- 収集車：発電機とエンジンの録音を低くして、大きな車体の音にする
def tone(freqs, dur, lo=500, hi=3200):
    """割れたスピーカーや警報器の音"""
    t = np.arange(int(dur * SR)) / SR
    return band(drive(sum(np.sin(2 * np.pi * f * t + 0.6 * np.sin(2 * np.pi * f * 2 * t)) for f in freqs), 2.2), lo, hi)


diesel = band(mix((drive(src(F + "generator-2", 0.5, 6.0, 0.62), 2.4), 1)), 45, 2600)
S["truck.loop"] = norm(loop(diesel[:int(6 * SR)], 1.0), 0.9)
NOTES = [(67, 1), (71, 1), (74, 2), (72, 1), (69, 1), (71, 2), (67, 1), (64, 1), (69, 2), (66, 1), (62, 1), (67, 3), (None, 1)]  # 収集の合図の曲（このゲームのために作った節）
tune, at = np.zeros(int(0.34 * 19 * SR) + SR), 0.0
for note, beats in NOTES:
    if note:
        t = np.arange(int(1.1 * SR)) / SR
        f = 440 * 2 ** ((note - 69) / 12)
        # 伸びたテープのように、音程がゆっくり揺れる
        ph = 2 * np.pi * np.cumsum(f * (1 + 0.011 * np.sin(2 * np.pi * 0.9 * (t + at)) + 0.004 * np.sin(2 * np.pi * 6.3 * (t + at)))) / SR
        bell = (np.sin(ph) + 0.5 * np.sin(2 * ph) * np.exp(-t * 3) + 0.35 * np.sin(4.02 * ph) * np.exp(-t * 7)) * np.exp(-t * 2.6) * np.minimum(1, t / 0.004)
        i = int(at * SR)
        tune[i:i + len(bell)] += bell
    at += beats * 0.34
n_tune = int(0.34 * sum(b for _, b in NOTES) * SR)
crackle = (np.random.default_rng(5).random(len(tune)) > 0.9994) * 0.5
S["truck.song"] = norm(band(drive(norm(tune), 3.2) + crackle, 480, 3000)[:n_tune], 0.85)
LOOPS |= {"truck.loop", "truck.song"}
add("truck.horn", fade(tone((311, 392, 466), 0.85, 260, 2800), 0.01, 0.12))
add("truck.start", mix((src(G + "drill-3", 0.05, 0.35, 0.5), 0.5), (diesel[:int(1.4 * SR)] * np.linspace(0.2, 1, int(1.4 * SR)), 0.9, 0.5)))
add("truck.beep", mix(*[(fade(tone((1050,), 0.17, 600, 4000), 0.004, 0.02), 1, i * 0.34) for i in range(2)]))
rev = src(F + "generator-2", 0.5, 3.0)
pos = np.cumsum(np.interp(np.arange(int(0.95 * SR)) / SR, (0, 0.5, 0.95), (0.6, 1.5, 1.15)))
add("truck.rev", fade(drive(np.interp(pos[pos < len(rev)], np.arange(len(rev)), rev), 3), 0.03, 0.25))
squeal = band(np.random.default_rng(9).standard_normal(int(0.6 * SR)), 700, 1500, 4) * np.interp(np.arange(int(0.6 * SR)) / SR, (0, 0.04, 0.3, 0.6), (0, 1, 0.5, 0))
add("truck.skid", mix((norm(squeal), 0.5), (grit(0.6, 360, 1), 0.7), (thump(90, 40, 0.3), 0.5)))
add("truck.hopper", mix((src(G + "drill-1", 0.02, 0.66, 0.6), 0.5), (src(F + "gate-1", 0.42, 0.9, 0.8), 0.9), (src(I + "impactPlate_heavy_002", rate=0.8), 0.5, 0.35)))
add("truck.throw", *[mix((src(f"{I}impactTin_medium_00{i}"), 0.8), (src(G + "whoosh-5"), 0.5, 0.02), (src(F + "casing-3", 0.36, 0.4), 0.3, 0.04)) for i in (0, 2, 4)])
add("truck.crash", mix((src(G + "car_crash-1"), 1), (src(I + "impactPlate_heavy_000", rate=0.6), 0.9), (thump(95, 30, 0.4), 0.9), (src(G + "ground_slam-4", 0.03), 0.6), (grit(1.0, 200, 0.6), 0.4, 0.1)))
hiss = band(np.random.default_rng(13).standard_normal(int(2.0 * SR)), 1800, 9000) * np.interp(np.arange(int(2.0 * SR)) / SR, (0, 0.05, 0.5, 2.0), (0, 1, 0.55, 0))
add("truck.steam", mix((norm(hiss), 0.6), (src(P + "creak2"), 0.5), (src(I + "impactMetal_heavy_001", rate=0.8), 0.6, 0.35)))

# ---- 曲：ボス戦だけで鳴る
S["bgm.boss"], _ = compose(src, band, drive, thump, norm, fade)
LOOPS.add("bgm.boss")
S["bgm.returner"], _ = compose(src, band, drive, thump, norm, fade, True)
LOOPS.add("bgm.returner")


# ---- エリア3の生き物と機械：カゲバリ、仕分け機、ヌケミチ、投げた光り物
legs = lambda n, gap, r: [(band(src(P + "metalClick", 0, 0.08, r * (1 + 0.1 * (i % 3))), 900, 6500), 0.5 + 0.3 * (i % 2), i * gap * (1 + 0.15 * (i % 2))) for i in range(n)]
add("lurk.tick", fade(mix(*legs(4, 0.055, 1.5)), 0.001, 0.05), fade(mix(*legs(6, 0.045, 1.35)), 0.001, 0.05))
add("lurk.hiss", fade(mix((band(src(G + "hiss-2", 0, 0.8, 0.8), 300, 7000), 1), (band(src(G + "crickets-3", 0.1, 0.5, 0.5), 400, 5000), 0.7), *legs(5, 0.05, 1.2)), 0.02, 0.2))
add("lurk.leap", mix((swish(0.45, 250, 1500), 0.8), (fade(band(src(G + "hiss-3", 0, 0.5, 0.95), 300, 7000), 0.01, 0.2), 0.7)))
add("lurk.land", mix((drive(src(I + "impactSoft_heavy_003", rate=0.9), 2), 0.9), (src(I + "impactWood_medium_001", rate=0.8), 0.5), *legs(4, 0.03, 1.2)))
add("lurk.climb", fade(mix((band(src(P + "creak3", 0, 0.7, 1.7), 600, 5000), 0.5), *legs(9, 0.07, 1.4)), 0.01, 0.15))
add("lurk.die", fade(mix((band(src(G + "hiss-1", 0, 1.0, 0.62), 200, 5000), 0.9), (src(G + "squish-3", rate=0.75), 0.7, 0.08), (src(I + "impactWood_heavy_002", rate=0.75), 0.7, 0.4), *legs(7, 0.06, 1.1)), 0.005, 0.25))
add("sorter.roll", *[fade(mix((band(src(G + "drill-1", at, 0.55, 0.38), 50, 900), 0.8), (src(I + "impactMetal_light_001", rate=0.6), 0.25, 0.12)), 0.12, 0.3) for at in (0.1, 0.35)])
add("sorter.turn", mix((src(G + "lever-1", rate=0.75), 0.7), (tone([740], 0.13), 0.28, 0.1), (tone([740], 0.13), 0.28, 0.36), (fade(band(src(G + "drill-1", 0.2, 0.6, 0.55), 60, 1300), 0.05, 0.25), 0.5, 0.1)))
add("sorter.draw", mix((fade(band(src(G + "drill-3", 0.05, 0.7, 0.7), 90, 2600), 0.1, 0.1), 0.7), (band(src(G + "hiss-4", 0, 0.5, 1.1), 700, 7000), 0.4, 0.25), (tone([880], 0.1), 0.3), (tone([880], 0.1), 0.3, 0.2), (tone([880], 0.1), 0.3, 0.4)))
add("sorter.ram", mix((src(I + "impactPlate_heavy_001", rate=0.7), 1), (band(src(G + "hiss-4", 0.05, 0.4, 0.9), 500, 7000), 0.6), (thump(95, 40, 0.25), 0.8)))
add("nuke.run", mix((band(src(F + "chicken-1", 0, 0.35, 2.7), 1500, 9000), 0.35), (grit(0.5, 50, 0.9), 0.7, 0.12)))
add("lure.throw", swish(0.3, 300, 1700))
add("lure.hit", *[mix((src(I + f"impactTin_medium_00{i}", rate=1.15), 0.9), (src(I + f"impactGlass_light_00{i}", rate=0.9), 0.3, 0.02), (src(F + "casing-3", 0.35, 0.4, 0.8), 0.25, 0.08)) for i in (0, 2, 3)])


# ---- 望遠猟銃：大きな一発。山に返ってくる余韻を長く残す。撃った後に槓桿を引く音
heavy = lambda n, at, d: fade(mix((drive(src(G + n, at - 0.002, d, 0.84), 3.6), 1), (band(src(G + n, at - 0.002, 0.16, 1.2), 1800), 0.5), (thump(92, 28, 0.3), 0.8), (src(G + n, at, d, 0.6), 0.22, 0.11)), 0.0003, d * 0.7)
add("shot.heavy", heavy("gunshot-1", 2.06, 1.3), heavy("gunshot-1", 3.435, 1.25), heavy("gunshot-1", 0.002, 1.3))
add("bolt", mix((src(G + "lever-2", 0, 0.3, 1.1), 0.9), (src(G + "reload-4", 0, 0.5, 1.12), 0.9, 0.16), (src(P + "metalClick", 0.13, 0.12, 0.9), 0.6, 0.38)))


# カエリビト。獣のうなり、爪、異物の結晶の鳴り
crystal = lambda r, d, v=1: fade(band(mix(*[(src(f"{I}impactGlass_medium_00{i}", rate=r * k), v * 0.6, i * d) for i, k in ((0, 1), (1, 1.18), (2, 1.5), (3, 1.33))]), 500, 12000), 0.002, 0.2)
beast = lambda n, r, at=0, d=None: band(drive(src(G + n, at, d, r), 2.2), 60, 5200)
add("returner.wake", fade(mix((beast("roar-2", 0.72), 1), (beast("zombie-2", 0.7), 0.6, 0.1), (crystal(0.6, 0.12), 0.4, 0.2)), 0.02, 0.3))
add("returner.coil", fade(mix((beast("dog-1", 0.5, 0, 0.45), 0.6), (swish(0.5, 200, 2600), 0.6), (crystal(1.1, 0.07), 0.5)), 0.02, 0.05))
add("returner.dash", mix((swish(0.55, 300, 4200), 1), (src(G + "whoosh-5", rate=0.7), 0.7), (thump(120, 36, 0.3), 0.8), (crystal(1.6, 0.03), 0.3, 0.05)))
add("returner.stop", mix((grit(0.45, 300, 1), 0.9), (norm(squeal), 0.18), (drive(src(I + "impactSoft_heavy_002"), 2), 0.6)))
add("returner.aim", mix((src(G + "reload-4", 0, 0.5, 1.05), 0.8), (src(P + "metalClick", 0, 0.12, 0.8), 0.7, 0.2)))
add("returner.raise", fade(mix((beast("zombie-4", 0.75, 0, 0.7), 1), (src(P + "cloth3", rate=0.8), 0.5)), 0.01, 0.1))
add("returner.claw", mix((swish(0.28, 700, 5200), 1), (src(P + "knifeSlice2", rate=0.75), 0.8, 0.02), (crystal(1.8, 0.02), 0.3, 0.03)))
add("returner.crouch", fade(mix((beast("roar-4", 0.72, 0, 0.9), 1), (src(P + "dropLeather", rate=0.7), 0.5)), 0.03, 0.1))
add("returner.leap", mix((swish(0.5, 180, 1700), 1), (beast("dog-3", 0.55), 0.7), (drive(src(I + "impactSoft_heavy_001", rate=0.8), 2), 0.6)))
add("returner.land", mix((thump(92, 30, 0.45), 1), (src(G + "ground_slam-4", 0.03, rate=1.1), 0.8), (drive(src(I + "impactPunch_heavy_002", rate=0.7), 2), 0.6), (grit(0.6, 240, 0.8), 0.4, 0.04)))
add("returner.kneel", fade(mix((beast("breath-1", 0.7), 0.7, 0.1), (crystal(0.8, 0.1), 0.9), (src(I + "impactSoft_heavy_003", rate=0.8), 0.6)), 0.005, 0.3))
add("returner.roar", fade(mix((beast("roar-1", 0.62), 1), (beast("roar-3", 0.8), 0.6, 0.05), (crystal(0.45, 0.15), 0.4, 0.1)), 0.02, 0.3))
add("returner.break", mix((src(G + "car_crash-1", 0, 2.0, 0.7), 0.8), (src(G + "ground_slam-4", 0.03, rate=0.7), 1), (thump(70, 24, 0.9), 1), (src(I + "impactPlate_heavy_000", rate=0.5), 0.7, 0.1), (grit(1.8, 160, 0.5), 0.7, 0.1)))
add("returner.step", *[mix((boot(i)[:int(0.14 * SR)], 0.8), (src(f"{I}impactGlass_light_00{k}", rate=1.3), 0.12, 0.01), (drive(src(f"{I}impactSoft_heavy_00{k}", rate=0.9), 2), 0.4)) for i, k in ((5, 0), (7, 2), (8, 3))])
add("returner.die", fade(mix((beast("roar-5", 0.55), 1), (beast("zombie-5", 0.6), 0.6, 0.5), (crystal(0.5, 0.18), 1, 0.3), (src(I + "impactGlass_heavy_001", rate=0.6), 0.9, 0.9), (src(I + "impactSoft_heavy_000", rate=0.7), 0.9, 1.1)), 0.005, 0.5))
# 遺物。低いうなりに、逆回しの鐘が重なる
bell = src(I + "impactBell_heavy_001", 0, 1.8, 0.45)[::-1]
add("relic.hum", fade(mix((norm(band(bell, 60, 3000)), 0.9), (tone([55, 82.5, 116.5], 2.4), 0.35), (crystal(0.35, 0.3), 0.3, 1.4)), 0.3, 0.9))

def encode(item):
    name, x = item
    x = np.atleast_2d(x)
    n = x.shape[1]
    if name in LOOPS:
        p = int(PAD * SR)
        x = np.concatenate([x[:, -p:], x, x[:, :p]], axis=1)
    x = np.clip(x, -0.98, 0.98)
    rate = "96k" if x.shape[0] == 2 else "40k" if name.startswith("far.") else "64k" if name in LOOPS or name == "gust" or name.startswith("gust.") else "88k"  # 遠くの音は高い成分がないので、小さくしても変わらない
    pcm = (x.T * 32767).astype("<i2").tobytes()
    out = subprocess.run(["ffmpeg", "-v", "error", "-f", "s16le", "-ar", str(SR), "-ac", str(x.shape[0]), "-i", "-", "-c:a", "libmp3lame", "-b:a", rate, "-map_metadata", "-1", "-f", "mp3", "-"], input=pcm, capture_output=True, check=True).stdout
    return name, n / SR, out


with ThreadPoolExecutor(4) as ex:
    done = list(ex.map(encode, S.items()))
index, at = {}, 0
with open("assets/sounds.bin", "wb") as f:
    for name, sec, data in done:
        index[name] = {"at": at, "size": len(data), "sec": round(sec, 3), **({"loop": PAD} if name in LOOPS else {})}
        f.write(data)
        at += len(data)
with open("assets/sounds.json", "w") as f:
    f.write("{\n" + ",\n".join(f"  {json.dumps(k)}: {json.dumps(v)}" for k, v in index.items()) + "\n}\n")
for root, _, files in os.walk(RAW):
    for name in files:
        rel = os.path.relpath(os.path.join(root, name[:-4]), RAW)
        if name.endswith(".mp3") and rel not in used:
            print("使っていない録音:", rel)
print(f"音 {len(S)} 個、{sum(v['sec'] for v in index.values()):.0f}秒、{at / 1024:.0f}KB（元の録音 {len(used)} 個）")
