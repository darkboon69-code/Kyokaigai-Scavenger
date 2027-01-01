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
