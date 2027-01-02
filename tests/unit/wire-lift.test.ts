import { describe, expect, it } from "vitest";
import tuning from "../../src/data/player.json";
import { STEP } from "../../src/core/loop";
import type { Lift } from "../../src/core/sim/tilemap";
import { liftCycle, liftNow, TILE, TileMap } from "../../src/core/sim/tilemap";
import type { InputFrame } from "../../src/core/sim/world";
import { hookPoint, NO_INPUT, World } from "../../src/core/sim/world";

const ROOF = "#".repeat(60), FLOOR = 16;
const solid = [ROOF, ...Array.from({ length: FLOOR - 1 }, () => ".".repeat(60)), ROOF];
const make = (x: number, skills: string[], more: { hooks?: [number, number][]; lifts?: Lift[]; solid?: string[] }, y = FLOOR): World => {
  const w = new World(new TileMap({ id: "t", name: "t", solid, ...more }), tuning, {}, { x: (x + 0.5) * TILE, y: y * TILE, skills });
  w.step(NO_INPUT, STEP);
  return w;
};
const run = (w: World, frames: number, at: (i: number) => Partial<InputFrame>): string[] => {
  const cues: string[] = [];
  for (let i = 0; i < frames; i++) { w.step({ ...NO_INPUT, ...at(i) }, STEP); cues.push(...w.cues.map((c) => c.id)); }
  return cues;
};

describe("ワイヤー", () => {
  const hooks: [number, number][] = [[24, 9], [31, 9]], up = (i: number): Partial<InputFrame> => ({ x: 1, jump: i === 0 || i === 20, jumpHeld: true });
  it("持っていなければ、フックの近くで空中で押しても何も起きない", () => {
    const w = make(20, [], { hooks });
    expect(run(w, 60, up)).not.toContain("wire");
    expect(w.hook).toBe(-1);
  });
  it("空中で押すとフックへ引き寄せられ、跳ね上がって離れる", () => {
    const w = make(20, ["grapple"], { hooks });
    expect(w.hook).toBe(0);
    let top = w.player.y, close = Infinity;
    for (let i = 0; i < 60; i++) {
      w.step({ ...NO_INPUT, ...up(i) }, STEP);
      const h = hookPoint([24, 9]);
      top = Math.min(top, w.player.y);
      close = Math.min(close, Math.abs(w.player.x - h.x));
    }
    expect(close).toBeLessThan(12);
    expect(top).toBeLessThan(hookPoint([24, 9]).y + 90);
    expect(w.player.wire).toBeNull();
  });
  it("2段ジャンプより先にワイヤーを使い、離れたあとの2段ジャンプは残る", () => {
    const w = make(20, ["grapple", "double_jump"], { hooks: [[24, 9]] });
    const cues = run(w, 90, (i) => ({ jump: i === 0 || i === 20 || i === 55, jumpHeld: true }));
    expect(cues.filter((c) => c === "wire" || c === "boost")).toEqual(["wire", "boost"]);
  });
  it("同じフックは着地するまで使えず、次のフックへは続けて渡れる", () => {
    const one = make(23, ["grapple"], { hooks: [[24, 9]] });
    expect(run(one, 70, (i) => ({ jump: i === 0 || (i >= 20 && i % 4 === 0), jumpHeld: true })).filter((c) => c === "wire")).toHaveLength(1);
    const two = make(20, ["grapple"], { hooks });
    expect(run(two, 90, (i) => ({ x: 1, jump: i === 0 || (i >= 20 && i % 4 === 0), jumpHeld: true })).filter((c) => c === "wire")).toHaveLength(2);
  });
  it("壁の向こうと、遠すぎるフックには届かない", () => {
    const walled = solid.map((l, r) => (r > 0 && r < FLOOR ? `${l.slice(0, 22)}#${l.slice(23)}` : l));
    expect(make(20, ["grapple"], { hooks: [[24, 9]], solid: walled }).hook).toBe(-1);
    expect(make(8, ["grapple"], { hooks: [[24, 9]] }).hook).toBe(-1);
  });
});

describe("動く棚", () => {
  const lift: Lift = { at: [20, 23], row: 14, by: [6, -5], sec: 3 };
  it("端で止まりながら往復し、1周すると元の位置へ戻る", () => {
    expect(liftNow(lift, 0)).toEqual({ x0: 20 * TILE, x1: 24 * TILE, y: 14 * TILE });
    expect(liftNow(lift, 3.5)).toEqual({ x0: 26 * TILE, x1: 30 * TILE, y: 9 * TILE });
    expect(liftNow(lift, 4)).toEqual(liftNow(lift, 3.2));
    expect(liftNow(lift, liftCycle(lift))).toEqual(liftNow(lift, 0));
  });
  it("上に立つと一緒に運ばれ、ずっと足がついている", () => {
    const w = make(21.5, [], { lifts: [lift] }, 14), dx = w.player.x - liftNow(lift, w.map.clock).x0;
    for (let i = 0; i < Math.ceil(liftCycle(lift) / STEP); i++) {
      w.step(NO_INPUT, STEP);
      const at = liftNow(lift, w.map.clock);
      expect(w.player.grounded).toBe(true);
      expect(w.player.y).toBeCloseTo(at.y, 5);
      expect(w.player.x - at.x0).toBeCloseTo(dx, 3);
    }
  });
  it("下からは通り抜けて乗れ、下を入れると降りられる", () => {
    const still: Lift = { at: [20, 23], row: 14, by: [0, -1], sec: 30 };
    const w = make(21.5, [], { lifts: [still] });
    run(w, 70, (i) => ({ jump: i === 0, jumpHeld: true }));
    expect(w.map.liftAt(w.player)).toBe(0);
    run(w, 60, (i) => ({ y: 1, jump: i === 2 }));
    expect(w.player.y).toBe(FLOOR * TILE);
  });
  it("天井との間に挟まれても、壁の中へ押し込まれない", () => {
    const low = solid.map((l, r) => (r === 7 ? `${l.slice(0, 18)}########${l.slice(26)}` : l));
    const w = make(21.5, [], { lifts: [{ at: [20, 23], row: 14, by: [0, -5], sec: 2 }], solid: low }, 14);
    for (let i = 0; i < 600; i++) {
      w.step(NO_INPUT, STEP);
      expect(w.map.tile(Math.floor(w.player.x / TILE), Math.floor((w.player.y - w.player.h + 1) / TILE))).not.toBe("#");
    }
  });
});
