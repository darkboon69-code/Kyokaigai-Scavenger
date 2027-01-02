import type { Enemy } from "./enemy";
import { aimPoint, buried } from "./enemy";
import type { TileMap } from "./tilemap";

export interface AimQuery {
  /** 肩の位置 */
  x: number; y: number;
  range: number;
  maxDeg: number;
  /** 向きたい側（入力があればその側、なければ今の向き） */
  side: 1 | -1;
  /** スティックの角度（度、上が正）。水平に近ければ null */
  stick: number | null;
  current: Enemy | null;
}

/** 上下に倒した方向と標的がこれ以上違えば、標的を無視して倒した方向へ撃つ */
const IGNORE_DEG = 60;

/** 標的の中心への角度（標的の側を向いたときの上向きが正） */
export function angleTo(x: number, y: number, e: Enemy): number {
  const at = aimPoint(e);
  return (Math.atan2(y - at.y, Math.abs(at.x - x)) * 180) / Math.PI;
}

/** 射程内で見えている敵から、最も狙いやすい1体を選ぶ。襲わない鳥は、ほかに敵がいないときだけ狙う。 */
export function pickTarget(q: AimQuery, enemies: Enemy[], map: TileMap): Enemy | null {
  let best: Enemy | null = null;
  let bestScore = Infinity;
  for (const e of enemies) {
    if (buried(e)) continue;
    const { x: cx, y: cy } = aimPoint(e);
    const dist = Math.hypot(cx - q.x, cy - q.y);
    if (dist > q.range + e.w / 2) continue;
    const deg = angleTo(q.x, q.y, e);
    // 中心へ向けきれなくても、体の遠い側に弾が届くなら標的にする。足元に入り込んだ敵も同じ
    const edge = (Math.atan2(Math.abs(q.y - cy), Math.abs(cx - q.x) + e.w / 2 - 6) * 180) / Math.PI;
    if (dist >= 110 && edge > q.maxDeg) continue;
    const behind = (cx - q.x) * q.side < 0;
    if (q.stick !== null && (behind || Math.abs(q.stick - deg) > IGNORE_DEG)) continue;
    if (map.raycast(q.x, q.y, cx, cy)) continue;
    const off = q.stick === null ? Math.abs(deg) : Math.abs(q.stick - deg) * 3;
    const score = dist + off + (behind ? 260 : 0) + (e.def.ai === "bird" ? 400 : 0) - (e === q.current ? 70 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = e;
    }
  }
  return best;
}

/** 標的への角度に、スティックでのずらしを加える。近い角度なら標的に吸い付く。 */
export function assist(targetDeg: number, stick: number | null, maxOffset: number): number {
  if (stick === null) return targetDeg;
  const diff = stick - targetDeg;
  return targetDeg + Math.sign(diff) * Math.min(maxOffset, Math.max(0, Math.abs(diff) - 12));
}
