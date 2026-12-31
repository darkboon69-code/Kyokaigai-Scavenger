import type { MeleeDef } from "../core/sim/world";

/** 振りの進み具合（0〜1。振っていなければ null）から、両手の絵のコマを決める。0構え 1〜2振りかぶり 3〜4攻撃 5戻り */
export function swingFrame(def: MeleeDef, t: number | null): number {
  if (t === null) return 0;
  if (t < def.from) return t < def.from * 0.45 ? 1 : 2;
  if (t < def.from + (def.to - def.from) * 0.3) return 3;
  if (def.motion === "thrust") return t < def.to + 0.1 ? 4 : t < 0.92 ? 5 : 0;
  return t < def.to ? 4 : t < def.to + (1 - def.to) * 0.7 ? 5 : 0;
}
