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
import { armSwing, carryArms, pickFrame, raised } from "../../src/render/carry";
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
  it("走ると、手前の腕は手前の脚と逆に振れる", () => {
    const w = make();
    const seen = new Set<number>();
    for (let i = 0; i < 90; i++) {
      run(w, 1, { x: 1 });
      const s = armSwing(w, ms);
      if (s !== null) { const a = carryArms(s, false); seen.add(a.near.cell); seen.add(a.far.cell); expect(Math.abs(a.near.turn)).toBeLessThan(20); expect(Math.abs(a.far.turn)).toBeLessThan(26); }
    }
    expect([...seen].sort()).toEqual([0, 1, 2, 4, 5, 6]);
    w.player.runTime = 1e-6;
    expect(armSwing(w, ms)).toBeCloseTo(-1); // 手前の足が前に出るコマでは、腕は後ろ
  });
  it("使う絵がすべて画像にある", () => {
    for (let i = 0; i < 8; i++) expect(Object.keys(atlas.frames)).toContain(`PL-A0-LOW.${i}`);
    for (let i = 0; i < 6; i++) for (const s of ["", ".bag", ".fist"]) expect(Object.keys(atlas.frames)).toContain(`PL-A0-PCK.${i}${s}`);
  });
});

describe("品を拾う動き", () => {
  const near = (): World => { const w = make(); w.drops.push(makeDrop("itm_can", w.player.x - 20, w.player.y)); run(w, 1); return w; };
  it("押した瞬間に手に入り、品の側を向いて6コマを順に見せる", () => {
    const w = near();
    run(w, 1, { use: true });
    expect(w.bag).toEqual(["itm_can"]);
    expect(w.player.facing).toBe(-1);
    const seen: string[] = [];
    for (let i = 0; i < 40; i++) { const f = choosePose(w, ms).frame; if (seen.at(-1) !== f) seen.push(f); run(w, 1); }
    expect(seen.slice(0, 6)).toEqual([0, 1, 2, 3, 4, 5].map((n) => `PCK.${n}`));
    expect(seen[6]).toMatch(/^ACT/);
  });
  it.each([["歩く", { x: 1 }], ["撃つ", { fire: true }], ["跳ぶ", { jump: true, jumpHeld: true }], ["回避する", { dodge: true }]])("%sと、すぐに打ち切る", (_, input) => {
    const w = near();
    run(w, 1, { use: true });
    run(w, 5);
    expect(w.player.pickTime).toBeGreaterThan(0);
    run(w, 1, input);
    expect(w.player.pickTime).toBe(0);
  });
  it("走りながら拾うと、動きは出さずに品だけ手に入る", () => {
    const w = make();
    run(w, 20, { x: 1 });
    w.drops.push(makeDrop("itm_can", w.player.x, w.player.y));
    run(w, 1, { x: 1, use: true });
    expect(w.bag).toEqual(["itm_can"]);
    expect(w.player.pickTime).toBe(0);
  });
  it("しゃがんだままなら、立ち上がるコマを使わない", () => {
    for (let t = 0.01; t < 0.54; t += 0.02) { const { cell } = pickFrame(t, true); expect(cell).toBeGreaterThanOrEqual(1); expect(cell).toBeLessThanOrEqual(3); }
  });
});
