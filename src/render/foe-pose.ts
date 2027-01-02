import atlas from "../../assets/foes.json";
import type { Enemy } from "../core/sim/enemy";
import { BACK_WIND, VOLLEY_GAP } from "../core/sim/enemy";

export type FoeFrame = [x: number, y: number, w: number, h: number, ax: number, ay: number];
export const FOE_FRAMES = atlas.frames as unknown as Record<string, FoeFrame>;
export const FOE_DENSITY = atlas.density;
/** 羽根の付け根の位置（機体の中心から）と傾き */
export const ROTORS = atlas.rotors as unknown as Record<string, [x: number, y: number, deg: number][]>;
/** 収集車の車輪の中心と半径 */
export const WHEELS = atlas.wheels as unknown as { "BO-R1-A": [x: number, y: number][]; radius: number };
/** 絵の基準点から足元までの高さ（宙に浮く敵は機体の中心が基準） */
export const LIFT = atlas.lift as Record<string, number>;
export const hasFoeArt = (id: string): boolean => `${id}.0` in FOE_FRAMES;

/** 走りの1コマで進む距離 */
const STRIDE = 20;
const STRETCHED = 4;

/** コマの並び：0-1 浮く、2-5 進む、6 狙う、7 撃った反動 */
export function droneFrame(e: Enemy): number {
  if (e.state === "windup") return 6;
  if (e.state === "attack" || (e.state === "recover" && e.time < 0.25)) return 7;
  if (e.vx * e.facing > 35) return 2 + (Math.floor(e.time / 0.12) % 4);
  return Math.floor(e.time / 0.6) % 2;
}

/** 撃つ前後は、銃口が狙う方向を向くように機体を傾ける（度、下が正） */
export function droneTilt(e: Enemy): number {
  if (e.state !== "windup" && e.state !== "attack") return 0;
  const deg = (Math.atan2(e.aimY, Math.abs(e.aimX)) * 180) / Math.PI;
  return Math.max(-35, Math.min(35, deg)) * Math.min(1, e.state === "attack" ? 1 : e.time / 0.15);
}

/** コマの並び：0-1 立つ、2-5 走る、6 身を低くする、7 飛びかかる */
export function dogFrame(e: Enemy): number {
  if (e.state === "windup") return 6;
  if (e.state === "attack") return 7;
  if (e.state === "recover" && (!e.grounded || e.time < 0.14)) return 5; // 前脚で着く
  if (!e.grounded) return STRETCHED;
  if (Math.abs(e.vx) > 40) {
    const n = Math.floor((e.x * e.facing) / STRIDE) % 4;
    return 2 + (n < 0 ? n + 4 : n);
  }
  return Math.floor(e.time / 0.55) % 2;
}

/** 人が1コマで進む距離。4コマで2歩 */
const WALK = 28;

/** コマの並び：0-1 見張る、2-5 歩く、6 狙う、7 撃った反動。後ずさりは逆回しになる */
export function raiderFrame(e: Enemy): number {
  if (e.state === "windup") return 6;
  if (e.state === "attack" || (e.state === "recover" && e.time < 0.12)) return 7;
  if (!e.grounded) return 2;
  if (Math.abs(e.vx) > 5) {
    const n = Math.floor((e.x * e.facing) / WALK) % 4;
    return 2 + (n < 0 ? n + 4 : n);
  }
  return Math.floor(e.time / 0.7) % 2;
}

const cycle = (x: number, step: number): number => ((Math.floor(x / step) % 4) + 4) % 4;

/** カエリビト。コマの並び：0-1 息をする、2-5 四つ足で走る、6 高速移動、7 急に止まる、8 撃つ、9 撃った反動、10 爪を振りかぶる、11 振り抜く、12 跳ぶ、13 叩きつける、14 膝をつく、15 倒れた姿 */
export function returnerFrame(e: Enemy): number {
  if (e.open) return e.grounded ? 14 : 12;
  if (e.state === "windup") return e.act === "shot" ? 8 : e.act === "claw" ? 10 : e.act === "break" ? (e.time < BACK_WIND.break - 0.3 ? 9 : 2) : 2;
  if (e.state === "attack") return e.act === "dash" ? 6 : e.act === "shot" ? (e.time >= VOLLEY_GAP && e.time % VOLLEY_GAP < 0.09 ? 9 : 8) : e.act === "claw" ? 11 : 12;
  if (!e.grounded) return 12;
  if (e.state === "recover") return e.act === "dash" ? 7 : e.act === "shot" ? 8 : e.act === "claw" ? 11 : 13;
  if (Math.abs(e.vx) > 5) return 2 + cycle(e.x * e.facing, 44);
  return Math.floor(e.time / (e.state === "idle" ? 0.9 : 0.45)) % 2;
}
/** 宙に浮いたコマを、床へ近づける量 */
export const RETURNER_DROP: Partial<Record<number, number>> = { 3: 4, 4: 40, 12: 30 };

/** ドロハミ。コマの並び：0 伏せる、1 首を上げる、2-5 這う、6 身を引く、7 飛びかかる */
export function mudFrame(e: Enemy): number {
  if (e.state === "windup") return e.time > e.def.windup * 0.35 ? 6 : 0;
  if (e.state === "attack" || !e.grounded) return 7;
  if (e.state === "recover") return Math.abs(e.vx) > 12 && e.time > 0.5 ? 2 + cycle(e.x * e.facing, 13) : 1;
  return 0;
}

/** カゲバリ。コマの並び：0-1 伏せる、2-5 這う、6 鎌を振り上げる、7 飛びつく */
export function lurkFrame(e: Enemy): number {
  if (e.state === "windup") return e.time > 0.08 ? 6 : 1;
  if (e.state === "attack" || !e.grounded && e.state === "recover") return 7;
  if (e.state === "chase") return 2 + (Math.floor(e.time / 0.1) % 4);
  return Math.floor(e.time / 0.8) % 2;
}

/** 仕分け機。コマの並び：0-5 車輪が回る、6 押し板を引く、7 突き出す */
export function sorterFrame(e: Enemy): number {
  if (e.state === "windup") return e.time > 0.15 ? 6 : 0;
  if (e.state === "attack" || (e.state === "recover" && e.time < 0.35)) return 7;
  return ((Math.floor((e.x * e.facing) / 11) % 6) + 6) % 6;
}

/** ドロツツキ。コマの並び：0 立つ、1 ついばむ、2-5 歩く、6 首を立てる、7 走って逃げる */
export function birdFrame(e: Enemy): number {
  if (e.state === "windup" || e.state === "recover") return 6;
  if (e.state === "chase") return e.grounded && cycle(e.x * e.facing, 19) % 2 ? 3 : 7;
  if (Math.abs(e.vx) > 5) return 2 + cycle(e.x * e.facing, 12);
  return e.time % 1.7 > 0.9 ? 1 : 0;
}
