import { describe, expect, it } from "vitest";
import { buildCamp, Camp, CAMP_KIT } from "../../src/core/camp";
import type { Economy } from "../../src/core/hub";
import type { SaveData } from "../../src/core/save/schema";
import { newSave } from "../../src/core/save/schema";
import type { ItemDef } from "../../src/core/sim/loot";
import type { MeleeDef } from "../../src/core/sim/world";
import economy from "../../src/data/economy.json";
import items from "../../src/data/items.json";
import melee from "../../src/data/melee.json";

const ID = "r1_safe_a";
const make = (bag: string[], box: string[] = [], edit: Partial<SaveData> = {}): Camp => {
  const save = { ...newSave(1), ...edit };
  save.world.camps[ID] = { slots: 8, items: box };
  return new Camp(save, ID, bag, economy as unknown as Economy, items as unknown as Record<string, ItemDef>, melee as unknown as Record<string, MeleeDef>, { hg: 50 });
};

describe("簡易拠点", () => {
  it("キットを1つ使って設営する。2度目や、キットなしではできない", () => {
    const save = newSave(1);
    expect(buildCamp(save, ID, ["itm_can"], 8)).toBe(false);
    const bag = ["itm_can", CAMP_KIT, CAMP_KIT];
    expect(buildCamp(save, ID, bag, 8)).toBe(true);
    expect(bag).toEqual(["itm_can", CAMP_KIT]);
    expect(buildCamp(save, ID, bag, 8)).toBe(false);
    expect(bag).toHaveLength(2);
    expect(save.world.camps[ID]).toEqual({ slots: 8, items: [] });
  });
  it("8個まで預けられ、荷物に空きがあれば取り出せる。品の数は変わらない", () => {
    const c = make(Array.from({ length: 10 }, () => "itm_can"));
    for (let i = 0; i < 8; i++) expect(c.put(0)).toBe(true);
    expect(c.put(0)).toBe(false);
    expect([c.bag.length, c.stored.length]).toEqual([2, 8]);
    expect(c.take(0, 2)).toBe(false);
    expect(c.take(0, 3)).toBe(true);
    expect([c.bag.length, c.stored.length]).toEqual([3, 7]);
    expect(c.put(9)).toBe(false);
    expect(c.save.world.camps[ID]?.items).toHaveLength(7);
  });
  it("保管箱の品を、売値の2割で本拠地へ送れる。1回の出撃で1回だけ", () => {
    const run = { room: "r1_office", x: 0, y: 0, hp: 1, ammo: 0, ammo2: 0, bag: [], rooms: {}, hungry: false, thirsty: false, meal: "", rested: false };
    const c = make(["rel_plush"], ["itm_can", "itm_can", "rel_camera"], { credits: 1000, run });
    c.save.storage.stacks = { itm_can: 1 };
    const fee = Math.ceil((c.price("itm_can") * 2 + c.price("rel_camera")) * 0.2);
    expect([c.sendFee(), c.send()]).toEqual([fee, true]);
    expect([c.save.credits, c.stored, c.bag, c.save.storage.stacks]).toEqual([1000 - fee, [], ["rel_plush"], { itm_can: 3, rel_camera: 1 }]);
    c.put(0);
    expect([c.sent, c.send(), c.stored]).toEqual([true, false, ["rel_plush"]]);
  });
  it("代金が足りないときや、箱が空のときは送れない。何も減らない", () => {
    const run = { room: "r1_office", x: 0, y: 0, hp: 1, ammo: 0, ammo2: 0, bag: [], rooms: {}, hungry: false, thirsty: false, meal: "", rested: false };
    const poor = make([], ["rel_camera"], { credits: 0, run: { ...run } }), empty = make([], [], { credits: 100, run: { ...run } });
    expect([poor.send(), poor.stored, poor.sent, empty.send(), empty.sent]).toEqual([false, ["rel_camera"], false, false, false]);
  });
  it("弾は拠点と同じ値段と上限で買える", () => {
    const c = make([], [], { ammo: { hg: 15 }, credits: 100 });
    expect(c.buyAmmo("hg", 10)).toBe(10);
    expect([c.save.ammo.hg, c.save.credits]).toEqual([25, 80]);
    expect(c.buyAmmo("hg", 99)).toBe(25);
    expect([c.save.ammo.hg, c.save.credits]).toEqual([50, 30]);
  });
  it("弾の材料は荷物、保管箱の順に使い、拠点の倉庫には触らない", () => {
    const c = make(["itm_can", "rel_plush"], ["itm_lighter", "itm_can"], { ammo: { hg: 0 } });
    c.save.storage.stacks = { itm_can: 5, itm_lighter: 5 };
    expect(c.craftAmmo("hg")).toBe(true);
    expect([c.save.ammo.hg, c.bag, c.stored]).toEqual([20, ["rel_plush"], ["itm_can"]]);
    expect(c.craftAmmo("hg")).toBe(false);
    expect(c.save.storage.stacks).toEqual({ itm_can: 5, itm_lighter: 5 });
  });
});
