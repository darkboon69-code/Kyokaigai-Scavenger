import "pixi.js/unsafe-eval";
import { Application, Container, Graphics, Mesh, MeshGeometry, Rectangle, Sprite, Texture } from "pixi.js";
import foeAtlas from "../../assets/foes.json";
import iconAtlas from "../../assets/icons.json";
import atlas from "../../assets/player.json";
import suit1 from "../../assets/PL-A1.json";
import suit2 from "../../assets/PL-A2.json";
import manifest from "../data/assets.json";
import type { World } from "../core/sim/world";
import { JET_SEC, THROW_SEC, turnUp } from "../core/sim/world";
import { TILE } from "../core/sim/tilemap";
import type { ViewSize } from "../core/view";
import { VIEW_H, VIEW_W_MAX } from "../core/view";
import { loadBitmap } from "../platform/assets";
import type { Joint, Point } from "./bend";
import { bendPoint } from "./bend";
import { FoeView } from "./foe-view";
import { FX_FRAMES, FxView } from "./fx-view";
import { itemCell } from "../ui/icons";
import { SCENERY, MARGIN, Stage, TILE_FRAMES } from "./stage";
import { LifeView } from "./life-view";
import { WaterView } from "./water-view";
import { hasFoeArt } from "./foe-pose";
import type { ArmRig, Reach } from "./arms";
import { solveArm, tuckGun } from "./arms";
import type { ArmPose } from "./carry";
import { armSwing, carryArms, carrySway, pickFrame, raised, searchFrame, stride } from "./carry";
import { choosePose } from "./pose";
import { reloadPose } from "./reload";
import type { Frame, SuitArt } from "./suit";
import { sew } from "./suit";
import { swingFrame } from "./swing";

const FRAMES = atlas.frames as unknown as Record<string, Frame>;
/** 上の段階の防具の絵。コマの名前は最初の服と同じで、ない物（荷物や弾倉）は最初の服の絵を使う */
const WORN: Record<string, SuitArt> = { "PL-A1": suit1 as unknown as SuitArt, "PL-A2": suit2 as unknown as SuitArt };
/** 近接の絵1コマの、腰、武器を握る位置、武器の角度（足元が原点） */
interface Grip { hip: Point; grip: Point; angle: number }
const MOTIONS = atlas.motions as unknown as Record<string, Grip[]>;
/** 肩から見た腰の位置 */
const HIP: Point = [7.4, 27.7];
/** 滑る姿勢（ACT.6）の肩の位置 */
const SLIDE_SHOULDER: Point = [-0.5, -38];
/** 装填の腕のコマで、弾倉を持っている所（肩が原点） */
const MAG_IN_HAND: Record<number, Point> = { 0: [35, 1], 1: [32.5, 10], 4: [25.5, 10], 5: [34.5, -3] };
/** 真上を狙うときに、銃を前へ出す長さ */
const FACE_GAP = 15;
/** 拾う動きの、銃を持つ手と品を持つ手（足元が原点） */
const PICKS = atlas.picks as unknown as { gun: Point; item: Point }[];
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
const PISTOL = "W-HG-1";
/** 銃の絵の設定。hold が grip なら、狙うときは両手で握りを包み、下ろすと片手で持つ。なければ奥の手で銃の前側をつかむ。aim と low は構えたときと下ろしたときの肩から見た握りの位置、support は握りから見た奥の手の位置、sway は走りの揺れの大きさ、kick は反動で下がる長さ、mag は弾倉の位置（なければ弾倉を描かない）、inside なら弾倉は握りの中で、抜いたときだけ見える。split なら、弾倉を外した絵（.open）と弾倉だけの絵（.mag）がある */
interface Weapon { muzzle: Point; hold?: string; aim: Point; low?: Point; lowAngle?: number; support: Point; sway: number; mag?: Point; inside?: boolean; split?: boolean; kick: number; /** 1発ごとの手動の動き */ cycle?: string; flash: string }
/** 下ろした銃の位置と角度、手前の腕の絵と回す角度、奥の腕 */
interface Lowered { grip: Point; angle: number; art: string; deg: number; far: ArmPose }
const WEAPONS = atlas.weapons as unknown as Record<string, Weapon>;
const SIZES = new Map(manifest.map((a) => [a.id, a.size as [number, number]]));

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** 絵の名前から、荷物の中心と傾きを引く */
const bagPose = (name: string): [number, number, number] => (atlas.bags as unknown as Record<string, [number, number, number]>)[name.replace(`${SUIT}-`, "")] ?? [0, 0, 0];

export class GameView {
  private readonly app = new Application();
  private readonly textures = new Map<string, Texture>();
  private readonly worn = new Map<string, Map<string, Texture>>();
  /** 服を仕立てる前の、元の絵と部品の絵 */
  private base: ImageBitmap | null = null;
  private readonly cloth = new Map<string, ImageBitmap>();
  /** 着ている防具の絵 */
  private suit = "";
  private readonly stage = new Stage();
  private readonly world = new Container();
  private readonly hero = new Container();
  private readonly fx = new FxView();
  private readonly water = new WaterView();
  private readonly foes = new FoeView(this.fx.textures);
  readonly life = new LifeView(this.foes.textures);
  /** 背中の荷物。段階0は体から切り離した絵、1からは差し替えの絵 */
  private readonly bagBase = new Mesh({ geometry: gridGeometry(), texture: Texture.EMPTY });
  private readonly bagArt = new Sprite();
  /** 補助スラスター。リュックの底に付ける */
  private readonly jet = new Sprite();
  private readonly parts = {
    far: new Sprite(), farFore: new Sprite(), body: new Mesh({ geometry: gridGeometry(), texture: Texture.EMPTY }), mag: new Sprite(), gun: new Sprite(), farHand: new Sprite(),
    near: new Sprite(), nearHand: new Sprite(), nearFore: new Sprite(),
  };
  /** 拾っている品 */
  private readonly held = new Sprite();
  /** 近接のときの体：脚の上に、腰から上・武器・こぶしを重ねる */
  private readonly melee = { legs: new Sprite(), bag: new Sprite(), torso: new Sprite(), gun: new Sprite(), fists: new Sprite() };
  private readonly upper = new Container();
  /** 近接武器の通った跡 */
  private readonly trail = new Graphics();
  /** 装填で捨てた弾倉 */
  private readonly dropped = new Sprite();
  private readonly wire = new Graphics();
  private drop: { art: string; x: number; y: number; vy: number; floor: number; time: number } | null = null;
  private lastArm: number | null = null;
  private width = 640;
  private camX = 0;
  private camY = 0;
  /** 部屋を移ったときの暗転 */
  private readonly fade = new Graphics().rect(0, 0, VIEW_W_MAX, VIEW_H).fill(0x0c0e10);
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
    this.base = player;
    for (const suit of Object.keys(WORN)) {
      const image = await loadBitmap(`${suit}.webp`);
      if (image) this.cloth.set(suit, image);
      else this.missing.add(suit);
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
    for (const id of SCENERY) {
      const img = await loadBitmap(`${id}.webp`);
      if (img) this.stage.textures.set(id, Texture.from(img));
      else this.missing.add(id);
    }
    const tiles = await loadBitmap("tiles.webp");
    if (tiles) {
      const { source } = Texture.from(tiles);
      for (const [name, [x, y, w, h]] of Object.entries(TILE_FRAMES)) this.stage.textures.set(name, new Texture({ source, frame: new Rectangle(x, y, w, h) }));
      this.fx.relic = this.stage.textures.get("relic.0") ?? null;
    }
    this.app.stage.addChild(this.stage.back, this.world, this.fade);
    const { legs, bag, torso, gun, fists } = this.melee;
    this.hero.addChild(this.jet, this.bagArt, this.bagBase);
    this.upper.addChild(bag, torso, gun, fists);
    const { near, nearHand, nearFore, ...rest } = this.parts;
    this.hero.addChild(...Object.values(rest), this.held, near, nearHand, nearFore, legs, this.upper, this.trail);
  }

  /** 着ている服のコマの位置 */
  private frame(name: string): Frame | undefined {
    return (this.worn.has(this.suit) && WORN[this.suit]?.frames[name]) || FRAMES[name];
  }

  /** 素材がなければ、同じ大きさの仮図形にIDを書いて返す */
  private texture(id: string): Texture {
    const hit = this.worn.get(this.suit)?.get(id) ?? this.textures.get(id);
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
      for (let r = 0; r < map.rows; r++) for (let c = 0; c < map.cols; c++) {
        const kind = map.tile(c, r);
        if (kind !== ".") edges.rect(c * TILE, r * TILE, TILE, kind === "#" ? TILE : 6).fill(kind === "#" ? 0x4b5250 : 0x8c5a3a);
      }
    }
    this.drop = null;
    this.world.addChild(this.stage.front, edges, this.fx.shade, this.fx.items, this.foes.root, this.dropped, this.wire, this.hero, this.water.root, this.life.root, this.fx.root);
    for (const e of world.enemies) if (!hasFoeArt(e.id)) this.missing.add(e.id);
    this.camX = NaN;
    this.fade.alpha = 1.3;
  }

  /** 床が抜けたとき、地形の絵を作り直して、落ちるかたまりを重ねる */
  collapse(world: World): void {
    this.stage.build(world.map);
    this.stage.crumble(world.map);
  }

  /** camp は、簡易拠点を設営してあるか */
  render(world: World, alpha: number, dt: number, camp = false): void {
    const p = world.player;
    const px = lerp(p.prevX, p.x, alpha);
    const py = lerp(p.prevY, p.y, alpha);
    this.fx.begin();
    this.fx.drawItems(world);
    this.stage.show(world.spot === "gate", camp, world.crateDone, world.sealed, world.map.barrierOpen, !world.notes.has(world.map.room.note?.id ?? ""), world.time);
    this.stage.fall(dt, (world.map.rows - 2) * TILE);
    this.stage.move(world.map, world.hook, alpha, world.time);
    this.follow(world, px, py, dt);
    this.foes.render(world, alpha);
    this.life.render(world);
    this.drawHero(world, Math.round(px), Math.round(py));
    this.wire.clear();
    if (p.wire) this.wire.moveTo(px + 8 * p.facing, py - 84).lineTo(p.wire.x, p.wire.y).stroke({ width: 3, color: 0x2b2722 }).moveTo(px + 8 * p.facing, py - 84).lineTo(p.wire.x, p.wire.y).stroke({ width: 1.2, color: 0xe7dcc0 });
    this.fallMagazine(dt);

    this.water.draw(world, -this.world.x, this.width);
    this.fx.drawShots(world, alpha);
    this.fx.end();
    this.fade.alpha = Math.max(0, this.fade.alpha - dt * 4.5);
    this.app.render();
  }

  private follow(world: World, px: number, py: number, dt: number): void {
    // 出口のある側だけ、部屋の外まで少し映す
    const beyond = (side: "l" | "r"): number => (world.map.room.exits?.some((e) => e.side === side) ? MARGIN[side] * TILE : 0);
    const minX = -beyond("l");
    const maxX = Math.max(0, world.map.width + beyond("r") - this.width);
    const maxY = Math.max(0, world.map.height - VIEW_H);
    // ボスと戦っている間は、向きではなくボスのいる側を広く見せる。左は、主人公が操作ボタンに隠れない所まで
    const boss = world.enemies.find((e) => e.def.boss && e.state !== "idle");
    const ahead = boss ? Math.max(-110, Math.min(190, (boss.x - px) * 0.5)) : world.player.facing * this.ahead(world);
    const tx = Math.max(minX, Math.min(maxX, px + ahead - this.width / 2));
    const ty = Math.max(this.stage.top, Math.min(maxY, py - 235));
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
    const shake = world.quake ** 2 * 7; // 収集車がぶつかったときの揺れ
    this.world.position.set(-x + Math.round(Math.sin(world.time * 71) * shake), -y + Math.round(Math.sin(world.time * 93) * shake * 0.7));
    this.stage.scroll(x, y, this.width);
  }

  /** 絵の基準点が to に来るように、上へ deg 度傾けて置く */
  private put(sprite: Sprite, name: string, to: Point, deg: number): void {
    const f = this.frame(name);
    const d = f ? atlas.density : 1;
    sprite.texture = this.texture(name);
    sprite.pivot.set(f?.[4] ?? 0, f?.[5] ?? 0);
    sprite.position.set(...to);
    sprite.scale.set(1 / d);
    sprite.rotation = (-deg * Math.PI) / 180;
  }

  /** 体と背中の荷物を、照準に合わせて曲げて置く */
  private putBody(name: string, joint: Joint | undefined, lean: number, level: number): void {
    this.bend(this.parts.body, name, joint, lean);
    if (level <= 0) this.bend(this.bagBase, `${name}.bag`, joint, lean);
    else {
      const [x, y, deg] = bagPose(name);
      this.put(this.bagArt, `BAG.${level}`, joint && lean ? bendPoint(joint, [x, y], lean) : [x, y], deg + (joint ? lean : 0));
    }
  }

  /** 荷物の底に補助スラスターを付け、噴射中は下へ炎を出す */
  private putJet(world: World, x: number, y: number, [bx, by, deg]: [number, number, number]): void {
    if (!this.jet.visible) return;
    const p = world.player;
    const at = (d: number): Point => { const [dx, dy] = turnUp(-3, d, deg); return [bx + dx, by + dy]; };
    this.put(this.jet, "JET", at(22), deg);
    if (p.jetTime <= 0) return;
    const [fx, fy] = at(31), k = p.jetTime / JET_SEC;
    for (const [i, dx] of [-4, 5].entries()) {
      const s = this.fx.put(`muzzle.${(Math.floor(world.time * 40) + i) % 2}`, x + (fx + dx) * p.facing, y + fy, 0.55 + k * 0.6, Math.PI / 2 - ((deg * Math.PI) / 180) * p.facing);
      if (s) s.alpha = Math.min(1, k * 1.6);
    }
  }

  private bend(mesh: Mesh, name: string, joint: Joint | undefined, lean: number): void {
    const tex = this.texture(name);
    const [, , w, h, ax, ay] = this.frame(name) ?? [0, 0, tex.width, tex.height, tex.width / 2, tex.height];
    const d = this.frame(name) ? atlas.density : 1;
    mesh.texture = tex;
    const buffer = mesh.geometry.getBuffer("aPosition");
    for (let i = 0; i < GRID_X * GRID_Y; i++) {
      const at: Point = [(((i % GRID_X) / (GRID_X - 1)) * w - ax) / d, ((Math.floor(i / GRID_X) / (GRID_Y - 1)) * h - ay) / d];
      buffer.data.set(joint && lean ? bendPoint(joint, at, lean) : at, i * 2);
    }
    buffer.update();
  }

  /** 前をどれだけ広く見せるか。遠くを狙う銃を手にして、止まっているか構えている間は、画面の端まで前へ寄せる */
  private ahead({ player: p, tune }: World): number {
    return tune.scope && p.mode === "gun" && (p.readyTime > 0 || Math.abs(p.vx) < 20) ? Math.max(130, this.width / 2 - 150) : 130;
  }

  /** 服を替える。初めて着る服は、ここで絵を仕立てる。前の服の絵は捨てて、メモリを空ける */
  private dress(suit: string): void {
    if (suit === this.suit) return;
    this.suit = suit;
    const art = WORN[suit], parts = this.cloth.get(suit);
    for (const [id, old] of this.worn) if (id !== suit) {
      old.values().next().value?.source.destroy();
      this.worn.delete(id);
    }
    if (!art || !parts || !this.base || this.worn.has(suit)) return;
    const { source } = Texture.from(sew(art, this.base, FRAMES, parts));
    source.scaleMode = "linear";
    this.worn.set(suit, new Map(Object.entries(art.frames).map(([name, [x, y, w, h]]) => [name, new Texture({ source, frame: new Rectangle(x, y, w, h) })])));
  }

  private drawHero(world: World, x: number, y: number): void {
    const p = world.player;
    const suit = atlas.suits[SUIT];
    this.dress(world.tune.suitArt ?? SUIT);
    const art = world.tune.gunArt ?? PISTOL, weapon: Weapon = WEAPONS[art] ?? (WEAPONS[PISTOL] as Weapon);
    const pose = choosePose(world, suit.runMs);
    const { far, body, mag, gun, near } = this.parts;
    this.showArms(false, false);
    this.hero.position.set(x, y);
    this.hero.scale.x = p.facing;
    // 傷を受けた直後は点滅し、続けて当たらないことを示す
    const blink = world.alive && p.safeTime > 0 && Math.floor(p.safeTime * 14) % 2 === 0;
    this.hero.alpha = blink ? 0.6 : world.invincible ? 0.75 : 1;
    body.tint = this.jet.tint = p.hurtTime > 0 ? 0xff9a86 : 0xffffff;
    this.jet.visible = world.skills.has("double_jump");
    const name = `${SUIT}-${pose.frame}`;
    const j = JOINTS[name];
    const melee = pose.arms && !!j && p.mode === "melee" && world.tune.melee;
    for (const s of [far, mag, gun, near]) s.visible = pose.arms && !!j && !melee;
    body.visible = !melee;
    const level = world.tune.bagLevel ?? 0;
    this.bagBase.visible = level <= 0;
    this.bagArt.visible = level > 0;
    this.bagBase.tint = this.bagArt.tint = p.hurtTime > 0 ? 0xff9a86 : 0xffffff;
    this.melee.legs.visible = this.upper.visible = !!melee;
    this.held.visible = false;
    this.trail.clear();
    if (!pose.arms || !j) {
      this.putBody(name, undefined, 0, level);
      this.putJet(world, x, y, bagPose(name));
      if (pose.frame.startsWith("PCK")) this.drawPick(world, art, weapon);
      if (world.alive && p.sliding) this.drawSlideArms(p.mode === "gun", raised(p.readyTime) >= 0.5, p.reloadTime <= 0, art, weapon);
      return;
    }

    if (melee) return this.drawMelee(world, name, j, x, y);
    // 腰から上を照準の側へ傾け、頭はさらに同じだけ向ける
    const lean = j.rigid ? 0 : p.aim * world.tune.leanRatio;
    this.putBody(name, j, lean, level);
    const [bx, by, deg] = bagPose(name);
    this.putJet(world, x, y, [...(lean ? bendPoint(j, [bx, by], lean) : [bx, by]) as Point, deg + lean]);
    const shoulder = bendPoint(j, [0, j.shoulder], lean);
    const recoil = p.flashTime > 0 ? weapon.kick : 0, rest = p.fireCooldown * world.tune.fireRate; // 撃った直後は1、次を撃てるとき0
    const work = weapon.cycle && p.reloadTime <= 0 && rest > 0.15 && rest < 0.7 ? Math.sin((Math.PI * (rest - 0.15)) / 0.55) : 0; // 薬室へ次の弾を送る動き
    // 装填中は銃を胸元へ引き寄せ、奥の手で支えて、手前の手で弾倉を替える
    const r = p.reloadTime > 0 ? reloadPose(1 - p.reloadTime / world.tune.reloadSec, world.tune.reloadStyle) : { arm: null, turn: 0, pump: 0, pull: 0, loaded: true };
    // 撃っていないときは銃を下ろす。拳銃は、狙う間だけ両手で握り、下ろすと片手で持つ
    const up = raised(p.readyTime), clasp = weapon.hold === "grip", one = clasp && up < 0.5;
    const low = clasp ? this.lowered(world, weapon, shoulder, Math.min(up, 0.5)) : this.lowBoth(world, weapon, shoulder);
    let { grip, angle } = low;
    if (!one) {
      const to = this.from(shoulder, [weapon.aim[0] - recoil, weapon.aim[1]], p.aim), k = clasp ? up * 2 - 1 : up;
      to[0] += (FACE_GAP + (world.tune.scope ? 9 : 0)) * Math.max(0, Math.sin((p.aim * Math.PI) / 180)); // 上を狙うとき、銃がマスクに重ならないよう前へ出す
      grip = [lerp(grip[0], to[0], k), lerp(grip[1], to[1], k)];
      angle = lerp(angle, p.aim, k) + (weapon.cycle === "bolt" ? work * 7 : 0);
    }
    grip = [lerp(grip[0], shoulder[0] + 15, r.pull), lerp(grip[1], shoulder[1] + 5, r.pull)];
    angle = lerp(angle, 14, r.pull);
    // 装填中は、奥の手で銃の前側を支える
    const held = clasp && !one && r.pull === 0, [cx, cy] = suit.clasp as Point;
    const farRoot = bendPoint(j, held ? [cx, j.shoulder + cy] : [suit.farOffset, j.shoulder], lean), front = weapon.support;
    if (!one || r.pull === 1) grip = tuckGun([[suit.arms.TWO.near, shoulder, [0, 0]], ...(held ? [] : [[suit.arms.TWO.far, farRoot, front] as Reach])], grip, angle);
    if (weapon.mag) {
      const [wx, wy] = turnUp(...weapon.mag, angle);
      this.put(mag, `${SUIT}-MAG`, [grip[0] + wx, grip[1] + wy], angle);
    }
    mag.visible = !!weapon.mag && !weapon.inside && r.loaded;
    this.put(gun, weapon.split && !r.loaded ? `${art}.open` : art, grip, angle);
    if (held) this.clasp(shoulder, farRoot, grip, angle);
    else if (!one || r.pull > 0) this.holdGun(shoulder, farRoot, grip, [front[0] - (weapon.cycle === "bolt" ? 0 : Math.max(r.pump, weapon.cycle === "pump" ? work : 0) * 9), front[1]], angle, r.arm === null);
    if (one && r.pull < 1) { // 片手持ち。奥の手が銃へ伸びるのは装填中だけ
      this.showArms(r.pull > 0, false);
      if (r.pull === 0) this.put(near, low.art, shoulder, low.deg);
      this.put(far, `${SUIT}-LOW.${low.far.cell}`, farRoot, low.far.turn);
    }
    if (p.throwTime > 0 && r.arm === null) { // 奥の手で光り物を投げる。振りかぶってから、前へ伸ばす
      const t = 1 - p.throwTime / THROW_SEC;
      this.parts.farHand.visible = this.parts.farFore.visible = false;
      this.put(far, `${SUIT}-ARM.far2`, farRoot, lerp(135, -12, t * (2 - t)));
    }
    if (r.arm !== null) this.put(near, `${SUIT}-RLD.${r.arm}`, shoulder, r.turn);
    const taken = weapon.split ? MAG_IN_HAND[r.arm ?? -1] : undefined;
    if (taken) { // 手の絵が持つ拳銃の弾倉を、その銃の弾倉で隠す
      this.parts.nearHand.visible = true;
      this.put(this.parts.nearHand, `${art}.mag`, [shoulder[0] + taken[0], shoulder[1] + taken[1]], 0);
    }
    if ((weapon.mag || weapon.split) && this.lastArm === 1 && r.arm === 2) this.drop = { art: weapon.split ? `${art}.mag` : `${SUIT}-MAG`, x: x + (shoulder[0] + 30) * p.facing, y: y + shoulder[1] + 12, vy: -40, floor: y - 4, time: 0 };
    this.lastArm = r.arm;
    if (p.flashTime > 0) {
      const m = weapon.muzzle;
      const [mx, my] = this.from(grip, [m[0] - 1 + recoil, m[1]], angle);
      this.fx.put(`${weapon.flash}.${world.shots % 2}`, x + mx * p.facing, y + my, 1, (-p.aim * p.facing * Math.PI) / 180, p.facing);
    }
  }

  /** 長い銃を、両手で持ったまま下ろした位置と角度 */
  private lowBoth(world: World, weapon: Weapon, shoulder: Point): Lowered {
    const sway = carrySway(stride(world, atlas.suits[SUIT].runMs)).map((v) => v * weapon.sway) as [number, number, number], [lx, ly] = weapon.low ?? [0, 0];
    let at: Point = [lx + sway[0], ly + sway[1]], angle = (weapon.lowAngle ?? 0) + sway[2];
    // しゃがんだときなどに、銃口が地面へ刺さらないところまで上げる
    for (let i = 0; i < 12 && world.player.grounded; i++) {
      if (shoulder[1] + at[1] - weapon.muzzle[0] * Math.sin((angle * Math.PI) / 180) < -5) break;
      at = turnUp(...at, 3);
      angle += 3;
    }
    return { grip: [shoulder[0] + at[0], shoulder[1] + at[1]], angle, art: "", deg: 0, far: { cell: 4, turn: 0 } };
  }

  /** 拳銃を片手で下ろした位置と角度、手前の腕の絵、空いている奥の腕。up の分だけ腕を上げる */
  private lowered(world: World, weapon: Weapon, shoulder: Point, up: number): Lowered {
    const suit = atlas.suits[SUIT], { near, far } = carryArms(armSwing(world, suit.runMs));
    const arm = suit.low[near.cell] ?? { hand: [0, 0], angle: 0 }, at = arm.hand as Point;
    let deg = near.turn + up * 50;
    // しゃがんだときなどに、銃口が地面へ刺さらないところまで腕を上げる
    for (let i = 0; i < 12 && world.player.grounded; i++) {
      if (this.from(shoulder, at, deg)[1] - weapon.muzzle[0] * Math.sin(((arm.angle + deg) * Math.PI) / 180) < -5) break;
      deg += 3;
    }
    return { grip: this.from(shoulder, at, deg), angle: arm.angle + deg, art: `${SUIT}-LOW.${near.cell}`, deg, far };
  }

  /** 切り分けた前腕と手を見せるか */
  private showArms(near: boolean, far: boolean): void {
    const { nearHand, nearFore, farHand, farFore } = this.parts;
    nearHand.visible = nearFore.visible = near;
    farHand.visible = farFore.visible = far;
  }

  /** 両手で銃を持つ。手前の手は握りを、奥の手は握りから見た front をつかむ */
  private holdGun(near: Point, far: Point, grip: Point, front: Point, angle: number, both = true): void {
    const { arms } = atlas.suits[SUIT], s = this.parts;
    this.showArms(both, true);
    if (both) this.putArm(`${SUIT}-TWO.near`, arms.TWO.near, near, grip, angle, [s.near, s.nearFore, s.nearHand]);
    this.putArm(`${SUIT}-TWO.far`, arms.TWO.far, far, this.from(grip, front, angle), angle, [s.far, s.farFore, s.farHand]);
  }

  /** 拳銃を両手で構える。手前は手の甲を見せて握り、奥の腕は体の後ろから伸ばし、手だけを銃の手前に重ねて下から添える */
  private clasp(near: Point, far: Point, grip: Point, angle: number): void {
    const suit = atlas.suits[SUIT], s = this.parts, [hx, hy] = suit.hand.near1 as Point, up = angle > 20;
    const toward = (root: Point): number => (Math.atan2(root[1] - grip[1], grip[0] - root[0]) * 180) / Math.PI;
    this.showArms(up, false);
    s.far.visible = s.farHand.visible = true;
    this.put(s.far, `${SUIT}-ARM.far2`, far, toward(far) - 9);
    this.put(s.farHand, `${SUIT}-ARM.far2.hand`, far, toward(far) - 9);
    // 上を狙うときは、銃がマスクに重ならないよう、ひじを少し曲げる
    if (up) this.putArm(`${SUIT}-TWO.near`, suit.arms.TWO.near, near, grip, angle, [s.near, s.nearFore, s.nearHand]);
    else this.put(s.near, `${SUIT}-ARM.near1`, this.from(grip, [-hx, -hy], toward(near)), toward(near));
  }

  /** 切り分けた腕1本を、肩 root から hold まで届かせる */
  private putArm(name: string, rig: ArmRig, root: Point, hold: Point, angle: number, [upper, fore, hand]: [Sprite, Sprite, Sprite]): void {
    const a = solveArm(rig, root, hold, angle);
    this.put(upper, `${name}.upper`, root, a.upperTurn);
    this.put(fore, `${name}.fore`, a.elbow, a.foreTurn);
    this.put(hand, `${name}.hand`, hold, a.handTurn);
  }

  /** 肩から見た点 at を、上へ deg 度回した位置 */
  private from(shoulder: Point, at: Point, deg: number): Point {
    const [dx, dy] = turnUp(at[0], at[1], deg);
    return [shoulder[0] + dx, shoulder[1] + dy];
  }

  /** 品を拾う姿勢。武器は奥の手に持ち替え、品は地面から手へ、手から背中の荷物へ移す */
  private drawPick(world: World, art: string, weapon: Weapon): void {
    const p = world.player, { mag, gun, near } = this.parts, { cell, held } = p.pickTime > 0 ? pickFrame(p.pickTime, p.crouching) : { cell: searchFrame(p.pickHold, p.crouching), held: 0 };
    const hands = PICKS[cell], m = p.mode === "melee" ? world.tune.melee : undefined;
    if (!hands) return;
    const angle = m ? 20 : -20, at: Point = m ? hands.gun : [hands.gun[0] - 5, hands.gun[1] + 1];
    gun.visible = near.visible = true;
    mag.visible = !m && !!weapon.mag && !weapon.inside;
    if (weapon.mag) {
      const [dx, dy] = turnUp(...weapon.mag, angle);
      this.put(mag, `${SUIT}-MAG`, [at[0] + dx, at[1] + dy], angle);
    }
    this.put(gun, m ? m.art : art, at, angle);
    this.put(near, `${SUIT}-PCK.${cell}.fist`, [0, 0], 0);
    const tex = p.pickTime > 0 && p.picked && cell < 5 ? this.fx.icons[itemCell(p.picked.item) ?? -1] : undefined;
    if (!p.picked || !tex) return;
    const from: Point = [(p.picked.x - p.x) * p.facing, p.picked.y - p.y - 14];
    this.held.visible = true;
    this.held.texture = tex;
    this.held.pivot.set(48, 48);
    this.held.position.set(lerp(from[0], hands.item[0] + 5, held), lerp(from[1], hands.item[1] - 2, held));
    this.held.scale.set(cell === 4 ? 0.24 : lerp(0.42, 0.34, held));
  }

  /** 滑る姿勢の腕。拳銃なら前へ構え、近接なら手前の手を地面につく */
  private drawSlideArms(armed: boolean, aiming: boolean, loaded: boolean, art: string, weapon: Weapon): void {
    const suit = atlas.suits[SUIT];
    const { far, mag, gun, near } = this.parts;
    const [x, y] = SLIDE_SHOULDER;
    const { near: nearRig, far: farRig } = suit.arms.TWO;
    const one = weapon.hold === "grip" && !aiming, [hx, hy] = suit.hand.near1 as Point;
    const grip: Point = one ? [x + hx, y + hy] : tuckGun([[nearRig, [x, y], [0, 0]], [farRig, [x + suit.farOffset, y], weapon.support]], [x + weapon.aim[0], y + weapon.aim[1]], 0), [mx, my] = weapon.mag ?? [0, 0];
    far.visible = near.visible = true;
    gun.visible = armed;
    mag.visible = armed && loaded && !!weapon.mag && !weapon.inside;
    if (armed && !one) this.holdGun([x, y], [x + suit.farOffset, y], grip, weapon.support, 0);
    else {
      this.put(far, `${SUIT}-ARM.far2`, [x + suit.farOffset, y], 15);
      this.put(near, `${SUIT}-${armed ? "ARM.near1" : "RLD.3"}`, [x, y], armed ? 0 : -40);
    }
    this.put(mag, `${SUIT}-MAG`, [grip[0] + mx, grip[1] + my], 0);
    this.put(gun, art, grip, 0);
  }

  /** 体の絵の、腰から下だけ */
  private legsOf(name: string, hipY: number): void {
    const { legs } = this.melee;
    const [x, y, w, h, ax, ay] = this.frame(name) ?? [0, 0, 1, 1, 0, 0];
    const cut = Math.max(0, Math.min(h - 1, Math.round(ay + (hipY - 3) * atlas.density)));
    const id = `${this.suit}/${name}/legs`;
    let tex = this.textures.get(id);
    if (!tex) this.textures.set(id, tex = new Texture({ source: this.texture(name).source, frame: new Rectangle(x, y + cut, w, h - cut) }));
    legs.texture = tex;
    legs.pivot.set(ax, ay - cut);
  }

  /** 両手の近接攻撃。止まって振るときは踏み込んだ脚を、それ以外は今の姿勢の脚を使う */
  private drawMelee(world: World, name: string, j: Joint, x: number, y: number): void {
    const p = world.player;
    const m = world.tune.melee;
    const cells = m && MOTIONS[m.pose];
    if (!m || !cells) return;
    const { legs, bag, torso, gun, fists } = this.melee;
    const t = p.swing > 0 ? 1 - p.swing / m.sec : null;
    const n = swingFrame(m, t);
    const cell = cells[n] as Grip;
    const id = `${SUIT}-${m.pose}.${n}`;
    const planted = t !== null && p.grounded && !p.crouching && p.runTime <= 0 && !j.rigid;
    const hip: Point = planted ? cell.hip : [HIP[0], j.shoulder + HIP[1]];
    if (planted) this.put(legs, `${id}.low`, [0, 0], 0);
    else this.legsOf(name, hip[1]);
    legs.position.set(0, 0);
    legs.scale.set(1 / atlas.density);
    this.put(torso, `${id}.up`, [0, 0], 0);
    this.bagBase.visible = false;
    const level = world.tune.bagLevel ?? 0;
    if (level > 0) {
      const [bx, by, deg] = bagPose(`${id}.up`);
      this.put(bag, `BAG.${level}`, [bx, by], deg);
    } else this.put(bag, `${id}.up.bag`, [0, 0], 0);
    this.bagArt.visible = false;
    this.put(fists, `${id}.fist`, [0, 0], 0);
    this.put(gun, m.art, cell.grip, cell.angle);
    // 狙いの上下は、腰から上をまとめて傾けて合わせる
    const lean = j.rigid ? 12 : t === null ? 0 : p.aim * 0.4;
    this.upper.pivot.set(...cell.hip);
    this.upper.position.set(...hip);
    this.upper.rotation = (-lean * Math.PI) / 180;
    const [jx, jy, jdeg] = bagPose(`${id}.up`), [ux, uy] = turnUp(jx - cell.hip[0], jy - cell.hip[1], lean);
    this.putJet(world, x, y, [hip[0] + ux, hip[1] + uy, jdeg + lean]);
    legs.tint = bag.tint = torso.tint = fists.tint = p.hurtTime > 0 ? 0xff9a86 : 0xffffff;
    if (t === null || n < 3 || t > m.to + 0.12) return;

    const fade = t > m.to ? 1 - (t - m.to) / 0.12 : 1;
    const art = FRAMES[m.art];
    const length = art ? (art[2] - art[4]) / atlas.density : 40;
    const place = (from: Grip, along: number): Point => { // コマの中の武器の点を、体の座標へ
      const [dx, dy] = turnUp(along, 0, from.angle);
      const [tx, ty] = turnUp(from.grip[0] + dx - from.hip[0], from.grip[1] + dy - from.hip[1], lean);
      return [hip[0] + tx, hip[1] + ty];
    };
    const tip = place(cell, length);
    if (m.motion === "thrust") {
      const back = place(cell, length * 0.35);
      const side = turnUp(0, 4, cell.angle + lean);
      this.trail.poly([back[0] - side[0], back[1] - side[1], ...tip, back[0] + side[0], back[1] + side[1]]).fill({ color: 0xf4ead2, alpha: 0.4 * fade });
      return;
    }
    // 1つ前のコマの先端から今の先端まで、後ろほど細い三日月を描く
    const [cx, cy]: Point = [hip[0] - HIP[0], hip[1] - HIP[1]];
    const polar = ([ax, ay]: Point): Point => [Math.hypot(ax - cx, ay - cy), Math.atan2(ay - cy, ax - cx)];
    const [r1, a1] = polar(tip);
    const [r0, a0] = polar(place(cells[n - 1] as Grip, length));
    const outer: number[] = [], inner: number[] = [];
    for (let i = 0; i <= 12; i++) {
      const f = i / 12, a = lerp(a1, a0, f), r = lerp(r1, r0, f), wide = 18 * (1 - f) + 1;
      outer.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      inner.unshift(cx + Math.cos(a) * (r - wide), cy + Math.sin(a) * (r - wide));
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
    this.put(this.dropped, d.art, [Math.round(d.x), Math.round(d.y)], d.y < d.floor ? d.time * 300 : 90);
    this.dropped.alpha = Math.min(1, (1.4 - d.time) * 3);
    if (d.time > 1.4) this.drop = null;
  }

  get rendererName(): string {
    return this.app.renderer.name;
  }
}
