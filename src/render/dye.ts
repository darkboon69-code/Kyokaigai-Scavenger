/** 上着の染め方。coat は赤・緑・青の強さ、gray は元の色味を抜く割合 */
export interface Dye { coat: number[]; gray: number }

/** 上着だけを染める。首巻き、肌、革は元の色に残す。素材を作る道具（tools/build-assets.mjs）と、ゲームの両方で使う */
export function dye(px: Uint8Array | Uint8ClampedArray, { coat, gray }: Dye): void {
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i] ?? 0, g = px[i + 1] ?? 0, b = px[i + 2] ?? 0;
    if (!px[i + 3] || r < 40) continue;
    const warm = Math.max(0, Math.min(1, ((r - b) / r - 0.46) / 0.1)), red = Math.max(0, Math.min(1, ((g - b) / (r - b || 1) - 0.16) / 0.1)), k = warm * red;
    if (k <= 0) continue;
    const v = r * 0.5 + g * 0.4 + b * 0.1;
    for (let n = 0; n < 3; n++) {
      const c = px[i + n] ?? 0;
      px[i + n] = Math.min(255, Math.round(c + ((v + (c - v) * (1 - gray)) * (coat[n] ?? 1) * 1.12 - c) * k));
    }
  }
}
