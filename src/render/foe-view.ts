import type { Texture } from "pixi.js";
import { Container, Graphics, Sprite, Text } from "pixi.js";
import type { Enemy } from "../core/sim/enemy";
import { FX_FRAMES } from "./fx-view";
import { aimRing, ask, bang, foeBar, web } from "./scrawl";
import { BACK_LOCK, BACK_WIND, CLAW_REACH, LOCK_SEC, aimPoint, aimTilt, buried, raging, muzzleOf, weakRect } from "../core/sim/enemy";
import { TILE } from "../core/sim/tilemap";
import type { World } from "../core/sim/world";
import { FOE_DENSITY, FOE_FRAMES, LIFT, ROTORS, WHEELS, birdFrame, dogFrame, droneFrame, droneTilt, hasFoeArt, lurkFrame, mudFrame, raiderFrame, returnerFrame, RETURNER_DROP, sorterFrame } from "./foe-pose";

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
  private back: (Record<"body" | "flash" | "aura" | "haze" | "streak" | "rake", Sprite> & { box: Container; ghosts: Sprite[] }) | null = null;
  /** 「ID.コマ番号」の絵 */
  readonly textures = new Map<string, Texture>();

  constructor(/** 効果の絵 */ private readonly glow: Map<string, Texture>) {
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
    this.drawReturner(world, alpha, g);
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

  /** カエリビト。体の周りに遺物のオーラをまとい、走ると残像を引く。膝をつくとオーラが切れ、背中の結晶がむき出しになる */
  private drawReturner(world: World, alpha: number, g: Graphics): void {
    const e = world.enemies.find((o) => o.def.ai === "returner"), id = "BO-R3", wreck = world.wreck?.id === id ? world.wreck : null;
    const on = (e ?? wreck) && this.textures.size > 0;
    if (this.back) this.back.box.visible = !!on;
    for (const s of this.back?.ghosts ?? []) s.visible = false;
    if (!on) return;
    if (!this.back) {
      this.back = { box: new Container(), body: new Sprite(), flash: new Sprite(), aura: new Sprite(), haze: new Sprite(), streak: new Sprite(), rake: new Sprite(), ghosts: [new Sprite(), new Sprite(), new Sprite(), new Sprite()] };
      const { box, body, flash, aura, haze, streak, rake, ghosts } = this.back;
      for (const s of [flash, aura, haze, streak, rake, ...ghosts]) s.blendMode = "add";
      box.addChild(aura, streak, body, flash, haze, rake);
      this.art.addChildAt(box, 0);
      for (const s of ghosts) this.art.addChildAt(s, 0);
    }
    const { box, body, flash, aura, haze, streak, rake, ghosts } = this.back, t = world.time;
    const x = e ? lerp(e.prevX, e.x, alpha) : wreck?.x ?? 0, y = e ? lerp(e.prevY, e.y, alpha) : wreck?.y ?? 0, facing = e?.facing ?? wreck?.facing ?? 1;
    const n = e ? returnerFrame(e) : 15, warn = e?.state === "windup", dash = e?.state === "attack" && e.act === "dash", rage = !!e && raging(e), low = RETURNER_DROP[n] ?? 0;
    box.position.set(Math.round(x), Math.round(y));
    box.scale.x = facing;
    const shiver = warn && e.act !== "shot" ? Math.sin(t * 58) * Math.min(1, e.time * 3) * 1.3 : e?.open ? Math.sin(t * 31) * 0.7 : 0;
    for (const p of [body, flash]) {
      this.place(p, `${id}.${n}`);
      p.position.set(shiver, low);
      if (n < 2 || n === 14) p.scale.y *= 1 + Math.sin(t * 3.4) * 0.008;
    }
    body.tint = e ? (e.state === "idle" ? 0xb9b2c0 : warn && e.time > BACK_WIND[e.act as keyof typeof BACK_WIND] - BACK_LOCK ? 0xffd0ff : 0xffffff) : 0xa9a4a0;
    flash.visible = !!e && e.flash > 0;
    flash.alpha = e?.open ? 0.34 : 0.14;
    // オーラ。眠っている間は薄く、後半は濃く速い。倒れると、上へ抜けて消える
    const gone = wreck && !e ? Math.min(1, (t - wreck.at) / 1.1) : 0, strong = e ? (e.open ? 0.12 : e.state === "idle" ? 0.35 : rage ? 1 : 0.7) : 0.8 * (1 - gone), size = (rage ? 1.14 : 1) * (n === 6 || n === 13 || n === 2 ? 0.86 : 1) * (1 + gone * 0.5);
    for (const [i, p] of [aura, haze].entries()) {
      this.fx(p, `aura.${(Math.floor(t * (rage ? 13 : 9)) + i * 2) % 4}`, size);
      p.position.set(i ? 4 : -2, -78 * size + low * 0.4 - gone * 50);
      p.alpha = strong * (i ? 0.3 : 0.9) * (0.85 + Math.sin(t * 9 + i) * 0.15);
      p.visible = strong > 0.02;
    }
    streak.visible = !!dash;
    if (dash) {
      this.fx(streak, "streak.0", 1);
      streak.scale.x *= Math.min(1.6, 0.4 + Math.abs(x - e.homeX) / 180);
      streak.position.set(-50, -66);
      streak.alpha = 0.85;
    }
    rake.visible = !!e && e.act === "claw" && ((e.state === "attack" && e.time > 0.03) || (e.state === "recover" && e.time < 0.1));
    if (rake.visible && e) {
      this.fx(rake, "rake.0", 1.05);
      rake.position.set(68, -66);
      rake.alpha = e.state === "attack" ? 1 : 1 - e.time * 10;
    }
    if (!e) return;
    if (dash || (e.act === "dash" && e.state === "recover" && e.time < 0.16)) for (const [i, s] of ghosts.entries()) { // 走った道に残る影
      const gx = x - facing * (i + 1) * 46;
      if ((gx - e.homeX) * facing < 0) continue;
      this.place(s, `${id}.6`);
      s.scale.x *= facing;
      s.position.set(gx, y);
      s.tint = 0x9a5cff;
      s.alpha = (dash ? 0.5 : 0.5 - e.time * 3) * (1 - i * 0.22);
      s.visible = true;
    }
    this.returnerSigns(world, e, x, y, g);
    if (warn) bang(g, x + facing * 30, y - 196, 36);
    if (world.target !== e) return;
    const at = aimPoint(e);
    if (e.open) aimRing(g, x + at.x - e.x, at.y, 44, 40);
    else aimRing(g, x, y - e.h / 2, e.w / 2 + 14, e.h / 2 + 12);
  }

  /** カエリビトの予告。走る道、撃つ線、爪の届く所、跳ぶ先。向きが決まると濃くなる */
  private returnerSigns(world: World, e: Enemy, x: number, y: number, g: Graphics): void {
    const warn = e.state === "windup", leap = (e.act === "leap" || e.act === "break") && (warn || e.state === "attack") && !e.struck;
    if (!warn && !leap) return;
    const sec = BACK_WIND[e.act as keyof typeof BACK_WIND], set = !warn || e.time > sec - BACK_LOCK, k = Math.min(1, e.time / sec);
    if (e.act === "dash") {
      const to = lerp(x, e.goal.x, Math.min(1, k * 1.6));
      g.moveTo(x, y - 3).lineTo(to, y - 3).stroke({ width: 9, color: 0x8a3dff, alpha: 0.3 }).moveTo(x, y - 3).lineTo(to, y - 3).stroke({ width: 3, color: 0xe3b0ff, alpha: 0.9 });
      const f = e.facing;
      g.moveTo(to - 12 * f, y - 13).lineTo(to + 2 * f, y - 3).lineTo(to - 12 * f, y + 5).stroke({ width: 3, color: 0xe3b0ff, alpha: 0.9 });
    } else if (e.act === "shot") {
      const m = muzzleOf(e), end = world.map.raycast(m.x, m.y, m.x + e.aimX * 620, m.y + e.aimY * 620) ?? { x: m.x + e.aimX * 620, y: m.y + e.aimY * 620 };
      g.moveTo(m.x, m.y).lineTo(end.x, end.y).stroke({ width: set ? 3 : 1, color: 0xff6b4a, alpha: set ? 0.9 : 0.55 });
    } else if (e.act === "claw") {
      g.moveTo(x, y - 3).lineTo(x + e.facing * CLAW_REACH, y - 3).stroke({ width: 7, color: 0xd8553a, alpha: set ? 0.85 : 0.35 });
    } else {
      const at = e.act === "break" ? { x: e.x, y: world.map.floorBelow(e.x, e.y - 1) } : e.goal, w = e.act === "break" ? 66 : e.w / 2 + 10;
      g.ellipse(at.x, at.y + 1, w, 10).fill({ color: 0x0c0806, alpha: set ? 0.7 : 0.4 });
      g.ellipse(at.x, at.y + 1, w, 10).stroke({ width: 2.6, color: 0xd8553a, alpha: set ? 0.9 : 0.4 });
    }
  }

  /** 効果の絵を、体に重ねる */
  private fx(p: Sprite, name: string, scale: number): void {
    const f = FX_FRAMES[name], texture = this.glow.get(name);
    if (!f || !texture) return;
    p.texture = texture;
    p.pivot.set(f[4], f[5]);
    p.scale.set(scale / FOE_DENSITY);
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
