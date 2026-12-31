/** 実機テストで送ってもらう情報。端末を特定する値は含めない。 */
export class FrameStats {
  private readonly times: number[] = [];
  private slow = 0;
  private count = 0;

  add(ms: number): void {
    this.times.push(ms);
    if (this.times.length > 600) this.times.shift();
    this.count++;
    if (ms > 34) this.slow++;
  }

  summary(): string {
    if (this.times.length < 30) return "計測前（操作テスト場で動かすと出ます）";
    const sorted = [...this.times].sort((a, b) => a - b);
    const avg = this.times.reduce((a, b) => a + b, 0) / this.times.length;
    const p99 = sorted[Math.floor(sorted.length * 0.99)] ?? avg;
    return `平均 ${(1000 / avg).toFixed(0)}fps、遅いコマ ${p99.toFixed(0)}ms、30fps割れ ${this.slow}/${this.count}`;
  }
}

export function openedBy(): string {
  const standalone = matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches
    || (navigator as { standalone?: boolean }).standalone === true;
  const framed = window.self !== window.top;
  const how = location.protocol === "file:" || location.protocol === "content:" ? "ファイル" : framed ? "埋め込みページ" : standalone ? "ホーム画面" : "ブラウザ";
  return `${how}（${location.protocol}）`;
}
