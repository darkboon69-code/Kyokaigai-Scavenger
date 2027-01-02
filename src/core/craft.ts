import type { Rng } from "./rng";
import type { Affix, Roll } from "./save/schema";
import type { PlayerTuning } from "./sim/world";

export const RARITIES = [0, 1, 2, 3, 4] as const;
export interface AffixDef {
  unit: "%" | "";
  /** 良品から伝説までの値の幅。null の等級では付かない */
  ranges: ([min: number, max: number] | null)[];
}
export interface CraftData {
  /** 一度に入れる素材の数 */
  slots: number;
  /** 素材の点の合計が from 以上のときの、等級ごとの確率（%） */
  odds: { from: number; rates: number[] }[];
  /** 合計が score 以上で逸品以上が出ない回数が続くと、count 回目は必ず逸品以上 */
  pity: { score: number; count: number };
  affixes: Record<string, AffixDef>;
}

/** 合計点に合う行と、次の行までの点（最上段なら null） */
export function oddsFor(craft: CraftData, score: number): { rates: number[]; next: number | null } {
  let i = 0;
  while (score >= (craft.odds[i + 1]?.from ?? Infinity)) i++;
  const next = craft.odds[i + 1];
  return { rates: craft.odds[i]?.rates ?? [100], next: next ? next.from - score : null };
}

/** 次の1回で、逸品以上が確定しているか */
export const sure = (craft: CraftData, score: number, pity: number): boolean => score >= craft.pity.score && pity >= craft.pity.count - 1;

function pickWeighted(rates: number[], rng: Rng): number {
  let left = rng.next() * rates.reduce((a, b) => a + b, 0);
  for (let i = 0; i < rates.length; i++) if ((left -= rates[i] ?? 0) < 0) return i;
  return 0;
}

/** 等級と特性を決める。特性の数は等級と同じで、同じ特性は重ならない */
export function roll(craft: CraftData, score: number, pity: number, rng: Rng): { result: Roll; pity: number } {
  const { rates } = oddsFor(craft, score);
  const rarity = pickWeighted(sure(craft, score, pity) ? rates.map((r, i) => (i >= 3 ? r : 0)) : rates, rng);
  const pool = Object.keys(craft.affixes).filter((id) => craft.affixes[id]?.ranges[rarity - 1]);
  const affixes: Affix[] = [];
  while (affixes.length < rarity && pool.length) {
    const id = pool.splice(rng.int(0, pool.length - 1), 1)[0] ?? "";
    const def = craft.affixes[id], range = def?.ranges[rarity - 1];
    if (!def || !range) continue;
    const step = def.unit === "%" ? 100 : 1; // 割合は1%きざみ
    affixes.push({ id, value: rng.int(Math.round(range[0] * step), Math.round(range[1] * step)) / step });
  }
  return { result: { rarity, affixes }, pity: rarity >= 3 ? 0 : pity + (score >= craft.pity.score ? 1 : 0) };
}

/** 銃そのものではなく、体の動きや売値に効く特性 */
export const BODY_AFFIXES = ["afx_hp", "afx_dodge", "afx_drop", "afx_value"];

export const affixValue = (list: Affix[], id: string): number => list.find((a) => a.id === id)?.value ?? 0;

/** 特性を主人公の性能に足す。売値だけは売るときに計算する */
export function applyAffixes(k: PlayerTuning, list: Affix[]): PlayerTuning {
  const v = (id: string): number => affixValue(list, id);
  return {
    ...k,
    power: k.power * (1 + v("afx_power")),
    ...(k.basePower === undefined ? {} : { basePower: k.basePower * (1 + v("afx_power")) }),
    reloadSec: k.reloadSec * (1 - v("afx_reload")),
    magazine: k.magazine + v("afx_mag"),
    weakRate: k.weakRate + v("afx_weak"),
    bulletSpeed: k.bulletSpeed * (1 + v("afx_speed")),
    bulletRange: k.bulletRange * (1 + v("afx_speed")),
    hpMax: k.hpMax + v("afx_hp"),
    dodgeCost: k.dodgeCost * (1 - v("afx_dodge")),
    pierce: (k.pierce ?? 0) + v("afx_pierce"),
    burn: v("afx_burn"),
    dropRate: v("afx_drop"),
  };
}
