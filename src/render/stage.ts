import type { Texture } from "pixi.js";
import { Container, Graphics, Rectangle, Sprite, Texture as Tex, TilingSprite } from "pixi.js";
import atlas from "../../assets/tiles.json";
import type { TileMap } from "../core/sim/tilemap";
import { liftNow, TILE } from "../core/sim/tilemap";
import { hookPoint } from "../core/sim/world";
import { STEP } from "../core/loop";
import { VIEW_H, VIEW_W_MAX } from "../core/view";
import { atlasOf } from "../data/regions";

type Frame = [x: number, y: number, w: number, h: number, ax: number, ay: number];
export const TILE_FRAMES = atlas.frames as unknown as Record<string, Frame>;
const D = atlas.density;
/** 切り口の1列は背景色が混ざって暗いので使わない */
const CUT = 1;
/** 地面の絵は、この数のマスでひと回りする */
const GROUND_CELLS = 8;

/** 部屋の左右の外にも描いておく列数。右は、出口で主人公が操作ボタンに隠れないように広くとる */
export const MARGIN = { l: 3, r: 7 };

/** 部屋の上の外に描いておく段数 */
const ABOVE = 4;

/** 地面に立ったときの、床の画面での高さ */
const FLOOR = 296;

interface Theme {
  /** 背景の層。base は絵の中の地面の高さで、床の線に合わせて置く */
  layers: { id: string; scale: number; base: number; speed: number }[];
  /** 屋内の奥の絵。絵の中の床の高さを、階の床に合わせる。shift は、階ごとに横へずらす幅 */
  hall: { id: string; scale: number; floor: number; shift: number };
  ground: string; wall: string;
  /** 床のふち、足場、小物の絵の名前の頭 */
  tiles: string;
}
/** エリアごとの見た目 */
const THEMES: Record<string, Theme> = {
  r1: {
    layers: [{ id: "BG-R1-FAR", scale: 0.58, base: 606, speed: 0.08 }, { id: "BG-R1-MID", scale: 0.48, base: 584, speed: 0.22 }, { id: "BG-R1-NEAR", scale: 0.7, base: 556, speed: 0.45 }],
    hall: { id: "BG-R1-IN", scale: 0.42, floor: 552, shift: 61 }, ground: "TL-R1-GND", wall: "TL-R1-WAL", tiles: "",
  },
  r2: {
    layers: [{ id: "BG-R2-FAR2", scale: 0.72, base: 600, speed: 0.08 }, { id: "BG-R2-MID", scale: 0.5, base: 578, speed: 0.22 }, { id: "BG-R2-NEAR2", scale: 0.7, base: 580, speed: 0.45 }],
    hall: { id: "BG-R2-IN", scale: 0.6, floor: 606, shift: 0 }, ground: "TL-R2-GND", wall: "TL-R2-WAL", tiles: "r2.",
  },
  r3: {
    layers: [{ id: "BG-R3-FAR2", scale: 0.66, base: 600, speed: 0.08 }, { id: "BG-R3-MID2", scale: 0.5, base: 590, speed: 0.22 }, { id: "BG-R3-NEAR2", scale: 0.7, base: 572, speed: 0.45 }],
    hall: { id: "BG-R3-IN2", scale: 0.6, floor: 612, shift: 0 }, ground: "TL-R3-GND", wall: "TL-R3-WAL", tiles: "r3.",
  },
};
export const SCENERY = Object.values(THEMES).flatMap((v) => [...v.layers.map((l) => l.id), v.hall.id, v.ground, v.wall]);

/** 背景、地面、足場、小物、昇降機。部屋に入ったときに1度だけ組み立てる。 */
export class Stage {
  readonly back = new Container();
  readonly front = new Container();
  readonly textures = new Map<string, Texture>();
  private readonly layers: { view: TilingSprite; scale: number; base: number; speed: number }[] = [];
  private gate: Sprite | null = null;
  /** セーフゾーンの目印、設営した天幕、保管箱 */
  private camp: (Sprite | null)[] = [];
  private crate: Sprite | null = null;
  private barrier: Container | null = null;
  private decks: Container[] = [];
  private hooks: { ring: Graphics; glow: Graphics }[] = [];
  /** 書き置き。読むまで、紙の縁が光る */
  private note: { paper: Graphics; glow: Graphics } | null = null;
  /** 切り出した絵。部屋を替えても使い回す */
  private readonly crops = new Map<string, Texture>();
  private ground = 0;
  /** カメラが上がれる高さ。高い足場に立っても頭が切れないようにする */
  top = 0;

  /** 地面の絵がなければ false を返し、呼び出し側が仮の図形で描く */
  build(map: TileMap): boolean {
    for (const c of [this.back, this.front]) for (const s of c.removeChildren()) s.destroy();
    this.layers.length = this.rubble.length = 0;
    const { layers, hall: inner, ground: soil, wall, tiles } = THEMES[atlasOf(map.room.id).region.id] as Theme;
    this.gate = this.crate = this.barrier = null;
    this.ground = (map.room.ground ?? map.rows - 2) * TILE;
    this.camp = [];
    const high = map.room.solid.findIndex((l, r) => l.includes("=") || (r > 0 && [...l].some((t, c) => t === "#" && map.room.solid[r - 1]?.[c] === ".")));
    this.top = high < 0 ? 0 : Math.max(-ABOVE * TILE, Math.min(0, high * TILE - 176));
    for (const l of layers) {
      const texture = this.textures.get(l.id);
      if (!texture) continue;
      const view = new TilingSprite({ texture, width: VIEW_W_MAX, height: texture.height * l.scale - 4 });
      view.tileScale.set(l.scale);
      view.tilePosition.y = -2; // 上端に、下端の色がにじまないようにする
      this.layers.push({ view, ...l });
      this.back.addChild(view);
    }
    const ground = this.textures.get(soil);
    if (!ground || !this.textures.has("floor.0")) return false;

    for (const [a, r0, b, r1, hall] of map.room.walls ?? []) {
      const c0 = a === 0 ? -MARGIN.l : a, c1 = b === map.cols - 1 ? b + MARGIN.r : b;
      const [x, y, width, height] = [c0 * TILE, r0 * TILE, (c1 - c0 + 1) * TILE, (r1 - r0 + 1) * TILE];
      const post = hall === "post", soiled = hall === "soil", inside = hall === "hall", texture = this.textures.get(inside ? inner.id : soiled ? soil : wall);
      if (!texture) continue;
      const view = this.front.addChild(new TilingSprite({ texture, width, height }));
      view.tileScale.set(inside ? inner.scale : 0.5);
      if (inside) view.tilePosition.set(-r0 * inner.shift, height - inner.floor * inner.scale); // 階ごとに戸の位置をずらす
      view.position.set(x, y);
      if (inside) for (let up = inner.floor * inner.scale; up < height - 20; up += texture.height * inner.scale) // 高い部屋では、絵のつなぎ目を鉄骨の梁で隠す
        this.front.addChild(new Graphics()).rect(x, y + height - up - 11, width, 22).fill(0x262522).rect(x, y + height - up - 11, width, 3).fill(0x4f4b43).rect(x, y + height - up + 8, width, 3).fill(0x3b3832);
      view.tint = post ? 0xb4b2aa : inside ? 0xa09d98 : soiled ? 0x55504a : 0x8a8884;
      if (post) { // 丸い柱に見えるよう、左右のふちを暗くする
        const edge = this.front.addChild(new Graphics());
        for (let i = 0; i < 8; i++) edge.rect(x, y, 4 + i * 3, height).rect(x + width - 8 - i * 5, y, 8 + i * 5, height).fill({ color: 0x14181a, alpha: 0.1 });
      }
      // 天井の下と足元を暗くして、奥まった感じを出す
      const shade = this.front.addChild(new Graphics());
      for (let i = 0; i < 6; i++) shade.rect(x, y, width, 10 + i * 12).fill({ color: 0x0c0e10, alpha: 0.07 });
    }

    for (const p of map.room.props ?? []) {
      if (map.fallen && map.inDrop(p.at[0], p.at[1] - 1)) continue; // 床と一緒に落ちた
      const s = this.put(`${tiles}prop.${p.prop}`, (p.at[0] + 0.5) * TILE, p.at[1] * TILE + 2, p.flip);
      if (s) s.tint = 0xd2cdc4; // 拾える品より控えめに見せる
    }
    const g = map.room.gate;
    if (g) this.gate = this.put("gate.0", (g[0] + 0.5) * TILE, g[1] * TILE + 2);

    const { safe, crate } = map.room;
    if (safe) this.camp = [0, 0, 4].map((dx, i) => this.put(`camp.${i}`, (safe.at[0] + dx + 0.5) * TILE, safe.at[1] * TILE + 2));
    const box = crate && this.put("crate.0", (crate.at[0] + 0.5) * TILE, crate.at[1] * TILE + 2);
    if (box) this.crate = box;

    const { barrier, note } = map.room;
    this.note = null;
    if (note) {
      const [x, y] = [(note.at[0] + 0.5) * TILE, note.at[1] * TILE - 62], glow = this.front.addChild(new Graphics()), paper = this.front.addChild(new Graphics());
      for (const r of [30, 22, 15]) glow.circle(0, 0, r).fill({ color: 0xf2e3a8, alpha: 0.1 });
      paper.poly([-10, -13, 9, -14, 11, 9, 6, 14, -11, 13]).fill(0xcfc7ad).poly([11, 9, 5, 8, 6, 14]).fill(0xa39a80);
      for (let i = 0; i < 5; i++) paper.moveTo(-7, -7 + i * 4).lineTo(i === 4 ? 1 : 6, -8 + i * 4).stroke({ width: 1, color: 0x4d4a41, alpha: 0.75 });
      paper.circle(0, -11, 1.8).fill(0x8d3b2c);
      for (const part of [glow, paper]) { part.position.set(x, y); part.rotation = -0.07; }
      this.note = { paper, glow };
    }
    if (barrier?.rubble) { // 崩れた壁。土のかたまりを、段になるように積む
      const heap = this.front.addChild(new Container()), x = barrier.at[0] * TILE, y = barrier.at[1] * TILE, h = barrier.h * TILE;
      const view = heap.addChild(new TilingSprite({ texture: ground, width: TILE * 4, height: h })), edge = heap.addChild(new Graphics());
      view.tileScale.set((GROUND_CELLS * TILE) / ground.width);
      view.position.set(x - 34, y - h);
      view.tint = 0xb9b4aa;
      const side: number[] = [];
      for (let i = 0; i <= 8; i++) side.push(x - 34 + ((i * 37) % 13) + (8 - i) * 3, y - h + (h * i) / 8);
      heap.mask = edge.poly([...side, x + 94, y, x + 90, y - h]).fill(0xffffff);
      this.barrier = heap;
    } else if (barrier) {
      const f = TILE_FRAMES["gate.0"], gate = this.textures.get("gate.0");
      if (f && gate) { // 昇降機の格子戸の片側を、通路をふさぐ戸として使う
        const s = this.front.addChild(new Sprite(this.crop("barrier", gate, f[0] + 104, f[1] + 484, 100, 262)));
        s.setSize(TILE + 8, barrier.h * TILE);
        s.position.set(barrier.at[0] * TILE - 4, (barrier.at[1] - barrier.h) * TILE);
        this.barrier = s;
      }
    }

    const px = ground.width / GROUND_CELLS;
    for (let r = -ABOVE; r < map.rows; r++) for (let c = -MARGIN.l; c < map.cols + MARGIN.r; c++) {
      if (map.raw(c, r) !== "#") continue;
      const cx = (c + GROUND_CELLS) % GROUND_CELLS;
      const cy = (r + GROUND_CELLS) % GROUND_CELLS;
      const n = cy * GROUND_CELLS + cx;
      const texture = this.crop(`${soil}.${n}`, ground, cx * px, cy * px, px, px);
      const s = this.front.addChild(new Sprite(texture));
      s.setSize(TILE);
      s.position.set(c * TILE, r * TILE);
      s.tint = 0x9c9a94; // 主人公と品が浮き立つよう、地面は少し沈める
    }
    this.surfaces(map, "#", `${tiles}floor`);
    this.surfaces(map, "=", `${tiles}deck`);
    this.decks = (map.room.lifts ?? []).map((l) => {
      const deck = this.front.addChild(new Container()), rail = this.front.addChildAt(new Graphics(), 0), [a, b] = [liftNow(l, 0), { x: l.by[0] * TILE, y: l.by[1] * TILE }];
      const x0 = l.at[0] * TILE, x1 = (l.at[1] + 1) * TILE, y0 = l.row * TILE;
      // 棚が通る柱か、つり下げるレール
      if (b.x) rail.rect(Math.min(x0, x0 + b.x), y0 - 150, x1 - x0 + Math.abs(b.x), 7).fill(0x4a4742);
      else for (const x of [x0 + 5, x1 - 11]) rail.rect(x, Math.min(y0, y0 + b.y) - 130, 6, Math.abs(b.y) + 130 + 20).fill(0x4a4742);
      if (b.x) for (const x of [10, x1 - x0 - 14]) deck.addChild(new Graphics()).rect(x, -146, 4, 146).fill(0x55514a);
      this.strip(`${tiles}deck`, 0, x1 - x0, 0, true, true, deck);
      for (const x of [14, x1 - x0 - 14]) deck.addChild(new Graphics()).circle(x, 16, 3.5).fill(0xe0a23c);
      deck.position.set(a.x0, a.y);
      return deck;
    });
    this.hooks = (map.room.hooks ?? []).map((at) => this.hang(map, at));
    // 出口の先は、奥へ行くほど暗くする
    for (const { side } of map.room.exits ?? []) {
      const dark = this.front.addChild(new Graphics());
      const cols = MARGIN[side], step = 8;
      for (let i = 0; i < (cols * TILE) / step; i++) {
        const x = side === "l" ? -(i + 1) * step : map.width + i * step;
        dark.rect(x, -ABOVE * TILE, step, map.height + ABOVE * TILE).fill({ color: 0x0c0e10, alpha: Math.min(0.85, 0.1 + (i * step) / 170) });
      }
    }
    return true;
  }

  private crop(key: string, from: Texture, x: number, y: number, w: number, h: number): Texture {
    const hit = this.crops.get(key) ?? new Tex({ source: from.source, frame: new Rectangle(x, y, w, h) });
    this.crops.set(key, hit);
    return hit;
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
    const open = (c: number, r: number): boolean => map.raw(c, r) === kind && (kind === "=" || map.raw(c, r - 1) !== "#");
    const first = -MARGIN.l, last = map.cols + MARGIN.r;
    for (let r = 1; r < map.rows; r++) for (let c = first; c < last; c++) {
      if (!open(c, r) || (c > first && open(c - 1, r))) continue;
      let end = c;
      while (end < last && open(end, r)) end++;
      const solid = (at: number): boolean => at < first || at >= last || map.raw(at, r) === "#";
      this.strip(art, c * TILE, end * TILE, r * TILE, !solid(c - 1), !solid(end));
    }
  }

  /** ワイヤーを掛けるフック。上の足場や天井から、綱でつるす */
  private hang(map: TileMap, at: [number, number]): { ring: Graphics; glow: Graphics } {
    const { x, y } = hookPoint(at);
    let top = at[1];
    while (top > -ABOVE && map.raw(at[0], top - 1) === ".") top--;
    const ring = this.front.addChild(new Graphics()), glow = this.front.addChild(new Graphics());
    ring.rect(-1.5, top * TILE - y, 3, y - top * TILE - 12).fill(0x5d574c).roundRect(-8, -24, 16, 15, 3).fill(0x3a362f).rect(-8, -20, 16, 3).fill(0xd69a35).rect(-8, -14, 16, 2).fill(0xd69a35)
      .circle(0, 0, 9).stroke({ width: 4.5, color: 0x2e2a25 }).circle(0, 0, 9).stroke({ width: 2.4, color: 0xc9b98f });
    for (const r of [26, 20]) glow.circle(0, 0, r).fill({ color: 0xffe2a0, alpha: 0.16 });
    glow.circle(0, 0, 15).stroke({ width: 2.5, color: 0xfff0c4 });
    for (const g of [ring, glow]) g.position.set(x, y);
    glow.visible = false;
    ring.visible = map.fallen || !map.inDrop(at[0], at[1]); // 床のすぐ上に来るフックは、床が抜けてから見せる
    return { ring, glow };
  }

  /** 動く棚と、ワイヤーの届くフックの光。alpha は、前の計算からどれだけ進んだか */
  move(map: TileMap, hook: number, alpha: number, time: number): void {
    for (const [i, l] of (map.room.lifts ?? []).entries()) {
      const at = liftNow(l, map.clock - STEP * (1 - alpha));
      this.decks[i]?.position.set(Math.round(at.x0), Math.round(at.y));
    }
    for (const [i, { glow }] of this.hooks.entries()) {
      glow.visible = i === hook;
      glow.scale.set(1 + 0.12 * Math.sin(time * 9));
    }
  }

  private strip(art: string, x0: number, x1: number, y: number, left: boolean, right: boolean, into = this.front): void {
    const half = (x1 - x0) / 2;
    const width = (name: string): number => (TILE_FRAMES[name]?.[2] ?? 0) / D;
    let from = x0;
    let to = x1;
    // 端の絵は、床の線（基準点）から内側だけを数える。はみ出した鉄筋はそのまま出す
    if (left) {
      const over = (TILE_FRAMES[`${art}.0`]?.[4] ?? 0) / D;
      const w = Math.min(half, width(`${art}.0`) - over);
      this.piece(`${art}.0`, x0 - over, y, 0, w + over - CUT, into);
      from += w - CUT;
    }
    if (right) {
      const inner = (TILE_FRAMES[`${art}.3`]?.[4] ?? 0) / D;
      const w = Math.min(half, inner);
      this.piece(`${art}.3`, x1 - w + CUT, y, inner - w + CUT, width(`${art}.3`) - inner + w - CUT, into);
      to -= w - CUT;
    }
    for (let i = Math.floor(from / (width(`${art}.1`) || 64)); from < to - 0.01; i++) {
      const name = `${art}.${1 + (i & 1)}`;
      const w = Math.min(width(name) - CUT * 2, to - from);
      this.piece(name, from, y, CUT, w, into);
      from += w;
    }
  }

  /** 絵の一部（skip から w の幅）を、左上が x に来るように置く */
  private piece(name: string, x: number, y: number, skip: number, w: number, into: Container): void {
    const tex = this.textures.get(name);
    const f = TILE_FRAMES[name];
    if (!tex || !f) return;
    const crop = this.crop(`${name}:${skip.toFixed(2)}:${w.toFixed(2)}`, tex, f[0] + skip * D, f[1], w * D, f[3]);
    const s = into.addChild(new Sprite(crop));
    s.position.set(x, y - f[5] / D);
    s.scale.set(1 / D);
  }

  /** 踏み抜かれた床を、いくつかのかたまりにして落とす */
  private readonly rubble: { view: Container; vy: number; spin: number }[] = [];
  crumble(map: TileMap): void {
    const d = map.room.drop, { ground: soil } = THEMES[atlasOf(map.room.id).region.id] as Theme, texture = this.textures.get(soil);
    if (!d || !texture) return;
    const n = 9, w = ((d.at[1] - d.at[0] + 1) * TILE) / n;
    for (let i = 0; i < n; i++) {
      const view = this.front.addChild(new Container()), slab = view.addChild(new TilingSprite({ texture, width: w - 6, height: TILE * 2 })), edge = view.addChild(new Graphics()), x = d.at[0] * TILE + w * (i + 0.5);
      slab.tileScale.set((GROUND_CELLS * TILE) / texture.width);
      slab.tilePosition.x = -i * 70;
      slab.tint = 0x9c9a94;
      slab.position.set(-w / 2 + 3, -TILE);
      slab.mask = edge.poly([-w / 2 + 3 + ((i * 7) % 12), -TILE, w / 2 - 4, -TILE, w / 2 - 8 - ((i * 11) % 18), TILE - 4, w * 0.1, TILE - ((i * 5) % 14), -w / 2 + 6 + ((i * 13) % 16), TILE - 2]).fill(0xffffff);
      view.position.set(x, d.rows[1] * TILE);
      this.rubble.push({ view, vy: ((i * 37) % 60) - 20, spin: (((i * 29) % 11) - 5) * 0.12 });
    }
  }

  /** 落ちるかたまりを動かす。下の床に着いたら消える */
  fall(dt: number, floor: number): void {
    for (const r of [...this.rubble]) {
      r.vy += 1500 * dt;
      r.view.y += r.vy * dt;
      r.view.rotation += r.spin * dt;
      if (r.view.y > floor - 10) r.view.alpha -= dt * 5;
      r.view.y = Math.min(floor, r.view.y);
      if (r.view.alpha > 0) continue;
      r.view.destroy({ children: true });
      this.rubble.splice(this.rubble.indexOf(r), 1);
    }
  }

  /** 昇降機の扉、設営の有無、開けた箱を、今の状態に合わせる */
  show(gate: boolean, camp: boolean, emptied: boolean, sealed: boolean, open: boolean, unread: boolean, time: number): void {
    if (this.note) {
      this.note.glow.visible = unread;
      this.note.glow.alpha = 0.7 + 0.3 * Math.sin(time * 2.4);
      this.note.paper.tint = unread ? 0xffffff : 0xa8a49a;
    }
    if (this.barrier) this.barrier.visible = !open;
    this.swap(this.gate, `gate.${gate ? 1 : 0}`);
    this.camp.forEach((s, i) => { if (s) s.visible = camp === i > 0; });
    if (this.crate) this.crate.visible = !sealed;
    this.swap(this.crate, `crate.${emptied ? 1 : 0}`);
  }

  private swap(sprite: Sprite | null, name: string): void {
    const tex = this.textures.get(name), f = TILE_FRAMES[name];
    if (!sprite || !tex || !f || sprite.texture === tex) return;
    sprite.texture = tex;
    sprite.pivot.set(f[4], f[5]);
  }

  /** 屋外の地面が画面の下寄りに見える位置を基準に、背景をずらす */
  scroll(x: number, y: number, width: number): void {
    const up = this.ground - FLOOR - y;
    for (const [i, l] of this.layers.entries()) {
      l.view.width = width;
      l.view.tilePosition.x = -x * l.speed;
      const at = Math.round(FLOOR - l.base * l.scale + up * l.speed);
      l.view.y = i ? at : Math.max(VIEW_H - l.view.height, Math.min(0, at)); // いちばん奥の空は、高い塔や深い穴でも画面を覆う
    }
  }
}
