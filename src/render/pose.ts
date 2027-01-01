import type { World } from "../core/sim/world";
import { pickFrame, searchFrame } from "./carry";

export interface Pose {
  frame: string;
  /** 腕と銃を重ね、照準に合わせて体を傾けるか。腕まで描かれた姿勢ではしない */
  arms: boolean;
}

/** ルール側の状態から、表示する絵を決める。 */
export function choosePose(world: World, runMs: number[]): Pose {
  const p = world.player;
  const k = world.tune;
  if (!world.alive) return { frame: "ROL.7", arms: false };
  if (p.sliding) return { frame: "ACT.6", arms: false }; // 腕は drawSlideArms が重ねる
  if (p.hurtTime > 0) return { frame: "ACT.7", arms: true };
  if (world.dodging) {
    if (p.backstep) return { frame: "ACT.3", arms: true };
    const i = Math.min(3, Math.floor((1 - p.dodgeTime / k.dodgeSec) * 4));
    return { frame: `ROL.${i}`, arms: false };
  }
  if (p.pickTime > 0) return { frame: `PCK.${pickFrame(p.pickTime, p.crouching).cell}`, arms: false }; // 銃と品は drawPick が重ねる
  if (p.pickHold > 0) return { frame: `PCK.${searchFrame(p.pickHold, p.crouching)}`, arms: false };
  if (!p.grounded) return { frame: p.vy < 40 ? "ACT.2" : "ACT.3", arms: true };
  if (p.crouching) return { frame: "ACT.5", arms: true };
  if (p.runTime > 0) {
    let ms = (p.runTime * 1000) % runMs.reduce((a, b) => a + b, 0);
    let i = 0;
    while (i < runMs.length - 1 && ms >= (runMs[i] ?? 0)) ms -= runMs[i++] ?? 0;
    if (p.vx * p.facing < 0) i = runMs.length - 1 - i; // 後ずさりは逆回し
    return { frame: `RUN.${String(i).padStart(2, "0")}`, arms: true };
  }
  if (p.landTime > 0) return { frame: "ACT.4", arms: true };
  return { frame: `ACT.${Math.floor(world.time * 2) % 2}`, arms: true };
}
