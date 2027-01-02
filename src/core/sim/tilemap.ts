export const TILE = 32;

export interface Water { at: [number, number]; low: number; high?: number; /** 放水の間だけ high になり、終わると引く */ swell?: true }

/** 動く棚。端で少し止まりながら、2つの位置を行き来する。上に立つと一緒に運ばれ、下からはすり抜ける */
export interface Lift { /** 左右の列と、乗る面の行 */ at: [number, number]; row: number; /** 反対の端までの、右と下への動き（マス） */ by: [number, number]; /** 片道の秒数 */ sec: number; /** 始まりのずれ（秒） */ phase?: number }
/** 棚が端で止まっている秒数 */
const LIFT_REST = 1.2;
export const liftCycle = (l: Lift): number => 2 * (l.sec + LIFT_REST);
/** 時刻 t の棚の、左右の端と乗る面の高さ */
export function liftNow(l: Lift, t: number): { x0: number; x1: number; y: number } {
  const half = l.sec + LIFT_REST, k = (((t + (l.phase ?? 0)) % (half * 2)) + half * 2) % (half * 2);
  const go = Math.min(1, (k % half) / l.sec), eased = go * go * (3 - 2 * go), at = k < half ? eased : 1 - eased;
  return { x0: (l.at[0] + l.by[0] * at) * TILE, x1: (l.at[1] + 1 + l.by[0] * at) * TILE, y: (l.row + l.by[1] * at) * TILE };
}

/** 一度きりの放水。弁を開けると、水槽（high のある水）が空になり、水の柱が順に落ちる */
export interface Surge {
  id: string;
  /** 弁の位置 */
  at: [number, number];
  /** 続く秒数 */
  sec: number;
  /** 水の柱。at は左右の列、from は落ち始める行、phase は始まりのずれ（秒） */
  falls: { at: [number, number]; from: number; phase: number }[];
  /** 柱が1回りする秒数、前ぶれの秒数、落ちている秒数 */
  cycle: [all: number, warn: number, on: number];
}

export interface RoomData {
  /** 環境の生き物。襲わず、倒せない。at は水面の上にいる範囲、n は数。陸の生き物は、立つ床の行 row と、逃げこむ穴の列 hole を持つ */
  life?: { id: string; at: [number, number]; n: number; row?: number; hole?: number }[];
  /** 天井の糸に掛かった、死んだドローンの位置（天井の下の行） */
  husk?: [number, number];
  /** 初めて入ったときに出す、ひとこと */
  tip?: string;
  id: string;
  name: string;
  /** 出撃で現れる位置。昇降機のある部屋だけが持つ */
  spawn?: [number, number];
  /** # 地形、= 下から抜けられる足場、. 空間 */
  solid: string[];
  /** 全滅してから敵が再び現れるまでの秒数（テスト用の部屋だけ） */
  respawnSec?: number;
  /** 帰還できる昇降機の足元のマス */
  gate?: [number, number];
  /** 昇降機のID。開通すると、出撃地点に選べる */
  gateId?: string;
  /** 左右の端の出口。at は床の行、to は「部屋:出口」 */
  exits?: { id: string; side: "l" | "r"; at: number; to: string }[];
  /** 通路をふさぐ格子。from の側からだけ開く。boss は、この部屋のボスを倒すと開く */
  barrier?: { id: string; at: [number, number]; h: number; from: "l" | "r" | "boss"; /** 開けるのに要る鍵 */ needs?: string; /** 格子ではなく、崩れたがれき */ rubble?: true };
  /** ワイヤーを掛けられるフック（マスの中央） */
  hooks?: [number, number][];
  lifts?: Lift[];
  /** ボスが踏み抜く床。この範囲の床と足場は、id が開くと消える。最後の行の下が、落ちた先の部屋 */
  drop?: { id: string; at: [number, number]; rows: [number, number] };
  /** ボスと戦う間、投げる光り物を何度でも取れる棚 */
  shelf?: { item: string; at: [number, number][] };
  /** 水。at は左右の列、low と high は水面の行（小数も可）。high があれば、水門で上げたときに変わる */
  water?: Water[];
  /** 水門のハンドル */
  valve?: { at: [number, number] };
  surge?: Surge;
  /** 毒の漂う列の範囲。防毒フィルタがないと、長くはいられない */
  gas?: [number, number];
  /** 奥の壁を描く屋内の範囲（左上と右下のマス）。最後に "hall" を付けると、床から天井までを廊下の絵に、"post" を付けると、上の物を支える柱に、"soil" を付けると、土と根の奥の壁にする */
  walls?: [number, number, number, number, ("hall" | "post" | "soil")?][];
  /** 屋外の地面の行。背景の高さをここに合わせる。なければ、下から2行目 */
  ground?: number;
  /** 地図での位置と大きさ */
  map?: [x: number, y: number, w: number, h: number];
  /** 簡易拠点を設営できる場所 */
  safe?: { id: string; at: [number, number] };
  /** 探索スキルの装備が入った箱 */
  crate?: { skill?: string; blueprint?: string; at: [number, number]; /** このボスを倒すまで現れない */ after?: string };
  /** 倒したボスのそばに残る、持ち帰れない遺物。この中心の列に浮かぶ */
  relic?: { id: string; at: [number, number]; after: string };
  /** 読める書き置き */
  note?: { id: string; at: [number, number] };
  /** 飾り。当たり判定はない */
  props?: { prop: number; at: [number, number]; flip?: boolean }[];
  /** 品の置き場所と抽選表 */
  loot?: { at: [number, number]; table: string; /** 品がある確率。表の値より優先する */ rate?: number; /** 今はまだ届かない品が必要とするスキル */ needs?: string }[];
  /** 敵のIDと、足元のマス */
  enemies?: { id: string; at: [number, number]; /** 放水が始まってから、水音に寄ってくる */ late?: true; /** 仕分け機が往復する左右の列 */ path?: [number, number] }[];
}

export interface Box {
  /** 足元の中央 */
  x: number;
  y: number;
  w: number;
  h: number;
}

const EPS = 0.001;

export class TileMap {
  readonly cols: number;
  readonly rows: number;
  readonly width: number;
  readonly height: number;

  /** 水位。0が低い、1が高い。high へ向かって少しずつ動く */
  level: number;
  /** 放水で、足元にたまった水。0から1 */
  swell = 0;
  /** 部屋に入ってからの秒数。動く棚の位置を決める */
  clock = 0;

  constructor(readonly room: RoomData, private readonly opened = new Set<string>(), public high = false) {
    if (room.surge) this.high = opened.has(room.surge.id);
    this.level = this.high ? 1 : 0;
    this.rows = room.solid.length;
    this.cols = room.solid[0]?.length ?? 0;
    this.width = this.cols * TILE;
    this.height = this.rows * TILE;
  }

  /** 今の水位での、水面の高さ */
  top(w: Water): number {
    return (w.low + ((w.high ?? w.low) - w.low) * (w.swell ? this.swell : this.level)) * TILE;
  }

  /** その位置から見て、足の届く水の水面。水がなければ null。上下に重なる水は、底が足より下にある方を選ぶ */
  surface(x: number, y: number): number | null {
    const c = Math.floor(x / TILE);
    let found: number | null = null, least = Infinity;
    for (const w of this.room.water ?? []) {
      if (c < w.at[0] || c > w.at[1]) continue;
      let row = Math.ceil(w.low);
      while (row < this.rows && this.raw(c, row) !== "#") row++;
      if (row * TILE < y - 0.01 || row >= least) continue;
      least = row;
      found = this.top(w);
    }
    return found;
  }

  /** 閉じた格子も含めた地形 */
  tile(col: number, row: number): string {
    const b = this.room.barrier;
    if (b && col === b.at[0] && row < b.at[1] && row >= b.at[1] - b.h && !this.opened.has(b.id)) return "#";
    return this.raw(col, row);
  }

  /** ボスが床を踏み抜いたか。そういう床のない部屋では false */
  get fallen(): boolean {
    return !!this.room.drop && this.opened.has(this.room.drop.id);
  }

  /** 踏み抜かれる床の範囲か */
  inDrop(col: number, row: number): boolean {
    const d = this.room.drop;
    return !!d && col >= d.at[0] && col <= d.at[1] && row >= d.rows[0] && row <= d.rows[1];
  }

  /** その位置から真下の、いちばん近い床の高さ。足場は数えない */
  floorBelow(x: number, y: number, decks = false): number {
    let row = Math.max(0, Math.floor((y + EPS) / TILE));
    const col = Math.floor(x / TILE);
    const stop = decks ? "#=" : "#";
    while (row < this.rows && !stop.includes(this.raw(col, row))) row++;
    return row * TILE;
  }

  open(id: string): void {
    this.opened.add(id);
  }

  get barrierOpen(): boolean {
    return !!this.room.barrier && this.opened.has(this.room.barrier.id);
  }

  /** 部屋の地形。出口のある側の外は端の列と同じ、ほかの外側は壁として扱う */
  raw(col: number, row: number): string {
    const side = col < 0 ? "l" : col >= this.cols ? "r" : null;
    if (side) {
      if (!this.room.exits?.some((e) => e.side === side)) return "#";
      col = side === "l" ? 0 : this.cols - 1;
    }
    if (row < 0) return this.room.solid[0]?.[col] === "#" ? "#" : "."; // 壁と天井は、上へどこまでも続く
    if (this.fallen && this.inDrop(col, row)) return ".";
    return this.room.solid[row]?.[col] ?? "#";
  }

  /** 端から出たときの出口 */
  exitAt(x: number, y: number): string | null {
    const side = x < 0 ? "l" : x > this.width ? "r" : null;
    if (!side) return null;
    const list = (this.room.exits ?? []).filter((e) => e.side === side).sort((a, b) => a.at - b.at);
    return (list.find((e) => y <= e.at * TILE + 1) ?? list.at(-1))?.id ?? null;
  }

  solidAt(x: number, y: number): boolean {
    return this.tile(Math.floor(x / TILE), Math.floor(y / TILE)) === "#";
  }

  overlaps(b: Box): boolean {
    const c0 = Math.floor((b.x - b.w / 2 + EPS) / TILE);
    const c1 = Math.floor((b.x + b.w / 2 - EPS) / TILE);
    const r0 = Math.floor((b.y - b.h + EPS) / TILE);
    const r1 = Math.floor((b.y - EPS) / TILE);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (this.tile(c, r) === "#") return true;
    return false;
  }

  /** 横へ動かす。壁に当たったら接する位置で止め、true を返す。 */
  moveX(b: Box, dx: number): boolean {
    b.x += dx;
    if (!this.overlaps(b)) return false;
    const half = b.w / 2;
    b.x = dx > 0
      ? Math.floor((b.x + half - EPS) / TILE) * TILE - half
      : (Math.floor((b.x - half + EPS) / TILE) + 1) * TILE + half;
    return true;
  }

  /** 仕分け機の荷台。上に立って運ばれる。World が毎回置き直す */
  carts: { x0: number; x1: number; y: number }[] = [];
  /** 上に乗れる動く物の、今の位置。棚、荷台の順 */
  private plates(): { x0: number; x1: number; y: number }[] {
    return [...(this.room.lifts ?? []).map((l) => liftNow(l, this.clock)), ...this.carts];
  }

  /** 足元にある動く棚か荷台の番号。なければ -1 */
  liftAt(b: Box): number {
    return this.plates().findIndex((at) => Math.abs(b.y - at.y) < 0.01 && b.x + b.w / 2 > at.x0 && b.x - b.w / 2 < at.x1);
  }

  /** 棚を dt だけ進め、乗っている人を一緒に運ぶ */
  runLifts(rider: Box | null, dt: number): void {
    const l = rider && this.room.lifts?.[this.liftAt(rider)], from = l && liftNow(l, this.clock);
    this.clock += dt;
    if (!rider || !l || !from) return;
    const to = liftNow(l, this.clock);
    this.moveX(rider, to.x0 - from.x0);
    this.moveY(rider, to.y - rider.y, true); // 頭が天井につかえたら、その場に残って棚だけが通り過ぎる
  }

  /** 縦へ動かした後に、動く棚へ乗ったか。before は動かす前の足元 */
  catchLift(b: Box, before: number, dt: number): boolean {
    for (const [i, at] of this.plates().entries()) {
      const l = this.room.lifts?.[i], was = l ? liftNow(l, this.clock - dt).y : at.y;
      if (b.x + b.w / 2 <= at.x0 || b.x - b.w / 2 >= at.x1 || before > Math.max(at.y, was) + EPS || b.y < at.y) continue;
      if ([b.x - b.w / 2 + 1, b.x, b.x + b.w / 2 - 1].some((x) => this.solidAt(x, at.y - b.h + 0.5))) continue; // 頭がつかえる
      b.y = at.y;
      return true;
    }
    return false;
  }

  /** 縦へ動かす。1回の移動量は1タイル未満であること。 */
  moveY(b: Box, dy: number, dropThrough: boolean): "floor" | "ceiling" | null {
    const before = b.y;
    b.y += dy;
    if (dy >= 0) {
      const row = Math.floor((b.y - EPS) / TILE);
      const top = row * TILE;
      const c0 = Math.floor((b.x - b.w / 2 + EPS) / TILE);
      const c1 = Math.floor((b.x + b.w / 2 - EPS) / TILE);
      for (let c = c0; c <= c1; c++) {
        const t = this.tile(c, row);
        if (t === "#" || (t === "=" && !dropThrough && before <= top + EPS)) {
          b.y = top;
          return "floor";
        }
      }
      return null;
    }
    if (!this.overlaps(b)) return null;
    b.y = (Math.floor((b.y - b.h + EPS) / TILE) + 1) * TILE + b.h;
    return "ceiling";
  }

  /** 足元が接しているか。薄い足場だけに乗っているかも返す。 */
  ground(b: Box): { on: boolean; thin: boolean } {
    if (this.liftAt(b) >= 0 && !this.solidAt(b.x, b.y + 1)) return { on: true, thin: true };
    const row = Math.round(b.y / TILE);
    if (Math.abs(b.y - row * TILE) > 0.01) return { on: false, thin: false };
    const c0 = Math.floor((b.x - b.w / 2 + EPS) / TILE);
    const c1 = Math.floor((b.x + b.w / 2 - EPS) / TILE);
    let thin = false;
    for (let c = c0; c <= c1; c++) {
      const t = this.tile(c, row);
      if (t === "#") return { on: true, thin: false };
      if (t === "=") thin = true;
    }
    return { on: thin, thin };
  }

  /** 線分が最初に地形へ当たる位置。当たらなければ null。 */
  raycast(x0: number, y0: number, x1: number, y1: number): { x: number; y: number } | null {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.max(1, Math.ceil(len / 2));
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n;
      const y = y0 + ((y1 - y0) * i) / n;
      if (this.solidAt(x, y)) return { x, y };
    }
    return null;
  }
}
