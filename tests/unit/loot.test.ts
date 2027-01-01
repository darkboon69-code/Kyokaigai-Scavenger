import { describe, expect, it } from "vitest";
import enemyDefs from "../../src/data/enemies.json";
import items from "../../src/data/items.json";
import lootData from "../../src/data/loot.json";
import tuning from "../../src/data/player.json";
import testRoom from "../../src/data/room-test.json";
import { STEP } from "../../src/core/loop";
import { Rng } from "../../src/core/rng";
import type { EnemyDef } from "../../src/core/sim/enemy";
import type { LootData } from "../../src/core/sim/loot";
import { rollTable } from "../../src/core/sim/loot";
import type { RoomData } from "../../src/core/sim/tilemap";
import { TileMap } from "../../src/core/sim/tilemap";
import type { WorldStart } from "../../src/core/sim/world";
import { NO_INPUT, World } from "../../src/core/sim/world";

const FLAT = [...Array.from({ length: 12 }, () => ".".repeat(50)), "#".repeat(50)];
const X = 20.5 * 32;
const Y = 12 * 32;
const loot = (seed = 1): LootData & { rng: Rng } => ({ ...lootData, items, rng: new Rng(seed) }) as unknown as LootData & { rng: Rng };
function make(at: Partial<WorldStart> = {}): World {
  const w = new World(new TileMap({ id: "t", name: "t", spawn: [20, 12], solid: FLAT }), tuning, {}, { x: X, y: Y, drops: [], ...at }, loot());
  w.step(NO_INPUT, STEP);
  return w;
}
/** 1個拾い終えるまで、ボタンを押し続ける */
const HOLD = Math.ceil(tuning.pickSec / STEP) + 1;
const grab = (w: World, n = HOLD): void => { for (let i = 0; i < n; i++) w.step({ ...NO_INPUT, use: i === 0, useHeld: true }, STEP); };
const full = Array.from({ length: 12 }, () => "itm_can");
const at = (item: string, dx = 0) => ({ item, x: X + dx, y: Y });

describe("拾得とバックパック", () => {
  it("近くの品を1マスに1つずつ拾う。同じ品も重ねない", () => {
    const w = make({ drops: [at("itm_can"), at("itm_can", 10), at("itm_copper", 200)] });
    grab(w, 2 * HOLD); // 押したままなら、次の品も続けて拾う
    expect(w.bag).toEqual(["itm_can", "itm_can"]);
    expect(w.drops.map((d) => d.item)).toEqual(["itm_copper"]);
    expect(w.near).toBeNull();
  });
  it("いちばん近い品を選ぶ", () => {
    expect(make({ drops: [at("itm_can", 30), at("itm_copper", -12)] }).near?.item).toBe("itm_copper");
  });
  it("満杯なら拾えず、品は消えも増えもしない", () => {
    const w = make({ bag: full, drops: [at("rel_camera")] });
    grab(w, 2 * HOLD);
    expect([w.bag.length, w.drops.length, w.events.map((e) => e.type)]).toEqual([12, 1, ["full"]]);
    if (w.near) w.swap(3, w.near);
    expect([w.bag[3], w.bag.length, w.drops.map((d) => d.item)]).toEqual(["rel_camera", 12, ["itm_can"]]);
  });
  it("置いた品は、また拾える", () => {
    const w = make({ bag: ["itm_can", "itm_board"] });
    w.discard(1);
    grab(w);
    expect([w.bag, w.drops]).toEqual([["itm_can", "itm_board"], []]);
  });
  it("回復は足りる中で弱い品から使い、満タンなら減らさない", () => {
    const w = make({ hp: 75, bag: ["use_medkit", "use_bandage"] });
    w.step({ ...NO_INPUT, heal: true }, STEP);
    expect([w.player.hp, w.bag]).toEqual([100, ["use_medkit"]]);
    for (let i = 0; i < 90; i++) w.step({ ...NO_INPUT, heal: true }, STEP);
    expect(w.bag).toEqual(["use_medkit"]);
    const hurt = make({ hp: 20, bag: ["use_bandage", "use_medkit"] });
    hurt.step({ ...NO_INPUT, heal: true }, STEP);
    expect([hurt.player.hp, hurt.bag]).toEqual([90, ["use_bandage"]]);
  });
  it("昇降機と品が重なっていれば、軽く押すと帰還、長押しで拾う", () => {
    const map = new TileMap({ id: "t", name: "t", spawn: [20, 12], solid: FLAT, gate: [20, 12] });
    const w = new World(map, tuning, {}, { x: X, y: Y, drops: [at("itm_can")] }, loot());
    grab(w, 5);
    expect(w.events).toEqual([]);
    w.step(NO_INPUT, STEP);
    expect([w.events.splice(0).map((e) => e.type), w.bag]).toEqual([["gate"], []]);
    grab(w);
    w.step(NO_INPUT, STEP);
    expect([w.events.splice(0).map((e) => e.type), w.bag]).toEqual([["pick"], ["itm_can"]]);
    w.step({ ...NO_INPUT, use: true, useHeld: true }, STEP); // 品がなければ、押した瞬間に帰還する
    expect(w.events.map((e) => e.type)).toEqual(["gate"]);
  });
  it("下を押し続けても、ボタンと同じ時間で拾う。撃ちながらでは拾わない", () => {
    const w = make({ drops: [at("itm_can"), at("itm_lcd"), at("itm_cord")] });
    const step = (n: number, input: object): void => { for (let i = 0; i < n; i++) w.step({ ...NO_INPUT, ...input }, STEP); };
    step(5, {});
    step(HOLD - 10, { y: 1 });
    expect(w.bag).toHaveLength(0);
    step(10, { y: 1 });
    expect(w.bag).toHaveLength(1);
    step(HOLD, { y: 1, fire: true });
    expect(w.bag).toHaveLength(1);
  });
  it("いっぱいのときに下を押しても、画面は開かず知らせるだけ", () => {
    const w = make({ bag: Array.from({ length: tuning.bagSize }, () => "itm_can"), drops: [at("itm_lcd")] });
    for (let i = 0; i < 5; i++) w.step(NO_INPUT, STEP);
    for (let i = 0; i < HOLD; i++) w.step({ ...NO_INPUT, y: 1 }, STEP);
    expect([w.events.map((e) => e.type), w.drops.length]).toEqual([["noRoom"], 1]);
  });
  it("続きから始めると、荷物・HP・残弾・落ちた品が戻る", () => {
    const w = make({ hp: 42, ammo: 5, bag: ["itm_can"], drops: [at("itm_lcd", 100)] });
    expect([w.player.hp, w.player.ammo, w.bag, w.drops.map((d) => d.item)]).toEqual([42, 5, ["itm_can"], ["itm_lcd"]]);
  });
  it("空中の品は床に落ちて止まる", () => {
    const w = make({ drops: [{ item: "itm_can", x: 300, y: 100 }] });
    for (let i = 0; i < 120; i++) w.step(NO_INPUT, STEP);
    expect([w.drops[0]?.y, w.drops[0]?.rest]).toEqual([Y, true]);
  });
  it("抽選は種が同じなら同じ結果になり、重みに従う", () => {
    const draw = (seed: number): string[] => { const r = new Rng(seed); return Array.from({ length: 2000 }, () => rollTable({ a: 3, b: 1 }, r)); };
    expect(draw(5)).toEqual(draw(5));
    const share = draw(5).filter((v) => v === "a").length / 2000;
    expect(share).toBeGreaterThan(0.7);
    expect(share).toBeLessThan(0.8);
  });
  it("置き場所の品は確率で並び、率が1の場所には必ずある", () => {
    const room = testRoom as unknown as RoomData, spots = room.loot?.length ?? 0;
    const drops = (r: RoomData, seed: number, all = false): string[] => new World(new TileMap(r), tuning, enemyDefs as unknown as Record<string, EnemyDef>, undefined, { ...loot(seed), ...(all ? { spots: {} } : {}) }).drops.map((d) => `${d.item}@${d.x}`);
    expect(drops(room, 1, true).length).toBe(spots);
    expect(drops({ ...room, loot: (room.loot ?? []).map((s) => ({ ...s, rate: 1 })) }, 1).length).toBe(spots);
    expect(drops(room, 7)).toEqual(drops(room, 7));
    const mean = Array.from({ length: 200 }, (_, i) => drops(room, i + 1).length).reduce((a, b) => a + b, 0) / 200 / spots;
    expect(mean).toBeGreaterThan(0.28);
    expect(mean).toBeLessThan(0.42);
  });
});
