import type { MeleeDef } from "../core/sim/world";

export interface SwingPose {
  /** 腕と武器の角度（度、上が正） */
  arm: number;
  weapon: number;
  /** 上半身を反らす・かぶせる角度 */
  lean: number;
  /** 突く前の、ひじを曲げた腕を使うか */
  bent: boolean;
}

type Key = [arm: number, weapon: number, lean: number];
/** 構え、振りかぶり、振り抜き */
const KEYS: Record<"slash" | "smash", [Key, Key, Key]> = {
  slash: [[-32, 48, 0], [100, 140, 7], [-38, -48, -9]],
  smash: [[-38, 58, 0], [112, 150, 11], [-34, -30, -14]],
};
const mix = (a: Key, b: Key, t: number): Key => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const smooth = (t: number): number => t * t * (3 - 2 * t);

/** 振りの進み具合（0〜1。振っていなければ null）から、腕と武器の角度を決める */
export function swingPose(def: MeleeDef, t: number | null, aim: number): SwingPose {
  if (def.motion === "thrust") {
    if (t === null) return { arm: 0, weapon: 12, lean: 0, bent: true };
    if (t < def.from) return { arm: aim * 0.6, weapon: aim, lean: 6 * smooth(t / def.from), bent: true };
    if (t <= def.to + 0.1) return { arm: aim, weapon: aim, lean: -7, bent: false };
    const back = smooth(Math.min(1, (t - def.to - 0.1) / (0.9 - def.to)));
    return { arm: aim * (1 - back), weapon: aim + (12 - aim) * back, lean: -7 * (1 - back), bent: true };
  }
  const [rest, up, down] = KEYS[def.motion];
  let k = rest;
  let follow = 0; // 振りの向きは、狙った角度のぶんだけ傾ける
  if (t !== null) {
    if (t < def.from) {
      k = mix(rest, up, smooth(t / def.from));
      follow = t / def.from;
    } else if (t < def.to) {
      k = mix(up, down, (t - def.from) / (def.to - def.from));
      follow = 1;
    } else {
      const back = smooth((t - def.to) / (1 - def.to));
      k = mix(down, rest, back);
      follow = 1 - back;
    }
  }
  return { arm: k[0] + aim * follow * 0.7, weapon: k[1] + aim * follow * 0.7, lean: k[2], bent: false };
}
