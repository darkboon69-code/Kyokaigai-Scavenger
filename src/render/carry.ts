import type { World } from "../core/sim/world";
import { PICK_SEC } from "../core/sim/world";

/** 構えをやめてから、銃を下ろしきるまでの時間 */
const LOWER_SEC = 0.18;
/** 構えている度合い。1なら狙う姿勢、0なら下ろした姿勢。撃つときは必ず1 */
export function raised(readyTime: number): number {
  return Math.min(1, readyTime / LOWER_SEC);
}

export interface HandPose { /** 肩から見た、銃を握る手の位置 */ hand: number[]; /** 銃の角度 */ angle: number }
export interface Carry { /** PL-A0-TWO のコマ */ cell: number; /** 腕を上へ回す角度 */ turn: number; /** 銃の角度 */ hold: number }

/** 走りの片足分のどこか（0〜1、0で足が着く）。止まっているか空中なら null */
export function stride(world: World, runMs: number[]): number | null {
  const p = world.player;
  if (!p.grounded || p.runTime <= 0) return null;
  return ((p.runTime * 2000) / runMs.reduce((a, b) => a + b, 0)) % 1;
}

/** 走りの3枚（沈む、引き寄せる、浮く）の中心になる時 */
const BEATS: [at: number, cell: number][] = [[1 / 12, 1], [5 / 12, 2], [10 / 12, 3]];
/** 手の向き。真下が0、前が90 */
const swing = (p: HandPose | undefined): number => (Math.atan2(p?.hand[0] ?? 0, p?.hand[1] ?? 1) * 180) / Math.PI;

/** 下ろした銃を両手で持つ姿。近いほうの絵を選び、次の絵までの差は腕と銃を回してつなぐ */
export function carryPose(at: number | null, poses: HandPose[]): Carry {
  if (at === null) return { cell: 0, turn: 0, hold: poses[0]?.angle ?? 0 };
  const i = (BEATS.filter(([t]) => t <= at).length + BEATS.length - 1) % BEATS.length;
  const [t0, a] = BEATS[i] ?? [0, 1], [t1, b] = BEATS[(i + 1) % BEATS.length] ?? [0, 1];
  const k = ((at - t0 + 1) % 1) / ((t1 - t0 + 1) % 1), ease = (1 - Math.cos(Math.PI * k)) / 2;
  const mix = (x: number, y: number): number => x + (y - x) * ease, cell = k < 0.5 ? a : b;
  return { cell, turn: mix(swing(poses[a]), swing(poses[b])) - swing(poses[cell]), hold: mix(poses[a]?.angle ?? 0, poses[b]?.angle ?? 0) };
}

/** 長い銃の揺れ。拳銃と同じ拍で、小さく上下させる */
export function longTurn(at: number | null, poses: HandPose[]): number {
  if (at === null) return 0;
  const { cell, turn } = carryPose(at, poses);
  return (swing(poses[cell]) + turn - swing(poses[0])) * 0.5;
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
