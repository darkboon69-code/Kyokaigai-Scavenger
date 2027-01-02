import { describe, expect, it } from "vitest";
import economy from "../../src/data/economy.json";
import guns from "../../src/data/guns.json";
import items from "../../src/data/items.json";
import melee from "../../src/data/melee.json";
import player from "../../src/data/player.json";
import type { Economy, GunDef } from "../../src/core/hub";
import { Hub } from "../../src/core/hub";
import type { SaveData } from "../../src/core/save/schema";
import { isSaveData, newSave } from "../../src/core/save/schema";
import type { ItemDef } from "../../src/core/sim/loot";
import type { MeleeDef, PlayerTuning } from "../../src/core/sim/world";

const GUNS = guns as unknown as Record<string, GunDef>;
const COST = guns.wpn_hg_1.evolve.cost;
const raw = player as unknown as PlayerTuning;
const hubOf = (edit: (d: SaveData) => void = () => {}, defs = GUNS): Hub => {
  const d = newSave(1);
  d.facilities.fac_bench = 3;
  if (d.gear.g1) d.gear.g1.level = 5;
  d.credits = COST.credits;
  d.storage.stacks = { ...COST.items };
  edit(d);
  return new Hub(d, economy as unknown as Economy, items as unknown as Record<string, ItemDef>, melee as unknown as Record<string, MeleeDef>, { hg: 50, sg: 15 }, defs);
};

describe("武器の進化", () => {
  it("+5の拳銃を作り替えると、等級・特性・決めていない再構築を残して+0の改修拳銃になる", () => {
    const keep = { rarity: 2, affixes: [{ id: "afx_mag", value: 2 }, { id: "afx_power", value: 0.1 }], pity: 4, pending: { rarity: 1, affixes: [{ id: "afx_mag", value: 1 }] } };
    const hub = hubOf((d) => { Object.assign(d.gear.g1 ?? {}, structuredClone(keep)); });
    const before = hub.tune(raw, null), told = hub.grownPower(raw);
    expect([hub.nextGun, hub.weaponCapped, hub.weaponCost()]).toEqual(["wpn_hg_2", false, COST]);
    expect(hub.upgradeWeapon()).toBe(true);
    expect(hub.gun).toEqual({ def: "wpn_hg_2", level: 0, ...keep });
    const after = hub.tune(raw, null);
    expect(after.power).toBeCloseTo(told);
    expect(after.power).toBeGreaterThan(before.power * 1.3);
    expect([after.gunArt, after.cal, after.gunKey, after.magazine]).toEqual(["W-HG-2", "hg", "g1", 14]);
    expect([hub.save.credits, hub.save.storage.stacks]).toEqual([0, {}]);
    expect(isSaveData(hub.save)).toBe(true);
  });
  it("+4まで、または材料が足りないと作り替えられない", () => {
    const low = hubOf((d) => { if (d.gear.g1) d.gear.g1.level = 4; });
    expect([low.nextGun, low.growth]).toEqual([null, { to: "wpn_hg_2", level: 5 }]);
    const poor = hubOf((d) => { d.credits--; });
    expect([poor.upgradeWeapon(), poor.gun?.def]).toEqual([false, "wpn_hg_1"]);
  });
  it("作り替えた銃も+5まで強化でき、威力はいつも元の銃の2倍", () => {
    const hub = hubOf((d) => { d.credits = 1e6; for (const id of Object.keys(items)) if (id.startsWith("itm_")) d.storage.stacks[id] = 99; });
    const first = [0, 1, 2, 3, 4, 5].map((n) => hubOf((d) => { if (d.gear.g1) d.gear.g1.level = n; }).tune(raw, null).power);
    hub.upgradeWeapon();
    const second = [hub.tune(raw, null).power];
    for (let i = 0; i < 5; i++) {
      expect(hub.upgradeWeapon()).toBe(true);
      second.push(hub.tune(raw, null).power);
    }
    second.forEach((p, i) => expect(p).toBeCloseTo((first[i] ?? 0) * 2));
    expect([hub.weaponLevel, hub.nextGun, hub.growth, hub.weaponCost(), hub.upgradeWeapon()]).toEqual([5, null, null, null, false]);
  });
  it("近接の威力も一緒に上がり、散弾銃に持ち替えても下がらない", () => {
    const hub = hubOf((d) => { d.gear.g3 = { def: "wpn_sg_1", level: 0, rarity: 0, affixes: [], pity: 0, pending: null }; });
    const before = hub.tune(raw, null).basePower ?? 0;
    hub.upgradeWeapon();
    expect(hub.tune(raw, null).basePower).toBeCloseTo(raw.power * 2);
    expect(raw.power * 2).toBeGreaterThan(before);
    hub.takeGun("g3");
    expect(hub.tune(raw, null).basePower).toBeCloseTo(raw.power * 2);
    expect(hub.tune(raw, null).power).toBe(guns.wpn_sg_1.tune.power);
  });
  it("作り替えの材料は、まとめて売る品から外れる", () => {
    const hub = hubOf();
    for (const [id, n] of Object.entries(COST.items)) expect(hub.needed(id)).toBeGreaterThanOrEqual(n);
    expect(hub.spare()).toEqual([]);
  });
  it("設計図の銃を作り替えても、元の銃は組み立ての一覧に戻らない", () => {
    const defs = { ...GUNS, wpn_sg_1: { ...GUNS.wpn_sg_1, evolve: { to: "wpn_x", cost: COST } } as GunDef, wpn_x: { ...GUNS.wpn_sg_1, blueprint: undefined, stage: 2 } as unknown as GunDef };
    const hub = hubOf((d) => { d.blueprints = ["key_bp_sg"]; }, defs);
    expect(hub.plans()).toEqual(["wpn_sg_1"]);
    hub.save.gear.g3 = { def: "wpn_x", level: 0, rarity: 0, affixes: [], pity: 0, pending: null };
    expect(hub.plans()).toEqual([]);
  });
});
