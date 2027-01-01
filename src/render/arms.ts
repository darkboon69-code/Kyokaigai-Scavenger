import type { Point } from "./bend";
import { turnUp } from "../core/sim/world";

/** 腕1本の部品の寸法。角度は、絵に描かれている向き（上がプラス） */
export interface ArmRig {
  /** 肩からひじ、ひじから手首 */
  upper: number; fore: number;
  upperDeg: number; foreDeg: number;
  /** 手の絵が握っている銃の角度 */
  handDeg: number;
  /** 銃が水平のときの、握る点から見た手首 */
  wrist: number[];
}

export interface ArmPose {
  elbow: Point;
  /** 絵を上へ回す角度 */
  upperTurn: number; foreTurn: number; handTurn: number;
  /** 手首に届かない長さ。0なら両端がつながっている */
  short: number;
}

const degOf = (dx: number, dy: number): number => (Math.atan2(-dy, dx) * 180) / Math.PI;

/** 肩 root と、銃を握る点 grip が決まったときの腕の曲がり方。ひじは下へ逃がす */
export function solveArm(rig: ArmRig, root: Point, grip: Point, angle: number): ArmPose {
  const [wx, wy] = turnUp(rig.wrist[0] ?? 0, rig.wrist[1] ?? 0, angle);
  const dx = grip[0] + wx - root[0], dy = grip[1] + wy - root[1], far = Math.hypot(dx, dy) || 1;
  const d = Math.max(Math.abs(rig.upper - rig.fore) + 0.5, Math.min(rig.upper + rig.fore - 0.1, far));
  const bend = Math.acos((d * d + rig.upper ** 2 - rig.fore ** 2) / (2 * d * rig.upper)), t = Math.atan2(dy, dx) + bend;
  const elbow: Point = [root[0] + Math.cos(t) * rig.upper, root[1] + Math.sin(t) * rig.upper];
  return {
    elbow, short: Math.abs(far - d),
    upperTurn: degOf(elbow[0] - root[0], elbow[1] - root[1]) - rig.upperDeg,
    foreTurn: degOf(root[0] + dx - elbow[0], root[1] + dy - elbow[1]) - rig.foreDeg,
    handTurn: angle - rig.handDeg,
  };
}

/** 腕1本分の条件：寸法、肩、握りから見た手の位置 */
export type Reach = [rig: ArmRig, root: Point, hold: Point];

/** どの手も届くまで、銃を体の側へ引き寄せた握りの位置 */
export function tuckGun(reaches: Reach[], grip: Point, angle: number): Point {
  const fits = (at: Point): boolean => reaches.every(([rig, root, hold]) => {
    const [dx, dy] = turnUp(...hold, angle);
    return solveArm(rig, root, [at[0] + dx, at[1] + dy], angle).short < 0.5;
  });
  for (let back = 0; ; back += 0.5) {
    const [bx, by] = turnUp(-back, 0, angle), at: Point = [grip[0] + bx, grip[1] + by];
    if (back >= 20 || fits(at)) return at;
  }
}

/** 両手で握りを包むときに使う絵の組。下ろしたとき、上を狙うとき、ほか */
export const claspSet = (up: number, angle: number): "GRP.low" | "GRP.up" | "GRP.aim" => (up < 0.5 ? "GRP.low" : angle > 20 ? "GRP.up" : "GRP.aim");
