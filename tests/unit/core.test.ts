import { describe, expect, it } from "vitest";
import { FixedLoop, STEP } from "../../src/core/loop";
import { Rng } from "../../src/core/rng";
import { computeView } from "../../src/core/view";

describe("固定ループ", () => {
  const run = (hz: number, seconds: number): number => {
    const loop = new FixedLoop();
    let n = 0;
    for (let i = 0; i < hz * seconds; i++) loop.advance(1 / hz, () => n++);
    return n;
  };
  it.each([30, 60, 90, 120, 144])("%iHzの端末でも10秒で600回になる", (hz) => {
    expect(Math.abs(run(hz, 10) - 600)).toBeLessThanOrEqual(1);
  });
  it("長く止まっても4回までしか追いつかず、残りを捨てる", () => {
    const loop = new FixedLoop();
    let n = 0;
    loop.advance(5, () => n++);
    expect(n).toBe(4);
    loop.advance(0, () => n++);
    expect(n).toBe(4);
  });
  it("補間係数は0以上1未満", () => {
    const loop = new FixedLoop();
    for (let i = 0; i < 500; i++) {
      const a = loop.advance(STEP * 0.37, () => {});
      expect(a).toBeGreaterThanOrEqual(0);
      expect(a).toBeLessThan(1);
    }
  });
});

describe("表示範囲", () => {
  it.each([
    [844, 390, 3, 779], [932, 430, 3, 780], [667, 375, 2, 640], [640, 360, 3, 640], [915, 412, 2.625, 800], [1180, 820, 2, 640], [2400, 900, 1, 960], [956, 353, 3, 975], [2400, 600, 1, 1000],
  ])("%i×%i（倍率%f）はゲーム内の幅 %i", (w, h, dpr, width) => {
    const v = computeView(w, h, dpr);
    expect(v.width).toBe(width);
    expect(v.cssW).toBeLessThanOrEqual(w + 0.01);
    expect(v.cssH).toBeLessThanOrEqual(h + 0.01);
    expect(v.cssW / v.cssH).toBeCloseTo(v.width / 360, 5);
    expect(Number.isInteger(v.scale)).toBe(true);
    // 描画は表示より粗くならない（上限の4倍を除く）
    if (v.scale < 4) expect(v.scale * 360).toBeGreaterThanOrEqual(v.cssH * dpr - 4);
  });
});

describe("乱数", () => {
  it("状態を保存して続きから同じ列を出せる", () => {
    const a = new Rng(42);
    for (let i = 0; i < 10; i++) a.next();
    const b = new Rng(a.state);
    expect([a.next(), a.next(), a.int(1, 6)]).toEqual([b.next(), b.next(), b.int(1, 6)]);
  });
  it("偏りが小さい", () => {
    const r = new Rng(7);
    let sum = 0;
    for (let i = 0; i < 100_000; i++) sum += r.next();
    expect(sum / 100_000).toBeCloseTo(0.5, 2);
  });
});
