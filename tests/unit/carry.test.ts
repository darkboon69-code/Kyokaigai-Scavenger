import { describe, expect, it } from "vitest";
import atlas from "../../assets/player.json";
import foes from "../../src/data/enemies.json";
import items from "../../src/data/items.json";
import tuning from "../../src/data/player.json";
import testRoom from "../../src/data/room-test.json";
import type { EnemyDef } from "../../src/core/sim/enemy";
import type { LootData } from "../../src/core/sim/loot";
import { makeDrop } from "../../src/core/sim/loot";
import type { RoomData } from "../../src/core/sim/tilemap";
import { TileMap } from "../../src/core/sim/tilemap";
import { NO_INPUT, World } from "../../src/core/sim/world";
import { Rng } from "../../src/core/rng";
import { carryPose, longTurn, pickFrame, raised, searchFrame, stride } from "../../src/render/carry";
import { choosePose } from "../../src/render/pose";

const DT = 1 / 60, ms = atlas.suits["PL-A0"].runMs;
const loot = { items, tables: {}, foes: {} } as unknown as LootData;
function make(): World {
  const room = { ...(testRoom as unknown as RoomData), enemies: [], loot: [] };
  const w = new World(new TileMap(room), tuning, foes as unknown as Record<string, EnemyDef>, undefined, { ...loot, rng: new Rng(1) });
  for (let i = 0; i < 30; i++) w.step(NO_INPUT, DT);
  return w;
}
const run = (w: World, n: number, input = {}): void => { for (let i = 0; i < n; i++) w.step({ ...NO_INPUT, ...input }, DT); };

describe("銃を下ろして持つ", () => {
  it("撃つまでは下ろし、撃った瞬間に構え、やめると少しおいて下ろす", () => {
    const w = make();
    expect(raised(w.player.readyTime)).toBe(0);
    run(w, 1, { fire: true });
    expect(w.shots).toBe(1); // 構えに戻る時間で、初撃が遅れない
    expect(raised(w.player.readyTime)).toBe(1);
    run(w, 20);
    expect(raised(w.player.readyTime)).toBe(1);
    run(w, 20);
    expect(raised(w.player.readyTime)).toBe(0);
  });
  it("走ると、両手で持ったまま沈む、引き寄せる、浮くをくり返す", () => {
    const w = make(), { poses } = atlas.suits["PL-A0"].two;
    expect([stride(w, ms), carryPose(null, poses)]).toEqual([null, { cell: 0, turn: 0, hold: -36 }]);
    const cells: number[] = [], holds: number[] = [];
    for (let i = 0; i < 90; i++) {
      run(w, 1, { x: 1 });
      const s = stride(w, ms);
      if (s === null) continue;
      const a = carryPose(s, poses);
      if (cells.at(-1) !== a.cell) cells.push(a.cell);
      holds.push(a.hold);
      expect(Math.abs(a.turn)).toBeLessThan(10); // 絵の差は小さく、回してつなげる
      expect(Math.abs(longTurn(s, poses))).toBeLessThan(10);
    }
    expect(new Set(cells)).toEqual(new Set([1, 2, 3]));
    for (const [i, c] of cells.entries()) if (i > 0) expect(c).toBe(((cells[i - 1] ?? 0) % 3) + 1);
    for (const [i, h] of holds.entries()) if (i > 0) expect(Math.abs(h - (holds[i - 1] ?? 0))).toBeLessThan(5); // 銃が跳ねない（計算上の最大は1コマ4.8度）
  });
  it("使う絵がすべて画像にある", () => {
    for (const n of ["LOW.near", "LOW.far", ...[0, 1, 2, 3].flatMap((i) => [`TWO.${i}`, `TWO.${i}.far`, `TWO.${i}.fist`])]) expect(Object.keys(atlas.frames)).toContain(`PL-A0-${n}`);
    for (let i = 0; i < 6; i++) for (const s of ["", ".bag", ".fist"]) expect(Object.keys(atlas.frames)).toContain(`PL-A0-PCK.${i}${s}`);
  });
});

describe("品を拾う動き", () => {
  const near = (): World => { const w = make(); w.drops.push(makeDrop("itm_can", w.player.x - 20, w.player.y)); run(w, 1); return w; };
  const HOLD = Math.round(tuning.pickSec * 60);
  it("3秒押し続けると手に入る。品の側を向き、探ってから6コマ目まで見せる", () => {
    const w = near(), seen: string[] = [];
    const show = (n: number, input = {}): void => { for (let i = 0; i < n; i++) { run(w, 1, input); const f = choosePose(w, ms).frame; if (seen.at(-1) !== f) seen.push(f); } };
    show(HOLD - 1, { useHeld: true });
    expect([w.bag.length, w.player.facing, new Set(seen)]).toEqual([0, -1, new Set(["PCK.0", "PCK.1", "PCK.2"])]);
    show(1, { useHeld: true });
    expect(w.bag).toEqual(["itm_can"]);
    seen.length = 0;
    show(40);
    expect(seen.slice(0, 5)).toEqual([1, 2, 3, 4, 5].map((n) => `PCK.${n}`));
    expect(seen[5]).toMatch(/^ACT/);
  });
  it("途中で離すと、始めからやり直しになる", () => {
    const w = near();
    run(w, HOLD - 5, { useHeld: true });
    run(w, 1);
    expect(w.player.pickHold).toBe(0);
    run(w, HOLD - 5, { useHeld: true });
    expect(w.bag).toEqual([]);
  });
  it("拾うのにかかる時間は、調整値で縮められる", () => {
    const w = near();
    w.tune.pickSec = 1;
    run(w, 61, { useHeld: true });
    expect(w.bag).toEqual(["itm_can"]);
  });
  it.each([["歩く", { x: 1 }], ["撃つ", { fire: true }], ["跳ぶ", { jump: true, jumpHeld: true }], ["回避する", { dodge: true }]])("%sと、押していても手が止まる", (_, input) => {
    const w = near();
    run(w, 60, { useHeld: true });
    expect(w.player.pickHold).toBeGreaterThan(0.9);
    run(w, 1, { useHeld: true, ...input });
    expect(w.player.pickHold).toBe(0);
  });
  it("傷を受けると、手が止まる", () => {
    const w = near();
    run(w, 60, { useHeld: true });
    w.player.hurtTime = 0.2;
    run(w, 1, { useHeld: true });
    expect(w.player.pickHold).toBe(0);
  });
  it.each([["歩く", { x: 1 }], ["撃つ", { fire: true }], ["跳ぶ", { jump: true, jumpHeld: true }], ["回避する", { dodge: true }]])("%sと、すぐに打ち切る", (_, input) => {
    const w = near();
    run(w, HOLD, { useHeld: true });
    run(w, 5);
    expect(w.player.pickTime).toBeGreaterThan(0);
    run(w, 1, input);
    expect(w.player.pickTime).toBe(0);
  });
  it("しゃがんだままなら、立ち上がるコマを使わない", () => {
    for (let t = 0.01; t < 0.54; t += 0.02) { const { cell } = pickFrame(t, true); expect(cell).toBeGreaterThanOrEqual(1); expect(cell).toBeLessThanOrEqual(3); }
    expect([searchFrame(0.01), searchFrame(0.01, true)]).toEqual([0, 1]);
  });
});
