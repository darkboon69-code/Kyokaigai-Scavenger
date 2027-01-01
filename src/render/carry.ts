import type { World } from "../core/sim/world";
import { PICK_SEC } from "../core/sim/world";

/** 構えをやめてから、銃を下ろしきるまでの時間 */
const LOWER_SEC = 0.18;
/** 構えている度合い。1なら狙う姿勢、0なら下ろした姿勢。撃つときは必ず1 */
export function raised(readyTime: number): number {
  return Math.min(1, readyTime / LOWER_SEC);
}

/** 下ろした腕の絵の、真下から前への角度 */
const NEAR = { down: 23, front: 35, back: -6 };
const FAR = { down: 18, front: 52, back: -29 };


export interface ArmPose { /** PL-A0-LOW のコマ */ cell: number; /** 上へ回す角度 */ turn: number }

/** 走りに合わせた腕の振り（-1で後ろ、1で前）。手前の脚と逆に振る。止まっていれば null */
export function armSwing(world: World, runMs: number[]): number | null {
  const p = world.player;
  if (!p.grounded || p.runTime <= 0) return null;
  const t = (p.runTime * 1000) / runMs.reduce((a, b) => a + b, 0);
  return -Math.cos(2 * Math.PI * t) * (p.vx * p.facing < 0 ? -1 : 1);
}

/** 振りの角度に近い絵を選び、差の分だけ回す */
function pick(deg: number, set: typeof NEAR, first: number): ArmPose {
  const list: [number, number][] = [[first, set.down], [first + 1, set.front], [first + 2, set.back]];
  const [cell, at] = list.reduce((a, b) => (Math.abs(b[1] - deg) < Math.abs(a[1] - deg) ? b : a));
  return { cell, turn: deg - at };
}

/** 拳銃を片手で持ち、両腕を振る姿 */
export function carryArms(swing: number | null): { near: ArmPose; far: ArmPose } {
  if (swing === null) return { near: { cell: 0, turn: 0 }, far: { cell: 4, turn: 0 } };
  return { near: pick(14 + swing * 24, NEAR, 0), far: pick(12 - swing * 40, FAR, 4) };
}

/** 走りの片足分のどこか（0〜1、0で足が着く）。止まっているか空中なら null */
export function stride(world: World, runMs: number[]): number | null {
  const p = world.player;
  if (!p.grounded || p.runTime <= 0) return null;
  return ((p.runTime * 2000) / runMs.reduce((a, b) => a + b, 0)) % 1;
}

/** 走りの3拍（沈む、引き寄せる、浮く）での、両手と銃のずれ：[時, 前へ, 下へ, 銃を上げる角度] */
const BEATS: [at: number, x: number, y: number, turn: number][] = [[1 / 12, -1.5, 1.5, -4], [5 / 12, -2, -1, 2], [10 / 12, 3, -3.5, 10]];

/** 走りに合わせて、下ろした銃を両手ごと揺らす。次の拍までなめらかにつなぐ */
export function carrySway(at: number | null): [x: number, y: number, turn: number] {
  if (at === null) return [0, 0, 0];
  const i = (BEATS.filter(([t]) => t <= at).length + BEATS.length - 1) % BEATS.length;
  const a = BEATS[i] ?? [0, 0, 0, 0], b = BEATS[(i + 1) % BEATS.length] ?? a;
  const k = ((at - a[0] + 1) % 1) / ((b[0] - a[0] + 1) % 1), ease = (1 - Math.cos(Math.PI * k)) / 2;
  return [a[1] + (b[1] - a[1]) * ease, a[2] + (b[2] - a[2]) * ease, a[3] + (b[3] - a[3]) * ease];
}

/** 拾う6コマの時間の割合：かがむ、手を伸ばす、つかむ、持ち上げる、荷物へ入れる、立ち直る */
const PICKS = [60, 80, 100, 90, 130, 80];
const PICK_ALL = PICKS.reduce((a, b) => a + b, 0);

/** 押し続けている間のコマ。かがんで、地面を探るように手を動かす */
export function searchFrame(hold: number, crouching = false): number {
  return hold < 0.11 && !crouching ? 0 : 1 + (Math.floor(hold / 0.38) % 2);
}

/** 拾う動きのコマと、品が地面（0）から手（1）へ移った度合い。しゃがんだままなら立ち上がるコマは使わない */
export function pickFrame(pickTime: number, crouching = false): { cell: number; held: number } {
  let t = (1 - pickTime / PICK_SEC) * PICK_ALL, cell = 0;
  const held = Math.max(0, Math.min(1, (t - 90) / 70));
  while (cell < PICKS.length - 1 && t >= (PICKS[cell] ?? 0)) t -= PICKS[cell++] ?? 0;
  return { cell: crouching ? Math.min(3, Math.max(1, cell)) : cell, held };
}
