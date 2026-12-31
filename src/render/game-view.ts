import "pixi.js/unsafe-eval";
import { Application, Container, Graphics, Mesh, MeshGeometry, Rectangle, Sprite, Texture } from "pixi.js";
import foeAtlas from "../../assets/foes.json";
import iconAtlas from "../../assets/icons.json";
import atlas from "../../assets/player.json";
import manifest from "../data/assets.json";
import type { World } from "../core/sim/world";
import { turnUp } from "../core/sim/world";
import { TILE } from "../core/sim/tilemap";
import type { ViewSize } from "../core/view";
import { VIEW_H } from "../core/view";
import { loadBitmap } from "../platform/assets";
import type { Joint, Point } from "./bend";
import { bendPoint } from "./bend";
import { FoeView } from "./foe-view";
import { FX_FRAMES, FxView } from "./fx-view";
import { LAYERS, Stage, TILE_FRAMES } from "./stage";
import { hasFoeArt } from "./foe-pose";
import { choosePose } from "./pose";
import type { MeleeArt } from "./melee-art";
import { meleeArt } from "./melee-art";
import { reloadPose } from "./reload";
import { swingPose } from "./swing";

type Frame = [x: number, y: number, w: number, h: number, ax: number, ay: number];
const FRAMES = atlas.frames as unknown as Record<string, Frame>;
const JOINTS = atlas.joints as unknown as Record<string, Joint>;
/** 体の絵を曲げるための格子（頂点は100個まで） */
const GRID_X = 6;
const GRID_Y = 16;

function gridGeometry(): MeshGeometry {
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let r = 0; r < GRID_Y; r++) for (let c = 0; c < GRID_X; c++) {
    uvs.push(c / (GRID_X - 1), r / (GRID_Y - 1));
    if (r === GRID_Y - 1 || c === GRID_X - 1) continue;
    const i = r * GRID_X + c;
    indices.push(i, i + 1, i + GRID_X, i + 1, i + GRID_X + 1, i + GRID_X);
  }
  return new MeshGeometry({ positions: new Float32Array(uvs.length), uvs: new Float32Array(uvs), indices: new Uint32Array(indices) });
}
const SUIT = "PL-A0";
const WEAPON = "W-HG-1";
const SIZES = new Map(manifest.map((a) => [a.id, a.size as [number, number]]));

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export class GameView {
  private readonly app = new Application();
  private readonly textures = new Map<string, Texture>();
  private readonly stage = new Stage();
  private readonly world = new Container();
  private readonly hero = new Container();
  private readonly fx = new FxView();
  private readonly foes = new FoeView();
  private readonly parts = {
    far: new Sprite(), body: new Mesh({ geometry: gridGeometry(), texture: Texture.EMPTY }), mag: new Sprite(), gun: new Sprite(), near: new Sprite(),
  };
  /** 近接武器の通った跡 */
  private readonly trail = new Graphics();
  private readonly melee = new Map<string, MeleeArt>();
  /** 装填で捨てた弾倉 */
  private readonly dropped = new Sprite();
  private drop: { x: number; y: number; vy: number; floor: number; time: number } | null = null;
  private lastArm: number | null = null;
  private width = 640;
  private camX = 0;
  private camY = 0;
  readonly missing = new Set<string>();

  async init(canvas: HTMLCanvasElement, icons: ImageBitmap | null): Promise<void> {
    await this.app.init({
      canvas, width: 640, height: VIEW_H, resolution: 1, autoDensity: false, antialias: false,
      autoStart: false, preference: "webgl", background: 0x14171a, roundPixels: true, eventMode: "none",
    });
    this.app.ticker.stop();
    const player = await loadBitmap("player.webp");
    if (player) {
      const source = Texture.from(player).source;
      source.scaleMode = "linear"; // 2倍の細かさで持つ絵を、傾けながら縮めて描く
      for (const [name, [x, y, w, h]] of Object.entries(FRAMES))
        this.textures.set(name, new Texture({ source, frame: new Rectangle(x, y, w, h) }));
    }
    const foes = await loadBitmap("foes.webp");
    if (foes) {
      const source = Texture.from(foes).source;
      source.scaleMode = "linear";
      for (const [name, [x, y, w, h]] of Object.entries(foeAtlas.frames as unknown as Record<string, Frame>))
        this.foes.textures.set(name, new Texture({ source, frame: new Rectangle(x, y, w, h) }));
    }
    const fx = await loadBitmap("fx.webp");
    if (fx) {
      const source = Texture.from(fx).source;
      source.scaleMode = "linear";
      for (const [name, [x, y, w, h]] of Object.entries(FX_FRAMES)) this.fx.textures.set(name, new Texture({ source, frame: new Rectangle(x, y, w, h) }));
    }
    if (icons) {
      const source = Texture.from(icons).source;
      source.scaleMode = "linear";
      const { cell, cols } = iconAtlas;
      for (let n = 0; n < cols * (icons.height / cell); n++) this.fx.icons.push(new Texture({ source, frame: new Rectangle((n % cols) * cell, Math.floor(n / cols) * cell, cell, cell) }));
    }
    for (const id of [...LAYERS.map((l) => l.id), "TL-R1-GND"]) {
      const img = await loadBitmap(`${id}.webp`);
      if (img) this.stage.textures.set(id, Texture.from(img));
      else this.missing.add(id);
    }
    const tiles = await loadBitmap("tiles.webp");
    if (tiles) {
      const { source } = Texture.from(tiles);
      for (const [name, [x, y, w, h]] of Object.entries(TILE_FRAMES)) this.stage.textures.set(name, new Texture({ source, frame: new Rectangle(x, y, w, h) }));
    }
    this.app.stage.addChild(this.stage.back, this.world);
    this.hero.addChild(...Object.values(this.parts), this.trail);
  }

  /** 素材がなければ、同じ大きさの仮図形にIDを書いて返す */
  private texture(id: string): Texture {
    const hit = this.textures.get(id);
    if (hit) return hit;
    this.missing.add(id);
    const [w, h] = SIZES.get(id) ?? [TILE, TILE];
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const g = c.getContext("2d");
    if (g) {
      g.fillStyle = "#4b5250";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#565d5a";
      for (let y = 0; y < h; y += 32) for (let x = (y / 32) % 2 ? 32 : 0; x < w; x += 64) g.fillRect(x, y, 32, 32);
      g.fillStyle = "#8a918b";
      g.font = "10px monospace";
      g.fillText(id, 5, 15);
    }
    const tex = Texture.from(c);
    tex.source.scaleMode = "nearest";
    this.textures.set(id, tex);
    return tex;
  }

  resize(view: ViewSize): void {
    this.width = view.width;
    this.app.renderer.resize(view.width, VIEW_H, view.scale);
    const s = this.app.canvas.style;
    s.width = `${view.cssW}px`;
    s.height = `${view.cssH}px`;
    s.left = `${view.left}px`;
    s.top = `${view.top}px`;
  }

  setWorld(world: World): void {
    this.world.removeChildren();
    const map = world.map;
    const edges = new Graphics();
    if (!this.stage.build(map)) { // 素材がないときの仮の地形
      this.missing.add("TL-R1-GND");
      for (let r = 0; r < map.rows; r++) for (let c = 0; c < map.cols; c++) {
        const kind = map.tile(c, r);
        if (kind !== ".") edges.rect(c * TILE, r * TILE, TILE, kind === "#" ? TILE : 6).fill(kind === "#" ? 0x4b5250 : 0x8c5a3a);
      }
    }
    this.drop = null;
    this.world.addChild(this.stage.front, edges, this.fx.items, this.foes.root, this.dropped, this.hero, this.fx.root);
    for (const e of world.enemies) if (!hasFoeArt(e.id)) this.missing.add(e.id);
    this.camX = NaN;
  }

  render(world: World, alpha: number, dt: number): void {
    const p = world.player;
    const px = lerp(p.prevX, p.x, alpha);
    const py = lerp(p.prevY, p.y, alpha);
    this.fx.begin();
    this.fx.drawItems(world);
    this.stage.openGate(world.atGate);
    this.follow(world, px, py, dt);
    this.foes.render(world, alpha);
    this.drawHero(world, Math.round(px), Math.round(py));
    this.fallMagazine(dt);

    this.fx.drawShots(world, alpha);
    this.fx.end();
    this.app.render();
  }

  private follow(world: World, px: number, py: number, dt: number): void {
    const maxX = Math.max(0, world.map.width - this.width);
    const maxY = Math.max(0, world.map.height - VIEW_H);
    const tx = Math.max(0, Math.min(maxX, px + world.player.facing * 130 - this.width / 2));
    const ty = Math.max(0, Math.min(maxY, py - 235));
    if (Number.isNaN(this.camX)) {
      this.camX = tx;
      this.camY = ty;
    }
    const k = 1 - Math.exp(-dt * 5);
    // 前を広く見せる。振り向いたときに画面が急に流れないよう、横はゆっくり追う
    this.camX += (tx - this.camX) * (1 - Math.exp(-dt * 3.5));
    this.camY += (ty - this.camY) * k;
    const x = Math.round(this.camX);
    const y = Math.round(this.camY);
    this.world.position.set(-x, -y);
    this.stage.scroll(x, maxY - y, this.width, world.map.height - TILE * 2 - maxY);
  }

  /** 絵の基準点が to に来るように、上へ deg 度傾けて置く */
  private put(sprite: Sprite, name: string, to: Point, deg: number): void {
    const f = FRAMES[name];
    const d = f ? atlas.density : 1;
    sprite.texture = this.texture(name);
    sprite.pivot.set(f?.[4] ?? 0, f?.[5] ?? 0);
    sprite.position.set(...to);
    sprite.scale.set(1 / d);
    sprite.rotation = (-deg * Math.PI) / 180;
  }

  /** 体の絵を、照準に合わせて曲げて置く */
  private putBody(name: string, joint: Joint | undefined, lean: number): void {
    const mesh = this.parts.body;
    const tex = this.texture(name);
    const [, , w, h, ax, ay] = FRAMES[name] ?? [0, 0, tex.width, tex.height, tex.width / 2, tex.height];
    const d = FRAMES[name] ? atlas.density : 1;
    mesh.texture = tex;
    const buffer = mesh.geometry.getBuffer("aPosition");
    for (let i = 0; i < GRID_X * GRID_Y; i++) {
      const at: Point = [(((i % GRID_X) / (GRID_X - 1)) * w - ax) / d, ((Math.floor(i / GRID_X) / (GRID_Y - 1)) * h - ay) / d];
      buffer.data.set(joint && lean ? bendPoint(joint, at, lean) : at, i * 2);
    }
    buffer.update();
  }

  private drawHero(world: World, x: number, y: number): void {
    const p = world.player;
    const suit = atlas.suits[SUIT];
    const weapon = atlas.weapons[WEAPON];
    const pose = choosePose(world, suit.runMs);
    const { far, body, mag, gun, near } = this.parts;
    this.hero.position.set(x, y);
    this.hero.scale.x = p.facing;
    // 傷を受けた直後は点滅し、続けて当たらないことを示す
    const blink = world.alive && p.safeTime > 0 && Math.floor(p.safeTime * 14) % 2 === 0;
    this.hero.alpha = blink ? 0.6 : world.invincible ? 0.75 : 1;
    body.tint = p.hurtTime > 0 ? 0xff9a86 : 0xffffff;
    const name = `${SUIT}-${pose.frame}`;
    const j = JOINTS[name];
    for (const s of [far, mag, gun, near]) s.visible = pose.arms && !!j;
    this.trail.clear();
    if (!pose.arms || !j) return this.putBody(name, undefined, 0);

    if (p.mode === "melee" && world.tune.melee) return this.drawMelee(world, name, j);
    // 腰から上を照準の側へ傾け、頭はさらに同じだけ向ける
    const lean = j.rigid ? 0 : p.aim * world.tune.leanRatio;
    this.putBody(name, j, lean);
    const shoulder = bendPoint(j, [0, j.shoulder], lean);
    const hand = suit.hand.near1 as Point;
    const reach = (dx: number, dy: number): Point => {
      const [tx, ty] = turnUp(dx, dy, p.aim);
      return [shoulder[0] + tx, shoulder[1] + ty];
    };
    const recoil = p.flashTime > 0 ? -2.5 : 0;
    // 装填中は銃を胸元へ引き寄せ、奥の手で支えて、手前の手で弾倉を替える
    const r = p.reloadTime > 0 ? reloadPose(1 - p.reloadTime / world.tune.reloadSec) : { arm: null, pull: 0, loaded: true };
    const aimed = reach(hand[0] + recoil, hand[1]);
    const grip: Point = [lerp(aimed[0], shoulder[0] + 15, r.pull), lerp(aimed[1], shoulder[1] + 5, r.pull)];
    const angle = lerp(p.aim, 14, r.pull);
    const [wx, wy] = turnUp(...(weapon.mag as Point), angle);
    const well: Point = [grip[0] + wx, grip[1] + wy];
    this.put(far, `${SUIT}-ARM.${weapon.far}`, bendPoint(j, [suit.farOffset, j.shoulder], lean), angle);
    this.put(mag, `${SUIT}-MAG`, well, angle);
    mag.visible = r.loaded;
    this.put(gun, WEAPON, grip, angle);
    if (r.arm === null) this.put(near, `${SUIT}-ARM.${weapon.near}`, shoulder, angle);
    else this.put(near, `${SUIT}-RLD.${r.arm}`, shoulder, 0);
    if (this.lastArm === 1 && r.arm === 2) this.drop = { x: x + (shoulder[0] + 30) * p.facing, y: y + shoulder[1] + 12, vy: -40, floor: y - 4, time: 0 };
    this.lastArm = r.arm;
    if (p.flashTime > 0) {
      const m = weapon.muzzle as Point;
      const [mx, my] = reach(hand[0] + m[0] - 1, hand[1] + m[1]);
      this.fx.put(`muzzle.${world.shots % 2}`, x + mx * p.facing, y + my, 1, (-p.aim * p.facing * Math.PI) / 180, p.facing);
    }
  }

  /** 近接武器を持つ腕。振りに合わせて体も反らす */
  private drawMelee(world: World, name: string, j: Joint): void {
    const p = world.player;
    const m = world.tune.melee;
    if (!m) return;
    const { far, mag, gun, near } = this.parts;
    const suit = atlas.suits[SUIT];
    const t = p.swing > 0 ? 1 - p.swing / m.sec : null;
    const s = swingPose(m, t, p.aim);
    const lean = j.rigid ? 0 : p.aim * world.tune.leanRatio + s.lean;
    this.putBody(name, j, lean);
    const shoulder = bendPoint(j, [0, j.shoulder], lean);
    const [hx, hy] = turnUp(...((s.bent ? suit.hand.near2 : suit.hand.near1) as Point), s.arm);
    const hand: Point = [shoulder[0] + hx, shoulder[1] + hy];
    mag.visible = false;
    this.put(far, `${SUIT}-ARM.far2`, bendPoint(j, [suit.farOffset, j.shoulder], lean), m.two ? s.arm - (s.bent ? 32 : 0) : -50);
    this.put(near, `${SUIT}-ARM.${s.bent ? "near2" : "near1"}`, shoulder, s.arm);
    const art = this.melee.get(m.art) ?? meleeArt(m.art);
    if (art) {
      if (!this.melee.has(m.art)) {
        this.melee.set(m.art, art);
        this.textures.set(m.art, Texture.from(art.canvas));
        this.missing.add(m.art);
      }
      gun.texture = this.texture(m.art);
      gun.pivot.set(art.ax, art.ay);
      gun.position.set(...hand);
      gun.scale.set(1 / art.density);
      gun.rotation = (-s.weapon * Math.PI) / 180;
    }
    if (t === null || t < m.from || t > m.to + 0.12) return;
    const fade = t > m.to ? 1 - (t - m.to) / 0.12 : 1;
    const at = (deg: number, r: number): Point => {
      const [dx, dy] = turnUp(r, 0, deg);
      return [shoulder[0] + dx, shoulder[1] + dy];
    };
    if (m.motion === "thrust") {
      const side = turnUp(0, 5, p.aim);
      const [a, b] = [at(p.aim, 44), at(p.aim, m.reach + 6)];
      this.trail.poly([a[0] - side[0], a[1] - side[1], ...b, a[0] + side[0], a[1] + side[1]]).fill({ color: 0xf4ead2, alpha: 0.4 * fade });
      return;
    }
    // 先ほどまで武器があった角度から今の角度まで、後ろほど細い三日月を描く
    const tail = Math.min(100, 100 * Math.min(1, (t - m.from) / (m.to - m.from) + 0.1));
    const outer: number[] = [], inner: number[] = [];
    for (let i = 0; i <= 10; i++) {
      const deg = (s.arm + s.weapon) / 2 + (tail * i) / 10;
      outer.push(...at(deg, m.reach));
      inner.unshift(...at(deg, m.reach - 20 * (1 - i / 10) - 1));
    }
    this.trail.poly([...outer, ...inner]).fill({ color: 0xf4ead2, alpha: 0.42 * fade });
  }

  /** 捨てた弾倉が落ちて、床で消える */
  private fallMagazine(dt: number): void {
    const d = this.drop;
    this.dropped.visible = d !== null;
    if (!d) return;
    d.time += dt;
    d.vy += 900 * dt;
    d.y = Math.min(d.floor, d.y + d.vy * dt);
    this.put(this.dropped, `${SUIT}-MAG`, [Math.round(d.x), Math.round(d.y)], d.y < d.floor ? d.time * 300 : 90);
    this.dropped.alpha = Math.min(1, (1.4 - d.time) * 3);
    if (d.time > 1.4) this.drop = null;
  }

  get rendererName(): string {
    return this.app.renderer.name;
  }
}
