import { describe, expect, it } from "vitest";
import guns from "../../src/data/guns.json";
import economy from "../../src/data/economy.json";
import itemData from "../../src/data/items.json";
import lootData from "../../src/data/loot.json";
import tuning from "../../src/data/player.json";
import quests from "../../src/data/quests.json";
import { REGIONS } from "../../src/data/regions";
import type { Economy, GunDef } from "../../src/core/hub";
import { Hub } from "../../src/core/hub";
import type { QuestData } from "../../src/core/quests";
import type { Region } from "../../src/core/region";
import { Rng } from "../../src/core/rng";
import { isSaveData, newSave } from "../../src/core/save/schema";
import type { ItemDef, LootData } from "../../src/core/sim/loot";
import { rollTable } from "../../src/core/sim/loot";
import type { PlayerTuning } from "../../src/core/sim/world";
import { NO_INPUT, World } from "../../src/core/sim/world";
import { TILE, TileMap } from "../../src/core/sim/tilemap";

const ITEMS = itemData as unknown as Record<string, ItemDef>, LOOT = lootData as unknown as LootData, base = tuning as unknown as PlayerTuning;
const r3 = REGIONS.find((r) => r.id === "r3") as Region, value = (id: string): number => ITEMS[id]?.value ?? 0;
const make = (...rooms: string[]): Hub => {
  const save = newSave(3);
  save.world.visitedRooms.push("r2_inlet", ...rooms);
  return new Hub(save, economy as unknown as Economy, ITEMS, {}, {}, guns as unknown as Record<string, GunDef>, quests as unknown as QuestData);
};

/** エリア3を端から端まで歩いて、見つかる品（敵は全部倒す）。冷凍室は、爆破を得るまで入れないので別に数える */
function sweep(seed: number): { spots: string[]; foes: string[]; cold: string[] } {
  const rng = new Rng(seed), out = { spots: [] as string[], foes: [] as string[], cold: [] as string[] };
  for (const room of r3.rooms) {
    for (const s of room.loot ?? []) if (rng.next() < (s.rate ?? LOOT.spots?.[s.table] ?? 1)) out[room.id === "r3_cold" ? "cold" : "spots"].push(rollTable(LOOT.tables[s.table] ?? {}, rng));
    for (const e of room.enemies ?? []) { const d = LOOT.foes[e.id]; if (d && rng.next() < d.rate) out.foes.push(rollTable(LOOT.tables[d.table] ?? {}, rng)); }
  }
  return out;
}
const days = Array.from({ length: 1000 }, (_, i) => sweep(i * 7 + 1));
const mean = (f: (d: (typeof days)[number]) => number): number => days.reduce((n, d) => n + f(d), 0) / days.length;
const has = (list: string[], id: string): number => list.filter((v) => v === id).length, sum = (l: string[]): number => l.reduce((a, id) => a + value(id), 0);

describe("エリア3の品", () => {
  it("並ぶ数は増やさず、1枠の値打ちがエリア2の2倍ほどになる", () => {
    const n = mean((d) => d.spots.length), goods = days.flatMap((d) => d.spots).filter((id) => ["junk", "bio"].includes(ITEMS[id]?.kind ?? ""));
    const worth = sum(goods) / goods.length;
    if (process.env.SIM) console.log({ 並ぶ数: n, 一枠: worth, 敵の品: mean((d) => d.foes.length), 合計: mean((d) => sum([...d.spots, ...d.foes])), 小包: mean((d) => has(d.spots, "itm_parcel")), 冷凍室: mean((d) => d.cold.length), 冷凍室の値打ち: mean((d) => sum(d.cold)), 糸: mean((d) => has(d.foes, "bio_silk")), 棘: mean((d) => has(d.foes, "bio_spine")), 根: mean((d) => has(d.spots, "bio_root")), 実: mean((d) => has(d.spots, "bio_berry")), ...Object.fromEntries(["servo", "bearing", "frame", "strap", "scanner", "liftcell", "cable"].map((k) => [k, mean((d) => has([...d.spots, ...d.foes], `itm_${k}`))])) });
    expect(n).toBeGreaterThan(25);
    expect(n).toBeLessThan(31);
    expect(worth).toBeGreaterThan(145);
    expect(worth).toBeLessThan(200);
  });
  it("奥の品はエリア3でだけ見つかる。前のエリアの品は、2割ほどしか混ざらない", () => {
    const parts = days.flatMap((d) => d.spots).filter((id) => ["junk", "bio"].includes(ITEMS[id]?.kind ?? ""));
    const old = parts.filter((id) => ITEMS[id]?.area !== "r3" && !ITEMS[id]?.lure).length / parts.length;
    expect(old).toBeGreaterThan(0.02);
    expect(old).toBeLessThan(0.25);
    for (const r of REGIONS.filter((v) => v.id < "r3")) for (const room of r.rooms) for (const l of room.loot ?? []) expect(Object.keys(LOOT.tables[l.table] ?? {}).some((id) => ITEMS[id]?.area === "r3"), room.id).toBe(false);
  });
  it("カゲバリは糸か脚棘を、仕分け機は部品を落とす", () => {
    expect(mean((d) => has(d.foes, "bio_silk") + has(d.foes, "bio_spine"))).toBeGreaterThan(2);
    expect(Object.keys(LOOT.tables.r3_sorter ?? {}).every((id) => ITEMS[id]?.area === "r3")).toBe(true);
  });
  it("行くまでは、依頼にも料理にも「高く売れる品」にも出てこない", () => {
    for (const there of [false, true]) {
      const h = there ? make("r3_ramp") : make(), hot = new Set<string>(), jobs = new Set<string>();
      h.save.world.flags.trust = 12;
      for (let d = 1; d <= 160; d++) { h.save.day = d; h.hot().forEach((v) => hot.add(v)); h.quests.offers().forEach((v) => jobs.add(v)); }
      expect([...hot].some((id) => ITEMS[id]?.area === "r3")).toBe(there);
      expect([...jobs].some((id) => h.quests.data.list[id]?.area === "r3")).toBe(there);
      expect(h.recipes().known.some((r) => r.area === "r3")).toBe(there);
    }
  });
  it("これから使う部品は「まとめて売る」で残る", () => {
    const h = make("r3_ramp");
    for (const id of ["itm_frame", "itm_scanner", "bio_silk", "itm_parcel"]) h.add(id, 6);
    expect(Object.fromEntries(h.spare())).toEqual({ itm_frame: 2, itm_scanner: 5 });
  });
  it("集める依頼の報酬は、そのまま売るより必ず得になる", () => {
    for (const [id, q] of Object.entries(quests.list as unknown as QuestData["list"])) {
      if (q.area !== "r3" || !q.items) continue;
      const rate = q.from === "brk" ? economy.broker.rate : 1;
      const plain = Object.entries(q.items).reduce((n, [k, c]) => n + value(k) * c * (rate > 1 && (k === "itm_parcel" || economy.broker.items.includes(k)) ? rate : 1), 0);
      expect(q.reward.credits, id).toBeGreaterThan(plain * 1.15);
    }
  });
});

describe("未開封の小包", () => {
  it("解析機で開けられる。中身は平均で、闇ブローカーの買値より少し高い", () => {
    const h = make("r3_ramp"), list = economy.lab.itm_parcel, all = list.reduce((n, f) => n + f.w, 0);
    const worth = list.reduce((n, f) => n + f.w * f.n * value(f.item), 0) / all;
    expect(worth).toBeGreaterThan(h.brokerPrice("itm_parcel"));
    expect(worth).toBeLessThan(h.brokerPrice("itm_parcel") * 1.25);
    h.save.facilities.fac_lab = 1;
    h.add("itm_parcel", 1);
    const got = h.scan("itm_parcel");
    expect([got !== null, h.count("itm_parcel"), h.count(got?.item ?? "") >= (got?.n ?? 9)]).toEqual([true, 0, true]);
    expect(h.brokerPrice("itm_parcel")).toBe(480);
  });
});

describe("エリア3の料理", () => {
  const cook = (id: string, needs: string[]): Hub => {
    const h = make("r3_ramp"), r = h.recipes().known.find((v) => v.id === id);
    for (const k of needs) h.add(k, 1);
    expect(r && h.cook(r), id).toBe(true);
    return h;
  };
  it("根と貝の煮込みで、最大HPと威力が上がる", () => {
    const h = cook("meal_root", ["bio_root", "bio_clam", "bio_water"]), state = h.settle(h.plan()), plain = h.tune(base, { hungry: false, thirsty: false, meal: "" }), fed = h.tune(base, state);
    expect([state.meal, fed.hpMax - plain.hpMax]).toEqual(["meal_root", 30]);
    expect(fed.power / plain.power).toBeCloseTo(1.08, 5);
  });
  it("ツタの実の湯を飲むと、毒の傷が4割減る", () => {
    const h = make("r3_ramp"), room = REGIONS.find((r) => r.id === "r2")?.rooms.find((r) => r.gas);
    if (!room?.gas) throw new Error("毒の部屋がありません");
    const x = (room.gas[0] + 2.5) * TILE, lost = (meal: string): number => {
      const w = new World(new TileMap({ ...room, enemies: [], loot: [] }), h.tune(base, { hungry: false, thirsty: false, meal }), {}, { x, y: 12 * TILE }), { hp } = w.player;
      for (let i = 0; i < 60 * 14; i++) w.step(NO_INPUT, 1 / 60);
      return hp - w.player.hp;
    };
    const plain = lost(""), less = lost("meal_vine");
    expect(plain).toBeGreaterThan(0);
    expect(less / plain).toBeGreaterThan(0.5);
    expect(less / plain).toBeLessThan(0.7);
  });
});

describe("倉庫係の書き置き", () => {
  it("管制室とクレーンに1枚ずつあり、歩いて読める。セーブの形も変わらない", () => {
    const list = r3.rooms.flatMap((r) => (r.note ? [[r.id, r.note.id]] : []));
    expect(list).toEqual([["r3_ctrl", "ware_1"], ["r3_crane", "ware_2"]]);
    for (const room of r3.rooms) {
      if (!room.note) continue;
      const w = new World(new TileMap({ ...room, loot: [], enemies: [] }), base, {}, { x: (room.note.at[0] + 0.5) * TILE, y: room.note.at[1] * TILE });
      w.step(NO_INPUT, 1 / 60);
      expect(w.spot, room.id).toBe("note");
    }
    const { save } = make("r3_ramp");
    save.world.flags["note:ware_1"] = true;
    expect(isSaveData(save)).toBe(true);
  });
});
