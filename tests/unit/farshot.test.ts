import { describe, expect, it } from "vitest";
import economy from "../../src/data/economy.json";
import enemies from "../../src/data/enemies.json";
import guns from "../../src/data/guns.json";
import items from "../../src/data/items.json";
import tuning from "../../src/data/player.json";
import quests from "../../src/data/quests.json";
import { REGIONS } from "../../src/data/regions";
import type { Economy, GunDef } from "../../src/core/hub";
import { Hub } from "../../src/core/hub";
import { STEP } from "../../src/core/loop";
import type { QuestData } from "../../src/core/quests";
import { foesOf } from "../../src/core/region";
import type { SaveData } from "../../src/core/save/schema";
import { isSaveData, newSave } from "../../src/core/save/schema";
import type { EnemyDef } from "../../src/core/sim/enemy";
import type { ItemDef } from "../../src/core/sim/loot";
import { TileMap } from "../../src/core/sim/tilemap";
import type { InputFrame, PlayerTuning } from "../../src/core/sim/world";
import { NO_INPUT, World } from "../../src/core/sim/world";

// エリア3の4段目「強くなる」：望遠猟銃、検問散弾銃、背負子の部品、部屋の2段階目
const SR = "wpn_sr_1", base = tuning as unknown as PlayerTuning, FOES = enemies as unknown as Record<string, EnemyDef>;
const r3 = REGIONS.find((r) => r.id === "r3"), HARD = r3 ? foesOf(r3, FOES) : FOES;
const hubOf = (edit: (d: SaveData) => void = () => undefined, there = true): Hub => {
  const save = newSave(3);
  if (there) save.world.visitedRooms.push("r2_inlet", "r3_ramp");
  edit(save);
  return new Hub(save, economy as unknown as Economy, items as unknown as Record<string, ItemDef>, {}, tuning.ammoMax, guns as unknown as Record<string, GunDef>, quests as unknown as QuestData);
};
const gear = (def: string, level = 0) => ({ def, level, rarity: 0, affixes: [], pity: 0, pending: null });
const holding = (def: string, level = 0): PlayerTuning => hubOf((d) => { d.gear.g3 = gear(def, level); d.equipment.weapon = "g3"; }).tune(base, null);

const FLAT = [...Array.from({ length: 12 }, () => ".".repeat(60)), "#".repeat(60)];
function range(tune: PlayerTuning, foes: [id: string, col: number][], defs = HARD): World {
  const w = new World(new TileMap({ id: "t", name: "t", spawn: [5, 12], solid: FLAT, enemies: foes.map(([id, c]) => ({ id, at: [c, 12] as [number, number] })) }), tune, defs, { x: 176, y: 384 });
  for (const e of w.enemies) e.def = { ...e.def, sight: 0, walk: 0, speed: 0, near: 0 };
  w.step(NO_INPUT, STEP);
  return w;
}
const run = (w: World, frames: number, input: Partial<InputFrame> = {}): void => { for (let i = 0; i < frames; i++) w.step({ ...NO_INPUT, ...input }, STEP); };
/** 敵を倒しきるまでの秒数と弾の数 */
const kill = (def: string, foes: [string, number][], level = 0, defs = HARD): { sec: number; shots: number } => {
  const w = range(holding(def, level), foes, defs);
  let n = 0;
  while (w.enemies.length && n < 1800) { run(w, 1, { fire: true }); n++; }
  return { sec: n * STEP, shots: w.shots };
};

describe("望遠猟銃", () => {
  const rich = (d: SaveData): void => { d.credits = 3200; d.blueprints = ["key_bp_sr"]; d.storage.stacks = { itm_frame: 2, itm_scanner: 1, itm_bearing: 1 }; };
  it("管制室の設計図と、エリア3の部品で組み立てられる。狙撃弾が1回分付く", () => {
    expect(r3?.rooms.find((r) => r.id === "r3_ctrl")?.crate?.blueprint).toBe("key_bp_sr");
    expect(hubOf((d) => { rich(d); d.blueprints = []; }).assemble(SR)).toBe(false);
    const hub = hubOf(rich);
    expect([hub.assemble(SR), hub.save.credits, hub.gun?.def, hub.rounds("sr"), hub.ammoMax("sr"), isSaveData(hub.save)]).toEqual([true, 200, SR, 4, 10, true]);
    expect([hub.buyAmmo("sr", 5), hub.save.credits]).toEqual([5, 140]);
  });
  it("拳銃では届かない遠くの敵を、1発で狙って当てる", () => {
    const foes: [string, number][] = [["EN-R1-01", 23]]; // 約580px先
    const far = range(holding("wpn_hg_2"), foes), w = range(holding(SR), foes);
    run(far, 90, { fire: true });
    expect([far.target, far.enemies[0]?.hp]).toEqual([null, far.enemies[0]?.def.hp]);
    run(w, 40, { fire: true });
    expect([w.shots, w.enemies.length]).toEqual([1, 0]);
  });
  it("2体を貫いて、3体目にも届く", () => {
    const w = range(holding(SR), ["EN-R3-02", "EN-R3-02", "EN-R3-02", "EN-R3-02"].map((id, i) => [id, 15 + i * 2]));
    run(w, 40, { fire: true });
    expect([w.shots, w.enemies.length]).toEqual([1, 4]);
    expect(w.enemies.map((e) => e.hp < e.def.hp)).toEqual([true, true, true, false]);
  });
  it("速さでは改修拳銃に勝たない。エリア3の1体を倒す弾は少なくて済む", () => {
    for (const foe of ["EN-R1-01", "EN-R1-03", "EN-R3-02"]) {
      const a = kill("wpn_hg_2", [[foe, 13]]), b = kill(SR, [[foe, 13]]);
      if (process.env.SIM) console.log(foe, "改修拳銃", a, "望遠猟銃", b, "検問散弾銃", kill("wpn_sg_2", [[foe, 10]]), "水道管+5", kill("wpn_sg_1", [[foe, 10]], 5));
      expect(b.shots, foe).toBeLessThan(a.shots);
    }
    const t = holding(SR), h = holding("wpn_hg_2"), rate = (k: PlayerTuning): number => (k.power * k.magazine) / (k.magazine / k.fireRate + k.reloadSec);
    expect(rate(t)).toBeLessThan(rate(h));
  });
});

describe("検問散弾銃", () => {
  it("水道管散弾銃を+5まで育てると作り替えられ、威力が2倍になる。等級と特性は残る", () => {
    const hub = hubOf((d) => {
      d.credits = 3200; d.storage.stacks = { itm_bearing: 2, itm_strap: 2, itm_cable: 1 };
      d.gear.g3 = { ...gear("wpn_sg_1", 5), rarity: 2 }; d.equipment.weapon = "g3";
    });
    expect([hub.nextGun, hub.upgradeWeapon(), hub.gun?.def, hub.gun?.level, hub.gun?.rarity, hub.save.credits, hub.save.storage.stacks]).toEqual(["wpn_sg_2", true, "wpn_sg_2", 0, 2, 0, {}]);
    expect(holding("wpn_sg_2").power / holding("wpn_sg_1").power).toBe(2);
  });
  it("作り替えた直後に、+5の水道管散弾銃より弱くならない", () => {
    for (const foe of ["EN-R1-03", "EN-R3-02"]) expect(kill("wpn_sg_2", [[foe, 10]]).sec, foe).toBeLessThanOrEqual(kill("wpn_sg_1", [[foe, 10]], 5).sec);
  });
});

describe("背負子の部品", () => {
  const PART = "key_bagpart", price = economy.bags.map((b) => b.price);
  it("4段階目と5段階目だけが半額になる", () => {
    const at = (bag: number, have: boolean): number | null => hubOf((d) => { d.equipment.bag = bag; if (have) d.blueprints = [PART]; }).bagPrice;
    expect([0, 1, 2, 3, 4, 5].map((n) => at(n, true))).toEqual([price[0], price[1], price[2], 1300, 2250, null]);
    expect([3, 4].map((n) => at(n, false))).toEqual([2600, 4500]);
    const hub = hubOf((d) => { d.equipment.bag = 3; d.blueprints = [PART]; d.credits = 1300; });
    expect([hub.buyBag(), hub.save.credits, hub.save.equipment.bag]).toEqual([true, 0, 4]);
  });
  it("もう買ってある分は、見つけたときに1度だけ差額が戻る", () => {
    for (const [bag, back] of [[2, 0], [4, 1300], [5, 3550]] as const) {
      const hub = hubOf((d) => { d.equipment.bag = bag; d.credits = 10; });
      expect([hub.foundBagPart(), hub.foundBagPart(), hub.save.credits], String(bag)).toEqual([back, 0, 10 + back]);
    }
    expect(r3?.rooms.find((r) => r.id === "r3_rack2")?.crate?.blueprint).toBe(PART);
  });
});

describe("部屋の2段階目", () => {
  const rich = (d: SaveData): void => { d.credits = 5000; d.storage.stacks = { itm_servo: 2, itm_liftcell: 2, itm_cable: 3 }; };
  it("エリア3へ行くと頼める。よく眠れて、最大HPとスタミナが増える", () => {
    expect([hubOf(rich, false).nextRoom, hubOf(rich, false).improveRoom()]).toEqual([null, false]);
    const hub = hubOf(rich), before = hub.tune(base, null);
    expect([hub.roomStage, hub.improveRoom(), hub.roomStage, hub.nextRoom, hub.improveRoom(), hub.save.credits, isSaveData(hub.save)]).toEqual([1, true, 2, null, false, 200, true]);
    const after = hub.tune(base, null);
    expect([after.hpMax - before.hpMax, after.staminaMax - before.staminaMax]).toEqual([10, 10]);
  });
  it("要る部品は「まとめて売る」で残り、使い終わると残さない", () => {
    const hub = hubOf((d) => { rich(d); d.storage.stacks.itm_cable = 6; d.storage.stacks.itm_strap = 3; });
    expect(Object.fromEntries(hub.spare())).toEqual({ itm_cable: 2, itm_strap: 1 });
    hub.improveRoom();
    expect(Object.fromEntries(hub.spare())).toEqual({ itm_cable: 2, itm_strap: 1 });
    hub.save.gear.g3 = gear("wpn_sg_2");
    expect(Object.fromEntries(hub.spare())).toEqual({ itm_cable: 3, itm_strap: 3 });
  });
});
