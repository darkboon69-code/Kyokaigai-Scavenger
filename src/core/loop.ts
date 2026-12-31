/** 60Hz固定の計算を、描画の更新頻度から切り離す。 */
export const STEP = 1 / 60;
export const MAX_STEPS = 4;

export class FixedLoop {
  private rest = 0;

  /** 経過秒を渡し、必要な回数だけ step を呼ぶ。返り値は描画の補間係数（0〜1）。 */
  advance(seconds: number, step: () => void): number {
    this.rest += Math.max(0, seconds);
    let count = 0;
    // 浮動小数の誤差で1回分を取りこぼさないよう、わずかに余裕を持たせる
    while (this.rest >= STEP - 1e-9 && count < MAX_STEPS) {
      step();
      this.rest = Math.max(0, this.rest - STEP);
      count++;
    }
    if (this.rest >= STEP) this.rest = 0; // 追いつけない分は捨てる
    return this.rest / STEP;
  }

  reset(): void {
    this.rest = 0;
  }
}
