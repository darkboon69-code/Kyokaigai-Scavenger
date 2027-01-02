import { describe, expect, it } from "vitest";
import type { Economy, GunDef } from "../../src/core/hub";
import { Hub } from "../../src/core/hub";
import { STEP } from "../../src/core/loop";
import type { SaveData } from "../../src/core/save/schema";
import { isSaveData, newSave } from "../../src/core/save/schema";
import type { EnemyDef } from "../../src/core/sim/enemy";
import type { ItemDef, LootData } from "../../src/core/sim/loot";
import { Rng } from "../../src/core/rng";
import { TileMap } from "../../src/core/sim/tilemap";
import type { InputFrame, MeleeDef, PlayerTuning, Rounds } from "../../src/core/sim/world";
import { NO_INPUT, World } from "../../src/core/sim/world";
import economy from "../../src/data/economy.json";
import enemies from "../../src/data/enemies.json";
import guns from "../../src/data/guns.json";
import items from "../../src/data/items.json";
import tables from "../../src/data/loot.json";
import melee from "../../src/data/melee.json";
import tuning from "../../src/data/player.json";
import { reloadPose } from "../../src/render/reload";

const GUNS = guns as unknown as Record<string, GunDef>;
const BP = "key_bp_sg", SG = "wpn_sg_1";
const hubOf = (edit: (d: SaveData) => void = () => undefined): Hub => {
  const save = newSave(3);
  edit(save);
  return new Hub(save, economy as unknown as Economy, items as unknown as Record<string, ItemDef>, melee as unknown as Record<string, MeleeDef>, tuning.ammoMax, GUNS);
};
const rich = (d: SaveData): void => { d.credits = 1000; d.blueprints = [BP]; d.storage.stacks = { itm_faucet: 2, itm_screws: 2, itm_cord: 1 }; };
const armed = (edit: (d: SaveData) => void = () => undefined): Hub => hubOf((d) => { rich(d); d.gear.g3 = { def: SG, level: 0, rarity: 0, affixes: [], pity: 0, pending: null }; d.equipment.weapon = "g3"; edit(d); });

const FLAT = [...Array.from({ length: 12 }, () => ".".repeat(50)), "#".repeat(50)];
function make(tune: PlayerTuning, foe?: [id: string, at: number], hp = 1e6): World {
  const map = new TileMap({ id: "t", name: "t", spawn: [5, 12], solid: FLAT, enemies: foe ? [{ id: foe[0], at: [foe[1], 12] }] : [] });
  const w = new World(map, tune, enemies as unknown as Record<string, EnemyDef>, { x: 176, y: 384 });
  for (const e of w.enemies) { e.def = { ...e.def, sight: 0, walk: 0, speed: 0, near: 0 }; e.hp = hp; }
  w.step(NO_INPUT, STEP);
  return w;
}
const run = (w: World, frames: number, input: Partial<InputFrame> = {}): void => { for (let i = 0; i < frames; i++) w.step({ ...NO_INPUT, ...input }, STEP); };
const lost = (w: World): number => 1e6 - (w.enemies[0]?.hp ?? 1e6);

describe("銃の組み立て", () => {
  it("設計図がないと組み立てられない", () => {
    const hub = hubOf((d) => { rich(d); d.blueprints = []; });
    expect([hub.plans(), hub.assemble(SG)]).toEqual([[], false]);
  });
  it("素材と所持金を使って作り、そのまま装備する。2丁目は作れない", () => {
    const hub = hubOf(rich);
    expect(hub.needed("itm_faucet")).toBe(4); // 銃に2つ、コンロとシャワーの強化に1つずつ
    hub.save.ammo = { hg: 30, sg: 0 };
    expect(hub.assemble(SG)).toBe(true);
    expect(hub.save.ammo).toEqual({ hg: 30, sg: 5 }); // 1回の装填分が付く
    expect([hub.save.credits, hub.count("itm_faucet"), hub.gun?.def, hub.owned().length]).toEqual([600, 0, SG, 2]);
    expect([hub.assemble(SG), hub.needed("itm_faucet")]).toEqual([false, 2]);
    expect(isSaveData(hub.save)).toBe(true);
    expect([hub.takeGun("g1"), hub.gun?.def, hub.takeGun("g2")]).toEqual([true, "wpn_hg_1", false]);
  });
  it("素材が足りなければ、何も減らない", () => {
    const hub = hubOf((d) => { rich(d); d.storage.stacks.itm_cord = 0; });
    expect([hub.assemble(SG), hub.save.credits, hub.count("itm_faucet")]).toEqual([false, 1000, 2]);
  });
  it("強化と再構築は銃ごと。近接の威力は、銃を替えても落ちない", () => {
    const hub = armed((d) => { if (d.gear.g1) d.gear.g1.level = 3; });
    const shotgun = hub.tune(tuning, null);
    hub.takeGun("g1");
    const pistol = hub.tune(tuning, null);
    expect([shotgun.power, shotgun.pellets, shotgun.magazine]).toEqual([6, 8, 5]);
    expect([pistol.power, pistol.pellets, pistol.magazine]).toEqual([15, 1, 12]);
    expect(shotgun.basePower).toBeCloseTo(pistol.basePower ?? 0);
    hub.takeGun("g3");
    if (hub.gun) hub.gun.level = 2;
    expect(hub.tune(tuning, null).power).toBeCloseTo(7);
  });
});

describe("銃を2丁持つ", () => {
  const two = (edit: (d: SaveData) => void = () => undefined): Hub => armed((d) => { d.equipment.weapon2 = "g1"; edit(d); });
  const world = (hub: Hub, total: Rounds = { hg: 50, sg: 15 }): World => {
    const second = hub.tuneSecond(tuning, null);
    if (!second) throw new Error("2丁目がない");
    const w = new World(new TileMap({ id: "t", name: "t", spawn: [5, 12], solid: FLAT }), hub.tune(tuning, null), {}, { x: 176, y: 384, second: { tune: second } });
    w.setRounds(total);
    w.step(NO_INPUT, STEP);
    return w;
  };
  it("組み立てると、前の銃が2丁目になる。持ち替えても2丁のまま", () => {
    const hub = hubOf(rich);
    expect(hub.tuneSecond(tuning, null)).toBeNull();
    hub.assemble(SG);
    const eq = hub.save.equipment, sg = eq.weapon;
    expect([hub.gun?.def, eq.weapon2]).toEqual([SG, "g1"]);
    hub.takeGun("g1");
    expect([eq.weapon, eq.weapon2, isSaveData(hub.save)]).toEqual(["g1", sg, true]);
    hub.takeGun("g1");
    expect([eq.weapon, eq.weapon2]).toEqual(["g1", sg]);
  });
  it("3丁目を選ぶと、手の銃だけが替わる", () => {
    const hub = two((d) => { d.gear.g4 = { def: "wpn_hg_1", level: 0, rarity: 0, affixes: [], pity: 0, pending: null }; });
    hub.takeGun("g4");
    expect([hub.save.equipment.weapon, hub.save.equipment.weapon2]).toEqual(["g4", "g1"]);
  });
  it("出撃中に持ち替えられ、装填済みの弾は銃ごとに残る。残りの弾は種類ごと", () => {
    const w = world(two());
    expect([w.player.ammo, w.other?.ammo, w.reserve]).toEqual([5, 12, 10]);
    run(w, 1, { fire: true });
    run(w, 1, { swapGun: true });
    expect([w.tune.gunArt, w.tune.pellets, w.player.ammo, w.other?.ammo, w.rounds]).toEqual(["W-HG-1", 1, 12, 4, 50]);
    expect(w.player.fireCooldown).toBeGreaterThan(0.5); // 持ち替えて、撃つ間隔を縮めることはできない
    expect(w.events.map((e) => e.type)).toEqual(["gun"]);
    run(w, 1, { swapGun: true });
    expect([w.tune.gunArt, w.tune.pellets, w.player.ammo, w.rounds]).toEqual(["W-SG-1", 8, 4, 14]);
    expect(w.ammo).toEqual({ hg: 50, sg: 14 });
  });
  it("装填中に持ち替えると装填は取り消し、近接からは銃に戻る", () => {
    const w = world(two());
    run(w, 1, { fire: true });
    run(w, 1, { reload: true });
    run(w, 1, { swapGun: true });
    expect([w.player.reloadTime, w.other?.ammo]).toEqual([0, 4]);
    run(w, 1, { swap: true });
    expect(w.player.mode).toBe("melee");
    run(w, 1, { swapGun: true });
    expect([w.player.mode, w.tune.gunArt]).toEqual(["gun", "W-SG-1"]);
  });
  it("片方を撃ち尽くすともう1丁に替わり、どちらも尽きたら近接になる", () => {
    const w = world(two(), { hg: 2, sg: 5 });
    expect([w.player.ammo, w.other?.ammo, w.reserve]).toEqual([5, 2, 0]);
    run(w, 420, { fire: true });
    expect([w.shots, w.rounds, w.player.mode]).toEqual([7, 0, "melee"]);
    expect(w.events.map((e) => e.type)).toEqual(["gun", "empty"]);
  });
  it("同じ種類の銃が2丁なら、残りの弾を分け合う", () => {
    const hub = two((d) => { d.gear.g3 = { def: "wpn_hg_1", level: 0, rarity: 0, affixes: [], pity: 0, pending: null }; });
    const w = world(hub, { hg: 30, sg: 15 });
    expect([w.player.ammo, w.other?.ammo, w.reserve, w.rounds]).toEqual([12, 12, 6, 30]);
    run(w, 1, { swapGun: true });
    expect([w.reserve, w.ammo]).toEqual([6, { hg: 30, sg: 15 }]);
  });
  it("拾った弾は、手にない銃の分にも加わる。種類ごとの上限まで", () => {
    const loot = { items, tables: {}, foes: {}, rng: new Rng(1) } as unknown as LootData & { rng: Rng };
    const second = hubOf().tune(tuning, null), sg = armed().tune(tuning, null);
    const pick = (rounds: Rounds, item: string): unknown => {
      const w = new World(new TileMap({ id: "t", name: "t", spawn: [5, 12], solid: FLAT }), sg, {}, { x: 176, y: 384, rounds, second: { tune: second }, drops: [{ item, x: 176, y: 384 }] }, loot);
      const seen: string[] = [];
      for (let i = 0; i < 190; i++) { w.step({ ...NO_INPUT, useHeld: true }, STEP); seen.push(...w.events.map((e) => e.type)); }
      return [w.ammo, w.drops.length, seen[0]];
    };
    expect(pick({ hg: 20, sg: 10 }, "amm_rounds")).toEqual([{ hg: 26, sg: 10 }, 0, "pick"]);
    expect(pick({ hg: 20, sg: 14 }, "amm_shells")).toEqual([{ hg: 20, sg: 15 }, 0, "pick"]);
    expect(pick({ hg: 20, sg: 15 }, "amm_shells")).toEqual([{ hg: 20, sg: 15 }, 1, "ammoMax"]);
  });
  it("落ちている弾は、持っている銃の種類だけになる", () => {
    const drops = (tune: PlayerTuning, second?: PlayerTuning): Set<string> => new Set(Array.from({ length: 30 }, (_, i) => {
      const room = { id: "t", name: "t", spawn: [5, 12] as [number, number], solid: FLAT, loot: [{ at: [9, 12] as [number, number], table: "ammo", rate: 1 }] };
      const w = new World(new TileMap(room), tune, {}, { x: 176, y: 384, ...(second ? { second: { tune: second } } : {}) }, { ...tables, items, rng: new Rng(i + 1) } as unknown as LootData & { rng: Rng });
      return w.drops[0]?.item ?? "";
    }));
    const hg = hubOf().tune(tuning, null), sg = armed().tune(tuning, null);
    expect(drops(hg)).toEqual(new Set(["amm_rounds"]));
    expect(drops(sg)).toEqual(new Set(["amm_shells"]));
    expect(drops(sg, hg)).toEqual(new Set(["amm_rounds", "amm_shells"]));
  });
  it("1丁だけなら、長押ししても何も起きない", () => {
    const w = make(hubOf().tune(tuning, null));
    run(w, 1, { swapGun: true });
    expect([w.events, w.player.ammo]).toEqual([[], 12]);
  });
  it("体に効く特性は、どちらを持っていても高いほうが働く", () => {
    const hub = two((d) => { if (d.gear.g1) d.gear.g1.affixes = [{ id: "afx_hp", value: 10 }, { id: "afx_mag", value: 2 }]; });
    const a = hub.tune(tuning, null), b = hub.tuneSecond(tuning, null);
    expect([a.hpMax, b?.hpMax, a.magazine, b?.magazine]).toEqual([110, 110, 5, 14]);
  });
});

describe("散弾", () => {
  const tune = (): PlayerTuning => armed().tune(tuning, null);
  it("1回で8粒が広がり、散弾を1発使う。拳銃弾は減らない", () => {
    const w = make(tune());
    run(w, 1, { fire: true });
    expect([w.shots, w.bullets.length, w.player.ammo, w.ammo]).toEqual([1, 8, 4, { hg: 50, sg: 14, ar: 60, sr: 10 }]);
    const deg = w.bullets.map((b) => (Math.atan2(b.vy, b.vx) * 180) / Math.PI);
    expect(Math.max(...deg) - Math.min(...deg)).toBeCloseTo(16);
    run(w, 40);
    expect(w.bullets).toHaveLength(0);
  });
  it("近い敵にはすべて当たって、ひるませる。遠い敵には届かない", () => {
    const near = make(tune(), ["EN-R1-03", 9]);
    run(near, 20, { fire: true });
    expect(lost(near)).toBeGreaterThanOrEqual(48);
    expect(near.enemies[0]?.state).toBe("recover");
    const far = make(tune(), ["EN-R1-03", 16]);
    run(far, 40, { fire: true });
    expect(lost(far)).toBe(0);
  });
  it("弾が届く敵なら、最初の1発から狙う", () => {
    const w = make(tune(), ["EN-R1-02", 12]);
    for (const e of w.enemies) { e.y = 230; e.prevY = 230; }
    run(w, 1, { fire: true });
    expect(w.player.aim).toBeGreaterThan(10);
    run(w, 30);
    expect(lost(w)).toBeGreaterThan(0);
  });
  it("届くぎりぎりの敵は傷つくが、ひるまない", () => {
    const w = make(tune(), ["EN-R1-03", 13]);
    run(w, 30, { fire: true });
    expect(lost(w)).toBeGreaterThan(0);
    expect(w.enemies[0]?.state).not.toBe("recover");
  });
  it("拳銃弾が残っていても散弾としては撃てず、近接に替わる", () => {
    const w = make(tune());
    w.player.ammo = 1;
    w.setRounds({ hg: 40, sg: 1 });
    expect([w.player.ammo, w.reserve]).toEqual([1, 0]);
    run(w, 120, { fire: true });
    expect([w.shots, w.ammo, w.player.mode]).toEqual([1, { hg: 40, sg: 0 }, "melee"]);
  });
  it("装填しても、弾の総数は変わらない", () => {
    const w = make(tune());
    run(w, 1, { fire: true });
    run(w, 1, { reload: true });
    run(w, 125);
    expect([w.player.ammo, w.rounds]).toEqual([5, 14]);
  });
  it("持ち替えると装填済みになり、それぞれの弾の総数は変わらない", () => {
    const hub = armed(), w = make(hub.tune(tuning, null));
    run(w, 1, { fire: true });
    hub.takeGun("g1");
    w.regun(hub.tune(tuning, null));
    expect([w.player.ammo, w.ammo, w.tune.pellets, w.tune.bulletRange]).toEqual([12, { hg: 50, sg: 14, ar: 60, sr: 10 }, 1, 360]);
  });
  it("時間あたりの威力は、近くで全部当てたとき拳銃より少し高い", () => {
    const dps = (k: PlayerTuning): number => (k.power * (k.pellets ?? 1) * k.magazine) / (k.magazine / k.fireRate + k.reloadSec);
    const rate = dps(tune()) / dps(hubOf().tune(tuning, null));
    expect(rate).toBeGreaterThan(1);
    expect(rate).toBeLessThan(1.2);
  });
  it("1発ずつ込める動きのあいだ、弾倉は描かない", () => {
    const poses = Array.from({ length: 60 }, (_, i) => reloadPose((i + 0.5) / 60, "shell"));
    expect(new Set(poses.map((p) => p.arm))).toEqual(new Set([null, 2, 3]));
    expect(poses.filter((p) => p.arm !== null).every((p) => !p.loaded)).toBe(true);
    expect(Math.max(...poses.map((p) => p.pump))).toBeGreaterThan(0.9);
  });
});
