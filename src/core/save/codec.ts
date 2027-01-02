import type { SaveData } from "./schema";
import { isSaveData, SAVE_FORMAT, SAVE_VERSION } from "./schema";

export interface Envelope {
  format: string;
  version: number;
  appVersion: string;
  savedAt: string;
  /** 保存のたびに増える番号。端末の時計に頼らず新しいほうを選ぶ */
  seq: number;
  checksum: string;
  data: unknown;
}

export type Decoded =
  | { ok: true; data: SaveData; savedAt: string; seq: number; version: number }
  | { ok: false; reason: "broken" | "format" | "future" };

export type Migration = (data: unknown) => unknown;
/** 版 n のデータを n+1 に変える処理を [n] に置く */
export const MIGRATIONS: Record<number, Migration> = {
  // 2版：出撃中の荷物、HP、落ちている品を足した
  1: (d) => {
    const data = d as { run: object | null };
    return { ...data, run: data.run ? { ...data.run, hp: 100, ammo: 12, bag: [], drops: null } : null };
  },
  // 3版：荷造りと、食事や水を抜いた出撃の不調を足した
  2: (d) => {
    const data = d as { run: object | null };
    return { ...data, pack: [], run: data.run ? { ...data.run, hungry: false, thirsty: false } : null };
  },
  // 4版：弾を有限にし、近接武器と弾帯を足した
  3: (d) => {
    const data = d as { equipment: object };
    return { ...data, ammo: 50, melees: ["mel_pipe"], equipment: { ...data.equipment, melee: "mel_pipe", pouch: 0 } };
  },
  // 5版：簡易拠点で休んだかを足した
  4: (d) => {
    const data = d as { run: object | null };
    return { ...data, run: data.run ? { ...data.run, rested: false } : null };
  },
  // 6版：採用を決めていない再構築の結果を足した
  5: (d) => {
    const data = d as { gear: Record<string, object> };
    return { ...data, gear: Object.fromEntries(Object.entries(data.gear).map(([id, g]) => [id, { ...g, pending: null }])) };
  },
  // 7版：試験用の1部屋をR1の地図に替えた。出撃中だった場合は、荷物を倉庫に入れて拠点へ戻す
  6: (d) => {
    const data = d as { run: { bag: string[] } | null; storage: { stacks: Record<string, number> } };
    const stacks = { ...data.storage.stacks };
    for (const id of data.run?.bag ?? []) stacks[id] = (stacks[id] ?? 0) + 1;
    return { ...data, storage: { ...data.storage, stacks }, run: null };
  },
  // 8版：リュックの段階
  7: (d) => {
    const data = d as { equipment: object };
    return { ...data, equipment: { ...data.equipment, bag: 0 } };
  },
  // 9版：銃を2丁持つ。もう組み立てた銃があれば、2丁目に入れる
  8: (d) => {
    const data = d as { equipment: { weapon: string }; gear: Record<string, { def: string }>; run: object | null };
    const weapon2 = Object.keys(data.gear).find((key) => key !== data.equipment.weapon && data.gear[key]?.def.startsWith("wpn_")) ?? "";
    return { ...data, equipment: { ...data.equipment, weapon2 }, run: data.run ? { ...data.run, ammo2: 0 } : null };
  },
  // 10版：解析機と調理コンロ
  9: (d) => {
    const data = d as { facilities: object; run: object | null };
    return { ...data, meal: "", lab: { day: 0, used: 0 }, facilities: { ...data.facilities, fac_stove: 0, fac_lab: 0 }, run: data.run ? { ...data.run, meal: "" } : null };
  },
  // 11版：弾を銃の種類ごとに分けた。共通だった弾は拳銃弾にし、散弾銃を持っていれば散弾15発を渡す
  10: (d) => {
    const data = d as { ammo: number; gear: Record<string, { def: string }> };
    return { ...data, ammo: { hg: data.ammo, sg: Object.values(data.gear).some((g) => g.def === "wpn_sg_1") ? 15 : 0 } };
  },
  // 12版：冷蔵庫とシャワー
  11: (d) => {
    const data = d as { facilities: object };
    return { ...data, fridge: [], facilities: { ...data.facilities, fac_fridge: 0, fac_shower: 0 } };
  },
  // 13版：生活小物
  12: (d) => ({ ...(d as object), goodsAway: [] }),
};

/** FNV-1a（32bit）。破損の検出だけが目的 */
export function checksum(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

export function encode(data: SaveData, meta: { appVersion: string; savedAt: string; seq: number }): string {
  const env: Envelope = {
    format: SAVE_FORMAT, version: SAVE_VERSION, ...meta,
    checksum: checksum(JSON.stringify(data)), data,
  };
  return JSON.stringify(env);
}

export function decode(text: string, target = SAVE_VERSION, migrations = MIGRATIONS): Decoded {
  let env: Partial<Envelope> | null;
  try {
    env = JSON.parse(text.replace(/^\uFEFF/, "").trim()) as Partial<Envelope> | null;
  } catch {
    return { ok: false, reason: "broken" };
  }
  if (typeof env !== "object" || env === null || env.format !== SAVE_FORMAT || !Number.isInteger(env.version))
    return { ok: false, reason: "format" };
  const version = env.version as number;
  if (version > target) return { ok: false, reason: "future" };
  if (env.checksum !== checksum(JSON.stringify(env.data))) return { ok: false, reason: "broken" };
  let data = env.data;
  try {
    for (let v = version; v < target; v++) {
      const up = migrations[v];
      if (!up) return { ok: false, reason: "format" };
      data = up(data);
    }
  } catch {
    return { ok: false, reason: "broken" };
  }
  if (!isSaveData(data)) return { ok: false, reason: "broken" };
  return { ok: true, data, savedAt: String(env.savedAt ?? ""), seq: Number(env.seq) || 0, version };
}
