import type { Texture } from "pixi.js";
import { Container, Graphics, Sprite } from "pixi.js";
import { TILE } from "../core/sim/tilemap";
import type { World } from "../core/sim/world";
import { FOE_DENSITY, FOE_FRAMES } from "./foe-pose";

interface Bug { id: string; x0: number; x1: number; x: number; y: number; dir: 1 | -1; /** 次に動くまでの時間 */ wait: number; /** 滑る・跳ねる残り時間 */ move: number; hop: boolean; seed: number; sprite: Sprite }

/** 主人公がこの距離まで来ると、跳ねて離れる */
const SHY = 74;
const HOP_SEC = 0.42, GLIDE_SEC = 0.5;

/** 環境の生き物（ミズアカリ）。見た目だけで、ゲームの進み方には関わらない */
export class LifeView {
  readonly root = new Container();
  private readonly glow = new Graphics();
  private readonly bugs: Bug[] = [];
  private world: World | null = null;
  private time = 0;

  constructor(private readonly textures: Map<string, Texture>) {
    this.glow.blendMode = "add";
    this.root.addChild(this.glow);
  }

  /** いる位置（確認用） */
  get places(): { x: number; y: number }[] {
    return this.bugs.map(({ x, y }) => ({ x, y }));
  }

  render(world: World): void {
    if (world !== this.world) this.fill(world);
    const dt = Math.min(0.1, Math.max(0, world.time - this.time)), p = world.player;
    this.time = world.time;
    this.glow.clear();
    for (const b of this.bugs) {
      const top = world.map.room.water?.find((w) => b.x0 >= w.at[0] * TILE && b.x1 <= (w.at[1] + 1) * TILE);
      b.y = top ? world.map.top(top) + 2 : b.y;
      const near = Math.abs(p.x - b.x) < SHY && Math.abs(p.y - b.y) < 90 && Math.abs(p.vx) > 20;
      if (b.move > 0) b.move = Math.max(0, b.move - dt);
      else if (near || (b.wait -= dt) < 0) {
        b.hop = near;
        b.move = near ? HOP_SEC : GLIDE_SEC;
        b.wait = 1.4 + ((b.seed * 7 + world.time * 3) % 3);
        b.dir = near ? (p.x < b.x ? 1 : -1) : Math.sin(world.time * 5 + b.seed) > 0 ? 1 : -1;
        if (b.x + b.dir * 60 < b.x0 || b.x + b.dir * 60 > b.x1) b.dir = b.dir === 1 ? -1 : 1;
      }
      const k = b.move > 0 ? 1 - b.move / (b.hop ? HOP_SEC : GLIDE_SEC) : 0;
      if (b.move > 0) b.x = Math.max(b.x0, Math.min(b.x1, b.x + b.dir * dt * (b.hop ? 170 : 75 * (1 - k))));
      const up = b.move > 0 && b.hop ? Math.sin(k * Math.PI) * 22 : 0;
      // 光は、ゆっくり明滅する
      const light = 0.5 + 0.5 * Math.sin(world.time * 1.5 + b.seed * 2.3);
      const n = b.move > 0 ? (b.hop ? 6 : 4) + (k > 0.5 ? 1 : 0) : Math.min(3, Math.floor(light * 4));
      const f = FOE_FRAMES[`${b.id}.${n}`], texture = this.textures.get(`${b.id}.${n}`);
      if (f && texture) {
        b.sprite.texture = texture;
        b.sprite.pivot.set(f[4], f[5]);
      }
      b.sprite.position.set(Math.round(b.x), b.y - up);
      b.sprite.scale.set(b.dir / FOE_DENSITY, 1 / FOE_DENSITY);
      const on = 0.35 + light * 0.65, gx = b.x, gy = b.y - up - 13;
      for (const [r, a] of [[26, 0.05], [15, 0.09], [7, 0.2]] as const) this.glow.circle(gx, gy, r).fill({ color: 0x4fd6c4, alpha: a * on });
      this.glow.ellipse(gx, b.y + 2, 30, 3).fill({ color: 0x4fd6c4, alpha: 0.16 * on }); // 水面への照り返し
    }
  }

  private fill(world: World): void {
    for (const b of this.bugs.splice(0)) b.sprite.destroy();
    this.world = world;
    this.time = world.time;
    for (const l of world.map.room.life ?? []) for (let i = 0; i < l.n; i++) {
      const x0 = (l.at[0] + 0.5) * TILE, x1 = (l.at[1] + 0.5) * TILE, sprite = new Sprite();
      this.root.addChild(sprite);
      this.bugs.push({ id: l.id, x0, x1, x: x0 + ((x1 - x0) * (i + 0.5)) / l.n, y: 0, dir: i % 2 ? 1 : -1, wait: 0.5 + i * 0.8, move: 0, hop: false, seed: i * 1.7 + l.at[0], sprite });
    }
  }
}
