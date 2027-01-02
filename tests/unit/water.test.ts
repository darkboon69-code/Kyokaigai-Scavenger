import { describe, expect, it } from "vitest";
import tuning from "../../src/data/player.json";
import { ATLASES, atlasOf, HOME, REGIONS } from "../../src/data/regions";
import { drain, flood, flooded } from "../../src/core/region";
import { STEP } from "../../src/core/loop";
import { newSave } from "../../src/core/save/schema";
import type { RoomData } from "../../src/core/sim/tilemap";
import { TILE, TileMap } from "../../src/core/sim/tilemap";
import type { InputFrame, WorldStart } from "../../src/core/sim/world";
import { BREATH_SEC, FLOAT_DEPTH, NO_INPUT, World } from "../../src/core/sim/world";

const OPEN = [...Array.from({ length: 20 }, () => ".".repeat(60)), "#".repeat(60)];
const make = (room: Partial<RoomData>, at: Partial<WorldStart> = {}, high = false): World =>
  new World(new TileMap({ id: "t", name: "t", solid: OPEN, ...room }, new Set(), high), tuning, {}, { x: 320, y: 20 * TILE, ...at });
function run(w: World, sec: number, input: Partial<InputFrame> = {}): string[] {
  const cues: string[] = [];
  for (let i = 0; i < sec * 60; i++) { w.step({ ...NO_INPUT, ...input }, STEP); cues.push(...w.cues.map((c) => c.id)); }
  return cues;
}
/** 1回跳んだときに上がる高さ */
function leap(w: World): number {
  run(w, 0.1);
  const from = w.player.y;
  let top = from;
  for (let i = 0; i < 60; i++) { w.step({ ...NO_INPUT, jump: i === 0, jumpHeld: true }, STEP); top = Math.min(top, w.player.y); }
  return from - top;
}
const SHALLOW = { water: [{ at: [0, 59] as [number, number], low: 19.3 }] };

describe("水", () => {
  it("浅瀬では走りが3割遅く、ジャンプが2割低い。水から出れば元に戻る", () => {
    const dry = make({}), wet = make(SHALLOW);
    for (const w of [dry, wet]) run(w, 1, { x: 1 });
    expect(wet.player.vx / dry.player.vx).toBeCloseTo(0.7);
    expect(leap(make(SHALLOW)) / leap(make({}))).toBeCloseTo(0.8, 1);
    const edge = make({ water: [{ at: [0, 12], low: 19.3 }] });
    run(edge, 2, { x: 1 });
    expect(edge.player.vx).toBe(tuning.runSpeed);
  });
  it("水を歩く音、跳び込む音がする", () => {
    expect(run(make(SHALLOW), 1, { x: 1 })).toContain("step.water");
    const w = make(SHALLOW, { y: 12 * TILE });
    const seen: string[] = [];
    for (let i = 0; i < 60; i++) { run(w, 1 / 60); seen.push(...w.sparks.map((s) => s.kind)); }
    expect(seen).toContain("splash");
  });
  it("深い水では、胸まで沈んで浮く。水底からも浮き上がり、そこから跳べる", () => {
    const deep = { water: [{ at: [0, 59] as [number, number], low: 12 }] };
    for (const y of [20, 8]) {
      const w = make(deep, { y: y * TILE });
      run(w, 3);
      expect(w.player.y).toBeCloseTo(12 * TILE + FLOAT_DEPTH);
      expect(w.player.grounded).toBe(true);
      expect(leap(w)).toBeGreaterThan(90);
    }
  });
  it("上下に重なる水は、足の届く方だけが効く", () => {
    const solid = OPEN.map((l, r) => (r === 10 ? "#".repeat(60) : l));
    const map = new TileMap({ id: "t", name: "t", solid, water: [{ at: [0, 59], low: 9.5 }, { at: [0, 59], low: 19.5 }] });
    expect([map.surface(100, 10 * TILE), map.surface(100, 20 * TILE), map.surface(100, 15 * TILE)]).toEqual([9.5 * TILE, 19.5 * TILE, 19.5 * TILE]);
  });
  it("水門を切り替えると、水位がゆっくり変わり、立っている人を持ち上げる", () => {
    const w = make({ water: [{ at: [0, 59], low: 19.5, high: 14 }], valve: { at: [10, 20] } });
    run(w, 0.1);
    expect(w.spot).toBe("valve");
    w.step({ ...NO_INPUT, use: true }, STEP);
    expect(w.events.map((e) => e.type)).toEqual(["valve"]);
    w.map.high = true;
    run(w, 1);
    expect(w.map.level).toBeGreaterThan(0.2);
    expect(w.map.level).toBeLessThan(0.8);
    run(w, 3);
    expect(w.player.y).toBeCloseTo(14 * TILE + FLOAT_DEPTH);
  });
  it("水位はエリアごとに覚え、次の出撃で元に戻る", () => {
    const save = newSave(1);
    flood(save, "r2", true);
    expect([flooded(save, "r1"), flooded(save, "r2")]).toEqual([false, true]);
    drain(save);
    expect(flooded(save, "r2")).toBe(false);
  });
});

describe("毒", () => {
  const room = { gas: [5, 40] as [number, number] };
  it("息が続く間は傷つかず、切れると少しずつHPが減る。外へ出ると息が戻る", () => {
    const w = make(room);
    run(w, BREATH_SEC - 0.1);
    expect(w.events.filter((e) => e.type === "gas")).toHaveLength(1);
    expect(w.player.hp).toBe(100);
    run(w, 3);
    expect(w.player.hp).toBeLessThan(85);
    expect(w.player.hp).toBeGreaterThan(70);
    w.player.x = 50 * TILE;
    run(w, 3.1);
    expect(w.breath).toBe(BREATH_SEC);
  });
  it("防毒フィルタがあれば、いつまでもいられる。毒で倒れることもある", () => {
    const safe = make(room, { skills: ["gas"] }), weak = make(room, { hp: 5 });
    for (const w of [safe, weak]) run(w, 12);
    expect([safe.player.hp, weak.alive]).toEqual([100, false]);
  });
});

describe("エリアのつながり", () => {
  it("回収車の奥の扉は、エリア2の取水口につながる", () => {
    const to = HOME.beyond(HOME.room("r1_yard"), "r", tuning.width);
    expect(to.room.id).toBe("r2_inlet");
    expect(atlasOf(to.room.id).region.id).toBe("r2");
    expect(atlasOf(to.room.id).depth(to.room.id)).toBeCloseTo(2.4);
  });
  it("いつでも出撃できるのは最初の昇降機だけ。ほかは着いてから", () => {
    const save = newSave(1), ids = (): string[] => ATLASES.flatMap((a) => a.gates(save)).map((g) => g.id);
    expect(ids()).toEqual(["r1_gate_a"]);
    save.world.gates.push("r2_gate_a");
    expect(ids()).toEqual(["r1_gate_a", "r2_gate_a"]);
  });
  it("エリアごとの部屋の数は、決めたとおり", () => {
    expect(REGIONS.map((r) => r.rooms.length)).toEqual([13, 12, 14]);
  });
});
