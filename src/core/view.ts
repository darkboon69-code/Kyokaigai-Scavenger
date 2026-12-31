export const VIEW_H = 360;
export const VIEW_W_MIN = 640;
export const VIEW_W_MAX = 1000;

export interface ViewSize {
  /** ゲーム内の幅。高さは常に VIEW_H */
  width: number;
  /** 描画バッファの整数倍率 */
  scale: number;
  /** 画面上の表示寸法と左上（CSS px） */
  cssW: number;
  cssH: number;
  left: number;
  top: number;
}

/** 画面に収まる表示範囲を決める。整数倍で描き、CSSで縮小して合わせる。 */
export function computeView(screenW: number, screenH: number, dpr: number): ViewSize {
  const sw = Math.max(1, screenW);
  const sh = Math.max(1, screenH);
  const ideal = (VIEW_H * sw) / sh;
  const width = Math.round(Math.min(VIEW_W_MAX, Math.max(VIEW_W_MIN, ideal)));
  const fit = Math.min(sw / width, sh / VIEW_H);
  const cssW = width * fit;
  const cssH = VIEW_H * fit;
  // 人物の絵は2倍の細かさで持つので、倍率も2の倍数にそろえる
  const scale = fit * dpr > 2.01 ? 4 : 2;
  return { width, scale, cssW, cssH, left: (sw - cssW) / 2, top: (sh - cssH) / 2 };
}
