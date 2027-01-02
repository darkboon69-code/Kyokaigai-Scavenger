import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checksum, decode, encode } from "../../src/core/save/codec";
import { isSaveData, newSave, SAVE_VERSION } from "../../src/core/save/schema";
import type { KeyValue } from "../../src/core/save/store";
import { SaveStore } from "../../src/core/save/store";

class Memory implements KeyValue {
  map = new Map<string, string>();
  full = false;
  getItem = (k: string): string | null => this.map.get(k) ?? null;
  setItem = (k: string, v: string): void => { if (this.full) throw new Error("QuotaExceeded"); this.map.set(k, v); };
  removeItem = (k: string): void => void this.map.delete(k);
}
const meta = { appVersion: "test", savedAt: "2026-12-31T00:00:00Z", seq: 1 };
const make = (kv = new Memory()): { kv: Memory; store: SaveStore } => ({ kv, store: new SaveStore(kv, "test", () => meta.savedAt) });
const withDay = (day: number) => ({ ...newSave(1), day });

describe("セーブの形式", () => {
  it("書き出して読み込むと同じ内容になる", () => {
    const data = { ...newSave(9), run: { room: "a", x: 1.5, y: 2, hp: 80, ammo: 3, ammo2: 0, bag: ["itm_can"], rooms: { a: { drops: [{ item: "itm_copper", x: 4, y: 5 }], dead: [2] } }, hungry: true, thirsty: false, meal: "", rested: false } };
    const r = decode(encode(data, meta));
    expect(r.ok && r.data).toEqual(data);
  });
  it("設計書の見本を読める", () => {
    const doc = readFileSync("docs/02_ARCHITECTURE_DESIGN.md", "utf8");
    const text = [...doc.matchAll(/```json\n([\s\S]*?)```/g)].map((m) => m[1] ?? "").find((s) => s.includes('"format"')) ?? "";
    const sample = JSON.parse(text) as { data: unknown };
    expect(isSaveData(sample.data)).toBe(true);
  });
  it("途中で切れた・書き換わった・別物のデータを見分ける", () => {
    const text = encode(withDay(3), meta);
    expect(decode(text.slice(0, -20))).toEqual({ ok: false, reason: "broken" });
    expect(decode(text.replace('"day":3', '"day":9'))).toEqual({ ok: false, reason: "broken" });
    expect(decode('{"hello":1}')).toEqual({ ok: false, reason: "format" });
    expect(decode("null")).toEqual({ ok: false, reason: "format" });
    expect(decode("")).toEqual({ ok: false, reason: "broken" });
  });
  it("形が欠けたデータは、検査値が合っていても受け付けない", () => {
    const { world: _w, ...data } = newSave(1);
    const env = { format: "kyokaigai-save", version: 1, ...meta, checksum: checksum(JSON.stringify(data)), data };
    expect(decode(JSON.stringify(env)).ok).toBe(false);
  });
  it("知らない品のIDを消さない", () => {
    const data = newSave(1);
    data.storage.stacks.itm_future = 3;
    const r = decode(encode(data, meta));
    expect(r.ok && r.data.storage.stacks.itm_future).toBe(3);
  });
  it("1版の中断データは、出撃を終えて拠点に戻す", () => {
    const data = { ...newSave(1), ammo: 50, run: { room: "a", x: 1, y: 2 } };
    const env = { format: "kyokaigai-save", version: 1, ...meta, checksum: checksum(JSON.stringify(data)), data };
    const r = decode(JSON.stringify(env));
    expect(r.ok && r.data.run).toBeNull();
  });
  it("6版で出撃中だった荷物は、失わずに倉庫へ入れる", () => {
    const base = newSave(1);
    const data = { ...base, ammo: 50, storage: { ...base.storage, stacks: { itm_can: 1 } }, run: { room: "test_p0", x: 1, y: 2, hp: 50, ammo: 3, ammo2: 0, bag: ["itm_can", "itm_copper"], drops: [], hungry: false, thirsty: false, meal: "", rested: false } };
    const env = { format: "kyokaigai-save", version: 6, ...meta, checksum: checksum(JSON.stringify(data)), data };
    const r = decode(JSON.stringify(env));
    expect(r.ok && [r.data.run, r.data.storage.stacks]).toEqual([null, { itm_can: 2, itm_copper: 1 }]);
  });
  it("3版のデータには、弾50発と最初の近接武器を足す", () => {
    const { ammo: _a, melees: _m, ...old } = newSave(1);
    const { melee: _e, pouch: _p, bag: _b, weapon2: _w, ...equipment } = old.equipment;
    const data = { ...old, equipment, credits: 777 };
    const env = { format: "kyokaigai-save", version: 3, ...meta, checksum: checksum(JSON.stringify(data)), data };
    const r = decode(JSON.stringify(env));
    expect(r.ok && r.data).toEqual({ ...newSave(1), credits: 777 });
  });
  it("9版のデータは、設備が増えても遊んだ分が残る", () => {
    const { meal: _m, lab: _l, ...old } = newSave(1), { fac_stove: _s, fac_lab: _a, ...facilities } = { ...old.facilities, fac_stove: 0, fac_lab: 0, fac_bed: 2 };
    const data = { ...old, ammo: 50, facilities, credits: 777, run: { room: "r1_start", x: 1, y: 2, hp: 50, ammo: 3, ammo2: 0, bag: ["itm_can"], rooms: {}, hungry: true, thirsty: false, rested: false } };
    const r = decode(JSON.stringify({ format: "kyokaigai-save", version: 9, ...meta, checksum: checksum(JSON.stringify(data)), data }));
    expect(r.ok && [r.data.credits, r.data.facilities.fac_bed, r.data.facilities.fac_lab, r.data.run?.bag, r.data.run?.meal]).toEqual([777, 2, 0, ["itm_can"], ""]);
  });
  it("12版のセーブは、生活小物をすべて飾った状態で読める", () => {
    const { goodsAway: _away, ...data } = { ...newSave(1), goods: ["gds_plant"] };
    const r = decode(JSON.stringify({ format: "kyokaigai-save", version: 12, ...meta, checksum: checksum(JSON.stringify(data)), data }));
    expect(r.ok && [r.data.goods, r.data.goodsAway]).toEqual([["gds_plant"], []]);
  });
  it("11版のデータには、冷蔵庫とシャワーを足す", () => {
    const { fridge: _f, ...old } = newSave(1), { fac_fridge: _a, fac_shower: _b, ...facilities } = old.facilities;
    const data = { ...old, facilities, credits: 777 };
    const r = decode(JSON.stringify({ format: "kyokaigai-save", version: 11, ...meta, checksum: checksum(JSON.stringify(data)), data }));
    expect(r.ok && r.data).toEqual({ ...newSave(1), credits: 777 });
  });
  it("10版の共通の弾は拳銃弾になり、散弾銃を持っていれば散弾も付く", () => {
    const sg = { def: "wpn_sg_1", level: 0, rarity: 0, affixes: [], pity: 0, pending: null };
    const up = (gear: object): unknown => {
      const base = newSave(1), data = { ...base, ammo: 120, gear: { ...base.gear, ...gear } };
      const r = decode(JSON.stringify({ format: "kyokaigai-save", version: 10, ...meta, checksum: checksum(JSON.stringify(data)), data }));
      return r.ok && r.data.ammo;
    };
    expect([up({}), up({ g3: sg })]).toEqual([{ hg: 120, sg: 0 }, { hg: 120, sg: 15 }]);
  });
  it("8版のデータは、組み立ててあった銃を2丁目に入れる", () => {
    const base = newSave(1), { weapon2: _w, ...equipment } = base.equipment;
    const gun = { def: "wpn_sg_1", level: 1, rarity: 0, affixes: [], pity: 0, pending: null };
    const up = (gear: object): unknown => {
      const data = { ...base, ammo: 50, equipment, gear: { ...base.gear, ...gear } };
      const r = decode(JSON.stringify({ format: "kyokaigai-save", version: 8, ...meta, checksum: checksum(JSON.stringify(data)), data }));
      return r.ok && r.data.equipment.weapon2;
    };
    expect([up({}), up({ g3: gun })]).toEqual(["", "g3"]);
  });
  it("2丁目が手の銃と同じか、持っていない物なら受け付けない", () => {
    const data = newSave(1);
    for (const key of ["g1", "g9"]) { data.equipment.weapon2 = key; expect(isSaveData(data)).toBe(false); }
  });
  it("簡易拠点の中身が壊れたデータは受け付けない", () => {
    const data = newSave(1);
    data.world.camps.a = { slots: 8, items: ["itm_can"] };
    expect(isSaveData(data)).toBe(true);
    (data.world.camps as Record<string, unknown>).a = { slots: 8, items: [3] };
    expect(isSaveData(data)).toBe(false);
  });
  it("古い版は順番に変換して読む", () => {
    const text = encode(withDay(1), meta);
    const up = (d: unknown) => ({ ...(d as object), day: (d as { day: number }).day * 10 + 1 });
    const r = decode(text, SAVE_VERSION + 2, { [SAVE_VERSION]: up, [SAVE_VERSION + 1]: up });
    expect(r.ok && r.data.day).toBe(111);
    expect(decode(text, SAVE_VERSION + 2, { [SAVE_VERSION]: up }).ok).toBe(false);
  });
});

describe("セーブの保管", () => {
  it("2世代を交互に書き、新しいほうを読む", () => {
    const { kv, store } = make();
    expect(store.load("auto").status).toBe("empty");
    for (let d = 1; d <= 5; d++) {
      expect(store.write("auto", withDay(d))).toBe("ok");
      const r = store.load("auto");
      expect(r.status === "ok" && r.data.day).toBe(d);
    }
    expect(kv.map.size).toBe(2);
  });
  it("最新が壊れたら一つ前に戻り、次の保存で壊れたほうを直す", () => {
    const { kv, store } = make();
    store.write("auto", withDay(1));
    store.write("auto", withDay(2));
    kv.map.set("kyokaigai:auto:b", "{こわれた");
    const r = store.load("auto");
    expect(r.status === "ok" && [r.data.day, r.recovered]).toEqual([1, true]);
    store.write("auto", withDay(3));
    const after = store.load("auto");
    expect(after.status === "ok" && [after.data.day, after.recovered]).toEqual([3, false]);
  });
  it("容量不足で失敗しても、直前のセーブが残る", () => {
    const { kv, store } = make();
    store.write("auto", withDay(1));
    kv.full = true;
    expect(store.write("auto", withDay(2))).toBe("failed");
    const r = store.load("auto");
    expect(r.status === "ok" && r.data.day).toBe(1);
  });
  it("新しい版のセーブは上書きしない", () => {
    const { kv, store } = make();
    const future = JSON.stringify({ format: "kyokaigai-save", version: 99, data: {} });
    kv.map.set("kyokaigai:auto:a", future);
    expect(store.load("auto").status).toBe("future");
    expect(store.write("auto", withDay(1))).toBe("locked");
    expect([...kv.map.values()]).toEqual([future]);
  });
  it("枠どうしは混ざらない", () => {
    const { store } = make();
    store.write("auto", withDay(1));
    store.write("slot1", withDay(7));
    const r = store.load("auto");
    expect(r.status === "ok" && r.data.day).toBe(1);
  });
});
