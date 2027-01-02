import type { Texture } from "pixi.js";
import { Container, Graphics, Sprite, Text } from "pixi.js";
import type { Enemy } from "../core/sim/enemy";
import { aimRing, ask, bang, foeBar, web } from "./scrawl";
import { LOCK_SEC, NEST_LOCK, aimPoint, aimTilt, buried, raging, muzzleOf, weakRect } from "../core/sim/enemy";
import { TILE } from "../core/sim/tilemap";
import type { World } from "../core/sim/world";
import { FOE_DENSITY, FOE_FRAMES, LIFT, ROTORS, WHEELS, birdFrame, dogFrame, droneFrame, droneTilt, hasFoeArt, lurkFrame, mudFrame, raiderFrame, sorterFrame } from "./foe-pose";

/** ドロハミが潜ったとき、体が沈む深さ */
const MUD_DEEP = 31;

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** 敵の表示。素材のない敵は、動きと弱点が分かる仮の図形で描く。 */
export class FoeView {
  readonly root = new Container();
  private readonly shapes = new Graphics();
  private readonly labels = new Map<Enemy, Text>();
  private readonly sprites = new Map<Enemy, { box: Container; legs: Sprite; body: Sprite; flash: Sprite; blades: Sprite[]; soil: Graphics | null }>();
  private readonly art = new Container();
  /** 収集車。残骸になっても同じ絵を使い続ける */
  /** 糸に掛かった、死んだドローン */
  private readonly husk = new Sprite();
  private truck: { box: Container; body: Sprite; flash: Sprite; wheels: Sprite[] } | null = null;
  private nest: { box: Container; body: Sprite; flash: Sprite } | null = null;
  /** 「ID.コマ番号」の絵 */
  readonly textures = new Map<string, Texture>();

  constructor() {
    this.root.addChild(this.art, this.husk, this.shapes);
  }

  render(world: World, alpha: number): void {
    const g = this.shapes.clear();
    for (const [e, label] of this.labels) if (!world.enemies.includes(e)) {
      label.destroy();
      this.labels.delete(e);
    }
    for (const [e, s] of this.sprites) if (!world.enemies.includes(e)) {
      s.box.destroy({ children: true });
      this.sprites.delete(e);
    }
    for (const w of world.webs) web(g, w.x, w.y);
    this.drawHusk(world, g);
    this.drawTruck(world, alpha, g);
    this.drawNest(world, alpha, g);
    for (const e of world.enemies) {
      if (e.def.boss) continue;
      const x = Math.round(lerp(e.prevX, e.x, alpha));
      const y = Math.round(lerp(e.prevY, e.y, alpha));
      const warn = e.state === "windup" && e.def.ai !== "bird"; // 鳥は襲わないので、危険の印を出さない
      const art = hasFoeArt(e.id) && this.textures.size > 0;
      const top = art ? (FOE_FRAMES[`${e.id}.0`]?.[5] ?? 0) / FOE_DENSITY + (LIFT[e.id] ?? 0) : e.h;
      const w = weakRect(e);
      if (e.def.ai === "lurk" && !e.up && (e.state === "attack" || e.state === "chase")) g.moveTo(e.homeX, e.homeY - e.h).lineTo(x - 30 * e.facing, y - 34).stroke({ width: 1.4, color: 0xd9dcd6, alpha: 0.7 });
      if (art) {
        if (e.def.ai === "drone" || e.def.ai === "raider") this.beam(g, e, x, y, world);
        this.picture(e, x, y, warn, world.time);
      }
      else {
        const color = e.flash > 0 ? 0xffffff : warn ? 0xc9743a : e.def.ai === "dog" ? 0x6d5b49 : 0x5d6a70;
        const line = { width: 2, color: warn ? 0xffd27a : 0x24211d };
        if (e.def.ai === "dog") this.dog(g, e, x, y, color, line);
        else this.drone(g, e, x, y, color, line, world);
        g.roundRect(w.x0 - e.x + x + 6, w.y0 - e.y + y + 6, w.x1 - w.x0 - 12, w.y1 - w.y0 - 12, 5).fill({ color: 0xe8b04c, alpha: 0.75 });
      }
      if (e.hp < e.def.hp && !buried(e)) foeBar(g, x, e.up ? y + 10 : y - top - 16, e.hp / e.def.hp);
      const at = e.up ? y + 24 : y - top - 43; // 天井の敵の印は、体の下に出す
      if (warn) bang(g, x, at, 23);
      else if (e.baited) ask(g, x, at, 23);
      if (world.target === e) aimRing(g, x, e.up ? y - e.h / 2 : y - top / 2, e.w / 2 + (art ? 18 : 6), top / 2 + 6);
      if (art) continue;

      let label = this.labels.get(e);
      if (!label) {
        label = new Text({ text: e.id, resolution: 4, style: { fontFamily: "monospace", fontSize: 9, fill: 0xd8d4c4 } });
        label.anchor.set(0.5, 0);
        this.labels.set(e, label);
        this.root.addChild(label);
      }
      label.position.set(x, y + 3);
    }
  }

  private picture(e: Enemy, x: number, y: number, warn: boolean, time: number): void {
    let s = this.sprites.get(e);
    if (!s) {
      s = { box: new Container(), legs: new Sprite(), body: new Sprite(), flash: new Sprite(), blades: ROTORS[e.id] ? [new Sprite(), new Sprite()] : [], soil: null };
      if (e.def.ai === "mud") { // 床より下の体を隠し、泥に潜ったように見せる
        s.soil = new Graphics().rect(-100, -140, 200, 140).fill(0xffffff);
        s.box.addChild(s.soil);
      }
      s.flash.blendMode = "add"; // 当たった瞬間だけ、同じ絵を重ねて明るくする
      s.box.addChild(...s.blades, s.legs, s.body, s.flash);
      this.art.addChild(s.box);
      this.sprites.set(e, s);
    }
    const drone = e.def.ai === "drone";
    const raider = e.def.ai === "raider";
    const n = drone ? droneFrame(e) : raider ? raiderFrame(e) : e.def.ai === "mud" ? mudFrame(e) : e.def.ai === "bird" ? birdFrame(e) : e.def.ai === "lurk" ? lurkFrame(e) : e.def.ai === "sorter" ? sorterFrame(e) : dogFrame(e);
    const bent = raider && n >= 6; // 構えている間は、腰から上だけを狙いに合わせて傾ける
    const [px, py] = (bent && e.def.pivot) || [0, 0];
    const tilt = bent ? aimTilt(e) * (e.state === "windup" ? Math.min(1, e.time / 0.18) : 1) : 0;
    s.box.position.set(x, y - (LIFT[e.id] ?? 0));
    // 向きを変える間は、横幅を縮めて回り込むように見せる
    s.box.scale.set(e.facing * (e.def.ai === "sorter" && e.turn > 0 && e.turn < 0.25 ? 0.25 + e.turn * 3 : 1), e.up ? -1 : 1);
    if (e.up) s.box.position.y = y - e.h;
    s.box.rotation = drone ? (droneTilt(e) * e.facing * Math.PI) / 180 : 0;
    s.legs.visible = bent;
    if (bent) this.place(s.legs, `${e.id}.${n}.low`);
    for (const p of [s.body, s.flash]) {
      this.place(p, `${e.id}.${n}${bent ? ".up" : ""}`);
      p.pivot.x += px * FOE_DENSITY;
      p.pivot.y += py * FOE_DENSITY;
      p.position.set(px, py + Math.round(e.sunk * MUD_DEEP));
      if (s.soil) p.mask = s.soil;
      p.rotation = (tilt * Math.PI) / 180;
    }
    s.body.tint = s.legs.tint = warn && !drone && !raider ? 0xffc890 : e.def.tint ?? (e.up ? 0xb9b2aa : 0xffffff); // 天井では、暗がりに少し溶けこませる
    s.flash.visible = e.flash > 0;
    const hub = ROTORS[e.id]?.[n];
    if (hub) s.blades.forEach((b, i) => {
      this.place(b, `${e.id}.rotor`);
      b.position.set(hub[0], hub[1]);
      b.rotation = (-hub[2] * Math.PI) / 180;
      // 回る羽根を横から見た幅。残像を1枚重ねて、なめらかに見せる
      b.scale.x = i ? Math.cos(time * 38) / FOE_DENSITY : 1 / FOE_DENSITY;
      b.alpha = i ? 1 : 0.3;
    });
  }

  /** 収集車。走ると車輪が回り、止まると運転席が前へ倒れる。倒した後は黒ずんだ残骸になる */
  private drawHusk(world: World, g: Graphics): void {
    const at = world.map.room.husk, texture = this.textures.get("EN-R1-02.0"), f = FOE_FRAMES["EN-R1-02.0"];
    this.husk.visible = !!at;
    if (!at || !texture || !f) return;
    const x = (at[0] + 0.5) * TILE, top = at[1] * TILE, y = top + 104, sway = Math.sin(world.time * 0.8) * 0.05;
    web(g, x, top);
    for (const dx of [-30, -11, 9, 31]) g.moveTo(x + dx * 1.5, top).lineTo(x + dx, y - 26 + Math.abs(dx) * 0.2);
    g.stroke({ width: 1.3, color: 0xdfe2dc, alpha: 0.6 });
    this.husk.texture = texture;
    this.husk.pivot.set(f[4], f[5]);
    this.husk.position.set(x, y);
    this.husk.scale.set(1 / FOE_DENSITY);
    this.husk.rotation = 0.34 + sway;
    this.husk.tint = 0x8d8a84;
    // 切れかけの電灯。この光に飛びついたと分かるように、ときどき点く
    const lit = Math.sin(world.time * 2.1) > 0.2 && Math.sin(world.time * 31) > -0.4 ? 1 : 0.15;
    for (const [r, a] of [[24, 0.07], [12, 0.16], [4, 0.7]] as const) g.circle(x + 24, y - 12, r).fill({ color: 0xffb45e, alpha: a * lit });
  }

  private drawTruck(world: World, alpha: number, g: Graphics): void {
    const e = world.enemies.find((o) => o.def.ai === "truck"), wreck = world.wreck?.id === "BO-R1-A" ? world.wreck : null;
    const on = (e ?? wreck) && this.textures.size > 0;
    if (this.truck) this.truck.box.visible = !!on;
    if (!on) return;
    if (!this.truck) {
      this.truck = { box: new Container(), body: new Sprite(), flash: new Sprite(), wheels: [new Sprite(), new Sprite()] };
      this.truck.flash.blendMode = "add";
      this.truck.box.addChild(this.truck.body, this.truck.flash, ...this.truck.wheels);
      this.art.addChildAt(this.truck.box, 0);
    }
    const s = this.truck, t = world.time, id = "BO-R1-A";
    const x = e ? lerp(e.prevX, e.x, alpha) : wreck?.x ?? 0, y = e ? lerp(e.prevY, e.y, alpha) : wreck?.y ?? 0;
    const facing = e?.facing ?? wreck?.facing ?? 1, ramming = e?.state === "attack" && e.act === "ram", warn = e?.state === "windup";
    const open = !e || e.open;
    // エンジンの震え。踏み込む前は大きく、眠っているときは止まる
    const shake = !e || e.state === "idle" || e.open ? 0 : warn ? 1.3 : ramming ? 1 : 0.5;
    s.box.position.set(Math.round(x), Math.round(y));
    // 向きを変える間は、横幅を縮めて回り込むように見せる
    s.box.scale.x = facing * (e && e.turn > 0 ? Math.max(0.22, Math.abs(1 - e.turn * 4)) : 1);
    const pitch = ramming ? -0.012 : warn && e.act === "ram" && e.time > e.def.windup * 0.6 ? 0.014 : 0;
    const settle = open && e ? Math.max(0, 0.25 - e.time) * 0.12 : 0;
    for (const p of [s.body, s.flash]) {
      this.place(p, `${id}.${open ? 1 : 0}`);
      p.position.set(0, Math.sin(t * 46) * shake);
      p.rotation = pitch + settle;
    }
    s.wheels.forEach((w, i) => {
      const hub = WHEELS[id][i];
      if (!hub) return;
      this.place(w, `${id}.wheel`);
      w.position.set(hub[0], hub[1]);
      w.rotation = (x * facing) / WHEELS.radius;
      w.tint = e ? 0xffffff : 0x6a625c;
    });
    s.body.tint = e ? (raging(e) ? 0xe4d2c6 : 0xffffff) : 0x6a625c;
    s.flash.visible = !!e && e.flash > 0;
    s.flash.alpha = open ? 0.34 : 0.14; // 硬い所に当たったときは、光り方も弱い
    if (!e) return;
    if (warn) bang(g, x + facing * 130, y - 230, 36);
    if (world.target !== e) return;
    const at = aimPoint(e);
    if (e.open) aimRing(g, x + at.x - e.x, at.y, 46, 46);
    else aimRing(g, x, y - e.h / 2, e.w / 2 + 6, e.h / 2 + 10);
  }

  /** タナヌシ。天井から糸で降り、跳ぶときは体を傾ける。刺さっている間は、腹を上げた絵になる */
  private drawNest(world: World, alpha: number, g: Graphics): void {
    const e = world.enemies.find((o) => o.def.ai === "nest"), id = "BO-R3-A", wreck = world.wreck?.id === id ? world.wreck : null;
    const on = (e ?? wreck) && this.textures.size > 0;
    if (this.nest) this.nest.box.visible = !!on;
    if (!on) return;
    if (!this.nest) {
      this.nest = { box: new Container(), body: new Sprite(), flash: new Sprite() };
      this.nest.flash.blendMode = "add";
      this.nest.box.addChild(this.nest.body, this.nest.flash);
      this.art.addChildAt(this.nest.box, 0);
    }
    const s = this.nest, t = world.time, open = !e || e.open;
    const x = e ? lerp(e.prevX, e.x, alpha) : wreck?.x ?? 0, y = e ? lerp(e.prevY, e.y, alpha) : wreck?.y ?? 0, facing = e?.facing ?? wreck?.facing ?? 1;
    const warn = e?.state === "windup", air = !!e && !e.up && !e.grounded, walk = e?.state === "chase" && Math.abs(e.vx) > 5;
    s.box.position.set(Math.round(x), Math.round(e?.up ? y - e.h : y));
    s.box.scale.set(facing * (e && e.turn > 0 ? Math.max(0.22, Math.abs(1 - e.turn * 6.6)) : 1), e?.up ? -1 : 1);
    // 跳ぶ前は身を沈めて震え、跳んでいる間は進む向きへ傾き、着いた瞬間はつぶれる
    const crouch = warn && !e.up ? Math.min(1, e.time / 0.3) : 0, land = e?.state === "recover" && e.act !== "throw" ? Math.max(0, 0.16 - e.time) * 1.1 : 0;
    const rear = warn && e.act !== "ram" ? -0.1 * crouch : 0;
    const lean = air ? Math.max(-0.2, Math.min(0.24, e.vy / 3600)) : walk ? Math.sin(x * 0.07) * 0.014 : 0;
    const struggle = open && e ? Math.sin(t * 23) * 0.008 * Math.min(1, e.time * 2) : 0;
    for (const p of [s.body, s.flash]) {
      this.place(p, `${id}.${open ? 1 : 0}`);
      p.scale.y *= 1 - crouch * 0.07 - land + Math.sin(t * 2.2) * 0.006;
      p.position.set(crouch * Math.sin(t * 52) * 1.2, walk ? -Math.abs(Math.sin(x * 0.07)) * 3 : 0);
      p.rotation = lean + rear + struggle;
    }
    s.body.tint = e ? (e.up ? 0x8f8a84 : warn ? 0xffdcb8 : raging(e) ? 0xf0d0c0 : 0xffffff) : 0x6a625c;
    s.flash.visible = !!e && e.flash > 0;
    s.flash.alpha = open ? 0.34 : 0.14;
    if (!e) return;
    const top = y - e.h;
    if (!e.up && (e.acts === 0 && e.state === "attack")) for (const dx of [-60, 40]) g.moveTo(x + dx * 0.7, e.homeY - e.h).lineTo(x + dx, top).stroke({ width: 1.6, color: 0xdfe2dc, alpha: 0.7 });
    if (e.act !== "throw" && (warn || e.state === "attack")) { // 跳ぶ先の床に落ちる影。狙いが決まると濃くなる
      const at = e.act === "break" ? { x: e.x, y: world.map.floorBelow(e.x, e.y - 1) } : e.goal, set = e.state === "attack" || e.time > e.def.windup - NEST_LOCK;
      g.ellipse(at.x, at.y + 1, e.w / 2 + 6, 12).fill({ color: 0x0c0806, alpha: set ? 0.7 : 0.4 });
      g.ellipse(at.x, at.y + 1, e.w / 2 + 6, 12).stroke({ width: 2.6, color: 0xd8553a, alpha: set ? 0.9 : 0.4 });
    }
    if (warn && !e.up) bang(g, x + facing * 168, y - 196, 36);
    if (world.target !== e) return;
    const at = aimPoint(e);
    if (e.open) aimRing(g, x + at.x - e.x, at.y, 58, 46);
    else aimRing(g, x, y - e.h / 2, e.w / 2 + 6, e.h / 2 + 14);
  }

  private place(p: Sprite, name: string): void {
    const f = FOE_FRAMES[name];
    const texture = this.textures.get(name);
    if (!f || !texture) return;
    p.texture = texture;
    p.pivot.set(f[4], f[5]);
    p.scale.set(1 / FOE_DENSITY);
  }

  private dog(g: Graphics, e: Enemy, x: number, y: number, color: number, line: { width: number; color: number }): void {
    const f = e.facing;
    const low = e.state === "windup" ? 10 : 0; // 飛びかかる前に身を低くする
    const run = e.state === "attack" ? 1.2 : Math.abs(e.vx) > 5 && e.grounded ? Math.sin(e.x * 0.09) : 0;
    for (const [lx, s] of [[-26, 1], [-18, -1], [16, -1], [24, 1]] as const)
      g.moveTo(x + lx * f, y - 26 + low).lineTo(x + (lx + run * s * 12) * f, y - 2).stroke({ width: 7, color, cap: "round" });
    g.moveTo(x - 32 * f, y - 40 + low).lineTo(x - 44 * f, y - 52 + low).stroke({ width: 5, color, cap: "round" });
    g.roundRect(x - 34, y - 46 + low, 68, 24, 10).fill(color).stroke(line);
    g.roundRect(f === 1 ? x + 18 : x - 52, y - 58 + low, 34, 26, 8).fill(color).stroke(line);
    const mouth = e.state === "attack" ? 9 : 4;
    g.rect(f === 1 ? x + 34 : x - 52, y - 38 + low, 18, mouth).fill(0x7a2f26);
    g.circle(x + 40 * f, y - 48 + low, 3).fill(0xffe9b0);
  }

  private drone(g: Graphics, e: Enemy, x: number, y: number, color: number, line: { width: number; color: number }, world: World): void {
    const f = e.facing;
    const spin = Math.abs(Math.sin(world.time * 40)) * 26 + 6;
    g.moveTo(x - spin, y - 46).lineTo(x + spin, y - 46).stroke({ width: 3, color: 0xb9b6a8 });
    g.rect(x - 2, y - 46, 4, 8).fill(color);
    g.roundRect(x - 26, y - 38, 52, 28, 9).fill(color).stroke(line);
    g.moveTo(x - 10 * f, y - 10).quadraticCurveTo(x - 16 * f, y + 4, x - 8 * f + Math.sin(world.time * 5) * 4, y + 12).stroke({ width: 2, color: 0x3a3a36 });
    this.beam(g, e, x, y, world);
  }

  private beam(g: Graphics, e: Enemy, x: number, y: number, world: World): void {
    if (e.state !== "windup") return;
    // 狙っている線。固定されたら太くなり、そのあと弾が飛ぶ
    const locked = e.time >= e.def.windup - LOCK_SEC;
    const from = e.def.muzzle ? muzzleOf(e) : { x: e.x, y: e.y - e.h / 2 };
    const sx = x + from.x - e.x, cy = y + from.y - e.y;
    const end = world.map.raycast(sx, cy, sx + e.aimX * 420, cy + e.aimY * 420) ?? { x: sx + e.aimX * 420, y: cy + e.aimY * 420 };
    g.moveTo(sx, cy).lineTo(end.x, end.y).stroke({ width: locked ? 3 : 1, color: 0xff6b4a, alpha: locked ? 0.9 : 0.55 });
  }
}
