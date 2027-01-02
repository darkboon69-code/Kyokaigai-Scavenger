import { describe, expect, it } from "vitest";
import economy from "../../src/data/economy.json";
import items from "../../src/data/items.json";
import tuning from "../../src/data/player.json";
import type { AccData } from "../../src/core/accessory";
import { accBase, accLevel, accNext, withLevels } from "../../src/core/accessory";
import { buildCamp, Camp } from "../../src/core/camp";
import type { Economy } from "../../src/core/hub";
import { Hub } from "../../src/core/hub";
import { newSave } from "../../src/core/save/schema";
import type { ItemDef } from "../../src/core/sim/loot";

const eco = economy as unknown as Economy, data = economy.accessories as unknown as AccData;
const defs = withLevels(items as unknown as Record<string, ItemDef>, data);
const make = (edit: Partial<ReturnType<typeof newSave>> = {}): Hub => new Hub({ ...newSave(1), ...edit }, eco, defs, {});
const worn = (h: Hub): (string | null)[] => h.save.equipment.accessories;

describe("アクセサリー", () => {
  it("品のIDから、種類と段階が分かる。未鑑定品の番号とは混ざらない", () => {
    expect([accBase("acc_gloves_2"), accLevel("acc_gloves_2"), accNext("acc_gloves"), accNext("acc_gloves_2")]).toEqual(["acc_gloves", 2, "acc_gloves_1", null]);
    expect([accBase("art_unknown_1"), accLevel("art_unknown_1")]).toEqual(["art_unknown_1", 0]);
  });
  it("手袋を強化すると、拾う時間が 2→1.6→1.2→0.8秒になる", () => {
    const h = make({ credits: 5000 }), sec = (): number => h.tune(tuning, null).pickSec;
    for (const id of ["itm_cloth", "itm_screws", "itm_chain", "itm_copper"]) h.add(id, 10);
    h.add("acc_gloves", 1);
    const got = [sec()];
    h.wear("acc_gloves");
    got.push(sec());
    h.enhance("acc_gloves");
    got.push(sec());
    h.enhance("acc_gloves_1");
    got.push(sec());
    expect(got).toEqual([2, 1.6, 1.2, 0.8]);
    expect([worn(h), h.enhance("acc_gloves_2"), h.save.credits]).toEqual([["acc_gloves_2", null, null], false, 3800]);
  });
  it("どの種類も主人公の性能を変え、強化するほど強い", () => {
    for (const id of Object.keys(data.defs)) {
      const at = (key: string | null): string => JSON.stringify(make({ equipment: { ...newSave(1).equipment, accessories: [key, null, null] } }).tune(tuning, null));
      expect(new Set([at(null), at(id), at(`${id}_1`), at(`${id}_2`)]).size, id).toBe(4);
    }
  });
  it("付け替えても品は増えも減りもしない。枠が埋まると先に着けた物が外れる", () => {
    const h = make();
    h.add("acc_ring", 1);
    h.add("acc_plate", 1);
    expect([h.wear("acc_ring"), h.displaced("acc_plate"), h.wear("acc_plate")]).toEqual([true, "acc_ring", true]);
    expect([worn(h), h.count("acc_ring"), h.count("acc_plate")]).toEqual([["acc_plate", null, null], 1, 0]);
    expect([h.takeOff("acc_plate"), h.takeOff("acc_plate"), h.count("acc_plate")]).toEqual([true, false, 1]);
  });
  it("枠は2回まで買える。同じ種類は重ねて着けられない", () => {
    const h = make({ credits: 10_000 });
    expect([h.buySlot(), h.buySlot(), h.buySlot(), h.accSlots, h.save.credits]).toEqual([true, true, false, 3, 6800]);
    for (const id of ["acc_gloves", "acc_gloves_1", "acc_ring"]) { h.add(id, 1); h.wear(id); }
    expect([worn(h), h.count("acc_gloves")]).toEqual([["acc_gloves_1", "acc_ring", null], 1]);
  });
  it("持っていない品や、材料が足りない強化はできない", () => {
    const h = make({ credits: 5000 });
    expect([h.wear("acc_ring"), h.enhance("acc_ring"), h.wear("itm_can")]).toEqual([false, false, false]);
    h.add("acc_ring", 1);
    expect([h.enhance("acc_ring"), h.save.credits]).toEqual([false, 5000]);
  });
  it("まとめ売りと再構築の材料に入らず、強化しても売値では得をしない", () => {
    const h = make();
    h.add("acc_ring", 3);
    expect([h.spare(), h.isMaterial("acc_ring")]).toEqual([[], false]);
    for (const c of data.next) expect(c.credits).toBeGreaterThan(data.valuePerLevel);
  });
  it("知らない品が着いていても、無視して遊べる", () => {
    const h = make({ equipment: { ...newSave(1).equipment, accessories: ["acc_future", null, null] } });
    expect([h.worn(), h.tune(tuning, null).pickSec]).toEqual([[], 2]);
  });
});

describe("簡易拠点での付け替え", () => {
  const camp = (bag: string[]): Camp => {
    const save = newSave(1);
    buildCamp(save, "s", ["use_campkit"], 8);
    return new Camp(save, "s", bag, eco, defs, {}, { hg: 50 });
  };
  it("荷物から着けると、外した品は荷物に入る", () => {
    const c = camp(["itm_can", "acc_ring", "acc_plate"]);
    expect([c.wear("acc_ring", 3), c.bag]).toEqual([true, ["itm_can", "acc_plate"]]);
    expect([c.wear("acc_plate", 2), c.bag]).toEqual([true, ["itm_can", "acc_ring"]]);
  });
  it("荷物がいっぱいなら、外せない。保管箱の品とも替えられない", () => {
    const c = camp(["acc_ring", "itm_can"]);
    c.wear("acc_ring", 2);
    c.save.world.camps.s?.items.push("acc_plate");
    c.bag.push("itm_can");
    expect([c.takeOff("acc_ring", 2), c.wear("acc_plate", 2), c.bag.length, worn(c)[0]]).toEqual([false, false, 2, "acc_ring"]);
  });
});
