import type { Graphics } from "pixi.js";

/** 塗料で手早く描いた印。ふちを暗くして、明るい背景でも見えるようにする */
const AMBER = 0xffc766, RED = 0xd8402c, EDGE = 0x1a1613;

/** 気づいた印「!」。上が太く、少し傾く */
export function bang(g: Graphics, x: number, y: number, h: number): void {
  const w = h * 0.15, at = (fx: number, fy: number): [number, number] => [x + fx * h, y + fy * h];
  for (const [k, color] of [[1.6, EDGE], [0, AMBER]] as const) {
    g.poly([...at(-0.03, 0), ...at(0.17, -0.03), ...at(0.13, 0.3), ...at(0.045, 0.66), ...at(-0.035, 0.65), ...at(-0.06, 0.28)]).fill(color);
    if (k) g.poly([...at(-0.03, 0), ...at(0.17, -0.03), ...at(0.13, 0.3), ...at(0.045, 0.66), ...at(-0.035, 0.65), ...at(-0.06, 0.28)]).stroke({ width: k * 2, color, join: "round" });
    g.ellipse(...at(-0.02, 0.87), w * 0.72 + k, w * 0.6 + k).fill(color);
  }
}

/** 光り物に気を取られている印「?」 */
export function ask(g: Graphics, x: number, y: number, h: number): void {
  for (const [width, color] of [[7.5, EDGE], [4, 0xe9e2cf]] as const) {
    g.moveTo(x - h * 0.24, y + h * 0.16).quadraticCurveTo(x - h * 0.16, y - h * 0.08, x + h * 0.06, y - h * 0.05).quadraticCurveTo(x + h * 0.34, y + h * 0.04, x + h * 0.2, y + h * 0.3).quadraticCurveTo(x + h * 0.03, y + h * 0.42, x + h * 0.02, y + h * 0.62).stroke({ width, color, cap: "round", join: "round" });
    g.circle(x + h * 0.01, y + h * 0.88, width * 0.55).fill(color);
  }
}

/** カゲバリの巣。天井に張った糸 */
export function web(g: Graphics, x: number, y: number): void {
  const ends: [number, number][] = [[-118, 0], [-92, 30], [-56, 54], [-14, 64], [34, 60], [74, 40], [102, 16], [126, 0]];
  for (const [dx, dy] of ends) g.moveTo(x, y).lineTo(x + dx, y + dy);
  for (const k of [0.38, 0.66, 0.92]) for (const [i, [dx, dy]] of ends.entries()) {
    const b = ends[i + 1];
    if (b) g.moveTo(x + dx * k, y + dy * k).quadraticCurveTo(x + ((dx + b[0]) / 2) * k * 0.9, y + ((dy + b[1]) / 2) * k * 0.9, x + b[0] * k, y + b[1] * k);
  }
  g.stroke({ width: 1.1, color: 0xdfe2dc, alpha: 0.42 });
}

/** 狙っている敵を、手で描いた2本の弧で挟む */
export function aimRing(g: Graphics, x: number, y: number, w: number, h: number): void {
  for (const [width, color] of [[4.4, EDGE], [2.2, RED]] as const)
    for (const s of [-1, 1]) {
      const n = 12;
      for (let i = 0; i <= n; i++) {
        const a = (i / n - 0.5) * 1.9 + (s < 0 ? 0.1 : -0.05), k = 1 + Math.sin(i * 0.9 + s) * 0.018 + (s > 0 ? i * 0.004 : 0);
        const px = x + s * Math.cos(a) * w * 1.08 * k, py = y + Math.sin(a) * h * 1.08 * k;
        if (i) g.lineTo(px, py);
        else g.moveTo(px, py);
      }
      g.stroke({ width, color, cap: "round", join: "round", alpha: width > 3 ? 0.55 : 1 });
    }
}

/** 敵の体力。刷毛で引いた短い線 */
export function foeBar(g: Graphics, x: number, y: number, rate: number): void {
  const strip = (w: number, t: number): number[] => [x - 23, y + 0.8, x - 23 + w * 0.5, y - 0.3, x - 23 + w, y + 0.5, x - 24 + w, y + t, x - 23 + w * 0.45, y + t + 0.7, x - 24, y + t - 0.4];
  g.poly(strip(47, 5)).fill({ color: EDGE, alpha: 0.85 });
  if (rate > 0) g.poly(strip(46 * rate, 3.6)).fill(RED);
}
