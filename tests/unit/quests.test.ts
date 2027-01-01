import { describe, expect, it } from "vitest";
import type { Economy } from "../../src/core/hub";
import { Hub } from "../../src/core/hub";
import type { QuestData } from "../../src/core/quests";
import type { SaveData } from "../../src/core/save/schema";
import { isSaveData, newSave } from "../../src/core/save/schema";
import type { ItemDef } from "../../src/core/sim/loot";
import economy from "../../src/data/economy.json";
import items from "../../src/data/items.json";
import questData from "../../src/data/quests.json";

const QUESTS = questData as unknown as QuestData;
const defs = items as unknown as Record<string, ItemDef>;
const make = (edit: (d: SaveData) => void = () => undefined): Hub => {
  const save = newSave(1);
  edit(save);
  return new Hub(save, economy as unknown as Economy, defs, {}, {}, {}, QUESTS);
};
/** その依頼が並ぶ日まで進めて受ける */
const take = (h: Hub, id: string): boolean => {
  for (let i = 0; i < 60 && !h.quests.offers().includes(id); i++) h.save.day++;
  return h.quests.accept(id);
};
const has = (h: Hub) => (id: string): number => h.count(id);

describe("依頼", () => {
  it("1日に、くり返しの依頼が4件と、済ませていない1度きりの依頼が並ぶ。開き直しても同じ", () => {
    for (let day = 1; day < 30; day++) {
      const list = make((d) => { d.day = day; }).quests.offers();
      expect(list[0]).toBe("qst_first");
      expect(list.slice(1).filter((id) => QUESTS.list[id]?.from === "op")).toHaveLength(3);
      expect(list.slice(1).filter((id) => QUESTS.list[id]?.from === "col")).toHaveLength(1);
      expect(make((d) => { d.day = day; }).quests.offers()).toEqual(list);
    }
  });
  it("品を届けると、品が減って報酬が入り、信用が上がる。同じ日にはもう並ばない", () => {
    const h = make((d) => { d.storage.stacks = { itm_copper: 4 }; });
    const before = h.needed("itm_copper");
    expect([h.claim("qst_wire"), take(h, "qst_wire"), h.needed("itm_copper") - before]).toEqual([false, true, 3]); // まとめ売りで、届ける品を手放さない
    expect([h.claim("qst_wire"), h.save.credits, h.count("itm_copper"), h.quests.trust]).toEqual([true, 730, 1, 1]);
    expect([h.claim("qst_wire"), h.quests.active, h.quests.offers().includes("qst_wire")]).toEqual([false, [], false]);
    expect(isSaveData(h.save)).toBe(true);
  });
  it("品が足りなければ報告できない", () => {
    const h = make((d) => { d.storage.stacks = { itm_copper: 2 }; });
    take(h, "qst_wire");
    expect([h.claim("qst_wire"), h.count("itm_copper"), h.save.credits]).toEqual([false, 2, 500]);
  });
  it("倒した数は、受けたあとに決まった敵だけを数える", () => {
    const h = make();
    h.quests.note("foe", "EN-R1-01");
    take(h, "qst_dog");
    expect(h.quests.note("foe", "EN-R1-02")).toEqual([]);
    for (let i = 1; i <= 4; i++) expect(h.quests.note("foe", "EN-R1-01")).toEqual([{ id: "qst_dog", have: i, n: 4 }]);
    expect([h.quests.note("foe", "EN-R1-01"), h.claim("qst_dog"), h.save.credits]).toEqual([[], true, 650]);
  });
  it("一度に受けられるのは3件まで。やめれば空く", () => {
    const h = make(), ids = h.quests.offers();
    expect(ids.slice(0, 4).map((id) => h.quests.accept(id))).toEqual([true, true, true, false]);
    h.quests.abandon(ids[1] ?? "");
    expect([h.quests.accept(ids[3] ?? ""), h.quests.active.length]).toEqual([true, 3]);
  });
  it("期限の日までは報告でき、過ぎると外れる。達成していれば遅れてもよい", () => {
    const h = make();
    take(h, "qst_dog");
    take(h, "qst_wire");
    const due = Math.max(...h.quests.active.map((q) => q.dueDay));
    for (let i = 0; i < 4; i++) h.quests.note("foe", "EN-R1-01");
    h.save.day = due;
    expect(h.quests.lapse(has(h))).toEqual([]);
    h.save.day = due + 1;
    expect(h.quests.lapse(has(h))).toEqual(["qst_wire"]);
    expect([h.claim("qst_dog"), h.quests.trust]).toEqual([true, 1]);
  });
  it("1度きりの依頼は期限がなく、済ませると二度と並ばない。信用が足りない依頼は出ない", () => {
    const h = make();
    expect([h.quests.offers().includes("qst_office"), h.quests.accept("qst_office"), h.quests.accept("qst_first")]).toEqual([false, false, true]);
    h.save.day += 50;
    expect(h.quests.lapse(has(h))).toEqual([]);
    expect(h.quests.note("room", "r1_plaza")).toEqual([{ id: "qst_first", have: 1, n: 1 }]);
    expect([h.claim("qst_first"), h.count("use_bandage"), h.save.quests.done]).toEqual([true, 1, ["qst_first"]]);
    expect([h.quests.offers().includes("qst_first"), h.quests.offers().includes("qst_office")]).toEqual([false, true]);
  });
  it("先に倒してしまったボスの依頼は、受けてすぐ報告できる", () => {
    const h = make((d) => { d.world.flags.trust = 4; d.world.bosses = ["BO-R1-A"]; });
    expect([h.quests.accept("qst_truck"), h.claim("qst_truck"), h.save.credits]).toEqual([true, true, 1100]);
  });
  it("届ける依頼の報酬は、その日に高く売れる品として売るより多い", () => {
    for (const [id, q] of Object.entries(QUESTS.list)) {
      if (!q.items) continue;
      const sum = (list: Record<string, number> = {}): number => Object.entries(list).reduce((n, [k, c]) => n + (defs[k]?.value ?? 0) * c, 0);
      const pay = q.reward.credits + sum(q.reward.items), cost = sum(q.items);
      expect(pay, id).toBeGreaterThan(cost * 1.45);
      expect(pay, id).toBeLessThan(cost * 2.6);
    }
  });
  it("知らない依頼が混ざったセーブも開け、画面には出さない", () => {
    const h = make((d) => { d.quests.active = [{ id: "qst_future", progress: 1, dueDay: 3 }]; });
    expect([isSaveData(h.save), h.quests.active, h.quests.full]).toEqual([true, [], false]);
    expect(isSaveData({ ...h.save, quests: { active: [{ id: "qst_dog" }], done: [] } })).toBe(false);
  });
});
