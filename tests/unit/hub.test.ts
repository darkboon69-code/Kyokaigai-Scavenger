import { describe, expect, it } from "vitest";
import economy from "../../src/data/economy.json";
import items from "../../src/data/items.json";
import guns from "../../src/data/guns.json";
import melee from "../../src/data/melee.json";
import loot from "../../src/data/loot.json";
import tuning from "../../src/data/player.json";
import type { AccData } from "../../src/core/accessory";
import { withLevels } from "../../src/core/accessory";
import type { Economy, GunDef } from "../../src/core/hub";
import { FACILITIES, cutRate, Hub } from "../../src/core/hub";
import { Rng } from "../../src/core/rng";
import { isSaveData, newSave } from "../../src/core/save/schema";
import type { ItemDef } from "../../src/core/sim/loot";
import type { MeleeDef } from "../../src/core/sim/world";
import { rollTable } from "../../src/core/sim/loot";

const defs = withLevels(items as unknown as Record<string, ItemDef>, economy.accessories as unknown as AccData);
const make = (edit: Partial<ReturnType<typeof newSave>> = {}): Hub => new Hub({ ...newSave(1), ...edit }, economy as unknown as Economy, defs, melee as unknown as Record<string, MeleeDef>, tuning.ammoMax, guns as unknown as Record<string, GunDef>);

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
  it("立て替えは上限まで。超える分は姉御が持ち、借金は増えない", () => {
    const after = (debt: number): number[] => { const h = make({ day: 7, credits: 0, debt }), plan = h.plan(); h.settle(plan); return [plan.lend, h.save.debt]; };
    expect([after(0), after(1000), after(1400), after(3000)]).toEqual([[700, 700], [400, 1400], [0, 1400], [0, 3000]]);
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
    expect([h.save.ammo.hg, h.ammoMax("hg"), h.buyAmmo("hg", 10)]).toEqual([50, 50, 0]);
    h.save.ammo.hg = 5;
    expect([h.buyAmmo("hg", 10), h.save.ammo.hg, h.save.credits]).toEqual([10, 15, 5]);
    expect([h.buyAmmo("hg", 10), h.save.ammo.hg, h.save.credits]).toEqual([2, 17, 1]);
    h.save.credits = 1000;
    expect([h.buyAmmo("hg", 999), h.save.ammo.hg]).toEqual([33, 50]);
  });
  it("材料から作れる。あふれるときは材料を使わない", () => {
    const h = make({ ammo: { hg: 20 } });
    for (const [id, n] of Object.entries(economy.ammo.hg.items)) h.add(id, n * 2);
    expect([h.craftAmmo("hg"), h.save.ammo.hg, h.craftAmmo("hg"), h.save.ammo.hg, h.count("itm_can")]).toEqual([true, 40, false, 40, 1]);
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
    const seen = [h.ammoMax("hg")];
    while (h.buyPouch()) seen.push(h.ammoMax("hg"));
    expect(seen).toEqual([50, 75, 100, 150]);
  });
  it("近接武器は1度買えば、持ち替えは無料", () => {
    const h = make({ credits: 500 });
    expect([h.takeMelee("mel_hammer"), h.takeMelee("mel_knife"), h.save.credits]).toEqual([false, true, 320]);
    expect([h.takeMelee("mel_pipe"), h.takeMelee("mel_knife"), h.save.credits]).toEqual([true, true, 320]);
    expect(h.tune(tuning, null).melee?.art).toBe("W-KN-1");
  });
  it("生活小物は1つずつ買え、しまっても持ったまま", () => {
    const h = make({ credits: 100 });
    expect([h.buyGood("gds_fan", 260), h.buyGood("gds_plant", 60), h.buyGood("gds_plant", 30), h.save.credits]).toEqual([false, true, false, 40]);
    expect(h.shown("gds_plant")).toBe(true);
    h.toggleGood("gds_plant");
    h.toggleGood("gds_fan"); // 持っていない物には何も起きない
    expect([h.shown("gds_plant"), h.save.goods, h.save.goodsAway]).toEqual([false, ["gds_plant"], ["gds_plant"]]);
    h.toggleGood("gds_plant");
    expect(h.shown("gds_plant")).toBe(true);
  });
  it.each(["hg", "sg"] as const)("%sの弾を作る材料は、買うより安く済む", (cal) => {
    const { items: parts, yield: n } = economy.ammo[cal];
    const cost = Object.entries(parts).reduce((sum, [id, c]) => sum + (defs[id]?.value ?? 0) * c, 0);
    expect(cost).toBeLessThan(make().ammoPrice(cal, n));
  });
  it("弾は種類ごとに買い、作り、上限も別に数える。使う銃のない弾は店に並ばない", () => {
    const h = make({ credits: 1000, ammo: { hg: 50, sg: 0 } });
    expect(h.cals()).toEqual(["hg"]);
    h.save.gear.g3 = { def: "wpn_sg_1", level: 0, rarity: 0, affixes: [], pity: 0, pending: null };
    expect(h.cals()).toEqual(["hg", "sg"]);
    expect([h.buyAmmo("sg", 5), h.save.ammo, h.save.credits]).toEqual([5, { hg: 50, sg: 5 }, 970]);
    h.add("itm_can", 2);
    h.add("itm_screws", 2);
    expect([h.craftAmmo("sg"), h.craftAmmo("sg"), h.save.ammo, h.count("itm_screws")]).toEqual([true, false, { hg: 50, sg: 13 }, 1]);
    expect([h.buyAmmo("sg", 99), h.buyAmmo("hg", 10), h.save.ammo]).toEqual([2, 0, { hg: 50, sg: 15 }]);
    expect([0, 1, 2, 3].map((n) => h.ammoMax("sg", n))).toEqual([15, 23, 30, 45]);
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
    expect(h.settle(p)).toEqual({ hungry: false, thirsty: false, meal: "" });
    expect([h.save.credits, h.save.supplies]).toEqual([450, { food: 0, water: 0 }]);
    expect(h.plan().total).toBe(150);
  });
  it("足りない分は食料→水→電気の順に払い、残りは無料の手段になる", () => {
    const h = make({ credits: 70, supplies: { food: 0, water: 0 } });
    const p = h.plan();
    expect(p.lines.map((l) => l.pay)).toEqual(["buy", "free", "free"]);
    expect([h.settle(p), h.save.credits, h.save.arrears.power]).toEqual([{ hungry: false, thirsty: true, meal: "" }, 10, true]);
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

const findings = economy.lab as Record<string, { item: string; n: number; w: number }[]>;
const unknowns = Object.keys(findings);
const total = (h: Hub): number => Object.values(h.save.storage.stacks).reduce((a, b) => a + b, 0);

describe("解析機", () => {
  const lab = (edit: Partial<ReturnType<typeof newSave>> = {}): Hub => {
    const h = make(edit);
    h.save.facilities.fac_lab = 1;
    for (const id of unknowns) h.add(id, 20);
    return h;
  };
  it("組み立てるまでは調べられない", () => {
    const h = lab();
    h.save.facilities.fac_lab = 0;
    expect([h.scansLeft, h.scan("art_unknown_0"), h.count("art_unknown_0")]).toEqual([0, null, 20]);
  });
  it("1つ減って中身が入る。1日の回数で止まり、翌日また使える", () => {
    const h = lab();
    for (let i = 0; i < 3; i++) {
      const before = total(h), got = h.scan("art_unknown_0");
      expect(total(h)).toBe(before - 1 + (got?.n ?? 0));
    }
    expect([h.scan("art_unknown_0"), h.count("art_unknown_0"), h.scansLeft]).toEqual([null, 17, 0]);
    h.save.day++;
    expect(h.scansLeft).toBe(3);
  });
  it("読み込み直しても、同じ中身になる", () => {
    const h = lab(), again = new Hub(structuredClone(h.save), economy as unknown as Economy, defs, melee as unknown as Record<string, MeleeDef>);
    const roll = (x: Hub): unknown[] => [x.scan("art_unknown_0"), x.scan("art_unknown_1"), x.scan("art_unknown_0")];
    expect(roll(h)).toEqual(roll(again));
  });
  it("電気が止まると使えない。持っていない品や、ふつうの品は調べられない", () => {
    expect(lab({ arrears: { power: true } }).scan("art_unknown_0")).toBeNull();
    const h = lab();
    h.add("art_unknown_0", -20);
    h.add("itm_can", 1);
    expect([h.scan("art_unknown_0"), h.scan("itm_can"), h.scansLeft]).toEqual([null, null, 3]);
  });
  it("調べるほうが、そのまま売るより平均で得。ただし2倍までには収まる", () => {
    for (const id of unknowns) {
      const list = findings[id] ?? [], all = list.reduce((n, f) => n + f.w, 0);
      const mean = list.reduce((n, f) => n + ((defs[f.item]?.value ?? 0) * f.n * f.w) / all, 0), raw = defs[id]?.value ?? 0;
      expect(mean / raw, `${id} ${mean}`).toBeGreaterThan(1.15);
      expect(mean / raw, `${id} ${mean}`).toBeLessThan(2);
      expect(Math.round(make().scanOdds(id).reduce((n, [, r]) => n + r, 0))).toBe(100);
    }
  });
  it("未鑑定品は、まとめ売りや再構築の材料に入らない", () => {
    const h = lab();
    expect(h.spare().some(([id]) => unknowns.includes(id))).toBe(false);
    expect(h.isMaterial("art_unknown_0")).toBe(false);
  });
});

describe("防具", () => {
  const rich = (): Hub => {
    const h = make({ credits: 99999 });
    for (const k of Object.keys(defs)) h.add(k, 99);
    return h;
  };
  it("素材で補強作業服に仕立て直し、作業台の段階まで強化できる。受ける傷が減る", () => {
    const h = rich(), well = { hungry: false, thirsty: false };
    expect([h.armor.id, h.armorDefense(), h.tune(tuning, well).defense, h.tune(tuning, well).suitArt]).toEqual(["arm_0", 0, 0, "PL-A0"]);
    expect([h.improveArmor(), h.armor.id, h.armor.level, h.tune(tuning, well).suitArt]).toEqual([true, "arm_1", 0, "PL-A1"]);
    expect([h.armorDefense(), cutRate(h.armorDefense())]).toEqual([15, 13]);
    expect([h.improveArmor(), h.improveArmor(), h.armorCapped, h.improveArmor()]).toEqual([true, true, true, false]);
    h.save.facilities.fac_bench = 3;
    expect([h.improveArmor(), h.improveArmor(), h.improveArmor(), h.improveArmor()]).toEqual([true, true, true, false]);
    expect([h.armorDefense(), cutRate(h.armorDefense()), h.armorCost()]).toEqual([40, 29, null]);
    expect(isSaveData(h.save)).toBe(true);
  });
  it("費用が足りなければ何も変わらない。材料はまとめ売りに入らない", () => {
    const h = make({ credits: 10 });
    expect([h.improveArmor(), h.armor.id, h.save.credits]).toEqual([false, "arm_0", 10]);
    expect(h.needed("itm_cloth")).toBeGreaterThanOrEqual(4);
  });
  it("防具の守りは、アクセサリーの鉄板に足される", () => {
    const h = rich(), well = { hungry: false, thirsty: false };
    h.improveArmor();
    const plain = h.tune(tuning, well).defense;
    expect(h.wear("acc_plate")).toBe(true);
    expect(h.tune(tuning, well).defense).toBeGreaterThan(plain);
  });
});

describe("冷蔵庫とシャワー", () => {
  const fry = (h: Hub) => h.eco.recipes.find((r) => r.id === "meal_fry") ?? h.eco.recipes[0]!;
  it("食べる料理を1回作ると、空きの分まで作り置きが入り、次の日の食料代と効き目になる", () => {
    const h = make({ supplies: { food: 1, water: 0 } });
    h.save.facilities.fac_fridge = 2;
    expect([h.cook(fry(h)), h.save.fridge]).toEqual([true, ["meal_fry", "meal_fry"]]);
    h.settle(h.plan());
    expect([h.save.fridge.length, h.save.meal]).toEqual([2, ""]);
    h.save.day++;
    const p = h.plan();
    expect([p.lines[0]?.pay, p.lines[0]?.cost]).toEqual(["fridge", 0]);
    expect(h.settle(p)).toMatchObject({ hungry: false, meal: "meal_fry" });
    expect(h.save.fridge).toEqual(["meal_fry"]);
  });
  it("作り置きを選ばなければ減らない。先に食べておくこともでき、1日1食まで", () => {
    const h = make();
    h.save.facilities.fac_fridge = 2;
    h.save.fridge = ["meal_fry", "meal_set"];
    h.settle(h.plan({ food: "buy" }));
    expect(h.save.fridge).toHaveLength(2);
    expect([h.eatLeftover("meal_set"), h.eatLeftover("meal_fry"), h.save.meal, h.save.fridge]).toEqual([true, false, "meal_set", ["meal_fry"]]);
    expect(h.plan().lines[0]?.options).toEqual(["meal"]);
  });
  it("電気が止まっている間は使えないが、中身は残る。冷蔵庫がなければ作り置きはできない", () => {
    const h = make({ supplies: { food: 2, water: 0 }, arrears: { power: true } });
    h.save.facilities.fac_fridge = 1;
    h.save.fridge = ["meal_set"];
    expect([h.leftovers(), h.eatLeftover("meal_set"), h.plan().lines[0]?.pay]).toEqual([[], false, "stock"]);
    expect([h.cook(fry(h)), h.save.fridge]).toEqual([true, ["meal_set"]]);
    h.save.arrears.power = false;
    expect(h.leftovers()).toEqual(["meal_set"]);
    const none = make({ supplies: { food: 1, water: 0 } });
    expect([none.cook(fry(none)), none.save.fridge]).toEqual([true, []]);
  });
  it("シャワーはスタミナを上げる。電気を止めて出撃すると効かない", () => {
    const h = make(), well = { hungry: false, thirsty: false };
    h.save.facilities.fac_shower = 2;
    expect([h.tune(tuning, well).staminaMax, h.tune(tuning, { ...well, dark: true }).staminaMax]).toEqual([120, 100]);
    h.settle(h.plan({ power: "free" }));
    expect([h.tune(tuning, well).staminaMax, h.tune(tuning, { ...well, dark: false }).staminaMax]).toEqual([100, 120]);
  });
});

describe("調理コンロ", () => {
  const recipe = (h: Hub, id: string) => h.eco.recipes.find((r) => r.id === id) ?? h.eco.recipes[0]!;
  it("最初から2種類作れ、段階ごとに増える。まだ知らない料理は作れない", () => {
    const h = make();
    for (const k of Object.keys(defs)) h.add(k, 50);
    expect([h.recipes().known.length, h.recipes().next?.id, h.cook(recipe(h, "meal_set"))]).toEqual([2, "meal_set", false]);
    h.save.facilities.fac_stove = 3;
    expect([h.recipes().known.length, h.recipes().next, h.cook(recipe(h, "meal_set"))]).toEqual([5, null, true]);
  });
  it("材料は倉庫から先に使い、足りない分は備蓄から出す", () => {
    const h = make({ supplies: { food: 1, water: 1 } });
    h.add("use_canfood", 1);
    const soup = recipe(h, "meal_soup");
    expect([h.cook(soup), h.count("use_soup"), h.count("use_canfood"), h.save.supplies]).toEqual([true, 2, 0, { food: 1, water: 0 }]);
    expect([h.cook(soup), h.save.supplies]).toEqual([false, { food: 1, water: 0 }]);
  });
  it("食べた料理は食料代の代わりになり、次の出撃だけ効く。1日に1つまで", () => {
    const h = make({ supplies: { food: 2, water: 1 } }), fry = recipe(h, "meal_fry");
    expect([h.cook(fry), h.cook(fry)]).toEqual([true, false]);
    const p = h.plan();
    expect([p.lines[0]?.pay, p.lines[0]?.cost]).toEqual(["meal", 0]);
    const state = h.settle(p);
    expect([state.meal, h.save.meal, h.save.supplies.food]).toEqual(["meal_fry", "", 1]);
    expect([h.tune(tuning, state).hpMax, h.tune(tuning, { ...state, meal: "" }).hpMax]).toEqual([110, 100]);
  });
  it("上の料理は、スタミナと威力にも効く", () => {
    const h = make(), t = h.tune(tuning, { hungry: false, thirsty: false, meal: "meal_full" });
    expect([t.hpMax, t.staminaMax]).toEqual([125, 125]);
    expect(t.power).toBeCloseTo(tuning.power * 1.1);
  });
  it("料理を作って売っても、得をしない", () => {
    for (const r of economy.recipes as unknown as { needs: Record<string, number>; makes?: { item: string; n: number } }[]) {
      if (!r.makes) continue;
      const cost = (r.needs.use_canfood ?? 0) * economy.upkeep.food + (r.needs.use_water ?? 0) * economy.upkeep.water + Object.entries(r.needs).reduce((n, [id, c]) => n + (defs[id]?.area ? c * defs[id].value : 0), 0); // 奥のエリアの材料は買えないので、そのまま売った値段と比べる
      expect((defs[r.makes.item]?.value ?? 0) * r.makes.n).toBeLessThanOrEqual(cost);
    }
  });
});
