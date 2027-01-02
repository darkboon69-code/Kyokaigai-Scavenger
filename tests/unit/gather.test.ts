import guns from "../../src/data/guns.json";
import { describe, expect, it } from "vitest";
import { Hub } from "../../src/core/hub";
import type { Economy, GunDef } from "../../src/core/hub";
import type { QuestData } from "../../src/core/quests";
import { keepNote, readNotes } from "../../src/core/region";
import { Rng } from "../../src/core/rng";
import { isSaveData, newSave } from "../../src/core/save/schema";
import type { ItemDef, LootData } from "../../src/core/sim/loot";
import { rollTable } from "../../src/core/sim/loot";
import type { PlayerTuning } from "../../src/core/sim/world";
import { NO_INPUT, World } from "../../src/core/sim/world";
import type { RoomData } from "../../src/core/sim/tilemap";
import { TILE, TileMap } from "../../src/core/sim/tilemap";
import economy from "../../src/data/economy.json";
import itemData from "../../src/data/items.json";
import lootData from "../../src/data/loot.json";
import tuning from "../../src/data/player.json";
import quests from "../../src/data/quests.json";
import { ATLASES, HOME } from "../../src/data/regions";

const ITEMS = itemData as unknown as Record<string, ItemDef>, LOOT = lootData as unknown as LootData;
const base = tuning as unknown as PlayerTuning;
const make = (there = true): Hub => {
  const save = newSave(3);
  if (there) save.world.visitedRooms.push("r2_inlet");
  return new Hub(save, economy as unknown as Economy, ITEMS, {}, {}, guns as unknown as Record<string, GunDef>, quests as unknown as QuestData);
};
const dish = (h: Hub, id: string) => h.recipes().known.find((r) => r.id === id) ?? h.eco.recipes[0]!;
const r2 = ATLASES[1]?.region ?? HOME.region;

/** エリア2を端から端まで歩いて、見つかる品（敵は全部倒す） */
function sweep(seed: number): { spots: string[]; foes: string[] } {
  const rng = new Rng(seed), spots: string[] = [], foes: string[] = [];
  for (const room of r2.rooms) {
    for (const s of room.loot ?? []) if (rng.next() < (s.rate ?? LOOT.spots?.[s.table] ?? 1)) spots.push(rollTable(LOOT.tables[s.table] ?? {}, rng));
    for (const e of room.enemies ?? []) { const d = LOOT.foes[e.id]; if (d && rng.next() < d.rate) foes.push(rollTable(LOOT.tables[d.table] ?? {}, rng)); }
  }
  return { spots, foes };
}
const days = Array.from({ length: 1000 }, (_, i) => sweep(i * 7 + 1));
const mean = (f: (d: (typeof days)[number]) => number): number => days.reduce((n, d) => n + f(d), 0) / days.length;
const has = (list: string[], id: string): number => list.filter((v) => v === id).length;

describe("エリア2の品", () => {
  it("並ぶ数と、1枠の値打ち。拾いすぎにならず、エリア1の2倍ほどになる", () => {
    const n = mean((d) => d.spots.length), goods = days.flatMap((d) => d.spots).filter((id) => ["junk", "bio"].includes(ITEMS[id]?.kind ?? ""));
    const worth = goods.reduce((sum, id) => sum + (ITEMS[id]?.value ?? 0), 0) / goods.length;
    if (process.env.SIM) console.log({ 置き場所: r2.rooms.reduce((a, r) => a + (r.loot?.length ?? 0), 0), 並ぶ数: n, 一枠: worth, 敵の品: mean((d) => d.foes.length), 水: mean((d) => has(d.spots, "bio_water")), 肉: mean((d) => has(d.foes, "bio_birdmeat")), 皮: mean((d) => has(d.foes, "bio_hide")), 合計: mean((d) => [...d.spots, ...d.foes].reduce((a, id) => a + (ITEMS[id]?.value ?? 0), 0)) });
    expect(n).toBeGreaterThan(25);
    expect(n).toBeLessThan(31);
    expect(worth).toBeGreaterThan(75);
    expect(worth).toBeLessThan(105);
  });
  it("1回の出撃で採れる水と食材で、平均3日分の食料代と水代をまかなえる", () => {
    const meals = (l: string[]): number => has(l, "bio_birdmeat") + Math.min(has(l, "bio_fish"), has(l, "bio_shoot"));
    expect(mean((d) => has(d.spots, "bio_water") + 2 * has(d.spots, "itm_tablet"))).toBeGreaterThanOrEqual(3);
    expect(mean((d) => meals([...d.spots, ...d.foes]))).toBeGreaterThanOrEqual(3);
  });
  it("行くまでは、無線の「高く売れる品」にも依頼にも料理にも出てこない", () => {
    for (const there of [false, true]) {
      const h = make(there), hot = new Set<string>(), jobs = new Set<string>();
      h.save.world.flags.trust = 9;
      for (let d = 1; d <= 120; d++) { h.save.day = d; h.hot().forEach((v) => hot.add(v)); h.quests.offers().forEach((v) => jobs.add(v)); }
      expect([...hot].some((id) => ITEMS[id]?.area === "r2")).toBe(there);
      expect([...jobs].some((id) => h.quests.data.list[id]?.area === "r2")).toBe(there);
      expect(h.recipes().known.some((r) => r.area === "r2")).toBe(there);
    }
  });
  it("採れた物は「まとめて売る」に入らない。1つずつなら売れる", () => {
    const h = make();
    for (const id of ["bio_fish", "bio_water", "itm_hose"]) h.add(id, 3);
    expect(h.spare()).toEqual([["itm_hose", 1]]); // 新しい銃に使う2本は残る
    h.add("itm_gauge", 5);
    expect(h.spare()).toEqual([["itm_hose", 1], ["itm_gauge", 1]]); // 改修拳銃の強化に使う4つは残る
    expect(h.sell([["bio_fish", 1]]).gain).toBe(80);
    expect([h.isSupply("bio_water"), h.toStock("bio_water"), h.save.supplies.water]).toEqual([true, true, 2]);
  });
});

describe("エリア2の料理", () => {
  it("コンロの段階によらず作れて、元の料理の段階は変わらない", () => {
    expect(make(false).recipes().known.map((r) => r.id)).toEqual(["meal_fry", "meal_soup"]);
    expect([make().recipes().known.map((r) => r.id), make().recipes().next?.id]).toEqual([["meal_fry", "meal_soup", "meal_water", "meal_skewer", "meal_fish"], "meal_set"]);
  });
  it("塩素の錠剤1つで、澄んだ水が2本できる", () => {
    const h = make();
    h.add("itm_tablet", 1);
    expect([h.cook(dish(h, "meal_water")), h.count("bio_water"), h.count("itm_tablet"), h.save.meal]).toEqual([true, 2, 0, ""]);
  });
  it("串焼きはその日の食事になり、最大HPが20増える", () => {
    const h = make();
    h.add("bio_birdmeat", 1);
    expect(h.cook(dish(h, "meal_skewer"))).toBe(true);
    const state = h.settle(h.plan());
    expect([state.hungry, state.meal, h.tune(base, state).hpMax]).toEqual([false, "meal_skewer", base.hpMax + 20]);
  });
  it("川魚の汁を食べると、水の中でも走る速さが落ちない", () => {
    const h = make(), room: RoomData = { ...(r2.rooms[0] as RoomData), water: [{ at: [0, 59], low: 11 }], enemies: [], loot: [], solid: [...Array.from({ length: 12 }, () => ".".repeat(60)), "#".repeat(60)] };
    const run = (meal: string): number => {
      const w = new World(new TileMap(room), h.tune(base, { hungry: false, thirsty: false, meal }), {}, { x: 200, y: 12 * TILE });
      for (let i = 0; i < 60; i++) w.step({ ...NO_INPUT, x: 1 }, 1 / 60);
      return w.player.x - 200;
    };
    const slow = run(""), fast = run("meal_fish");
    expect(slow / fast).toBeGreaterThan(0.6);
    expect(slow / fast).toBeLessThan(0.8);
  });
});

describe("書き置き", () => {
  it("そばで手のボタンを押すと読める。1度読むと出てこず、セーブに残る", () => {
    const room = r2.rooms.find((r) => r.id === "r2_office") as RoomData, at = room.note?.at ?? [0, 0];
    const save = newSave(1), start = { x: (at[0] + 0.5) * TILE, y: at[1] * TILE };
    const near = (): World => { const w = new World(new TileMap({ ...room, loot: [] }), base, {}, { ...start, notes: readNotes(save) }); w.step(NO_INPUT, 1 / 60); return w; };
    const w = near();
    expect(w.spot).toBe("note");
    w.step({ ...NO_INPUT, use: true, useHeld: true }, 1 / 60);
    w.step(NO_INPUT, 1 / 60);
    expect(w.events.map((e) => e.type)).toEqual(["note"]);
    keepNote(save, room.note?.id ?? "");
    expect([near().spot, readNotes(save), isSaveData(save)]).toEqual([null, ["water_1"], true]);
  });
});
