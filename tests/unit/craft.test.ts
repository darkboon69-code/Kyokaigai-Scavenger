import { describe, expect, it } from "vitest";
import { applyAffixes, oddsFor, roll } from "../../src/core/craft";
import type { Economy } from "../../src/core/hub";
import { Hub } from "../../src/core/hub";
import { STEP } from "../../src/core/loop";
import { Rng } from "../../src/core/rng";
import { decode, encode } from "../../src/core/save/codec";
import type { Affix, SaveData } from "../../src/core/save/schema";
import { isSaveData, newSave } from "../../src/core/save/schema";
import type { EnemyDef } from "../../src/core/sim/enemy";
import type { ItemDef } from "../../src/core/sim/loot";
import { TileMap } from "../../src/core/sim/tilemap";
import type { MeleeDef } from "../../src/core/sim/world";
import { NO_INPUT, World } from "../../src/core/sim/world";
import economy from "../../src/data/economy.json";
import enemies from "../../src/data/enemies.json";
import items from "../../src/data/items.json";
import melee from "../../src/data/melee.json";
import tuning from "../../src/data/player.json";

const eco = economy as unknown as Economy;
const { craft } = eco;
const make = (stacks: Record<string, number> = {}, edit: (d: SaveData) => void = () => undefined): Hub => {
  const save = newSave(5);
  save.storage.stacks = stacks;
  edit(save);
  return new Hub(save, eco, items as unknown as Record<string, ItemDef>, melee as unknown as Record<string, MeleeDef>);
};
const gunWith = (...affixes: Affix[]) => (d: SaveData): void => { d.gear.g1 = { def: "wpn_hg_1", level: 0, rarity: affixes.length, affixes, pity: 0, pending: null }; };

describe("再構築の抽選", () => {
  it.each([0, 5, 9, 13, 18])("合計%i点：10万回の結果が、表と±0.5ポイント以内", (score) => {
    const rng = new Rng(99 + score);
    const seen = [0, 0, 0, 0, 0];
    for (let i = 0; i < 100_000; i++) seen[roll(craft, score, 0, rng).result.rarity]!++;
    oddsFor(craft, score).rates.forEach((want, r) => expect(Math.abs(seen[r]! / 1000 - want)).toBeLessThan(0.5));
  });
  it("特性は等級と同じ数で、重ならず、決まった幅に収まる", () => {
    const rng = new Rng(3);
    for (let i = 0; i < 5000; i++) {
      const { rarity, affixes } = roll(craft, 18, 0, rng).result;
      expect(new Set(affixes.map((a) => a.id)).size).toBe(rarity);
      for (const a of affixes) {
        const [min, max] = craft.affixes[a.id]?.ranges[rarity - 1] ?? [Infinity, 0];
        expect(a.value).toBeGreaterThanOrEqual(min);
        expect(a.value).toBeLessThanOrEqual(max);
      }
    }
  });
  it("12点以上で9回続けて出なければ、10回目は逸品以上。点が低い回は数えない", () => {
    for (let seed = 0; seed < 300; seed++) expect(roll(craft, 12, 9, new Rng(seed)).result.rarity).toBeGreaterThanOrEqual(3);
    expect(roll(craft, 0, 4, new Rng(1)).pity).toBe(4);
    expect(roll(craft, 12, 9, new Rng(1)).pity).toBe(0);
  });
});

describe("再構築の手順", () => {
  const five = ["itm_can", "itm_can", "itm_can", "itm_can", "itm_can"];
  it("素材を5個使い、決めるまで今の性能のまま、次もできない", () => {
    const h = make({ itm_can: 12 });
    expect([h.reforge(five.slice(1)), h.reforge(["use_bandage", ...five.slice(1)])]).toEqual([false, false]);
    expect(h.reforge(five)).toBe(true);
    expect([h.count("itm_can"), h.gun?.rarity, h.reforge(five), h.count("itm_can")]).toEqual([7, 0, false, 7]);
    h.settleReforge(false);
    expect([h.gun?.rarity, h.gun?.pending]).toEqual([0, null]);
    expect(h.reforge(["rel_camera", ...five.slice(1)])).toBe(false);
    expect(make({ itm_can: 4 }).reforge(five)).toBe(false);
  });
  it("採用すると等級と特性だけが変わり、強化の段階は残る", () => {
    const h = make({ rel_camera: 50 }, (d) => { d.gear.g1!.level = 3; });
    let got = null;
    do { h.settleReforge(false); h.reforge(Array.from({ length: 5 }, () => "rel_camera")); got = h.gun?.pending; } while (!got?.rarity && h.count("rel_camera"));
    h.settleReforge(true);
    expect(h.gun).toMatchObject({ ...got, level: 3, pending: null });
  });
  it("保存して読み直しても結果は同じ。やり直しても同じ結果になる", () => {
    const h = make({ rel_camera: 10 }), again = make({ rel_camera: 10 });
    const list = Array.from({ length: 5 }, () => "rel_camera");
    h.reforge(list);
    again.reforge(list);
    expect(again.gun).toEqual(h.gun);
    const r = decode(encode(h.save, { appVersion: "t", savedAt: "2026-12-31T00:00:00Z", seq: 1 }));
    expect(r.ok && r.data.gear.g1).toEqual(h.gun);
  });
  it("余りで埋めるときは、強化の材料を残して安い物から入れる", () => {
    const h = make({ itm_can: 2, itm_umbrella: 1, rel_camera: 1 });
    h.add("itm_screws", h.needed("itm_screws"));
    expect(h.fillCheap(["rel_camera"])).toEqual(["rel_camera", "itm_can", "itm_can", "itm_umbrella"]);
  });
  it("壊れた特性のセーブは受け付けない", () => {
    const d = newSave(1);
    expect(isSaveData(d)).toBe(true);
    expect(isSaveData({ ...d, gear: { ...d.gear, g1: { ...d.gear.g1, rarity: 9 } } })).toBe(false);
    expect(isSaveData({ ...d, gear: { ...d.gear, g1: { ...d.gear.g1, affixes: [{ id: "afx_hp", value: "多い" }] } } })).toBe(false);
  });
});

describe("特性の効き目", () => {
  const defs = Object.fromEntries(Object.entries(enemies).map(([k, v]) => [k, { ...v, hp: 1000, sight: 0 }])) as unknown as Record<string, EnemyDef>;
  const FLAT = [...Array.from({ length: 12 }, () => ".".repeat(60)), "#".repeat(60)];
  const world = (list: Affix[], ...cols: number[]): World =>
    new World(new TileMap({ id: "t", name: "t", spawn: [10, 12], solid: FLAT, enemies: cols.map((c) => ({ id: "EN-R1-01", at: [c, 12] })) }), applyAffixes(tuning, list), defs);
  const run = (w: World, n: number, fire = false): void => { for (let i = 0; i < n; i++) w.step({ ...NO_INPUT, fire }, STEP); };

  it("すべての特性が、何かしらの性能を変える", () => {
    for (const id of Object.keys(craft.affixes)) if (id !== "afx_value") expect(applyAffixes(tuning, [{ id, value: 0.1 }]), id).not.toEqual(applyAffixes(tuning, []));
  });
  it("武器の強化と威力の特性は掛け合わさり、知らない特性は無視する", () => {
    const h = make({}, gunWith({ id: "afx_power", value: 0.1 }, { id: "afx_none", value: 5 }));
    h.save.gear.g1!.level = 3;
    expect(h.tune(tuning, null).power).toBeCloseTo((tuning.power + 3) * 1.1, 5);
  });
  it("売値の特性は拾った品だけに効き、買った物の転売では増えない", () => {
    const h = make({}, gunWith({ id: "afx_value", value: 0.2 }));
    h.save.arrears.power = true;
    expect(h.price("rel_camera")).toBe(312);
    for (const { item, price } of eco.shop) expect(h.price(item)).toBeLessThan(price);
  });
  it("貫通なしは手前だけ、貫通1は2体目まで、3体目には届かない", () => {
    const hurt = (list: Affix[]): boolean[] => {
      const w = world(list, 14, 17, 20);
      run(w, 5);
      run(w, 1, true);
      run(w, 60);
      return w.enemies.map((e) => e.hp < 1000);
    };
    expect(hurt([])).toEqual([true, false, false]);
    expect(hurt([{ id: "afx_pierce", value: 1 }])).toEqual([true, true, false]);
  });
  it("銃口より近い敵も突き抜け、同じ敵には1回だけ当たる", () => {
    const w = world([{ id: "afx_pierce", value: 1 }], 12, 13.5);
    run(w, 5);
    run(w, 1, true);
    run(w, 60);
    expect(w.enemies.map((e) => 1000 - e.hp).every((d) => d > 0 && d <= tuning.power * tuning.weakRate + 0.01)).toBe(true);
  });
  it("炎上は3秒続き、撃ち続けても途切れない。近接では燃えない", () => {
    const w = world([{ id: "afx_burn", value: 0.5 }], 15);
    run(w, 5);
    const heard: string[] = [];
    for (let i = 0; i < 31; i++) { run(w, 1, i === 0); heard.push(...w.cues.map((c) => c.id)); }
    expect(heard).toContain("ignite");
    const e = w.enemies[0]!, hp = e.hp;
    expect(e.burn).toBeGreaterThan(0);
    run(w, 200);
    expect(e.burn).toBe(0);
    expect(hp - e.hp).toBeGreaterThan(tuning.power * 0.5 * 2);
    expect(hp - e.hp).toBeLessThanOrEqual(tuning.power * 0.5 * 3 + 0.01);
    const plain = world([], 15), hot = world([{ id: "afx_burn", value: 0.5 }], 15);
    for (const v of [plain, hot]) run(v, 150, true);
    expect(plain.enemies[0]!.hp - hot.enemies[0]!.hp).toBeGreaterThan(tuning.power * 0.5 * 1.4);
  });
  it("装弾数は、撃てる数と装填に反映される", () => {
    const w = world([{ id: "afx_mag", value: 4 }]);
    expect(w.player.ammo).toBe(tuning.magazine + 4);
    expect(w.rounds).toBe(tuning.ammoMax.hg);
  });
});
