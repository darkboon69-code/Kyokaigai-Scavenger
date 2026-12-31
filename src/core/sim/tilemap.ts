export const TILE = 32;

export interface RoomData {
  id: string;
  name: string;
  spawn: [number, number];
  /** # 地形、= 下から抜けられる足場、. 空間 */
  solid: string[];
  /** 全滅してから敵が再び現れるまでの秒数（テスト用の部屋だけ） */
  respawnSec?: number;
  /** 帰還できる昇降機の足元のマス */
  gate?: [number, number];
  /** 簡易拠点を設営できる場所 */
  safe?: { id: string; at: [number, number] };
  /** 探索スキルの装備が入った箱 */
  crate?: { skill: string; at: [number, number] };
  /** 飾り。当たり判定はない */
  props?: { prop: number; at: [number, number]; flip?: boolean }[];
  /** 品の置き場所と抽選表 */
  loot?: { at: [number, number]; table: string }[];
  /** 敵のIDと、足元のマス */
  enemies?: { id: string; at: [number, number] }[];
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

  constructor(readonly room: RoomData) {
    this.rows = room.solid.length;
    this.cols = room.solid[0]?.length ?? 0;
    this.width = this.cols * TILE;
    this.height = this.rows * TILE;
  }

  /** 左右と下の外側は壁、上は空間として扱う */
  tile(col: number, row: number): string {
    if (row < 0) return col < 0 || col >= this.cols ? "#" : ".";
    if (col < 0 || col >= this.cols || row >= this.rows) return "#";
    return this.room.solid[row]?.[col] ?? "#";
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
