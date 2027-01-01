/** 仮想パッドの判定。DOMに触らないので単体で試験できる。 */
export type ButtonId = "jump" | "fire" | "dodge" | "reload" | "heal" | "use" | "swap";

export interface PadConfig {
  buttons: { id: ButtonId; right: number; bottom: number; size: number }[];
  hitMargin: number;
  stick: { area: number; radius: number; dead: number; /** 倒したとみなさない傾きと、長押しになる時間 */ flat: number; holdSec: number };
}

export interface PadArea { width: number; height: number; insetRight: number; insetBottom: number }

interface Finger { role: "stick" | "buttons"; x0: number; y0: number; x: number; y: number; on: ButtonId | null; held: Set<ButtonId>; /** 倒さずに触れている時間。1度でも倒すか、長押しになった後は null */ flat: number | null }

export class PadModel {
  private readonly fingers = new Map<number, Finger>();
  private readonly pressed = new Set<ButtonId>();
  /** 今は出していないボタン。触れても反応しない */
  readonly hidden = new Set<ButtonId>();
  /** 同時に触れた指の最大数（診断用） */
  maxFingers = 0;

  constructor(private readonly config: PadConfig, public area: PadArea) {}

  center(id: ButtonId): { x: number; y: number; r: number } {
    const b = this.config.buttons.find((v) => v.id === id);
    if (!b) throw new Error(`ボタンがありません: ${id}`);
    return { x: this.area.width - this.area.insetRight - b.right, y: this.area.height - this.area.insetBottom - b.bottom, r: b.size / 2 };
  }

  private hit(x: number, y: number): ButtonId | null {
    let best: ButtonId | null = null;
    let near = Infinity;
    for (const b of this.config.buttons) {
      if (this.hidden.has(b.id)) continue;
      const c = this.center(b.id);
      const d = Math.hypot(x - c.x, y - c.y);
      if (d <= c.r + this.config.hitMargin && d < near) {
        near = d;
        best = b.id;
      }
    }
    return best;
  }

  private touch(f: Finger, id: ButtonId | null): void {
    if (id && id !== f.on) {
      if (!this.isHeld(id)) this.pressed.add(id);
      // 射撃だけは、指を隣へ滑らせても離すまで続く
      f.held = new Set(f.held.has("fire") ? ["fire", id] : [id]);
    } else if (!id && f.on) {
      f.held = new Set(f.held.has("fire") ? ["fire"] : []);
    }
    f.on = id;
  }

  down(pointer: number, x: number, y: number): void {
    const id = this.hit(x, y);
    const stick = !id && x < this.area.width * this.config.stick.area && ![...this.fingers.values()].some((f) => f.role === "stick");
    const f: Finger = { role: stick ? "stick" : "buttons", x0: x, y0: y, x, y, on: null, held: new Set(), flat: stick ? 0 : null };
    this.fingers.set(pointer, f);
    this.maxFingers = Math.max(this.maxFingers, this.fingers.size);
    if (!stick) this.touch(f, id);
  }

  move(pointer: number, x: number, y: number): void {
    const f = this.fingers.get(pointer);
    if (!f) return;
    f.x = x;
    f.y = y;
    if (f.role === "buttons") this.touch(f, this.hit(x, y));
    else {
      // 半径を超えて引いたら、中心も指についてくる
      const d = Math.hypot(x - f.x0, y - f.y0);
      const r = this.config.stick.radius;
      if (d > r * this.config.stick.flat) f.flat = null;
      if (d > r) {
        f.x0 += ((x - f.x0) * (d - r)) / d;
        f.y0 += ((y - f.y0) * (d - r)) / d;
      }
    }
  }

  up(pointer: number): void {
    this.fingers.delete(pointer);
  }

  releaseAll(): void {
    this.fingers.clear();
    this.pressed.clear();
  }

  isHeld(id: ButtonId): boolean {
    for (const f of this.fingers.values()) if (f.held.has(id)) return true;
    return false;
  }

  /** 前回の取得より後に新しく押されたか。取得すると消える。 */
  take(id: ButtonId): boolean {
    return this.pressed.delete(id);
  }

  private get thumb(): Finger | undefined {
    return [...this.fingers.values()].find((v) => v.role === "stick");
  }

  /** スティックを倒さずに長押ししたか。1回の長押しにつき1度だけ true */
  holdFlat(dt: number): boolean {
    const f = this.thumb;
    if (!f || f.flat === null || (f.flat += dt) < this.config.stick.holdSec) return false;
    f.flat = null;
    return true;
  }

  /** 長押しの進み（0〜1）。触れただけでは出さない */
  get flatRate(): number {
    const sec = this.thumb?.flat ?? 0, from = 0.12;
    return Math.max(0, (sec - from) / (this.config.stick.holdSec - from));
  }

  stick(): { x: number; y: number; baseX: number; baseY: number; active: boolean } {
    const f = this.thumb;
    if (!f) return { x: 0, y: 0, baseX: 0, baseY: 0, active: false };
    const { radius, dead } = this.config.stick;
    const dx = (f.x - f.x0) / radius;
    const dy = (f.y - f.y0) / radius;
    const d = Math.hypot(dx, dy);
    if (d < dead) return { x: 0, y: 0, baseX: f.x0, baseY: f.y0, active: true };
    const k = Math.min(1, (d - dead) / (1 - dead)) / d;
    return { x: dx * k, y: dy * k, baseX: f.x0, baseY: f.y0, active: true };
  }
}
