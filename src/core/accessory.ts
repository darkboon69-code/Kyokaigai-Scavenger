import type { Cost } from "./hub";
import type { ItemDef } from "./sim/loot";
import type { PlayerTuning } from "./sim/world";

/** アクセサリーが変えるもの。pick は秒、hp と guard は足す数、ほかは割合 */
export type AccStat = "pick" | "hp" | "guard" | "reload" | "range" | "speed" | "dodge" | "regen" | "drop";
/** values は、手に入れたとき・+1・+2 の効き目 */
export interface AccDef { stat: AccStat; values: number[] }
export interface AccData {
  /** 枠を増やす値段。最初から1枠ある */
  slots: number[];
  /** +1、+2 にする費用 */
  next: Cost[];
  /** 1段階ごとに上がる売値 */
  valuePerLevel: number;
  defs: Record<string, AccDef>;
}

export const ACC_LEVELS = 2;

/** 品のIDは、強化すると `acc_gloves` → `acc_gloves_1` → `acc_gloves_2` と変わる */
export const accBase = (id: string): string => id.replace(/^(acc_.+)_\d$/, "$1");
export const accLevel = (id: string): number => Number(/^acc_.+_(\d)$/.exec(id)?.[1] ?? 0);
export const accNext = (id: string): string | null => (accLevel(id) < ACC_LEVELS ? `${accBase(id)}_${accLevel(id) + 1}` : null);

export function accEffect(data: AccData, id: string): { stat: AccStat; value: number } | null {
  const def = data.defs[accBase(id)], value = def?.values[accLevel(id)];
  return def && value !== undefined ? { stat: def.stat, value } : null;
}

/** 品の一覧に、強化したアクセサリーを足す */
export function withLevels(items: Record<string, ItemDef>, data: AccData): Record<string, ItemDef> {
  const all: Record<string, ItemDef> = {};
  for (const [id, d] of Object.entries(items)) {
    all[id] = d;
    if (id in data.defs) for (let n = 1; n <= ACC_LEVELS; n++) all[`${id}_${n}`] = { ...d, rarity: Math.min(4, d.rarity + n), value: d.value + data.valuePerLevel * n };
  }
  return all;
}

/** 着けている品の効き目を、主人公の性能に足す */
export function applyAccessories(k: PlayerTuning, data: AccData, worn: string[]): PlayerTuning {
  const v = (stat: AccStat): number => worn.reduce((n, id) => {
    const e = accEffect(data, id);
    return e?.stat === stat ? e.value : n;
  }, 0);
  return {
    ...k,
    pickSec: v("pick") || k.pickSec,
    hpMax: k.hpMax + v("hp"),
    defense: k.defense + v("guard"),
    reloadSec: k.reloadSec * (1 - v("reload")),
    bulletRange: k.bulletRange * (1 + v("range")),
    bulletSpeed: k.bulletSpeed * (1 + v("range")),
    runSpeed: k.runSpeed * (1 + v("speed")),
    dodgeCost: k.dodgeCost * (1 - v("dodge")),
    staminaRegen: k.staminaRegen * (1 + v("regen")),
    dropRate: (k.dropRate ?? 0) + v("drop"),
  };
}
