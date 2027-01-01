import { describe, expect, it } from "vitest";
import economy from "../../src/data/economy.json";
import items from "../../src/data/items.json";
import melee from "../../src/data/melee.json";
import loot from "../../src/data/loot.json";
import tuning from "../../src/data/player.json";
import type { Economy } from "../../src/core/hub";
import { FACILITIES, Hub } from "../../src/core/hub";
import { Rng } from "../../src/core/rng";
import { newSave } from "../../src/core/save/schema";
import type { ItemDef } from "../../src/core/sim/loot";
import type { MeleeDef } from "../../src/core/sim/world";
import { rollTable } from "../../src/core/sim/loot";

const defs = items as unknown as Record<string, ItemDef>;
const make = (edit: Partial<ReturnType<typeof newSave>> = {}): Hub => new Hub({ ...newSave(1), ...edit }, economy as unknown as Economy, defs, melee as unknown as Record<string, MeleeDef>);

describe("売買", () => {
  it("売ると品が減り、所持金が増える。持っていない品は売れない", () => {
    const h = make();
    h.add("rel_camera", 2);
    expect(h.sell([["rel_camera", 1]])).toEqual({ gain: 260, repaid: 0 });
    expect([h.save.credits, h.count("rel_camera")]).toEqual([760, 1]);
    expect(() => h.sell([["rel_camera", 2]])).toThrow();
  });
  it("立て替えがあると、売値の1割を返す。返し終えたら引かれない", () => {
    const h = make({ debt: 30 });
    h.add("rel_camera", 3);
    expect(h.sell([["rel_camera", 1]])).toEqual({ gain: 234, repaid: 26 });
    expect(h.sell([["rel_camera", 1]])).toEqual({ gain: 256, repaid: 4 });
    expect(h.sell([["rel_camera", 1]]).repaid).toBe(0);
  });
  it("立て替えは自分で返せる。残りと所持金を超えては払わない", () => {
    const h = make({ debt: 300, credits: 250 });
    expect([h.repay(100), h.save.debt, h.save.credits]).toEqual([100, 200, 150]);
    expect([h.repay(200), h.save.debt, h.save.credits]).toEqual([150, 50, 0]);
    expect(h.repay(50)).toBe(0);
    h.save.credits = 500;
    expect([h.repay(500), h.save.debt, h.save.credits]).toEqual([50, 0, 450]);
    expect(h.repay(-10)).toBe(0);
  });
  it("高く売れる品は日ごとに決まり、電気が止まると分からない", () => {
    const h = make({ day: 4 });
    const [hot = ""] = h.hot();
    expect(h.hot()).toEqual([hot]);
    expect(h.price(hot)).toBe(Math.round((defs[hot]?.value ?? 0) * 1.5));
    h.save.arrears.power = true;
    expect(h.price(hot)).toBe(defs[hot]?.value);
  });
  it("まとめ売りは、次の強化に使う材料と消耗品を残す", () => {
    const h = make();
    h.add("itm_can", 3);
    h.add("use_bandage", 2);
    const need = h.needed("itm_screws");
    h.add("itm_screws", need + 1);
    h.sell(h.spare());
    expect([h.count("itm_can"), h.count("use_bandage"), h.count("itm_screws")]).toEqual([0, 2, need]);
  });
  it("拠点で使う食料と水は、まとめ売りに入らない。1個ずつなら売れる", () => {
    const h = make();
    for (const id of ["use_canfood", "use_water"]) { h.add(id, 3); expect(h.isSupply(id)).toBe(true); }
    h.add("itm_can", 1);
    expect([h.spare().map(([id]) => id), h.isSupply("itm_can")]).toEqual([["itm_can"], false]);
    expect(h.sell([["use_water", 1]]).gain).toBe(35);
  });
  it("所持金が足りなければ買えない", () => {
    const h = make({ credits: 50 });
    expect([h.buy("use_bandage"), h.buy("use_bandage"), h.save.credits, h.count("use_bandage")]).toEqual([true, false, 10, 1]);
  });
});

describe("弾薬と近接武器", () => {
  it("最初は50発。上限と所持金の範囲でだけ買える", () => {
    const h = make({ credits: 25 });
    expect([h.save.ammo, h.ammoMax(), h.buyAmmo(10)]).toEqual([50, 50, 0]);
    h.save.ammo = 5;
    expect([h.buyAmmo(10), h.save.ammo, h.save.credits]).toEqual([10, 15, 5]);
    expect([h.buyAmmo(10), h.save.ammo, h.save.credits]).toEqual([2, 17, 1]);
    h.save.credits = 1000;
    expect([h.buyAmmo(999), h.save.ammo]).toEqual([33, 50]);
  });
  it("材料から作れる。あふれるときは材料を使わない", () => {
    const h = make({ ammo: 20 });
    for (const [id, n] of Object.entries(economy.ammo.items)) h.add(id, n * 2);
    expect([h.craftAmmo(), h.save.ammo, h.craftAmmo(), h.save.ammo, h.count("itm_can")]).toEqual([true, 40, false, 40, 1]);
  });
  it("リュックは5段階まで買え、持てる数と見た目の段階が増える", () => {
    const h = make({ credits: 9500 });
    const sizes = [h.bagSize(12)];
    while (h.buyBag()) sizes.push(h.bagSize(12));
    expect(sizes).toEqual([12, 16, 20, 24, 28, 32]);
    expect([h.save.credits, h.save.equipment.bag, h.buyBag()]).toEqual([0, 5, false]);
  });
  it("弾帯を買うと、上限が増える", () => {
    const h = make({ credits: 10_000 });
    const seen = [h.ammoMax()];
    while (h.buyPouch()) seen.push(h.ammoMax());
    expect(seen).toEqual([50, 75, 100, 150]);
  });
  it("近接武器は1度買えば、持ち替えは無料", () => {
    const h = make({ credits: 500 });
    expect([h.takeMelee("mel_hammer"), h.takeMelee("mel_knife"), h.save.credits]).toEqual([false, true, 320]);
    expect([h.takeMelee("mel_pipe"), h.takeMelee("mel_knife"), h.save.credits]).toEqual([true, true, 320]);
    expect(h.tune(tuning, null).melee?.art).toBe("W-KN-1");
  });
  it("弾を作る材料は、買うより安く済む", () => {
    const cost = Object.entries(economy.ammo.items).reduce((n, [id, c]) => n + (defs[id]?.value ?? 0) * c, 0);
    expect(cost).toBeLessThan(make().ammoPrice(economy.ammo.yield));
  });
});

describe("荷造りと備蓄", () => {
  it("品の数は変わらず、枠を超えて持てない", () => {
    const h = make();
    h.add("use_bandage", 3);
    expect([h.packItem("use_bandage", 2), h.packItem("use_bandage", 2), h.packItem("use_bandage", 2)]).toEqual([true, true, false]);
    h.unpack(0);
    expect([h.count("use_bandage"), h.save.pack]).toEqual([2, ["use_bandage"]]);
  });
  it("缶詰と水は備蓄に回せる", () => {
    const h = make();
    h.add("use_canfood", 1);
    expect([h.toStock("use_canfood"), h.toStock("use_canfood"), h.toStock("itm_can"), h.save.supplies.food]).toEqual([true, false, false, 2]);
  });
});

describe("設備と武器", () => {
  it("費用と材料を使い、最後の段階で止まる", () => {
    for (const id of FACILITIES) {
      const h = make({ credits: 10_000 });
      for (const k of Object.keys(defs)) h.add(k, 50);
      expect([h.upgrade(id), h.upgrade(id), h.upgrade(id), h.upgrade(id), h.stage(id)]).toEqual([true, true, true, false, 3]);
    }
  });
  it("材料が1つでも足りなければ、何も減らない", () => {
    const h = make({ credits: 10_000 });
    h.add("itm_screws", 5);
    expect([h.upgrade("fac_bench"), h.save.credits, h.count("itm_screws")]).toEqual([false, 10_000, 5]);
  });
  it("武器の強化は作業台の段階まで。性能に反映される", () => {
    const h = make({ credits: 10_000 });
    for (const k of Object.keys(defs)) h.add(k, 50);
    expect([h.upgradeWeapon(), h.upgradeWeapon(), h.upgradeWeapon()]).toEqual([true, true, false]);
    h.upgrade("fac_bench");
    expect(h.upgradeWeapon()).toBe(true);
    h.upgrade("fac_bed");
    h.upgrade("fac_locker");
    const t = h.tune(tuning, null);
    expect([t.power, t.hpMax, t.bagSize]).toEqual([tuning.power + 3, 105, 14]);
  });
});

describe("出撃前の支払い", () => {
  it("備蓄から先に使い、なければ買う", () => {
    const h = make();
    const p = h.plan();
    expect(p.lines.map((l) => l.pay)).toEqual(["stock", "stock", "buy"]);
    expect(h.settle(p)).toEqual({ hungry: false, thirsty: false });
    expect([h.save.credits, h.save.supplies]).toEqual([450, { food: 0, water: 0 }]);
    expect(h.plan().total).toBe(150);
  });
  it("足りない分は食料→水→電気の順に払い、残りは無料の手段になる", () => {
    const h = make({ credits: 70, supplies: { food: 0, water: 0 } });
    const p = h.plan();
    expect(p.lines.map((l) => l.pay)).toEqual(["buy", "free", "free"]);
    expect([h.settle(p), h.save.credits, h.save.arrears.power]).toEqual([{ hungry: false, thirsty: true }, 10, true]);
    h.save.credits = 500;
    h.settle(h.plan());
    expect(h.save.arrears.power).toBe(false);
  });
  it("節約して無料の手段を選べる", () => {
    const h = make();
    expect(h.plan({ food: "free", water: "free", power: "free" }).total).toBe(0);
  });
  it("7日ごとの家賃は、足りなければ姉御が立て替える", () => {
    const rich = make({ day: 7, credits: 1000 });
    expect(rich.plan()).toMatchObject({ rent: 700, rentLent: false, total: 750 });
    const poor = make({ day: 7, credits: 300 });
    poor.settle(poor.plan());
    expect([poor.save.credits, poor.save.debt]).toEqual([250, 700]);
    expect(make({ day: 8 }).plan().rent).toBe(0);
  });
  it("所持金も備蓄もゼロでも出撃でき、所持金は負にならない", () => {
    const h = make({ day: 7, credits: 0, supplies: { food: 0, water: 0 } });
    const state = h.settle(h.plan());
    const t = h.tune(tuning, state);
    expect([h.save.credits, t.hpMax, t.staminaMax]).toEqual([0, 92, 90]);
  });
  it("所持金ゼロから、毎日8個持ち帰るだけで立て直せる", () => {
    for (let seed = 1; seed <= 200; seed++) {
      const h = make({ credits: 0, debt: 700, supplies: { food: 0, water: 0 } });
      const rng = new Rng(seed);
      for (let d = 0; d < 28; d++) {
        h.settle(h.plan());
        for (let i = 0; i < 8; i++) h.add(rollTable(i === 0 ? loot.tables.r1_relic : loot.tables.r1, rng), 1);
        h.save.day++;
        h.sell(Object.entries(h.save.storage.stacks));
      }
      expect(h.save.credits - h.save.debt).toBeGreaterThan(0);
    }
  });
});
