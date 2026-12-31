import atlas from "../../assets/foes.json";
import type { Enemy } from "../core/sim/enemy";

export type FoeFrame = [x: number, y: number, w: number, h: number, ax: number, ay: number];
export const FOE_FRAMES = atlas.frames as unknown as Record<string, FoeFrame>;
export const FOE_DENSITY = atlas.density;
export const hasFoeArt = (id: string): boolean => `${id}.0` in FOE_FRAMES;

/** 走りの1コマで進む距離 */
const STRIDE = 20;
const STRETCHED = 4;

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
