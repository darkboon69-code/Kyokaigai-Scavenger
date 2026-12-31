import { turnUp } from "../core/sim/world";

export type Point = [x: number, y: number];

/** 1コマ分の支点。足元が原点、単位はゲーム内の px */
export interface Joint {
  shoulder: number;
  waist: Point;
  neck: Point;
  /** 頭と首巻きの境目（左から3点） */
  line: [Point, Point, Point];
  /** 頭の後ろの端。これより後ろの荷物は頭につられない */
  back: number;
  /** 照準に合わせて傾けない姿勢 */
  rigid?: boolean;
}

const ease = (v: number): number => {
  const t = Math.max(0, Math.min(1, v));
  return t * t * (3 - 2 * t);
};

function around(at: Point, pivot: Point, deg: number): Point {
  const [dx, dy] = turnUp(at[0] - pivot[0], at[1] - pivot[1], deg);
  return [pivot[0] + dx, pivot[1] + dy];
}

const mix = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** 腰から上を lean 度、頭はその倍だけ上へ傾ける。境目はなめらかにつなぐ */
export function bendPoint(j: Joint, at: Point, lean: number): Point {
  const torso = ease((j.waist[1] + 14 - at[1]) / 20);
  if (torso === 0) return at;
  const body = around(at, j.waist, lean);
  const [a, b, c] = j.line;
  const [p, q] = at[0] < b[0] ? [a, b] : [b, c];
  const line = p[1] + ((at[0] - p[0]) * (q[1] - p[1])) / (q[0] - p[0]);
  // 首から前へ離れるほど動きが大きいので、つなぐ幅も広げてマスクの先がつぶれないようにする
  const extra = Math.max(0, at[0] - j.neck[0]) * 0.6;
  const head = ease((line + 5 + extra - at[1]) / (12 + extra)) * ease((at[0] - j.back + 20) / 20);
  return mix(at, mix(body, around(body, around(j.neck, j.waist, lean), lean), head), torso);
}
