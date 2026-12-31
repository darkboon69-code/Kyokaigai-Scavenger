import type { Box } from "./tilemap";

export interface Rect { x0: number; y0: number; x1: number; y1: number }

export const rectOf = (b: Box): Rect => ({ x0: b.x - b.w / 2, y0: b.y - b.h, x1: b.x + b.w / 2, y1: b.y });
export const touches = (a: Rect, b: Rect): boolean => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

/** 線分が四角に入る位置を 0〜1 で返す。当たらなければ null。 */
export function segmentRect(x0: number, y0: number, x1: number, y1: number, r: Rect): number | null {
  let from = 0;
  let to = 1;
  for (const [p, d, lo, hi] of [[x0, x1 - x0, r.x0, r.x1], [y0, y1 - y0, r.y0, r.y1]] as const) {
    if (Math.abs(d) < 1e-9) {
      if (p < lo || p > hi) return null;
      continue;
    }
    const a = (lo - p) / d;
    const b = (hi - p) / d;
    from = Math.max(from, Math.min(a, b));
    to = Math.min(to, Math.max(a, b));
    if (from > to) return null;
  }
  return from;
}
