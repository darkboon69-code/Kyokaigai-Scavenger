import "pixi.js/unsafe-eval";
import { Application, Container, Graphics, Rectangle, Sprite, Texture } from "pixi.js";
import atlas from "../../assets/player.json";
import manifest from "../data/assets.json";
import type { World } from "../core/sim/world";
import { TILE } from "../core/sim/tilemap";
import type { ViewSize } from "../core/view";
import { VIEW_H } from "../core/view";
import { loadBitmap } from "../platform/assets";
import { angleIndex, choosePose } from "./pose";

type Frame = [x: number, y: number, w: number, h: number, ax: number, ay: number];
const FRAMES = atlas.frames as unknown as Record<string, Frame>;
const SHOULDER = atlas.shoulder as Record<string, number>;
const SUIT = "PL-A0";
const WEAPON = "W-HG-1";
const SIZES = new Map(manifest.map((a) => [a.id, a.size as [number, number]]));

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export class GameView {
  private readonly app = new Application();
  private readonly textures = new Map<string, Texture>();
  private readonly back = new Container();
  private readonly world = new Container();
  private readonly hero = new Container();
  private readonly shots = new Graphics();
  private readonly parts = {
    far: new Sprite(), body: new Sprite(), gun: new Sprite(), near: new Sprite(),
  };
  private width = 640;
  private camX = 0;
  private camY = 0;
  readonly missing = new Set<string>();

  async init(canvas: HTMLCanvasElement): Promise<void> {
    await this.app.init({
      canvas, width: 640, height: VIEW_H, resolution: 1, autoDensity: false, antialias: false,
      autoStart: false, preference: "webgl", background: 0x14171a, roundPixels: true, eventMode: "none",
    });
    this.app.ticker.stop();
    const player = await loadBitmap("player.webp");
    if (player) {
      const source = Texture.from(player).source;
      source.scaleMode = "nearest";
      for (const [name, [x, y, w, h]] of Object.entries(FRAMES))
        this.textures.set(name, new Texture({ source, frame: new Rectangle(x, y, w, h) }));
    }
    const bg = await loadBitmap("bg-test.webp");
    if (bg) {
      const tex = Texture.from(bg);
      tex.source.scaleMode = "nearest";
      this.textures.set("bg-test", tex);
    }
    this.app.stage.addChild(this.back, this.world);
    this.hero.addChild(this.parts.far, this.parts.body, this.parts.gun, this.parts.near);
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
    for (const c of [this.back, this.world]) c.removeChildren();
    const map = world.map;
    const bg = this.textures.get("bg-test");
    if (bg) for (let i = 0; i < 3; i++) {
      const s = new Sprite(bg);
      const flip = i % 2 === 1; // 左右反転を交互に並べ、継ぎ目を目立たなくする
      s.scale.x = flip ? -1 : 1;
      s.x = i * bg.width + (flip ? bg.width : 0);
      this.back.addChild(s);
    }
    const ground = this.texture("TL-R1-GND");
    const cells = new Map<string, Texture>();
    const edges = new Graphics();
    for (let r = 0; r < map.rows; r++) for (let c = 0; c < map.cols; c++) {
      const kind = map.tile(c, r);
      if (kind === "#") {
        const cx = c % 8;
        const cy = r % 8;
        const key = `${cx},${cy}`;
        const tex = cells.get(key) ?? new Texture({ source: ground.source, frame: new Rectangle(cx * TILE, cy * TILE, TILE, TILE) });
        cells.set(key, tex);
        const s = new Sprite(tex);
        s.position.set(c * TILE, r * TILE);
        this.world.addChild(s);
        if (map.tile(c, r - 1) !== "#") edges.rect(c * TILE, r * TILE, TILE, 3).fill(0x9aa197);
      } else if (kind === "=") edges.rect(c * TILE, r * TILE, TILE, 6).fill(0x8c5a3a).rect(c * TILE, r * TILE, TILE, 2).fill(0xc08a5a);
    }
    this.world.addChild(edges, this.hero, this.shots);
    this.camX = NaN;
  }

  render(world: World, alpha: number, dt: number): void {
    const p = world.player;
    const px = lerp(p.prevX, p.x, alpha);
    const py = lerp(p.prevY, p.y, alpha);
    this.shots.clear();
    this.follow(world, px, py, dt);
    this.drawHero(world, Math.round(px), Math.round(py));

    for (const b of world.bullets) {
      const x = lerp(b.prevX, b.x, alpha);
      const y = lerp(b.prevY, b.y, alpha);
      const n = Math.hypot(b.vx, b.vy);
      this.shots.moveTo(x - (b.vx / n) * 10, y - (b.vy / n) * 10).lineTo(x, y).stroke({ width: 2, color: 0xffe0a0 });
    }
    for (const s of world.sparks) this.shots.circle(Math.round(s.x), Math.round(s.y), 2 + (0.15 - s.time) * 40).fill({ color: 0xf2b45a, alpha: s.time / 0.15 });
    this.app.render();
  }

  private follow(world: World, px: number, py: number, dt: number): void {
    const maxX = Math.max(0, world.map.width - this.width);
    const maxY = Math.max(0, world.map.height - VIEW_H);
    const tx = Math.max(0, Math.min(maxX, px + world.player.facing * 60 - this.width / 2));
    const ty = Math.max(0, Math.min(maxY, py - 235));
    if (Number.isNaN(this.camX)) {
      this.camX = tx;
      this.camY = ty;
    }
    const k = 1 - Math.exp(-dt * 5);
    this.camX += (tx - this.camX) * k;
    this.camY += (ty - this.camY) * k;
    const x = Math.round(this.camX);
    const y = Math.round(this.camY);
    this.world.position.set(-x, -y);
    this.back.position.set(-Math.round(x * 0.15), -Math.round(y * 0.6));
  }

  private put(sprite: Sprite, name: string, x: number, y: number): void {
    const f = FRAMES[name];
    sprite.texture = this.texture(name);
    sprite.position.set(Math.round(x) - (f?.[4] ?? 0), Math.round(y) - (f?.[5] ?? 0));
  }

  private drawHero(world: World, x: number, y: number): void {
    const p = world.player;
    const suit = atlas.suits[SUIT];
    const weapon = atlas.weapons[WEAPON];
    const pose = choosePose(world, suit.runMs, suit.runAir);
    this.hero.position.set(x, y - pose.air);
    this.hero.scale.x = p.facing;
    this.put(this.parts.body, `${SUIT}-${pose.frame}`, 0, 0);
    this.parts.body.alpha = world.invincible ? 0.75 : 1;
    for (const part of [this.parts.far, this.parts.gun, this.parts.near]) part.visible = pose.arms;
    if (!pose.arms) return;

    const i = angleIndex(p.aim);
    const rad = ((i - 8) * 11.25 * Math.PI) / 180;
    const turn = (dx: number, dy: number): [number, number] => [dx * Math.cos(rad) + dy * Math.sin(rad), dy * Math.cos(rad) - dx * Math.sin(rad)];
    const sy = -(SHOULDER[`${SUIT}-${pose.frame}`] ?? 54);
    const recoil = p.flashTime > 0 ? -2 : 0;
    const hand = suit.hand.near1 as [number, number];
    const [hx, hy] = turn(hand[0] + recoil, hand[1]);
    this.put(this.parts.far, `${SUIT}-ARM.${weapon.far}@${i}`, suit.farOffset, sy);
    this.put(this.parts.gun, `${WEAPON}@${i}`, hx, sy + hy);
    this.put(this.parts.near, `${SUIT}-ARM.${weapon.near}@${i}`, 0, sy);
    if (p.flashTime > 0) {
      const m = weapon.muzzle as [number, number];
      const [mx, my] = turn(hand[0] + m[0] + 4, hand[1] + m[1]);
      this.shots.circle(x + mx * p.facing, y - pose.air + sy + my, 6).fill(0xf2b45a);
      this.shots.circle(x + mx * p.facing, y - pose.air + sy + my, 3).fill(0xfff6d8);
    }
  }

  get rendererName(): string {
    return this.app.renderer.name;
  }
}
