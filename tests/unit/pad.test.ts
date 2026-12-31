import { beforeEach, describe, expect, it } from "vitest";
import config from "../../src/data/pad.json";
import type { PadConfig } from "../../src/platform/pad-model";
import { PadModel } from "../../src/platform/pad-model";

let pad: PadModel;
beforeEach(() => { pad = new PadModel(config as PadConfig, { width: 844, height: 390, insetRight: 47, insetBottom: 21 }); });
const press = (id: "jump" | "fire" | "dodge", pointer: number): void => { const c = pad.center(id); pad.down(pointer, c.x, c.y); };

describe("仮想パッド", () => {
  it("移動・射撃・ジャンプを同時に押せる", () => {
    pad.down(1, 150, 250);
    pad.move(1, 206, 250);
    press("fire", 2);
    press("jump", 3);
    expect(pad.stick().x).toBeCloseTo(1, 5);
    expect(pad.isHeld("fire")).toBe(true);
    expect(pad.isHeld("jump")).toBe(true);
    expect(pad.maxFingers).toBe(3);
    pad.up(3);
    expect(pad.isHeld("fire")).toBe(true);
    expect(pad.isHeld("jump")).toBe(false);
  });
  it("射撃から指を滑らせると、撃ち続けたまま跳べる", () => {
    press("fire", 1);
    const j = pad.center("jump");
    pad.move(1, j.x, j.y);
    expect(pad.isHeld("fire")).toBe(true);
    expect(pad.isHeld("jump")).toBe(true);
    expect(pad.take("jump")).toBe(true);
    pad.move(1, j.x, j.y - 1);
    expect(pad.take("jump")).toBe(false);
    pad.up(1);
    expect(pad.isHeld("fire")).toBe(false);
  });
  it("計算の合間に押して離しても、1回の入力として残る", () => {
    press("jump", 1);
    pad.up(1);
    expect(pad.isHeld("jump")).toBe(false);
    expect(pad.take("jump")).toBe(true);
    expect(pad.take("jump")).toBe(false);
  });
  it("一時停止で押しっぱなしが残らない", () => {
    pad.down(1, 100, 200);
    pad.move(1, 180, 200);
    press("fire", 2);
    pad.releaseAll();
    expect(pad.stick()).toMatchObject({ x: 0, y: 0, active: false });
    expect(pad.isHeld("fire")).toBe(false);
    expect(pad.take("fire")).toBe(false);
    pad.move(1, 300, 200); // 残った指が動いても無視する
    expect(pad.stick().active).toBe(false);
  });
  it("左側の2本目の指はスティックを奪わない", () => {
    pad.down(1, 100, 200);
    pad.move(1, 60, 200);
    pad.down(2, 200, 300);
    expect(pad.stick().x).toBeLessThan(0);
  });
  it.each([[844, 390], [667, 375], [640, 340]])("%i×%iでボタンが画面内に収まり、重ならない", (width, height) => {
    pad.area = { width, height, insetRight: 47, insetBottom: 21 };
    const cs = (config.buttons as { id: "jump" | "fire" | "dodge" }[]).map((b) => pad.center(b.id));
    cs.forEach((a, i) => {
      expect(a.x + a.r).toBeLessThanOrEqual(width);
      expect(a.y + a.r).toBeLessThanOrEqual(height);
      expect(a.x - a.r).toBeGreaterThan(width * config.stick.area);
      cs.slice(i + 1).forEach((b) => expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(a.r + b.r));
    });
  });
});
