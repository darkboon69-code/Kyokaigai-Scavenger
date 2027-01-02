import { describe, expect, it } from "vitest";
import type { Economy, GunDef } from "../../src/core/hub";
import { Hub } from "../../src/core/hub";
import { STEP } from "../../src/core/loop";
import type { QuestData } from "../../src/core/quests";
import type { SaveData } from "../../src/core/save/schema";
import { isSaveData, newSave } from "../../src/core/save/schema";
import type { EnemyDef } from "../../src/core/sim/enemy";
import type { ItemDef } from "../../src/core/sim/loot";
import { TileMap } from "../../src/core/sim/tilemap";
import type { InputFrame, MeleeDef, PlayerTuning } from "../../src/core/sim/world";
import { NO_INPUT, World } from "../../src/core/sim/world";
import economy from "../../src/data/economy.json";
import enemies from "../../src/data/enemies.json";
import guns from "../../src/data/guns.json";
import items from "../../src/data/items.json";
import melee from "../../src/data/melee.json";
import tuning from "../../src/data/player.json";
import quests from "../../src/data/quests.json";

// エリア2の4段目「強くなる」：寄せ集め小銃、軽装タクティカル、闇ブローカー
const AR = "wpn_ar_1", base = tuning as unknown as PlayerTuning, FOES = enemies as unknown as Record<string, EnemyDef>;
const hubOf = (edit: (d: SaveData) => void = () => undefined, there = true): Hub => {
  const save = newSave(3);
  if (there) save.world.visitedRooms.push("r2_inlet");
  edit(save);
  return new Hub(save, economy as unknown as Economy, items as unknown as Record<string, ItemDef>, melee as unknown as Record<string, MeleeDef>, tuning.ammoMax, guns as unknown as Record<string, GunDef>, quests as unknown as QuestData);
};
const holding = (def: string, armor = "arm_0", level = 0): PlayerTuning => hubOf((d) => {
  d.gear.g3 = { def, level: 0, rarity: 0, affixes: [], pity: 0, pending: null };
  d.equipment.weapon = "g3";
  d.gear.g2 = { def: armor, level, rarity: 0, affixes: [], pity: 0, pending: null };
}).tune(base, null);

const FLAT = [...Array.from({ length: 12 }, () => ".".repeat(50)), "#".repeat(50)];
function range(tune: PlayerTuning, foe?: string): World {
  const map = new TileMap({ id: "t", name: "t", spawn: [5, 12], solid: FLAT, enemies: foe ? [{ id: foe, at: [13, foe === "EN-R1-02" || foe === "EN-R2-02" ? 9 : 12] }] : [] });
  const w = new World(map, tune, FOES, { x: 176, y: 384 });
  for (const e of w.enemies) e.def = { ...e.def, sight: 0, walk: 0, speed: 0, near: 0 };
  w.step(NO_INPUT, STEP);
  return w;
}
const run = (w: World, frames: number, input: Partial<InputFrame> = {}): void => { for (let i = 0; i < frames; i++) w.step({ ...NO_INPUT, ...input }, STEP); };
const tilt = (w: World): number => { const b = w.bullets.at(-1); return b ? (Math.atan2(-b.vy, b.vx) * 180) / Math.PI : 0; };

describe("寄せ集め小銃", () => {
  const rich = (d: SaveData): void => { d.credits = 2000; d.blueprints = ["key_bp_ar"]; d.storage.stacks = { itm_pump: 1, itm_hose: 2, itm_rotor: 1 }; };
  it("薬品庫の設計図と、エリア2の部品で組み立てられる。小銃弾が1回分付く", () => {
    expect(hubOf((d) => { rich(d); d.blueprints = []; }).assemble(AR)).toBe(false);
    const hub = hubOf(rich);
    expect([hub.assemble(AR), hub.save.credits, hub.gun?.def, hub.rounds("ar"), hub.ammoMax("ar"), isSaveData(hub.save)]).toEqual([true, 600, AR, 30, 60, true]);
    expect([hub.buyAmmo("ar", 20), hub.save.credits]).toEqual([20, 570]);
  });
  it("部品は、設計図を見つける前からまとめ売りに入らず、組み立てると残さない", () => {
    const hub = hubOf((d) => { d.storage.stacks = { itm_pump: 2, itm_rotor: 1 }; });
    expect(hub.spare()).toEqual([["itm_pump", 1]]);
    hub.save.gear.g3 = { def: AR, level: 0, rarity: 0, affixes: [], pity: 0, pending: null };
    expect(hub.spare()).toEqual([["itm_pump", 2], ["itm_rotor", 1]]);
  });
  it("初めの1発はまっすぐ飛び、撃ち続けると散り、指を離すとすぐ収まる", () => {
    const w = range(holding(AR));
    run(w, 1, { fire: true });
    expect(tilt(w)).toBeCloseTo(0);
    let most = 0;
    for (let i = 0; i < 120; i++) { run(w, 1, { fire: true }); most = Math.max(most, Math.abs(tilt(w))); }
    expect(most).toBeGreaterThan(4);
    expect(most).toBeLessThanOrEqual(6.001);
    run(w, 24);
    expect(w.player.heat).toBe(0);
  });
  it("拳銃と散弾は、撃ち続けても散り方が変わらない", () => {
    const w = range(holding("wpn_hg_2"));
    run(w, 120, { fire: true });
    expect([w.player.heat, Math.abs(tilt(w))]).toEqual([0, 0]);
  });
});

describe("前のエリアが楽になりすぎないか", () => {
  /** 敵1体を倒すまでの秒数と弾の数 */
  const kill = (def: string, foe: string): { sec: number; shots: number } => {
    const w = range(holding(def), foe);
    let n = 0;
    while (w.enemies.length && n < 1200) { run(w, 1, { fire: true }); n++; }
    return { sec: n * STEP, shots: w.shots };
  };
  it("小銃で倒す速さは、改修拳銃と2割も違わない。そのぶん弾を多く使う", () => {
    const sum = { hg1: 0, hg2: 0, ar: 0 }, used = { hg2: 0, ar: 0 };
    for (const foe of ["EN-R1-01", "EN-R1-02", "EN-R1-03"]) {
      const [a, b, c] = [kill("wpn_hg_1", foe), kill("wpn_hg_2", foe), kill(AR, foe)];
      if (process.env.SIM) console.log(foe, [a, b, c].map((k) => `${k.sec.toFixed(2)}秒 ${k.shots}発`).join(" / "));
      sum.hg1 += a.sec; sum.hg2 += b.sec; sum.ar += c.sec;
      used.hg2 += b.shots; used.ar += c.shots;
    }
    expect(sum.ar).toBeLessThan(sum.hg1);
    expect(sum.ar / sum.hg2).toBeGreaterThan(0.8);
    expect(used.ar).toBeGreaterThan(used.hg2 * 2);
  });
  it("エリア1の敵に耐えられる回数は、いちばん育てた補強作業服と比べて2割しか増えない", () => {
    const hits = (armor: string, level: number): number => base.hpMax / ((16 * 100) / (100 + holding("wpn_hg_1", armor, level).defense));
    expect(hits("arm_2", 0)).toBeGreaterThan(hits("arm_1", 5));
    expect(hits("arm_2", 5) / hits("arm_1", 5)).toBeLessThan(1.2);
  });
});

describe("軽装タクティカル", () => {
  const ready = (d: SaveData): void => { d.credits = 2000; d.gear.g2 = { def: "arm_1", level: 5, rarity: 0, affixes: [], pity: 0, pending: null }; d.storage.stacks = { bio_hide: 2, itm_cloth: 4, itm_hose: 1 }; };
  it("エリア2へ行くまでは、補強作業服が最後の服になる", () => {
    const hub = hubOf(ready, false);
    expect([hub.nextArmor, hub.armorCost(), hub.improveArmor()]).toEqual([null, null, false]);
  });
  it("皮で仕立て直すと、防御が下がらず、回避のスタミナが減る", () => {
    const hub = hubOf(ready), before = hub.tune(base, null);
    expect([hub.improveArmor(), hub.armor.id, hub.count("bio_hide")]).toEqual([true, "arm_2", 0]);
    const after = hub.tune(base, null);
    expect([before.defense, after.defense, before.dodgeCost, after.dodgeCost, after.suitArt]).toEqual([40, 45, 30, 25, "PL-A2"]);
  });
});

describe("闇ブローカー", () => {
  const on = (day: number, there = true): Hub => hubOf((d) => { d.day = day; d.debt = 100; d.storage.stacks = { art_unknown_1: 3, bio_hide: 1, itm_copper: 1 }; }, there);
  it("エリア2へ行くと、3日ごとに来る", () => {
    expect([1, 2, 3, 4, 6].map((d) => on(d).quests.visitIn)).toEqual([2, 1, 0, 2, 0]);
    expect([on(3, false).quests.visitIn, on(3, false).brokerHere]).toEqual([null, false]);
  });
  it("未鑑定品と採れた物を、姉御の5割増しで買う。立て替えは引かれない。いない日と、ほかの品は買わない", () => {
    const hub = on(3);
    expect([hub.brokerPrice("art_unknown_1"), hub.price("art_unknown_1"), hub.brokerPrice("itm_copper")]).toEqual([135, 90, 0]);
    expect([hub.sellBroker("art_unknown_1", 9), hub.count("art_unknown_1"), hub.save.credits, hub.save.debt]).toEqual([405, 0, newSave(3).credits + 405, 100]);
    expect([hub.sellBroker("itm_copper", 1), on(4).sellBroker("bio_hide", 1)]).toEqual([0, 0]);
  });
  it("それでも、解析したときの平均よりは安い", () => {
    const hub = on(3);
    for (const [id, list] of Object.entries(hub.eco.lab)) {
      const all = list.reduce((n, f) => n + f.w, 0), mean = list.reduce((n, f) => n + f.w * f.n * (hub.items[f.item]?.value ?? 0), 0) / all;
      expect(hub.brokerPrice(id), id).toBeLessThan(mean);
    }
  });
  it("裏の依頼は来た日にだけ受けられ、無線の一覧には混ざらない。報告はいつでもできる", () => {
    const hub = on(3), jobs = hub.quests.offers(true), from = (id: string): string | undefined => hub.quests.data.list[id]?.from;
    expect(jobs).toHaveLength(3); // 1度きりの1件と、その日の2件
    expect([jobs.every((id) => from(id) === "brk"), hub.quests.offers().some((id) => from(id) === "brk")]).toEqual([true, false]);
    expect([on(4).quests.offers(true), on(4).quests.accept("brk_chlor"), hub.quests.accept("brk_chlor")]).toEqual([[], false, true]);
    hub.quests.note("room", "r2_chlor");
    hub.save.day = 5;
    expect([hub.claim("brk_chlor"), hub.count("art_unknown_2")]).toEqual([true, 1]);
  });
  it("裏の依頼の品は、闇ブローカーに売るより高い", () => {
    const hub = on(3);
    for (const [id, q] of Object.entries(hub.quests.data.list)) if (q.from === "brk" && q.items)
      expect(q.reward.credits, id).toBeGreaterThan(Object.entries(q.items).reduce((n, [k, c]) => n + hub.brokerPrice(k) * c, 0));
  });
});
