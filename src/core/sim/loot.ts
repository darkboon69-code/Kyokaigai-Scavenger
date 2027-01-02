import type { Rng } from "../rng";
import type { Box, TileMap } from "./tilemap";

export interface ItemDef {
  kind: "junk" | "relic" | "consumable" | "key" | "ammo" | "unknown" | "accessory" | "bio";
  /** この品が出るエリア。なければエリア1。行くまでは、無線の「高く売れる品」に出さない */
  area?: string;
  rarity: number;
  /** 基本売値（C） */
  value: number;
  /** seconds は、次に使えるまでの時間 */
  use?: { effect: "heal"; amount: number; seconds: number };
  /** 弾の種類と数。拾うと荷物に入らず、手持ちの弾になる */
  cal?: string; rounds?: number;
  /** 投げると敵の気を引ける光り物 */
  lure?: true;
  icon: { sheet: string; index: number };
}

export type LootTable = Record<string, number>;

export interface LootData {
  items: Record<string, ItemDef>;
  tables: Record<string, LootTable>;
  /** 置き場所に品がある確率（表ごと）。なければ必ずある */
  spots?: Record<string, number>;
  /** 敵が落とす確率と、その表 */
  foes: Record<string, { rate: number; table: string; /** 落とす数 */ n?: number }>;
}

/** 地面に落ちている品 */
export interface Drop extends Box { item: string; vy: number; rest: boolean }

const SIZE = 24;
const GRAVITY = 900;

export function makeDrop(item: string, x: number, y: number, vy = 0): Drop {
  return { item, x, y, w: SIZE, h: SIZE, vy, rest: false };
}

export function rollTable(table: LootTable, rng: Rng): string {
  const list = Object.entries(table);
  let left = rng.next() * list.reduce((n, [, w]) => n + w, 0);
  for (const [id, w] of list) if ((left -= w) < 0) return id;
  const last = list.at(-1);
  if (!last) throw new Error("抽選表が空です");
  return last[0];
}

export function fall(d: Drop, map: TileMap, dt: number): void {
  if (d.rest) return;
  d.vy = Math.min(420, d.vy + GRAVITY * dt);
  const hit = map.moveY(d, d.vy * dt, false);
  if (hit) d.vy = 0;
  d.rest = hit === "floor";
}
