import type { World } from "../core/sim/world";

export interface Pose {
  frame: string;
  /** 腕と銃を重ねるか。腕まで描かれた姿勢では重ねない */
  arms: boolean;
  /** 足元を浮かせる量 */
  air: number;
}

/** ルール側の状態から、表示する絵を決める。 */
export function choosePose(world: World, runMs: number[], runAir: number[]): Pose {
  const p = world.player;
  const k = world.tune;
  if (world.dodging) {
    if (p.backstep) return { frame: "ACT.3", arms: true, air: 0 };
    const i = Math.min(3, Math.floor((1 - p.dodgeTime / k.dodgeSec) * 4));
    return { frame: `ROL.${i}`, arms: false, air: 0 };
  }
  if (!p.grounded) return { frame: p.vy < 40 ? "ACT.2" : "ACT.3", arms: true, air: 0 };
  if (p.crouching) return { frame: "ACT.5", arms: true, air: 0 };
  if (p.runTime > 0) {
    let ms = (p.runTime * 1000) % runMs.reduce((a, b) => a + b, 0);
    let i = 0;
    while (i < runMs.length - 1 && ms >= (runMs[i] ?? 0)) ms -= runMs[i++] ?? 0;
    return { frame: `RUN.${i}`, arms: true, air: runAir[i] ?? 0 };
  }
  if (p.landTime > 0) return { frame: "ACT.4", arms: true, air: 0 };
  return { frame: `ACT.${Math.floor(world.time * 2) % 2}`, arms: true, air: 0 };
}

/** 照準角（上が正）を、加工済みの17方向の番号に丸める */
export const angleIndex = (deg: number): number => Math.max(0, Math.min(16, Math.round(deg / 11.25) + 8));
