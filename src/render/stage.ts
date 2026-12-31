import type { Texture } from "pixi.js";
import { Container, Rectangle, Sprite, Texture as Tex, TilingSprite } from "pixi.js";
import atlas from "../../assets/tiles.json";
import type { TileMap } from "../core/sim/tilemap";
import { TILE } from "../core/sim/tilemap";
import { VIEW_W_MAX } from "../core/view";

type Frame = [x: number, y: number, w: number, h: number, ax: number, ay: number];
export const TILE_FRAMES = atlas.frames as unknown as Record<string, Frame>;
const D = atlas.density;
/** 切り口の1列は背景色が混ざって暗いので使わない */
const CUT = 1;
/** 地面の絵は、この数のマスでひと回りする */
const GROUND_CELLS = 8;

/** 背景の層。base は絵の中の地面の高さで、床の線に合わせて置く */
export const LAYERS = [
  { id: "BG-R1-FAR", scale: 0.58, base: 606, speed: 0.08 },
  { id: "BG-R1-MID", scale: 0.48, base: 584, speed: 0.22 },
  { id: "BG-R1-NEAR", scale: 0.7, base: 556, speed: 0.45 },
] as const;

/** 背景、地面、足場、小物、昇降機。部屋に入ったときに1度だけ組み立てる。 */
export class Stage {
  readonly back = new Container();
  readonly front = new Container();
  readonly textures = new Map<string, Texture>();
  private readonly layers: { view: TilingSprite; scale: number; base: number; speed: number }[] = [];
  private gate: Sprite | null = null;
  /** セーフゾーンの目印、設営した天幕、保管箱 */
  private camp: (Sprite | null)[] = [];
  private crate: { view: Sprite; skill: string } | null = null;

  /** 地面の絵がなければ false を返し、呼び出し側が仮の図形で描く */
  build(map: TileMap): boolean {
    for (const c of [this.back, this.front]) for (const s of c.removeChildren()) s.destroy();
    this.layers.length = 0;
    this.gate = this.crate = null;
    this.camp = [];
    for (const l of LAYERS) {
      const texture = this.textures.get(l.id);
      if (!texture) continue;
      const view = new TilingSprite({ texture, width: VIEW_W_MAX, height: texture.height * l.scale });
      view.tileScale.set(l.scale);
      this.layers.push({ view, ...l });
      this.back.addChild(view);
    }
    const ground = this.textures.get("TL-R1-GND");
    if (!ground || !this.textures.has("floor.0")) return false;

    for (const p of map.room.props ?? []) {
      const s = this.put(`prop.${p.prop}`, (p.at[0] + 0.5) * TILE, p.at[1] * TILE + 2, p.flip);
      if (s) s.tint = 0xd2cdc4; // 拾える品より控えめに見せる
    }
    const g = map.room.gate;
    if (g) this.gate = this.put("gate.0", (g[0] + 0.5) * TILE, g[1] * TILE + 2);

    const { safe, crate } = map.room;
    if (safe) this.camp = [0, 0, 4].map((dx, i) => this.put(`camp.${i}`, (safe.at[0] + dx + 0.5) * TILE, safe.at[1] * TILE + 2));
    const box = crate && this.put("crate.0", (crate.at[0] + 0.5) * TILE, crate.at[1] * TILE + 2);
    if (box) this.crate = { view: box, skill: crate.skill };

    const px = ground.width / GROUND_CELLS;
    const cells = new Map<number, Texture>();
    for (let r = 0; r < map.rows; r++) for (let c = 0; c < map.cols; c++) {
      if (map.tile(c, r) !== "#") continue;
      const n = (r % GROUND_CELLS) * GROUND_CELLS + (c % GROUND_CELLS);
      const texture = cells.get(n) ?? new Tex({ source: ground.source, frame: new Rectangle((c % GROUND_CELLS) * px, (r % GROUND_CELLS) * px, px, px) });
      cells.set(n, texture);
      const s = this.front.addChild(new Sprite(texture));
      s.setSize(TILE);
      s.position.set(c * TILE, r * TILE);
      s.tint = 0x9c9a94; // 主人公と品が浮き立つよう、地面は少し沈める
    }
    this.surfaces(map, "#", "floor");
    this.surfaces(map, "=", "deck");
    return true;
  }

  private put(name: string, x: number, y: number, flip = false): Sprite | null {
    const tex = this.textures.get(name);
    const f = TILE_FRAMES[name];
    if (!tex || !f) return null;
    const s = this.front.addChild(new Sprite(tex));
    s.pivot.set(f[4], f[5]);
    s.position.set(x, y);
    s.scale.set((flip ? -1 : 1) / D, 1 / D);
    return s;
  }

  /** 立てる面が続く範囲ごとに、端・中・端の絵を並べる */
  private surfaces(map: TileMap, kind: string, art: string): void {
    const open = (c: number, r: number): boolean => map.tile(c, r) === kind && (kind === "=" || map.tile(c, r - 1) !== "#");
    for (let r = 1; r < map.rows; r++) for (let c = 0; c < map.cols; c++) {
      if (!open(c, r) || (c > 0 && open(c - 1, r))) continue;
      let end = c;
      while (end < map.cols && open(end, r)) end++;
      const solid = (at: number): boolean => at < 0 || at >= map.cols || map.tile(at, r) === "#";
      this.strip(art, c * TILE, end * TILE, r * TILE, !solid(c - 1), !solid(end));
    }
  }

  private strip(art: string, x0: number, x1: number, y: number, left: boolean, right: boolean): void {
    const half = (x1 - x0) / 2;
    const width = (name: string): number => (TILE_FRAMES[name]?.[2] ?? 0) / D;
    let from = x0;
    let to = x1;
    // 端の絵は、床の線（基準点）から内側だけを数える。はみ出した鉄筋はそのまま出す
    if (left) {
      const over = (TILE_FRAMES[`${art}.0`]?.[4] ?? 0) / D;
      const w = Math.min(half, width(`${art}.0`) - over);
      this.piece(`${art}.0`, x0 - over, y, 0, w + over - CUT);
      from += w - CUT;
    }
    if (right) {
      const inner = (TILE_FRAMES[`${art}.3`]?.[4] ?? 0) / D;
      const w = Math.min(half, inner);
      this.piece(`${art}.3`, x1 - w + CUT, y, inner - w + CUT, width(`${art}.3`) - inner + w - CUT);
      to -= w - CUT;
    }
    for (let i = Math.floor(from / 64); from < to - 0.01; i++) {
      const name = `${art}.${1 + (i % 2)}`;
      const w = Math.min(width(name) - CUT * 2, to - from);
      this.piece(name, from, y, CUT, w);
      from += w;
    }
  }

  /** 絵の一部（skip から w の幅）を、左上が x に来るように置く */
  private piece(name: string, x: number, y: number, skip: number, w: number): void {
    const tex = this.textures.get(name);
    const f = TILE_FRAMES[name];
    if (!tex || !f) return;
    const crop = new Tex({ source: tex.source, frame: new Rectangle(f[0] + skip * D, f[1], w * D, f[3]) });
    const s = this.front.addChild(new Sprite(crop));
    s.position.set(x, y - f[5] / D);
    s.scale.set(1 / D);
  }

  /** 昇降機の扉、設営の有無、開けた箱を、今の状態に合わせる */
  show(gate: boolean, camp: boolean, skills: ReadonlySet<string>): void {
    this.swap(this.gate, `gate.${gate ? 1 : 0}`);
    this.camp.forEach((s, i) => { if (s) s.visible = camp === i > 0; });
    if (this.crate) this.swap(this.crate.view, `crate.${skills.has(this.crate.skill) ? 1 : 0}`);
  }

  private swap(sprite: Sprite | null, name: string): void {
    const tex = this.textures.get(name), f = TILE_FRAMES[name];
    if (!sprite || !tex || !f || sprite.texture === tex) return;
    sprite.texture = tex;
    sprite.pivot.set(f[4], f[5]);
  }

  /** floor は、いちばん下までカメラを下げたときの床の高さ（画面） */
  scroll(x: number, up: number, width: number, floor: number): void {
    for (const l of this.layers) {
      l.view.width = width;
      l.view.tilePosition.x = -x * l.speed;
      l.view.y = Math.round(floor - l.base * l.scale + up * l.speed);
    }
  }
}
