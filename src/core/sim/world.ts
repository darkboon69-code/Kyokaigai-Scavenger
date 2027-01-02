import { angleTo, assist, pickTarget } from "./aim";
import type { Enemy, EnemyDef } from "./enemy";
import { aimPoint, buried, CLAW_REACH, createEnemy, enter, stepEnemy, exposed, weakRect, provoke, RAGE, SORT_ANGRY } from "./enemy";
import type { Rect } from "./geom";
import { rectOf, segmentRect, touches } from "./geom";
import type { Drop, LootData } from "./loot";
import { fall, makeDrop, rollTable } from "./loot";
import type { Rng } from "../rng";
import type { Box, Surge, TileMap } from "./tilemap";
import { liftNow, TILE } from "./tilemap";

export interface PlayerTuning {
  /** 水の中でも走る速さが落ちない */
  wade?: boolean;
  /** 毒の傷が減る割合 */
  resist?: number;
  width: number; standH: number; crouchH: number;
  runSpeed: number; accelGround: number; accelAir: number;
  jumpHeight: number; airJumpHeight: number; jumpApexSec: number; jumpCut: number; maxFall: number;
  coyoteSec: number; bufferSec: number;
  dodgeDistance: number; dodgeSec: number; invincibleSec: number;
  /** スライディングの判定の高さ、距離、時間 */
  slideH: number; slideDistance: number; slideSec: number;
  staminaMax: number; dodgeCost: number; staminaRegen: number;
  /** aimDead より水平に近い傾きでは、照準を動かさない（度） */
  aimMaxDeg: number; aimDead: number; aimReturnSec: number;
  /** 照準角に対する上半身の傾きと、肩から見た腰の位置 */
  leanRatio: number; waistX: number; waistUp: number;
  shoulderStand: number; shoulderCrouch: number; muzzleReach: number; muzzleRise: number;
  fireRate: number; bulletSpeed: number; bulletRange: number;
  hpMax: number; defense: number; /** 防具の絵。なければ最初の服 */ suitArt?: string;
  /** ひるむ時間と、続けて傷を受けない時間 */
  hurtSec: number; safeSec: number;
  /** 標的を狙っているときに、上下へずらせる角度 */
  aimOffsetMax: number;
  power: number; weakRate: number; magazine: number; reloadSec: number;
  /** 銃の絵と、装備の番号 */
  gunArt?: string; gunKey?: string;
  /** 1回の発射で出る弾の数、広がる角度の幅（度） */
  pellets?: number; spread?: number;
  /** 遠くを狙う銃。構えている間、前を広く見せる */
  scope?: boolean;
  /** 撃ち続けると散る銃：1発ごとに増えるぶれ、その上限（度）、撃つのをやめたときに1秒で収まる角度 */
  bloom?: { per: number; max: number; calm: number };
  /** 銃口から staggerRange までの間に当たった1粒がためるよろめき（1でよろめく） */
  stagger?: number; staggerRange?: number;
  /** 装填の動きと、発射の音 */
  reloadStyle?: "mag" | "shell"; report?: string;
  /** 近接武器と炎上の元になる威力。銃を替えても変わらない。なければ power */
  basePower?: number;
  bagSize: number; /** リュックの段階。見た目に使う */ bagLevel?: number; pickReach: number; /** 品を拾うのに、ボタンを押し続ける時間 */ pickSec: number;
  /** 使う弾の種類（economy.json の ammo の見出し） */
  cal: string;
  /** 弾の種類ごとの、持てる上限。装填済みの分も数える */
  ammoMax: Rounds;
  /** 武器の特性：弾が突き抜ける敵の数、燃える強さ（攻撃力に対する1秒あたりの割合）、敵が品を落とす率の上乗せ */
  pierce?: number; burn?: number; dropRate?: number;
  /** 持っている近接武器。なければ切り替えられない */
  melee?: MeleeDef;
}

/** 弾の種類ごとの数。ない種類は0 */
export type Rounds = Record<string, number>;

/** 近接武器の性能。時間の割合 from〜to の間だけ当たる */
export interface MeleeDef {
  art: string;
  /** 両手の体の絵 */
  pose: "MSW" | "MSP" | "MKN";
  motion: "slash" | "thrust" | "smash";
  /** 拳銃の攻撃力に対する倍率 */
  ratio: number;
  sec: number; from: number; to: number;
  /** 肩からの届く長さと、当たる角度の幅 */
  reach: number; arc: number;
  /** 振る音の重さと、肉に当たった音 */
  swish: "light" | "mid" | "heavy"; blow: "blade" | "blunt" | "heavy";
  /** 押す速さと、1回でたまるよろめき（1でよろめく） */
  push: number; stun: number;
  price: number;
}

export interface InputFrame {
  /** -1〜1。y は下が正 */
  x: number;
  y: number;
  fire: boolean;
  jumpHeld: boolean;
  /** このフレームで新しく押されたか */
  jump: boolean;
  dodge: boolean;
  reload: boolean;
  use: boolean;
  /** 拾うボタンを押し続けているか */
  useHeld: boolean;
  heal: boolean;
  /** 銃と近接を持ち替える */
  swap: boolean;
  /** もう1丁の銃に持ち替える */
  swapGun: boolean;
}

/** 前回の続き。無いものは初期値から始める */
export interface WorldStart { x: number; y: number; hp?: number; ammo?: number; /** 弾の種類ごとの総数。装填済みの分も含む */ rounds?: Rounds; bag?: string[]; drops?: { item: string; x: number; y: number }[] | null; skills?: string[]; blueprints?: string[]; /** もう読んだ書き置き */ notes?: string[];
  /** この部屋でもう倒した敵の番号 */
  dead?: number[];
  /** 倒したことのあるボス */
  bosses?: string[];
  /** もう1丁の銃と、その装填済みの弾 */
  second?: { tune: PlayerTuning; ammo?: number };
  /** 途中で部屋を出た放水の、始まってからの秒数 */
  surge?: number | null;
  /** 前の部屋から引き継ぐ動き */
  carry?: Partial<Pick<Player, "facing" | "vx" | "vy" | "stamina" | "mode" | "runTime" | "aim" | "hold">>;
}

/** 画面側に知らせる出来事 */
export interface WorldEvent { type: "pick" | "full" | "heal" | "fallen" | "gate" | "camp" | "crate" | "empty" | "noRoom" | "ammoMax" | "barrier" | "boss" | "exit" | "gun" | "valve" | "surge" | "gas" | "note" | "relic"; /** 品のID。boss では敵のID、exit では出口のID */ item: string }

/** 音を鳴らすための出来事。1計算ごとに作り直す。v は強さ */
export interface Cue { id: string; x: number; y: number; v: number }

/** 走りで片足が着く間隔（runTime の秒）。絵の12コマで2歩 */
export const STEP_SEC = 0.348;
/** 弾や刃が当たると、金属の音がする敵 */
const METAL = new Set(["drone", "truck", "sorter"]);
/** 仕分け機の車輪の音の間隔と、押し板が伸びる長さ（px） */
const SORTER_STEP = 46, PRESS = 74;
/** 犬の足音の間隔（px） */
const DOG_STEP = 40;
/** ドロハミが這う音と、鳥の足音の間隔 */
const MUD_STEP = 34, BIRD_STEP = 30;
/** 人の敵が1歩で進む距離 */
const RAIDER_STEP = 56;

export const NO_INPUT: InputFrame = { x: 0, y: 0, fire: false, jumpHeld: false, jump: false, dodge: false, reload: false, use: false, useHeld: false, heal: false, swap: false, swapGun: false };

export interface Player extends Box {
  prevX: number; prevY: number;
  vx: number; vy: number;
  facing: 1 | -1;
  grounded: boolean;
  crouching: boolean;
  /** 照準角（度）。上が正 */
  aim: number;
  stamina: number;
  coyote: number; jumpBuffer: number; dodgeBuffer: number;
  dropTimer: number;
  dodgeTime: number; dodgeDir: 1 | -1; backstep: boolean;
  /** 滑っているか。頭の上がふさがっている間は、時間が過ぎても続く */
  sliding: boolean;
  fireCooldown: number;
  hp: number; hurtTime: number; safeTime: number;
  /** 空中でもう跳んだか。噴射の見た目の残り時間 */
  boosted: boolean; jetTime: number;
  /** 装填済みの弾と、残りの弾 */
  ammo: number; reloadTime: number;
  mode: "gun" | "melee";
  /** 振っている残り時間 */
  swing: number;
  /** 見た目用の経過時間 */
  /** 撃ち続けてたまった、弾のぶれ（度） */ heat: number;
  /** ワイヤーで引き寄せられている先のフックと、経った時間 */
  wire: { x: number; y: number; time: number } | null;
  /** ワイヤーから離れて跳ね上がっている間。ボタンを離しても低くならない */
  slung: boolean;
  runTime: number; stateTime: number; landTime: number; flashTime: number;
  /** 銃を構えている残り時間。0なら下ろして持つ */
  readyTime: number;
  /** 品に手を伸ばし続けた時間。離したり動いたりすると0に戻る */
  pickHold: number;
  /** 手に持っている光り物の品と、投げる動きの残り時間 */
  hold: string | null; throwTime: number;
  /** 品を拾い上げる動きの残り時間と、その品 */
  pickTime: number; picked: { item: string; x: number; y: number } | null;
}

export interface Bullet { x: number; y: number; prevX: number; prevY: number; vx: number; vy: number; left: number; damage: number; hostile: boolean; /** 人が撃った実弾（光弾ではない） */ round?: boolean; /** 投げられたくず。落ちる速さ */ fall?: number; /** まだ突き抜けられる数と、もう当たった敵 */ pierce: number; through: Set<Enemy> }
export interface Spark { x: number; y: number; time: number; kind: "wall" | "hit" | "weak" | "dead" | "pick" | "puff" | "boom" | "blast" | "splash" | "shard" | "ripple" }

/** 射程の短い銃で狙う距離の上限。弾は銃口から出るので、腕と銃の長さだけ遠くまで狙える */
const LOCK_RANGE = 360;
/** 射撃をやめてから、銃を下ろし始めて下ろし終わるまでの時間 */
const READY_SEC = 0.6;
/** 品を拾う動きの長さ。つかむところから後は GRAB_SEC */
export const PICK_SEC = 0.54;
export const GRAB_SEC = 0.45;
/** 品と昇降機などが重なっているとき、これより短く押せば昇降機などを使う */
const TAP_SEC = 0.25;
/** 探る音の間隔 */
const SEARCH_SEC = 0.7;
/** ワイヤーの届く長さ、巻き取る速さ、あきらめるまでの時間。フックから足元までの長さと、離れるときに跳ね上がる速さ（ジャンプに対する割合） */
const WIRE_REACH = 280, WIRE_SPEED = 640, WIRE_SEC = 0.7, WIRE_HANG = 112, WIRE_HOP = 0.72;
/** 光り物が敵の気を引いている時間、投げる動きの長さ */
export const LURE_SEC = 6, THROW_SEC = 0.32;
/** 投げた光り物。time は、最初に床へ当たってからの残り時間 */
export interface Lure extends Box { item: string; vx: number; vy: number; rest: boolean; time: number | null; spin: number }
/** 噴射の炎が見える時間 */
export const JET_SEC = 0.24;
/** 燃え続ける時間と、傷を受ける間隔 */
export const BURN_SEC = 3;
const BURN_TICK = 0.5;
/** セーフゾーンの目印から左右へ、敵に見つからない広さ */
const SAFE_REACH = 170;

/** 浅瀬での走る速さ、ジャンプの高さの割合 */
const WADE_RUN = 0.7, WADE_JUMP = 0.8;
/** 足がこれより深く沈む水では、体が浮く */
export const FLOAT_DEPTH = 52;
/** 浮き上がる速さと、水位が変わるのにかかる時間 */
const RISE_SPEED = 110, LEVEL_SEC = 2.4;
/** 放水で、水槽が空になるまでと、足元の水がたまるまでの時間。落ちる水に押される速さ */
const TANK_SEC = 7, SWELL_SEC = 5, FALL_PUSH = 330;
/** 防毒フィルタなしで息が続く時間。過ぎると、CHOKE_SEC ごとに傷を受ける */
export const BREATH_SEC = 6;
const CHOKE_SEC = 0.5, CHOKE_HP = 4;

/** カエリビトの足音の間隔 */
const PAW_STEP = 52;
const approach = (v: number, to: number, by: number): number =>
  v < to ? Math.min(to, v + by) : Math.max(to, v - by);

/** 右向きの絵の点を、上へ deg 度回す（y は下が正） */
export function turnUp(x: number, y: number, deg: number): [number, number] {
  const r = (deg * Math.PI) / 180;
  return [x * Math.cos(r) + y * Math.sin(r), y * Math.cos(r) - x * Math.sin(r)];
}

/** フックの輪の位置 */
export const hookPoint = ([c, r]: [number, number]): { x: number; y: number } => ({ x: (c + 0.5) * TILE, y: r * TILE + 8 });

/** 水の柱の今の様子。off 止まっている → warn しずくが落ちる → on 落ちている */
export function fallNow(s: Surge, i: number, t: number): "off" | "warn" | "on" {
  const [all, warn, on] = s.cycle, k = t - (s.falls[i]?.phase ?? 0);
  if (k < 0 || t >= s.sec) return "off";
  return k % all < warn ? "warn" : k % all < warn + on ? "on" : "off";
}

export class World {
  readonly player: Player;
  /** 今の性能。銃を持ち替えると中身が入れ替わる */
  readonly tune: PlayerTuning;
  bullets: Bullet[] = [];
  sparks: Spark[] = [];
  time = 0;
  shots = 0;
  kills = 0;
  /** 倒した敵のID。画面側が読んで空にする */
  slain: string[] = [];
  enemies: Enemy[] = [];
  target: Enemy | null = null;
  /** カゲバリの巣が張ってある天井 */
  readonly webs: { x: number; y: number }[];
  /** 倒したボスの残骸 */
  wreck: { id: string; x: number; y: number; facing: 1 | -1; at: number } | null = null;
  /** 地面が揺れている強さ。見た目だけに使う */
  quake = 0;
  private readonly beaten: Set<string>;
  /** 背負っている品。1マスに1つ */
  readonly bag: string[] = [];
  readonly drops: Drop[] = [];
  /** 手の届く所にある品 */
  near: Drop | null = null;
  /** 目の前にある物。品が手元にあるときは、先に品を拾う */
  spot: "gate" | "camp" | "crate" | "barrier" | "locked" | "valve" | "surge" | "note" | "shelf" | "relic" | null = null;
  /** ワイヤーが届くフックの番号。なければ -1 */
  hook = -1;
  /** 投げてある光り物。新しく投げると、前の物は消える */
  lure: Lure | null = null;
  /** 最後に使ったフック。着地するか、ほかのフックを使うまで、続けては使えない */
  private usedHook = -1;
  /** 放水が始まってからの秒数。落ちていなければ null */
  surge: number | null = null;
  /** 毒の中で、あと何秒息が続くか */
  breath = BREATH_SEC;
  private choke = 0;
  private inGas = false;
  /** この部屋で倒した敵の番号 */
  dead: number[];
  /** 部屋を出た後。次の部屋に替わるまで、続けて知らせない */
  private left = false;
  /** 覚えた探索スキル */
  readonly skills: Set<string>;
  readonly blueprints: Set<string>;
  readonly notes: Set<string>;
  events: WorldEvent[] = [];
  cues: Cue[] = [];
  /** 今の一振りで当てた敵 */
  private readonly struck = new Set<Enemy>();
  /** もう1丁の銃。持ち替えると、手の銃と入れ替わる */
  other: { tune: PlayerTuning; ammo: number } | null = null;
  /** 装填していない弾。銃の種類ごとに分かれ、同じ種類の銃なら分け合う */
  private stock: Rounds = {};
  /** 手を伸ばしている品 */
  private reaching: Drop | null = null;
  /** 拾えないと知らせたので、いちど離すまで何もしない */
  private spent = false;
  /** 拾うボタンを押してからの時間。離したか、長押しになったら null */
  private tap: number | null = null;
  /** 近接ボタンを押したことを覚えておく残り時間。振り終わる直前の1回を無駄にしない */
  private swingWait = 0;
  private wasFire = false;
  /** 攻撃してから、敵に居場所を知られている残り時間 */
  private noise = 0;
  private healWait = 0;
  private emptySec = 0;
  private readonly gravity: number;
  private readonly jumpSpeed: number;

  constructor(readonly map: TileMap, tune: PlayerTuning, private readonly defs: Record<string, EnemyDef> = {}, at?: WorldStart, private readonly loot?: LootData & { rng: Rng }) {
    this.tune = { ...tune };
    this.gravity = (2 * tune.jumpHeight) / tune.jumpApexSec ** 2;
    this.jumpSpeed = (2 * tune.jumpHeight) / tune.jumpApexSec;
    const cell = map.room.spawn ?? [1, map.room.exits?.[0]?.at ?? map.rows - 2];
    const spawn = { x: (cell[0] + 0.5) * TILE, y: cell[1] * TILE };
    let start = spawn;
    this.skills = new Set(at?.skills);
    this.blueprints = new Set(at?.blueprints);
    this.notes = new Set(at?.notes);
    this.dead = [...at?.dead ?? []];
    this.beaten = new Set(at?.bosses);
    if (at && Number.isFinite(at.x) && Number.isFinite(at.y) && at.y > 0 && at.y <= map.height
      && !map.overlaps({ ...at, w: tune.width, h: tune.slideH })) start = { x: at.x, y: at.y };
    this.player = {
      ...start, prevX: start.x, prevY: start.y, w: tune.width, h: tune.standH,
      vx: 0, vy: 0, facing: 1, grounded: false, crouching: false, aim: 0, stamina: tune.staminaMax,
      coyote: 0, jumpBuffer: 0, dodgeBuffer: 0, dropTimer: 0,
      dodgeTime: 0, dodgeDir: 1, backstep: false, sliding: false, fireCooldown: 0, boosted: false, jetTime: 0,
      heat: 0, runTime: 0, stateTime: 0, landTime: 0, flashTime: 0, readyTime: 0, pickHold: 0, pickTime: 0, picked: null, hold: null, throwTime: 0, wire: null, slung: false,
      hp: tune.hpMax, hurtTime: 0, safeTime: 0, ammo: tune.magazine, reloadTime: 0, mode: "gun", swing: 0,
    };
    if (!this.canStand()) this.slide(1, 0); // 狭い所で中断したら、滑っている途中から続ける
    if (at?.hp && at.hp > 0) this.player.hp = Math.min(tune.hpMax, at.hp);
    if (at?.ammo !== undefined) this.player.ammo = Math.max(0, Math.min(tune.magazine, at.ammo));
    if (at?.second) {
      const { tune: second, ammo = second.magazine } = at.second;
      this.other = { tune: { ...second }, ammo: Math.max(0, Math.min(second.magazine, ammo)) };
    }
    this.setRounds(at?.rounds ?? tune.ammoMax);
    if (at?.carry) Object.assign(this.player, at.carry);
    this.bag.push(...at?.bag ?? []);
    if (at?.drops) this.drops.push(...at.drops.map((d) => makeDrop(d.item, d.x, d.y)));
    else for (const s of map.room.loot ?? []) if (this.present(s.rate ?? this.loot?.spots?.[s.table] ?? 1)) this.scatter(s.table, (s.at[0] + 0.5) * TILE, s.at[1] * TILE);
    const pit = map.room.drop;
    if (pit && (this.beaten.size && map.room.enemies?.some((e) => this.beaten.has(e.id)) || this.player.y > (pit.rows[1] + 1) * TILE)) map.open(pit.id); // 床が抜けた後で中断していたら、下の階から続ける
    if (at?.surge != null && map.room.surge && map.high) {
      this.surge = at.surge;
      map.swell = 1;
    }
    this.webs = (map.room.enemies ?? []).filter((e) => defs[e.id]?.ai === "lurk").map((e) => ({ x: (e.at[0] + 0.5) * TILE, y: e.at[1] * TILE }));
    this.spawnEnemies();
  }

  /** 持っていない銃の弾は、手の銃の弾に替えて落とす */
  private usable(id: string): string {
    const items = this.loot?.items ?? {}, cal = items[id]?.cal;
    if (!cal || [this.tune.cal, this.other?.tune.cal].includes(cal)) return id;
    return Object.keys(items).find((k) => items[k]?.cal === this.tune.cal) ?? id;
  }

  private scatter(table: string, x: number, y: number, vy = 0): void {
    if (!this.loot) return;
    const t = this.loot.tables[table];
    if (!t) throw new Error(`抽選表がありません: ${table}`);
    this.drops.push(makeDrop(this.usable(rollTable(t, this.loot.rng)), x, y, vy));
  }

  private spawnEnemies(): void {
    for (const [slot, e] of (this.map.room.enemies ?? []).entries()) {
      const def = this.defs[e.id];
      if (def?.boss && (this.beaten.has(e.id) || this.dead.includes(slot))) {
        this.wreck ??= { id: e.id, x: (e.at[0] + 0.5) * TILE, y: this.map.room.drop ? this.map.floorBelow((e.at[0] + 0.5) * TILE, e.at[1] * TILE) : e.at[1] * TILE, facing: -1, at: -99 };
        continue;
      }
      if (this.dead.includes(slot) || (e.late && this.surge === null)) continue;
      if (this.enemies.some((o) => o.slot === slot)) continue;
      if (!def) throw new Error(`敵の定義がありません: ${e.id}`);
      this.enemies.push(createEnemy(e.id, def, (e.at[0] + 0.5) * TILE, e.at[1] * TILE, slot, e.path ? [(e.path[0] + 0.5) * TILE, (e.path[1] + 0.5) * TILE] : null));
      const made = this.enemies.at(-1);
      if (def.boss && this.map.fallen && made) { // 床の抜けた後で中断していたら、下の階で後半から
        made.hp = def.hp * RAGE - 1;
        made.y = made.prevY = made.homeY = this.map.floorBelow(made.x, made.y);
      }
    }
  }

  get alive(): boolean {
    return this.player.hp > 0;
  }

  get dodging(): boolean {
    return this.player.dodgeTime > 0 || this.player.sliding;
  }

  get invincible(): boolean {
    return this.dodging && !this.player.sliding && this.tune.dodgeSec - this.player.dodgeTime < this.tune.invincibleSec;
  }

  /** 上半身の傾きを含めた肩の位置 */
  shoulder(aim = this.player.aim): { x: number; y: number } {
    const p = this.player;
    const k = this.tune;
    const [dx, dy] = turnUp(-k.waistX, -k.waistUp, aim * k.leanRatio);
    return { x: p.x + (k.waistX + dx) * p.facing, y: p.y - (p.crouching ? k.shoulderCrouch : k.shoulderStand) + k.waistUp + dy };
  }

  private cue(id: string, at: { x: number; y: number } = this.player, v = 1): void {
    if (this.cues.some((c) => c.id === id && c.x === at.x && c.y === at.y)) return; // 散弾が同時に当たっても、音は1つにする
    this.cues.push({ id, x: at.x, y: at.y, v });
  }

  /** 足が水に浸かっている深さ。水の外は0 */
  get depth(): number {
    const top = this.map.surface(this.player.x, this.player.y);
    return top === null ? 0 : Math.max(0, this.player.y - top);
  }

  private get wet(): boolean {
    return this.depth > 5;
  }

  /** 足元の材質 */
  private get floor(): string {
    if (this.wet) return "water";
    return this.map.ground(this.player).thin ? "metal" : "stone";
  }

  /** 確率が1なら乱数を使わない */
  private present(rate: number): boolean {
    return rate >= 1 || !this.loot || this.loot.rng.next() < rate;
  }

  step(input: InputFrame, dt: number): void {
    this.cues = [];
    this.time += dt;
    this.quake = Math.max(0, this.quake - dt * 2.2);
    if (!this.alive) input = NO_INPUT;
    const p = this.player;
    const k = this.tune;
    p.prevX = p.x;
    p.prevY = p.y;
    p.stateTime += dt;
    for (const key of ["coyote", "jumpBuffer", "dodgeBuffer", "dropTimer", "dodgeTime", "fireCooldown", "landTime", "flashTime", "hurtTime", "safeTime", "swing", "jetTime", "readyTime", "pickTime", "throwTime"] as const)
      p[key] = p[key] - dt > 1e-9 ? p[key] - dt : 0; // 小数の誤差で1回余分に続くのを防ぐ
    if (p.fireCooldown <= 0 || p.reloadTime > 0) p.heat = Math.max(0, p.heat - (k.bloom?.calm ?? 0) * dt);
    if (input.jump) p.jumpBuffer = k.bufferSec;
    if (input.dodge) p.dodgeBuffer = k.bufferSec;
    if (p.grounded) {
      p.coyote = k.coyoteSec;
      p.boosted = false;
    }
    if (!this.dodging) p.stamina = Math.min(k.staminaMax, p.stamina + k.staminaRegen * dt);

    this.map.level = approach(this.map.level, this.map.high ? 1 : 0, dt / (this.map.room.surge ? TANK_SEC : LEVEL_SEC));
    const lifts = this.map.room.lifts ?? [], before = lifts.map((l) => liftNow(l, this.map.clock).y + liftNow(l, this.map.clock).x0);
    this.map.runLifts(p.grounded && p.dropTimer <= 0 ? p : null, dt);
    for (const [i, l] of lifts.entries()) { // 棚が止まったり動き出したりする音
      const at = liftNow(l, this.map.clock), moving = at.y + at.x0 !== before[i], next = liftNow(l, this.map.clock + dt);
      if (moving !== (next.y + next.x0 !== at.y + at.x0)) this.cue(moving ? "lift.stop" : "lift.go", { x: (at.x0 + at.x1) / 2, y: at.y });
    }
    this.updateSurge(dt);
    this.hook = this.findHook(input);
    this.updateStance(input);
    this.updateDodge(input);
    this.updateMove(input, dt);
    this.updateAim(input, dt);
    this.updateMode(input);
    this.updateReload(input, dt);
    if (p.mode === "gun") this.updateFire(input);
    else this.updateMelee(input, dt);
    this.wasFire = input.fire;
    if (input.fire && p.mode === "gun" && this.alive) p.readyTime = READY_SEC;
    // ほかのことを始めたら、拾う動きはすぐに打ち切る
    if (!this.still(input)) p.pickTime = 0;
    this.updateGas(dt);
    this.updateItems(input, dt);
    this.updateLure(dt);
    this.updateEnemies(dt);
    this.updateShots(dt);
    const exit = this.left || !this.alive ? null : this.map.exitAt(p.x, p.y);
    if (exit) {
      this.left = true;
      this.events.push({ type: "exit", item: exit });
    }
  }

  /** 立ち止まっていて、ほかの動きをしていないか */
  private still(input: InputFrame): boolean {
    const p = this.player;
    return this.alive && p.grounded && !this.dodging && !input.fire && Math.abs(input.x) < 0.2 && Math.abs(p.vx) < 20 && p.hurtTime <= 0 && p.reloadTime <= 0 && p.swing <= 0;
  }

  private canStand(): boolean {
    const p = this.player;
    return !this.map.overlaps({ x: p.x, y: p.y, w: p.w, h: this.tune.standH });
  }

  private slide(dir: 1 | -1, sec: number): void {
    const p = this.player;
    p.sliding = true;
    p.crouching = p.backstep = false;
    p.h = this.tune.slideH;
    p.dodgeDir = p.facing = dir;
    p.dodgeTime = sec;
    p.stateTime = 0;
  }

  private setCrouch(on: boolean): void {
    const p = this.player;
    if (on === p.crouching) return;
    if (!on && !this.canStand()) return;
    p.crouching = on;
    if (p.grounded) this.cue("crouch");
    p.h = on ? this.tune.crouchH : this.tune.standH;
  }

  private updateStance(input: InputFrame): void {
    const p = this.player;
    if (p.sliding) {
      if (p.dodgeTime > 0 || !this.canStand()) return;
      p.sliding = false;
      p.h = this.tune.standH;
    }
    const down = input.y > 0.6 && Math.abs(input.x) < 0.5;
    if (!p.grounded || this.dodging) this.setCrouch(false);
    // 射撃中は新しくしゃがまず、しゃがんでいれば保つ
    else if (input.fire) this.setCrouch(p.crouching && input.y > -0.6 && Math.abs(input.x) < 0.5);
    else this.setCrouch(down);
  }

  private updateDodge(input: InputFrame): void {
    const p = this.player;
    const k = this.tune;
    if (p.dodgeBuffer <= 0 || this.dodging || !p.grounded || p.hurtTime > 0 || p.stamina < k.dodgeCost) return;
    if (input.y > 0.5 && this.skills.has("slide")) {
      p.dodgeBuffer = 0;
      p.stamina -= k.dodgeCost;
      this.slide(Math.abs(input.x) < 0.2 ? p.facing : input.x > 0 ? 1 : -1, k.slideSec);
      this.cue("slide");
      return;
    }
    this.setCrouch(false);
    if (p.crouching) return;
    p.dodgeBuffer = 0;
    p.stamina -= k.dodgeCost;
    p.dodgeTime = k.dodgeSec;
    p.stateTime = 0;
    p.backstep = Math.abs(input.x) < 0.3;
    if (!p.backstep) p.facing = input.x > 0 ? 1 : -1;
    this.cue(p.backstep ? "backstep" : "roll");
    p.dodgeDir = p.backstep ? (p.facing === 1 ? -1 : 1) : p.facing;
  }

  /** ワイヤーが届く、いちばん近いフック。スティックを倒している側だけから選ぶ */
  private findHook(input: InputFrame): number {
    const { hooks } = this.map.room, p = this.player;
    if (p.grounded) this.usedHook = -1;
    if (!hooks || !this.skills.has("grapple") || !this.alive || p.wire) return -1;
    const y0 = p.y - 80, side = Math.abs(input.x) < 0.2 ? 0 : Math.sign(input.x);
    let found = -1, least = WIRE_REACH;
    for (const [i, at] of hooks.entries()) {
      const { x, y } = hookPoint(at), d = Math.hypot(x - p.x, y - y0);
      if (i === this.usedHook || d >= least || y > p.y - 90 || (x - p.x) * side < -30 || this.map.raycast(p.x, y0, x, y)) continue;
      found = i;
      least = d;
    }
    return found;
  }

  /** ワイヤーで引き寄せられている間の動き。着くか、何かに当たると、跳ね上がって離れる */
  private updateWire(input: InputFrame, dt: number): void {
    const p = this.player, w = p.wire;
    if (!w) return;
    w.time += dt;
    const dx = w.x - p.x, dy = w.y + WIRE_HANG - p.y, left = Math.hypot(dx, dy), go = Math.min(1, (WIRE_SPEED * dt) / (left || 1));
    p.vx = Math.abs(input.x) < 0.2 ? 0 : Math.sign(input.x) * this.tune.runSpeed;
    const wall = this.map.moveX(p, dx * go), stop = this.map.moveY(p, dy * go, true);
    if (Math.abs(dx) > 8) p.facing = dx > 0 ? 1 : -1;
    if (go < 1 && !wall && !stop && w.time < WIRE_SEC && p.hurtTime <= 0 && this.alive) return;
    p.wire = null;
    p.vy = p.hurtTime > 0 ? 0 : -this.jumpSpeed * WIRE_HOP;
    p.slung = true;
    p.boosted = false;
    p.stateTime = 0;
  }

  private updateMove(input: InputFrame, dt: number): void {
    const p = this.player;
    const k = this.tune;
    if (p.wire) return this.updateWire(input, dt);
    if (p.hurtTime > 0 || !this.alive) {
      p.vx = approach(p.vx, 0, k.accelGround * 0.4 * dt);
    } else if (p.sliding) {
      p.vx = (p.dodgeDir * k.slideDistance) / k.slideSec;
    } else if (this.dodging) {
      p.vx = (p.dodgeDir * k.dodgeDistance) / k.dodgeSec;
    } else {
      const want = p.crouching || Math.abs(input.x) < 0.2 ? 0 : Math.sign(input.x) * k.runSpeed * (this.wet && !k.wade ? WADE_RUN : 1);
      // 回避の直後に滑らないよう、走る速さより上は残さない
      p.vx = Math.max(-k.runSpeed, Math.min(k.runSpeed, p.vx));
      p.vx = approach(p.vx, want, (p.grounded ? k.accelGround : k.accelAir) * dt);
      if (Math.abs(input.x) >= 0.2 && p.swing <= 0) p.facing = input.x > 0 ? 1 : -1; // しゃがみ撃ちでも向きは変えられる
    }

    if (p.jumpBuffer > 0 && !this.dodging && p.hurtTime <= 0) {
      const g = this.map.ground(p);
      if (p.grounded && g.thin && input.y > 0.6) {
        p.jumpBuffer = 0;
        p.coyote = 0;
        this.cue("crouch");
        p.dropTimer = 0.2;
        p.grounded = false;
      } else if (p.coyote > 0) {
        this.setCrouch(false);
        if (!p.crouching) {
          p.jumpBuffer = 0;
          p.coyote = 0;
          p.vy = -this.jumpSpeed * (this.wet ? Math.sqrt(WADE_JUMP) : 1);
          this.cue(this.wet ? "jump.water" : "jump");
          p.grounded = false;
          p.stateTime = 0;
        }
      } else if (!p.grounded && this.hook >= 0) { // フックへワイヤーを掛けて、体を引き寄せる
        const at = hookPoint(this.map.room.hooks?.[this.hook] ?? [0, 0]);
        p.jumpBuffer = 0;
        p.wire = { ...at, time: 0 };
        p.vy = 0;
        p.stateTime = 0;
        this.usedHook = this.hook;
        this.hook = -1;
        this.cue("wire");
        this.cue("wire.hit", at);
        this.sparks.push({ ...at, time: 0.15, kind: "wall" });
        return this.updateWire(input, dt);
      } else if (!p.grounded && !p.boosted && this.skills.has("double_jump")) { // 補助スラスターで、空中からもう1回
        p.jumpBuffer = 0;
        p.boosted = true;
        p.vy = -Math.sqrt(2 * this.gravity * k.airJumpHeight);
        p.jetTime = JET_SEC;
        p.stateTime = 0;
        this.cue("boost");
        this.sparks.push({ x: p.x - 14 * p.facing, y: p.y - 24, time: 0.4, kind: "puff" });
      }
    }

    const before = p.vy;
    if (before >= 0) p.slung = false;
    if (before < 0 && !input.jumpHeld && !p.slung) p.vy = Math.max(before, -this.jumpSpeed * k.jumpCut);
    const v0 = p.vy;
    p.vy = Math.min(k.maxFall, p.vy + this.gravity * dt);

    if (this.map.moveX(p, p.vx * dt)) {
      p.vx = 0;
      if (p.sliding && p.dodgeTime <= 0 && p.hurtTime <= 0) p.dodgeDir = p.facing = p.dodgeDir === 1 ? -1 : 1; // 行き止まりなら引き返す
    }
    const dry = !this.wet;
    const feet = p.y, fell = this.map.moveY(p, ((v0 + p.vy) / 2) * dt, p.dropTimer > 0);
    const landed = p.vy >= 0 && p.dropTimer <= 0 && this.map.catchLift(p, feet, dt) ? "floor" : fell, hit = this.float(dt) ?? landed;
    const was = p.grounded;
    if (hit) p.vy = 0;
    p.grounded = hit === "floor";
    if (p.grounded && !was) {
      p.landTime = 0.12;
      if (v0 > 90) this.cue(`land.${this.floor}`, p, Math.min(1, v0 / k.maxFall));
    }
    if (dry && this.wet) this.sparks.push({ x: p.x, y: p.y - this.depth, time: 0.4, kind: "splash" });
    if (p.grounded && Math.abs(p.vx) > 20 && !this.dodging) {
      const ran = p.runTime;
      p.runTime += (dt * Math.abs(p.vx)) / k.runSpeed;
      if (ran === 0 || Math.floor(p.runTime / STEP_SEC) > Math.floor(ran / STEP_SEC)) this.cue(`step.${this.floor}`);
    }
    else p.runTime = 0;
  }

  /** 深い水では、胸まで沈んだところで浮く。水底に足が着く深さなら何もしない */
  private float(dt: number): "floor" | null {
    const p = this.player, top = this.map.surface(p.x, p.y);
    if (top === null || p.vy < 0 || p.y <= top + FLOAT_DEPTH) return null;
    this.map.moveY(p, Math.max(top + FLOAT_DEPTH, Math.min(p.y, p.prevY - RISE_SPEED * dt)) - p.y, false);
    return "floor";
  }

  /** 弁を開けた。水槽の水が落ち始め、音に引かれて集まってくる */
  private startSurge(): void {
    this.surge = 0;
    this.quake = 1;
    this.map.high = true;
    this.spawnEnemies();
  }

  /** 落ちる水。柱の下に入ると、足場から洗い流される。転がって抜けている間は流されない */
  private updateSurge(dt: number): void {
    const s = this.map.room.surge, p = this.player;
    this.map.swell = approach(this.map.swell, this.surge === null ? 0 : 1, dt / SWELL_SEC);
    if (!s || this.surge === null) return;
    const before = this.surge;
    this.surge += dt;
    for (const [i, f] of s.falls.entries()) {
      const now = fallNow(s, i, this.surge), x = ((f.at[0] + f.at[1] + 1) / 2) * TILE;
      if (now !== fallNow(s, i, before) && now !== "off") {
        this.cue(now === "warn" ? "fall.warn" : "fall.on", { x, y: this.map.surface(x, p.y) ?? p.y });
        if (now === "on") this.quake = Math.max(this.quake, 0.35);
      }
      if (now !== "on" || (this.dodging && !p.sliding) || !this.alive) continue;
      if (Math.abs(p.x - x) > ((f.at[1] - f.at[0] + 1) * TILE) / 2 || p.y < f.from * TILE || this.depth > 5) continue;
      if (p.grounded) this.sparks.push({ x: p.x, y: p.y - 60, time: 0.4, kind: "splash" });
      p.dropTimer = Math.max(p.dropTimer, 0.1);
      p.coyote = p.jumpBuffer = 0;
      p.vy = Math.max(p.vy, FALL_PUSH);
      p.grounded = false;
    }
    if (this.surge >= s.sec) this.surge = null;
  }

  /** いま落ちている水の、いちばん近い落ち口 */
  private roar(): number | undefined {
    const s = this.map.room.surge;
    if (!s || this.surge === null) return undefined;
    const t = this.surge, on = s.falls.filter((_, i) => fallNow(s, i, t) === "on");
    return on.length ? ((on[0]!.at[0] + on[0]!.at[1] + 1) / 2) * TILE : undefined;
  }

  /** 毒の中では息を止める。続かなくなると傷を受け、外へ出れば戻る */
  private updateGas(dt: number): void {
    const { gas } = this.map.room, p = this.player;
    const inside = !!gas && this.alive && p.x >= gas[0] * TILE && p.x < (gas[1] + 1) * TILE;
    if (inside && !this.inGas) this.events.push({ type: "gas", item: "" });
    this.inGas = inside;
    if (!inside || this.skills.has("gas")) {
      this.breath = Math.min(BREATH_SEC, this.breath + dt * 2);
      this.choke = 0;
      return;
    }
    this.breath = Math.max(0, this.breath - dt);
    if (this.breath > 0 || (this.choke += dt * (1 - (this.tune.resist ?? 0))) < CHOKE_SEC) return;
    this.choke = 0;
    p.hp = Math.max(0, p.hp - CHOKE_HP);
    this.cue(this.alive ? "choke" : "die");
  }

  private updateAim(input: InputFrame, dt: number): void {
    const p = this.player;
    const k = this.tune;
    const before = this.target;
    // スティックの角度をそのまま狙う角度にする。走りながらの小さな傾きでは動かさない
    const stick = Math.hypot(input.x, input.y) < 0.3 ? 0 : (Math.atan2(-input.y, Math.abs(input.x)) * 180) / Math.PI;
    const size = Math.abs(stick);
    const bent = size < 45 ? Math.max(0, ((size - k.aimDead) * 45) / (45 - k.aimDead)) : Math.min(size, k.aimMaxDeg);
    // しゃがみは下を押し続ける姿勢なので、下向きには狙わず水平に撃つ
    const attack = input.fire || p.swing > 0; // 1回押しただけの一振りも、最後まで敵を狙う
    const shooting = p.mode === "gun" && this.canFire(input);
    let want = !attack || (p.crouching && stick < 0) ? 0 : Math.sign(stick) * bent;
    this.target = null;
    if (attack && !this.dodging) {
      const from = this.shoulder(0); // 傾きで肩が動いても、標的の選び方が揺れないようにする
      const side = Math.abs(input.x) < 0.2 ? p.facing : input.x > 0 ? 1 : -1;
      const tilt = bent === 0 || (p.crouching && stick < 0) ? null : want;
      this.target = pickTarget({ ...from, range: p.mode === "melee" && k.melee ? k.melee.reach + 30 : Math.max(k.bulletRange, Math.min(LOCK_RANGE, k.bulletRange + k.muzzleReach)), maxDeg: k.aimMaxDeg, side, stick: tilt, current: before }, this.enemies, this.map);
      if (this.target) {
        if (p.swing <= 0) p.facing = (this.target.open ? aimPoint(this.target).x : this.target.x) >= p.x ? 1 : -1; // 収集車は、体の中心でなくエンジンの側を向く。 後ろの敵を撃つときは、向き直って後ずさりする
        const aimFrom = (deg: number): number => {
          const at = this.shoulder(deg);
          return Math.max(-k.aimMaxDeg, Math.min(k.aimMaxDeg, assist(angleTo(at.x, at.y, this.target as Enemy), tilt, k.aimOffsetMax)));
        };
        want = aimFrom(p.aim);
        if (shooting) for (let i = 0; i < 3; i++) want = aimFrom(want); // 狙うと肩も動くので、合うまでくり返す
      }
    }
    // 弾が出る瞬間は、必ず狙いを合わせておく。合わせている途中で撃つと、最初の1発が外れる
    if (shooting) p.aim = want;
    else p.aim = approach(p.aim, want, (k.aimMaxDeg / k.aimReturnSec) * dt);
  }

  /** 持っている弾の総数を種類ごとに。装填済みの分も含む */
  get ammo(): Rounds {
    const all = { ...this.stock };
    for (const [cal, n] of [[this.tune.cal, this.player.ammo], [this.other?.tune.cal ?? this.tune.cal, this.other?.ammo ?? 0]] as const) all[cal] = (all[cal] ?? 0) + n;
    return all;
  }

  /** 手の銃で使える弾の総数。同じ種類の銃がもう1丁あれば、その装填分も含む */
  get rounds(): number {
    return this.ammo[this.tune.cal] ?? 0;
  }

  /** 手の銃に込められる、残りの弾 */
  get reserve(): number {
    return this.stock[this.tune.cal] ?? 0;
  }

  /** 弾の総数を合わせる。簡易拠点で買ったり作ったりした弾は、残りの弾に加わる */
  setRounds(total: Rounds): void {
    this.stock = { ...total };
    const load = (cal: string, n: number): number => {
      const have = this.stock[cal] ?? 0, put = Math.min(n, have);
      this.stock[cal] = have - put;
      return put;
    };
    this.player.ammo = load(this.tune.cal, this.player.ammo);
    if (this.other) this.other.ammo = load(this.other.tune.cal, this.other.ammo);
  }

  /** 簡易拠点で銃を替えたとき。持っていた銃の弾はそのまま、新しい銃は装填済みにする */
  regun(tune: PlayerTuning, second: PlayerTuning | null = null): void {
    const p = this.player, total = this.ammo, id = (k: PlayerTuning): string => k.gunKey ?? k.gunArt ?? "";
    const loaded = new Map([[id(this.tune), p.ammo]]);
    if (this.other) loaded.set(id(this.other.tune), this.other.ammo);
    const left = (k: PlayerTuning): number => Math.min(loaded.get(id(k)) ?? k.magazine, k.magazine);
    if (id(tune) !== id(this.tune)) p.reloadTime = 0;
    Object.assign(this.tune, tune);
    p.hp = Math.min(p.hp, tune.hpMax);
    p.ammo = left(tune);
    this.other = second && { tune: { ...second }, ammo: left(second) };
    this.setRounds(total);
  }

  /** もう1丁と入れ替える。装填済みの弾は銃ごとに残る */
  private drawOther(): void {
    const p = this.player, { other } = this;
    if (!other) return;
    this.other = { tune: { ...this.tune }, ammo: p.ammo };
    Object.assign(this.tune, other.tune);
    p.ammo = other.ammo;
    p.heat = 0;
    p.hp = Math.min(p.hp, this.tune.hpMax);
    p.mode = "gun";
    p.reloadTime = 0;
    p.fireCooldown = Math.max(p.fireCooldown, 0.25); // 持ち替えで、撃つ間隔を縮められないようにする
    this.events.push({ type: "gun", item: this.tune.gunKey ?? "" });
  }

  /** ボスを倒すまで現れない箱か */
  get sealed(): boolean {
    const after = this.map.room.crate?.after;
    return !!after && !this.beaten.has(after);
  }

  /** ボスを倒した後に見つかる、持ち帰れない遺物の位置 */
  get relic(): { id: string; x: number; y: number } | null {
    const r = this.map.room.relic;
    return r && this.beaten.has(r.after) ? { id: r.id, x: (r.at[0] + 0.5) * TILE, y: r.at[1] * TILE } : null;
  }

  /** ボスと戦っていて、光り物を取れる棚があるか */
  get stocked(): boolean {
    return !!this.map.room.shelf && this.enemies.some((e) => e.def.boss);
  }

  /** この部屋の箱の中身を、もう持っているか */
  get crateDone(): boolean {
    const { crate } = this.map.room;
    return !crate || this.sealed || (crate.skill ? this.skills.has(crate.skill) : this.blueprints.has(crate.blueprint ?? ""));
  }

  /** 弾が尽きたまま撃とうとしたら、まだ撃てるもう1丁に、それもなければ近接武器に持ち替える */
  private updateMode(input: InputFrame): void {
    const p = this.player;
    if (p.swing > 0 || !this.alive) return;
    const empty = p.mode === "gun" && input.fire && this.rounds <= 0;
    const spare = !!this.other && this.other.ammo + (this.stock[this.other.tune.cal] ?? 0) > 0;
    if (this.other && ((input.swapGun && !this.dodging) || (empty && !input.swap && spare))) {
      this.cue(empty ? "dry" : "swap");
      this.drawOther();
      return;
    }
    if (!this.tune.melee || (!input.swap && !empty)) return;
    this.cue(empty ? "dry" : "swap");
    p.mode = p.mode === "gun" ? "melee" : "gun";
    p.reloadTime = 0;
    this.swingWait = 0;
    p.fireCooldown = Math.max(p.fireCooldown, 0.15);
    if (empty) this.events.push({ type: "empty", item: "" });
  }

  private updateMelee(input: InputFrame, dt: number): void {
    const p = this.player;
    const m = this.tune.melee;
    if (!m) return;
    this.swingWait = input.fire && !this.wasFire ? 0.25 : Math.max(0, this.swingWait - dt);
    if (this.dodging || p.hurtTime > 0 || !this.alive) p.swing = 0;
    else if ((input.fire || this.swingWait > 0) && p.swing <= 0 && p.fireCooldown <= 0) {
      p.swing = m.sec;
      this.cue(`swing.${m.swish}`);
      this.swingWait = 0;
      this.struck.clear();
    }
    const t = 1 - p.swing / m.sec;
    if (p.swing <= 0 || t < m.from || t > m.to) return;
    const s = this.shoulder();
    for (const e of [...this.enemies]) {
      if (this.struck.has(e) || buried(e)) continue;
      const r = rectOf(e);
      const near = (box: Rect): { x: number; y: number } | null => {
        const x = Math.max(box.x0, Math.min(box.x1, s.x)), y = Math.max(box.y0, Math.min(box.y1, s.y)), d = Math.hypot(x - s.x, y - s.y);
        // 体に重なるほど近い敵には、向きに関係なく当たる
        const off = Math.abs((Math.atan2(s.y - y, (x - s.x) * p.facing) * 180) / Math.PI - p.aim);
        return d > m.reach || (d > 12 && off > m.arc / 2) || this.map.raycast(s.x, s.y, x, y) ? null : { x, y };
      };
      // 見えているエンジンに届くなら、そこを打つ
      const engine = e.open ? near(weakRect(e)) : null, at = engine ?? near(r);
      if (!at) continue;
      const { x, y } = at, behind = e.def.ai === "sorter" && this.soft(e, p.facing); // 仕分け機の無防備な後ろ
      this.struck.add(e);
      this.sparks.push({ x, y: Math.min(y + 8, r.y1), time: 0.15, kind: engine || behind ? "weak" : "hit" });
      this.cue(METAL.has(e.def.ai) ? "metal.hit" : `flesh.${m.blow}`, e);
      this.damageEnemy(e, (this.tune.basePower ?? this.tune.power) * m.ratio * (e.open || behind ? this.tune.weakRate : 1), this.soft(e, p.facing));
      if (!e.def.armor) this.map.moveX(e, p.facing * m.push * 0.06);
      this.stagger(e, m.stun, p.facing * m.push);
    }
  }

  /** よろめきをため、いっぱいになったら隙を作って押す */
  private stagger(e: Enemy, amount: number, push: number): void {
    if (e.def.armor) return;
    e.stun += amount;
    if (e.stun < 0.999) return;
    e.stun = 0;
    enter(e, "recover");
    e.vx = push;
  }

  /** この計算で弾が出るか */
  private canFire(input: InputFrame): boolean {
    const p = this.player;
    return input.fire && p.fireCooldown <= 0 && !this.dodging && p.hurtTime <= 0 && p.reloadTime <= 0 && p.ammo > 0;
  }

  private updateFire(input: InputFrame): void {
    const p = this.player;
    const k = this.tune;
    if (!this.canFire(input)) return;
    p.ammo--;
    p.fireCooldown = 1 / k.fireRate;
    p.flashTime = 0.06;
    this.shots++;
    this.cue(k.report ?? "shot");
    const s = this.shoulder();
    const [mx, my] = turnUp(k.muzzleReach, -k.muzzleRise, p.aim);
    const x = s.x + mx * p.facing;
    const y = s.y + my;
    // 銃口より近い敵や壁には、その場で当てる
    const blocked = this.map.raycast(s.x, s.y, x, y);
    const pellets = k.pellets ?? 1;
    pellet: for (let i = 0; i < pellets; i++) {
      const through = new Set<Enemy>();
      let pierce = k.pierce ?? 0;
      while (this.hitEnemy(s.x, s.y, blocked?.x ?? x, blocked?.y ?? y, k.power, through, k.stagger, [Math.cos((p.aim * Math.PI) / 180) * p.facing, -Math.sin((p.aim * Math.PI) / 180)])) if (pierce-- <= 0) continue pellet;
      if (blocked) {
        this.sparks.push({ x: blocked.x, y: blocked.y + (i - (pellets - 1) / 2) * 3, time: 0.15, kind: "wall" });
        this.cue("bullet.stone", blocked);
        continue;
      }
      // 散弾は扇形に広げ、1粒ごとに速さを少し変えて、かたまりに見えないようにする
      const off = pellets > 1 ? (i / (pellets - 1) - 0.5) * (k.spread ?? 0) : Math.sin(this.shots * 2.4) * p.heat;
      const rad = ((p.aim + off) * Math.PI) / 180;
      const speed = k.bulletSpeed * (pellets > 1 ? 0.9 + ((i * 5) % 8) * 0.03 : 1);
      this.bullets.push({ x, y, prevX: x, prevY: y, vx: Math.cos(rad) * p.facing * speed, vy: -Math.sin(rad) * speed, left: k.bulletRange, damage: k.power, hostile: false, pierce, through });
    }
    if (k.bloom) p.heat = Math.min(k.bloom.max, p.heat + k.bloom.per);
  }

  private updateItems(input: InputFrame, dt: number): void {
    const p = this.player;
    this.healWait = Math.max(0, this.healWait - dt);
    for (const d of this.drops) fall(d, this.map, dt);
    this.near = null;
    this.spot = null;
    if (!this.alive) {
      p.pickHold = 0;
      return;
    }
    const { gate, safe, crate, barrier, valve, surge, note, shelf } = this.map.room;
    const by = (at: [number, number] | undefined, reach: number): boolean => !!at && p.grounded && !p.sliding && Math.abs((at[0] + 0.5) * TILE - p.x) < reach && Math.abs(at[1] * TILE - p.y) < 1;
    if (by(gate, 60)) this.spot = "gate";
    else if (by(safe?.at, 80)) this.spot = "camp";
    else if (crate && !this.crateDone && by(crate.at, 50)) this.spot = "crate";
    else if (barrier && !this.map.barrierOpen && by(barrier.at, 64)) this.spot = barrier.from === (p.x > (barrier.at[0] + 0.5) * TILE ? "r" : "l") && (!barrier.needs || this.skills.has(barrier.needs)) ? "barrier" : "locked";
    else if (by(valve?.at, 50)) this.spot = "valve";
    else if (surge && !this.map.high && by(surge.at, 50)) this.spot = "surge";
    else if (note && !this.notes.has(note.id) && by(note.at, 50)) this.spot = "note";
    else if (shelf && this.stocked && this.holding === null && shelf.at.some((at) => by(at, 64))) this.spot = "shelf";
    else if (this.relic && by(this.map.room.relic?.at, 92)) this.spot = "relic";
    let best = Infinity;
    for (const d of this.drops) {
      const dx = Math.abs(d.x - p.x);
      if (dx > this.tune.pickReach || d.y < p.y - p.h || d.y > p.y + 12 || dx >= best) continue;
      best = dx;
      this.near = d;
    }
    this.updateTap(input, dt);
    this.updateHold(input, dt);
    if (input.heal) this.useItem(this.quickHeal());
  }

  /** 昇降機などは1回押すだけで使う。品が重なっているときは、長押し（拾う）にならずに離したら使う */
  private updateTap(input: InputFrame, dt: number): void {
    if (input.use) this.tap = 0;
    if (this.tap === null) return;
    if (!this.near || !input.useHeld) {
      const { spot } = this;
      if (spot === "shelf") this.takeShiny();
      else if (spot && spot !== "locked") this.events.push({ type: spot, item: "" });
      if (this.spot === "surge") this.startSurge();
      if (!this.near && (!this.spot || this.spot === "locked")) this.throwLure(input);
      this.tap = null;
    } else if ((this.tap += dt) >= TAP_SEC) this.tap = null;
  }

  /** 手に持っている光り物。荷物から無くなっていれば null */
  get holding(): string | null {
    const { hold } = this.player;
    return hold && this.bag.includes(hold) ? hold : null;
  }

  /** 棚から光り物を1つ取って、そのまま手に持つ */
  private takeShiny(): void {
    const item = this.map.room.shelf?.item;
    if (!item) return;
    if (!this.bag.includes(item) && this.bag.length >= this.tune.bagSize) {
      this.events.push({ type: "noRoom", item });
      return;
    }
    if (!this.bag.includes(item)) this.bag.push(item);
    this.player.hold = item;
    this.cue("shelf");
  }

  /** 光り物を手に持つ。もう一度選ぶと、しまう */
  grip(id: string): void {
    this.player.hold = this.holding === id ? null : id;
  }

  /** 手の光り物を投げる。ふつうは9マスほど先、上を入れると高く、下を入れると手前に落ちる */
  private throwLure(input: InputFrame): void {
    const p = this.player, id = this.holding;
    if (!id || !this.alive || this.dodging || p.hurtTime > 0 || p.throwTime > 0 || p.wire) return;
    this.bag.splice(this.bag.lastIndexOf(id), 1);
    if (Math.abs(input.x) > 0.3) p.facing = input.x > 0 ? 1 : -1;
    const [vx, vy] = input.y < -0.5 ? [230, -590] : input.y > 0.5 ? [170, -180] : [310, -360];
    const at: Box = { x: p.x, y: p.y - p.h * 0.72, w: 14, h: 14 };
    if (!this.map.overlaps({ ...at, x: p.x + 16 * p.facing })) at.x += 16 * p.facing;
    this.lure = { ...at, item: id, vx: vx * p.facing, vy, rest: false, time: null, spin: 0 };
    p.throwTime = THROW_SEC;
    if (!this.holding) p.hold = null;
    this.cue("lure.throw");
  }

  /** 投げた光り物が、弾んで、音を立てて止まる */
  private updateLure(dt: number): void {
    const l = this.lure;
    if (!l) return;
    if (l.time !== null && (l.time -= dt) <= 0) {
      this.sparks.push({ x: l.x, y: l.y - 8, time: 0.35, kind: "pick" });
      this.lure = null;
      return;
    }
    if (l.rest) return;
    l.vy = Math.min(800, l.vy + 900 * dt);
    l.spin += l.vx * dt * 0.05;
    const land = (v: number): void => {
      l.time ??= LURE_SEC;
      this.cue("lure.hit", l, Math.min(1, v / 420));
    };
    if (this.map.moveX(l, l.vx * dt)) {
      land(Math.abs(l.vx));
      l.vx *= -0.35;
    }
    l.x = Math.max(8, Math.min(this.map.width - 8, l.x));
    const hit = this.map.moveY(l, l.vy * dt, false);
    if (!hit) return;
    const v = Math.abs(l.vy);
    if (hit === "floor") {
      if (v > 50) land(v);
      l.vx *= 0.5;
      l.rest = v < 110;
    }
    l.vy = l.rest ? 0 : hit === "floor" ? -v * 0.38 : 0;
  }

  /** 品のそばで、拾うボタンか下を押し続けると拾う。押したままなら、次の品も続けて拾う */
  private updateHold(input: InputFrame, dt: number): void {
    const p = this.player, d = this.near;
    const held = input.useHeld || (input.y > 0.6 && Math.abs(input.x) < 0.5);
    if (!held) this.spent = false;
    if (!held || !d || this.spent || !this.still(input)) {
      p.pickHold = 0;
      return;
    }
    if (this.reaching !== d) p.pickHold = 0;
    this.reaching = d;
    // 待たせてから断らないよう、持てないと分かっている品はすぐに知らせる。入れ替えの画面は、ボタンのときだけ開く
    const rounds = this.roundsOf(d.item);
    if (rounds ? this.roomFor(d.item) <= 0 : !input.useHeld && this.bag.length >= this.tune.bagSize) {
      this.events.push({ type: rounds ? "ammoMax" : "noRoom", item: d.item });
      this.spent = true;
      return;
    }
    if (Math.abs(d.x - p.x) > 8) p.facing = d.x > p.x ? 1 : -1; // 後ろの品は、向き直って拾う
    const before = p.pickHold;
    p.pickHold += dt;
    if (Math.ceil(p.pickHold / SEARCH_SEC) > Math.ceil(before / SEARCH_SEC)) this.cue("search");
    if (p.pickHold < this.tune.pickSec - 1e-9) return;
    p.pickHold = 0;
    this.pick(d);
  }

  private pick(d: Drop): void {
    const rounds = this.roundsOf(d.item);
    if (rounds) { // 弾は荷物の枠を使わず、持てる分だけ手持ちに足す
      const room = this.roomFor(d.item), cal = this.calOf(d.item);
      if (room <= 0) this.events.push({ type: "ammoMax", item: d.item });
      else {
        this.stock[cal] = (this.stock[cal] ?? 0) + Math.min(room, rounds);
        this.take(d);
      }
      return;
    }
    if (this.bag.length >= this.tune.bagSize) {
      this.events.push({ type: "full", item: d.item });
      this.spent = true;
      return;
    }
    this.bag.push(d.item);
    this.take(d);
  }

  private roundsOf(id: string): number {
    return this.loot?.items[id]?.rounds ?? 0;
  }

  private calOf(id: string): string {
    return this.loot?.items[id]?.cal ?? this.tune.cal;
  }

  /** その弾を、あと何発持てるか */
  private roomFor(id: string): number {
    const cal = this.calOf(id);
    return (this.tune.ammoMax[cal] ?? 0) - (this.ammo[cal] ?? 0);
  }

  private take(d: Drop): void {
    this.drops.splice(this.drops.indexOf(d), 1);
    if (this.near === d) this.near = null;
    this.player.pickTime = GRAB_SEC;
    this.player.picked = { item: d.item, x: d.x, y: d.y };
    this.sparks.push({ x: d.x, y: d.y - 14, time: 0.35, kind: "pick" });
    this.events.push({ type: "pick", item: d.item });
  }

  /** 回復ボタンで使う品の位置。減っている分に足りる、いちばん弱い品から使う */
  private quickHeal(): number {
    const need = this.tune.hpMax - this.player.hp;
    const list = this.bag.map((id, i) => ({ i, n: this.healOf(id) })).filter((v) => v.n > 0).sort((a, b) => a.n - b.n);
    return (list.find((v) => v.n >= need) ?? list.at(-1))?.i ?? -1;
  }

  healOf(id: string): number {
    const use = this.loot?.items[id]?.use;
    return use?.effect === "heal" ? use.amount : 0;
  }

  /** 使えたら true。HPが満タンなら減らさない */
  useItem(index: number): boolean {
    const id = this.bag[index];
    const p = this.player;
    const heal = id ? this.healOf(id) : 0;
    if (!id || heal <= 0 || !this.alive || this.healWait > 0 || p.hp >= this.tune.hpMax) return false;
    this.bag.splice(index, 1);
    p.hp = Math.min(this.tune.hpMax, p.hp + heal);
    this.healWait = this.loot?.items[id]?.use?.seconds ?? 0;
    this.events.push({ type: "heal", item: id });
    return true;
  }

  /** 足元に置く。また拾える */
  discard(index: number): void {
    const [id] = this.bag.splice(index, 1);
    if (id) this.drops.push(makeDrop(id, this.player.x, this.player.y));
  }

  /** 荷物の1つを置き、落ちている品を代わりに持つ */
  swap(index: number, d: Drop): void {
    const old = this.bag[index];
    if (old === undefined || !this.drops.includes(d) || this.roundsOf(d.item)) return;
    this.bag[index] = d.item;
    this.take(d);
    this.drops.push(makeDrop(old, d.x, d.y));
  }

  private updateReload(input: InputFrame, dt: number): void {
    const p = this.player;
    const k = this.tune;
    if (p.reloadTime > 0) {
      p.reloadTime -= dt;
      if (p.reloadTime > 1e-9) return;
      p.reloadTime = 0;
      const n = Math.min(k.magazine - p.ammo, this.reserve);
      p.ammo += n;
      this.stock[k.cal] = this.reserve - n;
    } else if (this.alive && p.mode === "gun" && this.reserve > 0 && (p.ammo <= 0 || (input.reload && p.ammo < k.magazine))) p.reloadTime = k.reloadSec;
  }

  /** 線分に最初に当たる敵へ傷を与える。弱点は体の内側にあるので、通り道が弱点を通れば弱点とみなす。 */
  private hitEnemy(x0: number, y0: number, x1: number, y1: number, power: number, through: Set<Enemy>, stagger = 0, dir: [number, number] = [x1 - x0, y1 - y0]): boolean {
    let first: Enemy | null = null;
    let at = Infinity;
    for (const e of this.enemies) {
      if (through.has(e) || buried(e)) continue;
      // 見えているエンジンへ向かう弾は、手前の車体で止めず、エンジンで当てる
      const body = segmentRect(x0, y0, x1, y1, rectOf(e)), soft = exposed(e) ? segmentRect(x0, y0, x1, y1, weakRect(e)) : null;
      if (body !== null && soft === null && this.toEngine(e, x1, y1, dir)) continue;
      // 頭は体の判定より前や上へ出ているので、弱点にも当たる
      const t = e.def.boss && soft !== null ? soft : Math.min(body ?? Infinity, soft ?? Infinity);
      if (t < at) {
        at = t;
        first = e;
      }
    }
    if (!first) return false;
    const n = Math.hypot(x1 - x0, y1 - y0) || 1;
    const ex = x0 + ((x1 - x0) / n) * (n * at + first.w);
    const ey = y0 + ((y1 - y0) / n) * (n * at + first.w);
    const open = this.soft(first, dir[0]), weak = open && segmentRect(x0, y0, ex, ey, weakRect(first)) !== null;
    this.cue(METAL.has(first.def.ai) ? "bullet.metal" : "bullet.flesh", first, weak ? 1.3 : 1);
    through.add(first);
    if (this.tune.burn) {
      if (first.burn <= 0) this.cue("ignite", first);
      first.burn = BURN_SEC;
      first.burnPower = (this.tune.basePower ?? this.tune.power) * this.tune.burn;
    }
    this.damageEnemy(first, power * (weak ? this.tune.weakRate : 1), open);
    if (stagger) this.stagger(first, stagger, Math.sign(x1 - x0) * 150);
    this.sparks.push({ x: x0 + (x1 - x0) * at, y: y0 + (y1 - y0) * at, time: 0.15, kind: weak ? "weak" : "hit" });
    return true;
  }

  /** 止まっている収集車の車体の中を、見えているエンジンへ向かって飛んでいるか */
  private toEngine(e: Enemy, x: number, y: number, [vx, vy]: [number, number]): boolean {
    const n = e.w / (Math.hypot(vx, vy) || 1);
    return !!e.def.boss && e.open && segmentRect(x, y, x + vx * n, y + vy * n, weakRect(e)) !== null;
  }

  /** 守りのない所へ当たるか。仕分け機は、前の押し板が傷を防ぐ。dirX は攻撃の向き */
  private soft(e: Enemy, dirX: number): boolean {
    return e.def.ai === "sorter" ? dirX * e.facing > 0 : exposed(e);
  }

  private damageEnemy(e: Enemy, amount: number, open = exposed(e)): void {
    e.hp -= open ? amount : amount * (e.def.armor ?? 1);
    e.flash = 0.08;
    if (e.def.ai === "bird") {
      if (e.state !== "chase") enter(e, "recover");
    } else if (e.def.ai === "lurk") provoke(e, this.player.x, this.player.y);
    else if (e.def.ai === "sorter") { // 後ろから撃たれると、少しして振り向く
      if (open && e.state === "idle" && e.turn <= 0) e.turn = SORT_ANGRY;
    } else if (e.state === "idle") {
      e.facing = this.player.x >= e.x ? 1 : -1;
      enter(e, "chase");
    }
    if (e.hp > 0) {
      if (e.def.ai === "dog" || e.def.ai === "bird") this.cue(`${e.def.ai}.yelp`, e);
      return;
    }
    this.cue(`${e.def.ai}.die`, e);
    this.kills++;
    this.slain.push(e.id);
    this.dead.push(e.slot);
    this.enemies = this.enemies.filter((o) => o !== e);
    if (this.target === e) this.target = null;
    const drop = this.loot?.foes[e.id];
    if (this.loot && drop && this.loot.rng.next() < drop.rate * (1 + (this.tune.dropRate ?? 0))) for (let i = 0, n = drop.n ?? 1; i < n; i++) this.scatter(drop.table, e.x + (i - (n - 1) / 2) * 60, e.y - 10, -190 - (i % 2) * 60);
    if (e.def.boss) {
      this.wreck = { id: e.id, x: e.x, y: e.y, facing: e.facing, at: this.time };
      this.bullets = this.bullets.filter((b) => !b.hostile);
      this.quake = 1;
      for (let i = 0; i < 5; i++) this.sparks.push({ x: e.x + (i - 2) * 62, y: e.y - 40 - ((i * 37) % 90), time: 0.8 + i * 0.16, kind: e.def.ai === "returner" ? (i % 2 ? "dead" : "shard") : "boom" });
      this.beaten.add(e.id);
      if (this.map.room.drop && !this.map.fallen) { // 床の上で倒しきったら、死骸の重みで床が抜ける
        this.map.open(this.map.room.drop.id);
        this.events.push({ type: "fallen", item: "" });
      }
      this.wreck.y = this.map.room.drop ? this.map.floorBelow(e.x, e.y - 1) : e.y;
      this.events.push({ type: "boss", item: e.id });
    }
    if (e.def.ai === "drone" || e.def.ai === "sorter") this.sparks.push({ x: e.x, y: e.y - e.h / 2, time: 0.5, kind: "blast" });
    else this.sparks.push({ x: e.x, y: e.y - e.h / 2, time: 0.35, kind: "dead" });
  }

  /** 無敵の間は false。from は攻撃が来た位置 */
  hurt(damage: number, fromX: number): boolean {
    const p = this.player;
    const k = this.tune;
    if (!this.alive || this.invincible || p.safeTime > 0) return false;
    p.hp = Math.max(0, p.hp - Math.round((damage * 100) / (100 + k.defense)));
    this.cue(this.alive ? "hurt" : "die");
    p.hurtTime = k.hurtSec;
    p.safeTime = k.safeSec;
    p.dodgeTime = 0;
    p.vx = (p.x >= fromX ? 1 : -1) * 190;
    return true;
  }

  /** セーフゾーンにいて、しばらく攻撃していなければ、敵に見つからない */
  get hidden(): boolean {
    const p = this.player;
    const at = this.map.room.safe?.at;
    return !!at && this.noise <= 0 && Math.abs((at[0] + 0.5) * TILE - p.x) < SAFE_REACH && Math.abs(at[1] * TILE - p.y) < 1;
  }

  private updateEnemies(dt: number): void {
    const p = this.player;
    this.noise = p.flashTime > 0 || p.swing > 0 ? 3 : Math.max(0, this.noise - dt);
    const alive = this.alive && !this.hidden;
    const wait = this.map.room.respawnSec;
    this.emptySec = wait && this.enemies.length === 0 ? this.emptySec + dt : 0;
    if (wait && this.emptySec > wait) {
      this.dead = [];
      this.spawnEnemies();
    }
    const seen = { x: p.x, y: p.y, h: p.h, alive, wet: this.wet, quiet: p.crouching || Math.abs(p.vx) < 20, loud: this.noise > 2.5, roar: this.roar() ?? this.bait?.x, ...(this.bait ? { lure: this.bait } : {}) };
    for (const e of this.enemies) {
      if (e.burn > 0) {
        e.burn = Math.max(0, e.burn - dt);
        // 撃ち続けて残り時間が戻っても途切れないよう、全体の時計で刻む
        if (Math.floor(this.time / BURN_TICK) > Math.floor((this.time - dt) / BURN_TICK)) {
          this.cue("burn", e);
          this.damageEnemy(e, e.burnPower * BURN_TICK);
          if (e.hp <= 0) continue;
        }
      }
      if (e.burn > 0 && buried(e)) e.burn = 0; // 泥と水で火が消える
      const { state, x, turn } = e, aboard = e.def.ai === "sorter" && p.grounded && p.dropTimer <= 0 && Math.abs(p.y - (e.y - e.h)) < 0.01 && Math.abs(p.x - e.x) < (e.w + p.w) / 2;
      const { fallen } = this.map, shot = stepEnemy(e, seen, this.map, dt);
      e.x = Math.max(e.w / 2, Math.min(this.map.width - e.w / 2, e.x)); // 出口から外へは出ない
      if (e.def.ai !== "returner" && e.state !== state && ((state === "idle" && e.state === "chase") || e.state === "windup" || e.state === "attack")) this.cue(e.def.boss && e.act === "throw" && e.state !== "chase" ? `${e.def.ai}.${e.state === "windup" ? "hopper" : "toss"}` : `${e.def.ai}.${e.state}`, e);
      if (e.def.ai === "dog" && e.grounded && Math.floor(e.x / DOG_STEP) !== Math.floor(x / DOG_STEP)) this.cue("dog.step", e);
      if (e.def.ai === "mud" && e.sunk === 0 && e.grounded && Math.floor(e.x / MUD_STEP) !== Math.floor(x / MUD_STEP)) this.cue("mud.step", e);
      if (e.def.ai === "mud" && state !== e.state && (e.state === "attack" || (state === "recover" && e.state === "idle"))) this.splash(e);
      if (e.def.ai === "bird" && e.grounded && Math.floor(e.x / BIRD_STEP) !== Math.floor(x / BIRD_STEP)) this.cue("bird.step", e);
      if (aboard) this.map.moveX(p, e.x - x);
      if (e.def.ai === "sorter" && Math.floor(e.x / SORTER_STEP) !== Math.floor(x / SORTER_STEP)) this.cue("sorter.roll", e);
      if (e.def.ai === "sorter" && e.turn > 0 && turn <= 0) this.cue("sorter.turn", e);
      if (e.def.ai === "lurk" && state !== e.state && (e.state === "recover" || e.state === "chase")) this.cue(e.state === "recover" ? "lurk.land" : "lurk.climb", e);
      if (e.def.ai === "raider" && e.grounded && Math.floor(e.x / RAIDER_STEP) !== Math.floor(x / RAIDER_STEP)) this.cue("raider.step", e);
      if (shot) this.bullets.push({ ...shot, prevX: shot.x, prevY: shot.y, left: 700, hostile: true, round: e.def.ai === "raider" || e.def.ai === "returner", ...(shot.fall ? { fall: shot.fall, left: 2400 } : {}), pierce: 0, through: new Set() });
      if ((e.def.ai === "dog" || e.def.ai === "mud" || e.def.ai === "lurk") && e.state === "attack" && !e.struck && touches(rectOf(e), rectOf(p)) && this.hurt(e.def.damage, e.x)) e.struck = true;
      if (e.def.ai === "sorter" && e.state === "attack" && !e.struck) { // 突き出した押し板
        const body = rectOf(e), push = { ...body, x0: e.facing > 0 ? e.x + 30 : e.x - 30 - PRESS, x1: e.facing > 0 ? e.x + 30 + PRESS : e.x - 30, y0: body.y0 + 24 };
        if (touches(push, rectOf(p)) && this.hurt(e.def.damage, e.x)) {
          e.struck = true;
          p.vx = e.facing * 420;
          p.vy = -210;
          p.grounded = false;
        }
      }
      if (e.def.ai === "returner") {
        if (shot) this.cue("returner.shot", e);
        this.returnerEffects(e, state, x, fallen);
      }
      if (e.def.ai !== "truck") continue;
      if (shot) this.cue("truck.throw", e);
      if (state === "attack" && e.state === "recover" && e.act === "ram") { // 壁にぶつかった
        this.cue("truck.crash", e);
        if (e.open) this.cue("truck.open", e, 0.9);
        this.quake = 1;
        for (let i = 0; i < 4; i++) this.sparks.push({ x: e.x + e.facing * (e.w / 2 + 8), y: e.y - 20 - i * 34, time: 0.35, kind: i % 2 ? "dead" : "weak" });
      }
      // 前へ少し張り出して当てる。出入り口のすき間に入っても、突進は避けられない
      const body = rectOf(e), ahead = e.facing * 24;
      const r = { ...body, x0: body.x0 + Math.min(0, ahead), x1: body.x1 + Math.max(0, ahead) };
      if (((e.state === "attack" && e.act === "ram") || (state === "attack" && e.act === "ram")) && !e.struck && touches(r, rectOf(p)) && this.hurt(e.def.damage, e.x - e.facing * e.w)) e.struck = true;
    }
    this.enemies = this.enemies.filter((e) => !e.gone);
    this.map.carts = this.enemies.filter((e) => e.def.ai === "sorter").map((e) => ({ x0: e.x - e.w / 2, x1: e.x + e.w / 2, y: e.y - e.h }));
    if (this.target?.gone) this.target = null;
  }

  /** カエリビトの当たりと、動きごとの音やほこり */
  private returnerEffects(e: Enemy, state: string, x: number, fallen: boolean): void {
    const p = this.player, body = rectOf(e), me = rectOf(p), dust = (n: number): void => { for (let i = 0; i < n; i++) this.sparks.push({ x: e.x + (i - (n - 1) / 2) * 44, y: e.y - 8 - (i % 2) * 14, time: 0.35, kind: "dead" }); };
    const ran = e.act === "dash" && (e.state === "attack" || state === "attack"), fell = e.act === "leap" && ((e.state === "attack" && e.vy > 0) || (state === "attack" && e.state === "recover"));
    if (!e.struck && ran && touches({ ...body, x0: Math.min(x, e.x) - 34, x1: Math.max(x, e.x) + 34, y0: e.y - 70 }, me) && this.hurt(e.def.dashDamage ?? 20, e.x - e.facing * 90)) e.struck = true;
    if (!e.struck && fell && touches(body, me) && this.hurt(e.def.damage, e.x)) e.struck = true; // 跳び上がる間は当たらない。下を走って抜けられる
    if (!e.struck && e.act === "claw" && e.state === "attack" && e.time > 0.04 && e.time < 0.2 && touches({ x0: e.facing > 0 ? e.x - 6 : e.x - CLAW_REACH, x1: e.facing > 0 ? e.x + CLAW_REACH : e.x + 6, y0: e.y - 128, y1: e.y }, me) && this.hurt(e.def.clawDamage ?? 24, e.x)) e.struck = true;
    if (e.grounded && e.state === "chase" && Math.floor(e.x / PAW_STEP) !== Math.floor(x / PAW_STEP)) this.cue("returner.step", e);
    if (fallen !== this.map.fallen) {
      this.cue("returner.break", e);
      this.events.push({ type: "fallen", item: "" });
      this.quake = 1;
      dust(9);
    }
    if (state === e.state) return;
    if (state === "idle") this.cue("returner.wake", e);
    else if (e.state === "windup") this.cue(e.act === "break" ? "returner.roar" : e.act === "leap" ? "returner.crouch" : e.act === "shot" ? "returner.aim" : e.act === "claw" ? "returner.raise" : "returner.coil", e);
    else if (e.state === "attack") {
      if (e.act === "claw") this.cue("returner.claw", e);
      else if (e.act === "dash") this.cue("returner.dash", e);
      else if (e.act !== "shot") this.cue("returner.leap", e);
    } else if (e.state === "recover" && state === "attack" && e.act !== "shot" && e.act !== "claw") {
      this.cue(e.act === "dash" ? "returner.stop" : "returner.land", e);
      if (e.act === "dash") this.sparks.push({ x: e.x + e.facing * 30, y: e.y - 8, time: 0.35, kind: "dead" });
      else {
        this.quake = Math.max(this.quake, 0.7);
        this.sparks.push({ x: e.x, y: e.y - 6, time: 0.45, kind: "ripple" });
        dust(5);
      }
      if (e.baited) this.lure = null; // 光り物は、爪の下でつぶれる
    }
    if (e.open) this.cue("returner.kneel", e);
  }

  /** 音を立てて転がっていて、敵の気を引く光り物 */
  private get bait(): Lure | null {
    return this.lure?.time != null ? this.lure : null;
  }

  /** 敵のまわりに上がる水しぶき */
  private splash(e: Enemy): void {
    const top = this.map.surface(e.x, e.y);
    if (top === null) return;
    for (const dx of [-0.3, 0.3]) this.sparks.push({ x: e.x + dx * e.w, y: top, time: 0.4, kind: "splash" });
  }

  private updateShots(dt: number): void {
    this.sparks = this.sparks.filter((s) => (s.time -= dt) > 0);
    this.bullets = this.bullets.filter((b) => {
      b.prevX = b.x;
      b.prevY = b.y;
      if (b.fall) b.vy += b.fall * dt;
      const nx = b.x + b.vx * dt;
      const ny = b.y + b.vy * dt;
      const hit = this.map.raycast(b.x, b.y, nx, ny);
      const ex = hit?.x ?? nx;
      const ey = hit?.y ?? ny;
      if (b.hostile) {
        // 回避や無敵の間は、弾が体を通り抜ける
        if (segmentRect(b.x, b.y, ex, ey, rectOf(this.player)) !== null && this.hurt(b.damage, b.x - b.vx)) return false;
      } else while (this.hitEnemy(b.x, b.y, ex, ey, b.damage, b.through, b.left > this.tune.bulletRange - (this.tune.staggerRange ?? 0) ? this.tune.stagger : 0)) if (b.pierce-- <= 0) return false;
      if (hit) {
        this.sparks.push({ ...hit, time: 0.15, kind: "wall" });
        this.cue("bullet.stone", hit);
        return false;
      }
      b.x = nx;
      b.y = ny;
      b.left -= Math.hypot(b.vx, b.vy) * dt;
      // 車体の中をエンジンへ向かう間は、射程が尽きても消さない
      return b.left > 0 || (!b.hostile && this.enemies.some((e) => segmentRect(b.prevX, b.prevY, nx, ny, rectOf(e)) !== null && this.toEngine(e, nx, ny, [b.vx, b.vy])));
    });
  }
}
