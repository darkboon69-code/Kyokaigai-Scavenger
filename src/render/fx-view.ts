import type { Texture } from "pixi.js";
import { Container, Graphics, Sprite } from "pixi.js";
import atlas from "../../assets/fx.json";
import { exposed, muzzleOf, raging } from "../core/sim/enemy";
import { TILE } from "../core/sim/tilemap";
import type { Spark, World } from "../core/sim/world";
import { itemCell, ITEMS } from "../ui/icons";

type Frame = [x: number, y: number, w: number, h: number, ax: number, ay: number];
export const FX_FRAMES = atlas.frames as unknown as Record<string, Frame>;

/** 火花の種類ごとの絵、大きさ、消えるまでの時間 */
const LOOK: Record<Exclude<Spark["kind"], "splash">, [frame: string, scale: number, life: number]> = {
  wall: ["spark", 0.8, 0.15], hit: ["dust", 0.42, 0.15], weak: ["spark", 1.5, 0.15], dead: ["dust", 1.15, 0.35], pick: ["glint", 1.6, 0.35], puff: ["dust", 0.75, 0.4], boom: ["boom", 1.5, 0.8], blast: ["boom", 0.75, 0.5],
};
/** 収集車が投げるくず */
const SCRAP = ["itm_can", "itm_faucet", "itm_wrench", "itm_clock", "itm_battery"];
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** 弾、火花、銃口の光、落ちている品。絵は毎回並べ直し、余った分は隠す。 */
export class FxView {
  readonly items = new Container();
  readonly root = new Container();
  /** 床に落ちる影 */
  readonly shade = new Graphics();
  readonly textures = new Map<string, Texture>();
  readonly icons: Texture[] = [];
  /** 天井から落ちてくる荷 */
  pallet: Texture | null = null;
  private readonly used = new Map<Container, number>();

  begin(): void {
    for (const c of [this.items, this.root]) this.used.set(c, 0);
  }

  end(): void {
    for (const [c, n] of this.used) for (let i = n; i < c.children.length; i++) (c.children[i] as Sprite).visible = false;
  }

  private next(layer: Container, tex: Texture): Sprite {
    const n = this.used.get(layer) ?? 0;
    this.used.set(layer, n + 1);
    const s = (layer.children[n] as Sprite | undefined) ?? layer.addChild(new Sprite());
    s.texture = tex;
    s.visible = true;
    s.alpha = 1;
    s.rotation = 0;
    s.tint = 0xffffff;
    return s;
  }

  put(name: string, x: number, y: number, scale = 1, rotation = 0, flip = 1, layer = this.root): Sprite | null {
    const tex = this.textures.get(name);
    const f = FX_FRAMES[name];
    if (!tex || !f) return null;
    const s = this.next(layer, tex);
    s.pivot.set(f[4], f[5]);
    s.position.set(x, y);
    s.scale.set((scale * flip) / atlas.density, scale / atlas.density);
    s.rotation = rotation;
    return s;
  }

  drawItems(world: World): void {
    this.shade.clear();
    for (const at of world.stocked && world.holding === null ? world.map.room.shelf?.at ?? [] : []) { // 取れる光り物のある棚
      const x = (at[0] + 0.5) * TILE, y = at[1] * TILE, k = (Math.sin(world.time * 5) + 1) / 2, n = itemCell(world.map.room.shelf?.item ?? ""), tex = n === null ? undefined : this.icons[n];
      if (world.map.inDrop(at[0], at[1] - 1) ? world.map.fallen : !world.map.fallen) continue;
      if (tex) {
        const s = this.next(this.items, tex);
        s.pivot.set(48, 84);
        s.position.set(x - 8, y - 44);
        s.scale.set(0.4);
      }
      const g = this.put("glint.0", x + 2, y - 64, 1 + k * 0.5, 0, 1, this.items);
      if (g) g.alpha = 0.4 + k * 0.6;
    }
    for (const d of world.drops) {
      const n = itemCell(d.item);
      const tex = n === null ? undefined : this.icons[n];
      const x = Math.round(d.x);
      const y = Math.round(d.y);
      const beat = world.time * 2.2 + d.x * 0.013; // 品ごとに光る時をずらす
      if (["relic", "unknown", "accessory"].includes(ITEMS[d.item]?.kind ?? "") && d.rest) {
        const p = this.put("pillar.0", x, y, 0.8, 0, 1, this.items);
        if (p) p.alpha = 0.55 + Math.sin(beat) * 0.12;
      }
      if (tex) {
        const s = this.next(this.items, tex);
        s.pivot.set(48, 84);
        s.position.set(x, y + 1);
        s.scale.set(world.near === d ? 0.48 : 0.42);
      }
      const glint = this.put("glint.0", x + 9, y - 26, 0.7, 0, 1, this.items);
      if (glint) glint.alpha = Math.max(0, Math.sin(beat * 1.4)) ** 3;
    }
  }

  /** 投げた光り物。回りながら飛び、止まると強く光る */
  drawLure(world: World): void {
    const l = world.lure, n = l && itemCell(l.item), tex = typeof n === "number" ? this.icons[n] : undefined;
    if (!l || !tex) return;
    const fade = l.time === null ? 1 : Math.min(1, l.time * 2), s = this.next(this.items, tex);
    s.pivot.set(48, 48);
    s.position.set(Math.round(l.x), Math.round(l.y - 11));
    s.scale.set(0.34);
    s.rotation = l.spin;
    s.alpha = fade;
    for (const [i, [dx, dy, size]] of ([[0, 14, 1.5], [10, 22, 0.9], [-9, 7, 0.8]] as const).entries()) {
      const g = this.put("glint.0", l.x + dx, l.y - dy, size, 0, 1, this.items);
      if (g) g.alpha = fade * (l.time === null ? 0.35 : Math.max(0, Math.sin(world.time * 7 + i * 2.1)) ** 2);
    }
  }

  /** 収集車の土ぼこり、湯気、煙 */
  private truckSmoke(world: World, alpha: number): void {
    const e = world.enemies.find((o) => o.def.ai === "truck"), wreck = world.wreck?.id === "BO-R1-A" ? world.wreck : null;
    const puff = (x: number, y: number, i: number, every: number, rise: number, scale: number, a: number): void => {
      const t = (world.time / every + i * 0.37) % 1;
      const s = this.put(`dust.${Math.min(3, Math.floor(t * 4))}`, x + Math.sin(i * 7 + world.time) * 8, y - t * rise, scale * (0.6 + t * 0.7), i);
      if (s) s.alpha = a * (1 - t);
    };
    if (wreck && !e) for (let i = 0; i < 3; i++) puff(wreck.x + wreck.facing * (118 + i * 9), wreck.y - 96, i, 2.4, 90, 1.1, 0.5);
    if (!e || e.state === "idle") return;
    const x = lerp(e.prevX, e.x, alpha), { y } = e, f = e.facing;
    if (exposed(e)) for (let i = 0; i < 4; i++) puff(x + f * (105 + i * 15), y - 100, i, 1.1, 80, 1, 0.75);
    else if (raging(e)) for (let i = 0; i < 2; i++) puff(x + f * 84, y - 130, i, 1.5, 70, 0.9, 0.5);
    if ((e.state === "attack" || e.state === "windup") && e.act === "ram") for (let i = 0; i < 4; i++) puff(x - f * (70 + i * 34), y - 6, i, 0.5, 26, e.state === "attack" ? 1.2 : 0.7, 0.8);
  }

  drawShots(world: World, alpha: number): void {
    const pellet = (world.tune.pellets ?? 1) > 1;
    for (const b of world.bullets) {
      if (b.wide) { // 落ちてくる荷と、床の影。近いほど影が濃い
        const x = lerp(b.prevX, b.x, alpha), y = lerp(b.prevY, b.y, alpha), floor = world.map.floorBelow(b.x, b.y), near = Math.max(0.5, 1 - (floor - y) / 460);
        this.shade.ellipse(x, floor + 1, b.wide + 10, 7).fill({ color: 0x0c0806, alpha: 0.65 * near }).ellipse(x, floor + 1, b.wide + 10, 7).stroke({ width: 2, color: 0xd8553a, alpha: 0.35 + near * 0.5 });
        if (!this.pallet) continue;
        const s = this.next(this.root, this.pallet);
        s.pivot.set(this.pallet.width / 2, this.pallet.height);
        s.position.set(x, y);
        s.scale.set((b.wide * 2.2) / this.pallet.width);
        s.rotation = Math.sin(y * 0.02) * 0.09;
        continue;
      }
      if (b.fall) { // 投げられたくず。回りながら飛ぶ
        const tex = this.icons[itemCell(SCRAP[Math.floor(Math.abs(b.vx)) % SCRAP.length] ?? "itm_can") ?? 0];
        if (!tex) continue;
        const s = this.next(this.root, tex);
        s.pivot.set(48, 48);
        s.position.set(lerp(b.prevX, b.x, alpha), lerp(b.prevY, b.y, alpha));
        s.scale.set(0.5);
        s.rotation = world.time * 9 * Math.sign(b.vx || 1);
        s.tint = 0xffb08a; // 拾える品と見分けられる色
        continue;
      }
      const x = lerp(b.prevX, b.x, alpha);
      const y = lerp(b.prevY, b.y, alpha);
      const s = this.put(b.hostile && !b.round ? "bolt.0" : "tracer.0", x + (b.hostile ? 8 : 4) * Math.sign(b.vx), y, b.round ? 1.6 : pellet ? 0.55 : world.tune.scope ? 1.9 : 1, Math.atan2(b.vy, b.vx));
      if (s && b.round) s.tint = 0xff9a6a; // 自分の弾と見分けられる色
    }
    for (const e of world.enemies) if (e.def.ai === "raider" && e.state === "attack" && e.time < 0.07) { // 人の敵の銃口の火
      const m = muzzleOf(e);
      this.put(`muzzle.${e.slot % 2}`, m.x - e.aimX * 10, m.y - e.aimY * 10 - 4, 1.1, Math.atan2(e.aimY, Math.abs(e.aimX)) * e.facing, e.facing);
    }
    this.truckSmoke(world, alpha);
    // 燃えている敵。銃口の炎の絵を上向きに立て、揺らす
    for (const e of world.enemies) if (e.burn > 0) for (let i = 0; i < 3; i++) {
      const wave = Math.sin(world.time * 17 + i * 2.1);
      const s = this.put(`muzzle.${(Math.floor(world.time * 12) + i) % 2}`, lerp(e.prevX, e.x, alpha) + (i - 1) * e.w * 0.26, lerp(e.prevY, e.y, alpha) - e.h * (0.36 + 0.16 * (i % 2)), 0.9 + wave * 0.1, -Math.PI / 2 + wave * 0.14);
      if (s) s.alpha = Math.min(1, e.burn * 2) * 0.9;
    }
    for (const s of world.sparks) {
      if (s.kind === "splash") continue; // 水しぶきは water-view が描く
      const [frame, scale, life] = LOOK[s.kind];
      if (s.time > life) continue; // まだ始まっていない
      const t = Math.min(0.999, Math.max(0, 1 - s.time / life));
      const name = this.textures.has(`${frame}.1`) ? `${frame}.${Math.floor(t * (this.textures.has(`${frame}.7`) ? 8 : 4))}` : `${frame}.0`;
      const sprite = this.put(name, Math.round(s.x), Math.round(s.y - (s.kind === "pick" ? t * 22 : 0)), scale, (s.x * 0.37) % 1);
      if (sprite && s.kind === "pick") sprite.alpha = 1 - t;
    }
  }
}
