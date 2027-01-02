import type { Rect } from "./geom";
import type { Box, TileMap } from "./tilemap";
import { TILE } from "./tilemap";

export interface EnemyDef {
  name: string;
  ai: "dog" | "drone" | "raider" | "truck" | "mud" | "bird" | "lurk" | "sorter" | "returner";
  /** 奥のエリアにいる同じ敵の、毛色や塗装の違い */
  tint?: number;
  /** 一度倒すと、次の出撃からは残骸だけになる */
  boss?: boolean;
  /** 弱点が出ていないときに受ける傷の割合。押されず、よろめかない */
  armor?: number;
  w: number; h: number; hp: number;
  /** 弱点の四角 [x, y, 幅, 高さ]。右向き、足元の中央が原点 */
  weak: [number, number, number, number];
  /** 予備動作と攻撃で頭の位置が変わる敵の弱点 */
  weakWindup?: [number, number, number, number];
  weakAttack?: [number, number, number, number];
  sight: number; walk: number; speed: number;
  /** この距離まで近づくと攻撃に移る */
  near: number;
  windup: number; attackSec: number; recover: number;
  damage: number;
  /** 投げた物の傷 */
  shotDamage?: number;
  /** 高速移動の体と、爪の傷 */
  dashDamage?: number; clawDamage?: number;
  leapX?: number; leapY?: number; shotSpeed?: number;
  /** 人の敵：保つ間合い [近い, 遠い] */
  keep?: [number, number];
  /** 人の敵：水平に構えたときの銃口と、上半身を傾ける支点。足元が原点 */
  muzzle?: [number, number]; pivot?: [number, number];
}

/** idle 見回り → chase 追跡 → windup 予備動作 → attack 攻撃 → recover 隙 */
export type EnemyState = "idle" | "chase" | "windup" | "attack" | "recover";

export interface Enemy extends Box {
  id: string;
  /** 部屋の敵の一覧での番号 */
  slot: number;
  def: EnemyDef;
  prevX: number; prevY: number;
  vx: number; vy: number;
  facing: 1 | -1;
  hp: number;
  state: EnemyState;
  /** 今の状態に入ってからの時間 */
  time: number;
  homeX: number; homeY: number;
  /** 仕分け機：往復する左右の端 */
  path: [number, number] | null;
  /** カゲバリ：天井に逆さに張りついているか。飛びつく先 */
  up: boolean; goal: { x: number; y: number };
  /** 光り物に気を取られているか */
  baited: boolean;
  grounded: boolean;
  /** この攻撃をもう当てたか */
  struck: boolean;
  /** 撃つ方向（ドローン） */
  aimX: number; aimY: number;
  flash: number;
  /** 近接攻撃でたまるよろめき。時間とともに抜ける */
  stun: number;
  /** 燃えている残り時間と、1秒あたりの傷 */
  burn: number; burnPower: number;
  /** 収集車：今の攻撃、これまでの攻撃の数、エンジンが見えているか、向きを変えている残り時間 */
  act: "ram" | "throw" | "break" | "dash" | "shot" | "claw" | "leap"; acts: number; open: boolean; turn: number;
  /** カエリビト：膝をついている秒数、走った後につなぐ動き、光り物にだまされなくなっている残り時間 */
  stall: number; next: "dash" | "shot" | "claw" | null; wary: number;
  /** 収集車：後半の連続突進で、もう1回目を終えたか */
  chained: boolean;
  /** 泥に潜っている深さ。1で背中だけが残り、弾も近接攻撃も当たらない */
  sunk: number;
  /** 部屋の外へ逃げ切った */
  gone: boolean;
}

export interface Target { x: number; y: number; h: number; alive: boolean;
  /** 足が水に浸かっているか */
  wet?: boolean;
  /** 立ち止まっているか、しゃがんでいるか */
  quiet?: boolean;
  /** 銃を撃ったばかりか */
  loud?: boolean;
  /** 落ちてくる水の、大きな音のする所 */
  roar?: number;
  /** 投げられた光り物が、音を立てて転がっている所 */
  lure?: { x: number; y: number };
}
export interface EnemyShot { x: number; y: number; vx: number; vy: number; damage: number; /** 放り投げた物が落ちる速さ */ fall?: number }

const GRAVITY = 1700;
/** 狙いを固定してから撃つまでの時間。見てから避けられるようにする */
export const LOCK_SEC = 0.25;

/** 天井に張りついて待つ敵か */
const hangs = (def: EnemyDef): boolean => def.ai === "lurk";

export function createEnemy(id: string, def: EnemyDef, x: number, y: number, slot = 0, path: [number, number] | null = null): Enemy {
  if (hangs(def)) y += def.h; // 部屋の札は天井の下の面を指す
  return {
    id, slot, def, x, y, prevX: x, prevY: y, w: def.w, h: def.h, vx: 0, vy: 0, facing: def.ai === "sorter" ? 1 : -1, hp: def.hp,
    state: "idle", time: 0, homeX: x, homeY: y, path, up: hangs(def), goal: { x, y }, baited: false, grounded: false, struck: false, aimX: -1, aimY: 0, flash: 0, stun: 0, burn: 0, burnPower: 0,
    act: "ram", acts: 0, stall: 0, next: null, wary: 0, open: false, turn: 0, chained: false, sunk: def.ai === "mud" ? 1 : 0, gone: false,
  };
}

export function weakRect(e: Enemy): Rect {
  const [x, y, w, h] = (e.state === "windup" && e.def.weakWindup) || (e.state === "attack" && e.def.weakAttack) || e.def.weak;
  const x0 = e.facing === 1 ? e.x + x : e.x - x - w;
  const y0 = e.up ? e.y - e.h - y - h : e.y + y; // 逆さなら上下が入れ替わる
  return { x0, y0, x1: x0 + w, y1: y0 + h };
}

/** 泥に潜っていて、狙うことも当てることもできない */
export const buried = (e: Enemy): boolean => e.sunk > 0.6;

/** 弱点に当てられるか。ボスは、止まって弱点が見えている間だけ */
export const exposed = (e: Enemy): boolean => !e.def.boss || e.open;

/** 自動で狙う位置。収集車は、エンジンが見えていればそこを狙う */
export function aimPoint(e: Enemy): { x: number; y: number } {
  if (!e.open) return { x: e.x, y: e.y - e.h / 2 };
  const r = weakRect(e);
  return { x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2 };
}

export function enter(e: Enemy, state: EnemyState): void {
  e.state = state;
  e.time = 0;
}

export function canSee(e: Enemy, t: Target, map: TileMap): boolean {
  return t.alive && Math.hypot(t.x - e.x, t.y - e.y) < e.def.sight && !map.raycast(e.x, e.y - e.h / 2, t.x, t.y - t.h * 0.6);
}

/** 1計算分動かす。弾を撃ったときだけ、その弾を返す。 */
export function stepEnemy(e: Enemy, t: Target, map: TileMap, dt: number): EnemyShot | null {
  e.prevX = e.x;
  e.prevY = e.y;
  e.time += dt;
  e.flash = Math.max(0, e.flash - dt);
  e.stun = Math.max(0, e.stun - dt * 0.15);
  if (e.def.ai === "mud") return stepMud(e, t, map, dt);
  if (e.def.ai === "bird") return stepBird(e, t, map, dt);
  if (e.def.ai === "lurk") return stepLurk(e, t, map, dt);
  if (e.def.ai === "sorter") return stepSorter(e, t, map, dt);
  if (e.def.ai === "returner") return stepReturner(e, t, map, dt);
  e.baited = e.def.ai !== "truck" && (e.state === "idle" || e.state === "chase") && !!t.lure && Math.hypot(t.lure.x - e.x, t.lure.y - e.y) < BAIT_REACH && !(t.alive && Math.hypot(t.x - e.x, t.y - e.y) < BAIT_BREAK);
  if (e.baited && t.lure) return stepBaited(e, t.lure, map, dt);
  if (e.state === "idle" && canSee(e, t, map)) enter(e, "chase");
  if (e.state === "chase" && !t.alive) enter(e, "idle");
  if (e.def.ai === "truck") return stepTruck(e, t, map, dt);
  if (e.def.ai === "raider") return stepRaider(e, t, map, dt);
  return e.def.ai === "dog" ? stepDog(e, t, map, dt) : stepDrone(e, t, map, dt);
}

/** 光り物に気づく距離と、それより近くに相手がいれば相手を選ぶ距離 */
const BAIT_REACH = 440, BAIT_BREAK = 90;

/** 光り物へ寄っていき、そばで見つめる。その間は襲わない */
function stepBaited(e: Enemy, lure: { x: number; y: number }, map: TileMap, dt: number): null {
  const gap = lure.x - e.x, room = 30 + (e.slot % 3) * 26, go = Math.abs(gap) > room ? Math.sign(gap) : 0;
  if (Math.abs(gap) > 8) e.facing = gap > 0 ? 1 : -1;
  if (e.state !== "idle") enter(e, "idle");
  e.homeX = e.x;
  if (e.def.ai === "drone") {
    const k = Math.min(1, dt * 4);
    e.vx += (go * e.def.speed * 0.8 - e.vx) * k;
    e.vy += (Math.max(-90, Math.min(90, lure.y - 80 - e.y)) - e.vy) * k;
    if (map.moveX(e, e.vx * dt)) e.vx = 0;
    if (map.moveY(e, e.vy * dt, true)) e.vy = 0;
    return null;
  }
  e.vx = go && (e.def.ai === "dog" || !e.grounded || hasFloor(e, go, map)) ? go * e.def.speed : 0;
  if (walkOn(e, map, dt) && e.grounded) e.vy = -400;
  return null;
}

/** カゲバリが飛びつける高さと、縄張りを出て飛べる幅、撃たれて仕返しに来る距離 */
const LURK_DROP = 400, LURK_OUT = 280, LURK_ANGRY = 360;
const LURK_FALL = 1700;

/** 撃たれたカゲバリ。近くの相手なら飛びかかる */
export function provoke(e: Enemy, x: number, y: number): void {
  if (e.state !== "idle" || Math.abs(x - e.homeX) > LURK_ANGRY) return;
  e.goal = { x, y };
  enter(e, "windup");
}

/** カゲバリ。天井で待ち、縄張りの下に来た相手か光り物へ飛びつく。外したあとは隙だらけになり、糸をたぐって天井へ戻る */
function stepLurk(e: Enemy, t: Target, map: TileMap, dt: number): null {
  const d = e.def;
  const below = (x: number, y: number, wide: number): boolean => Math.abs(x - e.homeX) < wide && y > e.homeY + 20 && y - e.homeY < LURK_DROP && !map.raycast(e.homeX, e.homeY, x, y - 12);
  const { lure } = t, bait = !!lure && below(lure.x, lure.y, LURK_OUT);
  const prey = bait && lure ? lure : t.alive && below(t.x, t.y - t.h * 0.4, d.near) ? t : null;
  if (e.state === "idle") {
    e.up = true;
    e.vx = e.vy = 0;
    e.baited = false;
    if (Math.abs(t.x - e.x) < d.sight && Math.abs(t.x - e.x) > 12) e.facing = towards(e, t);
    if (prey && e.time > 0.6) {
      e.goal = { x: prey.x, y: prey.y };
      e.baited = prey === lure;
      enter(e, "windup");
    }
  } else if (e.state === "windup") {
    if (prey && e.time < d.windup - LOCK_SEC) e.goal = { x: prey.x, y: prey.y };
    e.facing = e.goal.x >= e.x ? 1 : -1;
    if (e.time >= d.windup) {
      const drop = Math.max(20, e.goal.y - e.y), sec = Math.max(0.2, Math.sqrt((2 * drop) / LURK_FALL)), x = Math.max(e.homeX - LURK_OUT, Math.min(e.homeX + LURK_OUT, e.goal.x));
      enter(e, "attack");
      e.struck = e.up = false;
      e.vx = (x - e.x) / sec;
      e.vy = 0;
    }
  } else if (e.state === "chase") { // 糸をたぐって戻る
    const dx = e.homeX - e.x, dy = e.homeY - e.y, n = Math.hypot(dx, dy);
    e.up = e.grounded = false;
    e.vx = (dx / (n || 1)) * d.speed;
    e.vy = (dy / (n || 1)) * d.speed;
    if (n <= d.speed * dt) {
      e.x = e.homeX;
      e.y = e.homeY;
      enter(e, "idle");
    } else {
      e.x += e.vx * dt;
      e.y += e.vy * dt;
    }
  } else {
    e.up = false;
    e.vy = Math.min(1000, e.vy + LURK_FALL * dt);
    if (map.moveX(e, e.vx * dt)) e.vx = 0;
    const hit = map.moveY(e, e.vy * dt, e.state === "attack" && e.y < e.goal.y - 10); // 狙った床より上の足場は通り抜ける
    if (hit) e.vy = 0;
    e.grounded = hit === "floor";
    if (e.grounded) e.vx *= 0.8;
    if (e.state === "attack" ? e.grounded || e.time > 1.2 : e.grounded && e.time >= d.recover && !(e.baited && bait && Math.abs((lure?.x ?? 0) - e.x) < 130)) enter(e, e.state === "attack" ? "recover" : "chase");
  }
  return null;
}

/** 向きを変える時間と、後ろから撃たれて振り向くまでの時間 */
const SORT_TURN = 0.7;
export const SORT_ANGRY = 1.1;

/** 仕分け機。決まった道を往復する。前に立つと、押し板を引いてから突き出す。追ってはこない */
function stepSorter(e: Enemy, t: Target, map: TileMap, dt: number): null {
  const d = e.def, [left, right] = e.path ?? [e.homeX - 120, e.homeX + 120], ahead = (t.x - e.x) * e.facing;
  if (e.state === "idle" || e.state === "chase") {
    e.state = "idle";
    const turning = e.turn > 0;
    if (turning && (e.turn = Math.max(0, e.turn - dt)) === 0) e.facing = e.facing === 1 ? -1 : 1;
    else if (!turning && (e.facing === 1 ? e.x >= right : e.x <= left)) e.turn = SORT_TURN;
    e.vx = e.turn > 0 || turning ? 0 : e.facing * d.walk;
    if (!turning && e.time > 0.5 && t.alive && ahead > 0 && ahead < d.near && Math.abs(t.y - e.y) < 50 && !map.raycast(e.x, e.y - 40, t.x, t.y - 40)) enter(e, "windup");
  } else {
    e.vx = 0;
    if (e.state === "windup" && e.time >= d.windup) {
      enter(e, "attack");
      e.struck = false;
    } else if (e.state === "attack" && e.time >= d.attackSec) enter(e, "recover");
    else if (e.state === "recover" && e.time >= d.recover) enter(e, "idle");
  }
  if (walkOn(e, map, dt) && e.turn <= 0) e.turn = SORT_TURN;
  return null;
}

/** 投げたくずが届くまでの秒数と、落ちる速さ */
const LOB_SEC = 1.05;
const LOB_FALL = 900;
/** くずを1つ投げる間隔 */
const LOB_GAP = 0.24;
/** 収集車が後半の動きに変わる、残りHPの割合 */
export const RAGE = 0.5;
export const raging = (e: Enemy): boolean => e.hp < e.def.hp * RAGE;
/** 壁にぶつかって止まっている時間 */
export const stallSec = (e: Enemy): number => (raging(e) ? 2.6 : 3.3);

/** 暴走した収集車。壁まで突進し、ぶつかると運転席が前へ倒れて、しばらく動けない */
function stepTruck(e: Enemy, t: Target, map: TileMap, dt: number): EnemyShot | null {
  const d = e.def, rage = raging(e), side = towards(e, t);
  let shot: EnemyShot | null = null;
  e.turn = Math.max(0, e.turn - dt);
  if (e.state === "idle") e.vx = 0;
  else if (e.state === "chase") {
    const gap = Math.abs(t.x - e.x);
    if (e.turn <= 0 && e.facing !== side && gap > 30 && e.time > 0.3) {
      e.facing = side;
      e.turn = 0.5;
    }
    e.vx = e.turn <= 0 && e.time > 0.6 && gap > d.near ? e.facing * d.speed : 0;
    if (e.turn <= 0 && e.time > (e.chained ? 0.35 : e.acts ? (rage ? 0.9 : 1.3) : 2)) {
      const up = t.y < e.y - 60; // 足場の上へ逃げた相手には、くずを投げることを増やす
      e.act = e.chained || e.acts % (up ? 3 : 2) === 0 ? "ram" : "throw";
      if (!e.chained) e.acts++;
      enter(e, "windup");
    }
  } else if (e.state === "windup") {
    // 突進の前は、ゆっくり下がってから踏み込む
    e.vx = e.act === "ram" && e.time < d.windup * 0.6 ? -e.facing * 55 : 0;
    if (e.time >= (e.chained ? d.windup * 0.7 : d.windup)) {
      enter(e, "attack");
      e.struck = false;
      e.vx = 0;
    }
  } else if (e.state === "attack" && e.act === "throw") {
    const n = rage ? 5 : 3, before = Math.floor((e.time - dt + 1e-6) / LOB_GAP), now = Math.floor((e.time + 1e-6) / LOB_GAP);
    if (now > before && now <= n) {
      const x = e.x - e.facing * 160, y = e.y - 152;
      const to = t.x + (now - (n + 1) / 2) * 85;
      shot = { x, y, vx: (to - x) / LOB_SEC, vy: (t.y - 50 - y) / LOB_SEC - (LOB_FALL * LOB_SEC) / 2, damage: d.shotDamage ?? 10, fall: LOB_FALL };
    }
    if (e.time >= LOB_GAP * (n + 1)) enter(e, "recover");
  } else if (e.state === "attack") e.vx = e.facing * Math.min(d.leapX ?? 500, Math.abs(e.vx) + 950 * dt) * (rage ? 1 : 0.9);
  else {
    e.vx *= 1 - Math.min(1, dt * 3.4);
    if (e.time >= (e.open ? stallSec(e) : d.recover)) {
      e.open = false;
      enter(e, "chase");
    }
  }
  e.vy = Math.min(480, e.vy + GRAVITY * dt);
  const wall = map.moveX(e, e.vx * dt);
  if (wall && e.state === "attack") {
    // 後半は、1回目の突進では止まらず、向き直ってもう一度突っ込む
    e.chained = rage && !e.chained;
    e.open = !e.chained;
    enter(e, "recover");
    e.vx = -e.facing * 300;
  } else if (wall) e.vx = 0;
  const hit = map.moveY(e, e.vy * dt, false);
  if (hit) e.vy = 0;
  e.grounded = hit === "floor";
  return shot;
}

/** カエリビトが落ちる速さと、跳ぶときの最初の勢い */
const BACK_FALL = 1600, BACK_JUMP = 560;
/** 跳ぶ先や走る先、撃つ向きを決めてから動くまで。光り物はこれより前に投げれば、そちらへ跳ぶ */
export const BACK_LOCK = 0.35;
/** 動きごとの、予備動作の長さ */
export const BACK_WIND = { dash: 0.5, shot: 0.65, claw: 0.7, leap: 0.9, break: 1.2 } as const;
/** 膝をついている秒数：光り物に飛びついたとき、大技を外したとき、床を叩き抜いたとき */
const KNEEL = { lure: 3.2, miss: 2.4, fall: 2.8 };
/** 光り物に一度だまされてから、次に効くまで */
const WARY_SEC = 12;
/** 高速移動の速さ。後半は速くなるが、予備動作は変わらない */
const DASH = 880, DASH_RAGE = 1040;
/** 撃つ間隔と弾の数、爪が届く広さ */
export const VOLLEY_GAP = 0.17;
const VOLLEY = 3;
export const CLAW_REACH = 118;

/** カエリビト。異物に体を作り変えられた人。獣のように間合いを詰め、走り抜けて撃つか、爪を振るうか、跳びかかる。大技を外すと膝をつき、背中の結晶がむき出しになる */
function stepReturner(e: Enemy, t: Target, map: TileMap, dt: number): EnemyShot | null {
  const d = e.def, rage = raging(e), side = towards(e, t), gap = Math.abs(t.x - e.x), lure = e.wary > 0 ? undefined : t.lure;
  const solid = (c: number): boolean => map.tile(c, Math.floor((e.y - 20) / TILE)) === "#";
  const inside = (x: number): number => Math.max((solid(1) ? 3 * TILE : 0) + d.w / 2 + 4, Math.min(map.width - (solid(map.cols - 2) ? 3 * TILE : 0) - d.w / 2 - 4, x));
  const aimLeap = (): void => { const to = lure ?? t, x = inside(to.x); e.goal = { x, y: map.floorBelow(x, to.y - 1, true) }; };
  const aimGun = (): void => {
    const n = Math.max(1, gap), limit = Math.tan((RAIDER_TILT * Math.PI) / 180) * n, dy = Math.max(-limit, Math.min(limit, t.y - t.h * 0.55 - (e.y + (d.muzzle?.[1] ?? 0)))), len = Math.hypot(n, dy);
    if (gap > 12) e.facing = side;
    e.aimX = (n / len) * e.facing;
    e.aimY = dy / len;
  };
  /** 走り抜けて、相手の向こう側へ出る。壁が近ければ、手前へ引く */
  const aimDash = (): void => {
    const beyond = inside(t.x + side * 330), back = inside(t.x - side * 330), edge = side > 0 ? map.width : 0;
    e.goal = { x: e.next === "claw" ? inside(t.x - side * 88) : e.next === "dash" || e.next === null ? inside(Math.abs(edge - t.x) > 420 ? t.x + side * 420 : edge) : Math.abs(beyond - t.x) > 230 ? beyond : back, y: e.y };
    if (Math.abs(e.goal.x - e.x) > 8) e.facing = e.goal.x > e.x ? 1 : -1;
  };
  const begin = (act: Enemy["act"], next: Enemy["next"] = null): void => {
    e.act = act;
    e.next = next;
    if (act === "leap") aimLeap();
    if (act === "dash") aimDash();
    if (act === "shot") aimGun();
    if (act === "claw") e.facing = side;
    enter(e, "windup");
  };
  const kneel = (sec: number): void => {
    e.open = true;
    e.stall = sec;
    enter(e, "recover");
  };
  let shot: EnemyShot | null = null;
  e.wary = Math.max(0, e.wary - dt);
  if (e.state === "idle") {
    e.vx = 0;
    if (t.alive && gap < d.near && Math.abs(t.y - e.y) < 340) enter(e, "chase");
  } else if (e.state === "chase") { // 四つ足で間合いを計る
    const wait = e.acts === 0 ? 1.3 : rage ? 0.55 : 0.85;
    if (gap > 24) e.facing = side;
    e.vx = e.time > 0.25 && e.acts > 0 && gap > 250 ? e.facing * d.speed : 0;
    if (!t.alive) e.vx = 0;
    else if (e.grounded && e.time > (lure ? Math.min(wait, 0.3) : wait)) {
      const high = Math.abs(t.y - e.y) > 100, n = e.acts++ % 3;
      if (rage && map.room.drop && !map.fallen) begin("break");
      else if (lure) begin("leap");
      else if (high) begin(n === 1 ? "shot" : "leap");
      else if (n === 2) begin("leap");
      else if (n === 1) begin("dash", "claw");
      else begin("dash", rage ? "dash" : "shot");
    }
  } else if (e.state === "windup") {
    e.vx = 0;
    const sec = BACK_WIND[e.act as keyof typeof BACK_WIND];
    if (e.time < sec - BACK_LOCK) {
      if (e.act === "leap") aimLeap();
      if (e.act === "shot") aimGun();
      if (e.act === "claw" && gap > 12) e.facing = side;
    }
    if (e.act === "leap" && Math.abs(e.goal.x - e.x) > 20) e.facing = e.goal.x > e.x ? 1 : -1;
    if (e.time >= sec) {
      enter(e, "attack");
      e.struck = false;
      e.homeX = e.x;
      if (e.act === "leap" || e.act === "break") {
        const rise = e.act === "leap" ? e.goal.y - e.y : 0;
        e.vy = -Math.max(BACK_JUMP, Math.sqrt(2 * BACK_FALL * Math.max(0, 70 - rise)));
        const air = (-e.vy + Math.sqrt(e.vy ** 2 + 2 * BACK_FALL * rise)) / BACK_FALL;
        e.vx = e.act === "leap" ? (e.goal.x - e.x) / air : 0;
        e.baited = e.act === "leap" && !!lure && Math.abs(lure.x - e.goal.x) < 90;
        e.grounded = false;
      }
    }
  } else if (e.state === "attack" && e.act === "dash") {
    e.vx = e.facing * (rage ? DASH_RAGE : DASH);
    if ((e.goal.x - e.x) * e.facing <= Math.abs(e.vx) * dt) { // 急に止まって、次の動きへつなぐ
      e.vx *= 0.22;
      enter(e, "recover");
    }
  } else if (e.state === "attack" && e.act === "shot") {
    e.vx = 0;
    const before = Math.floor((e.time - dt + 1e-6) / VOLLEY_GAP), now = Math.floor((e.time + 1e-6) / VOLLEY_GAP);
    if (now > before && now <= VOLLEY) {
      const m = muzzleOf(e), v = d.shotSpeed ?? 500, y0 = e.y + (d.muzzle?.[1] ?? 0), at = map.raycast(e.x, y0, m.x, m.y) ? { x: e.x, y: y0 } : m, off = (now - 2) * 0.05;
      shot = { ...at, vx: (e.aimX - e.aimY * off) * v, vy: (e.aimY + Math.abs(e.aimX) * off) * v, damage: d.shotDamage ?? 14 };
    }
    if (e.time >= VOLLEY_GAP * (VOLLEY + 0.8)) enter(e, "recover");
  } else if (e.state === "attack" && e.act === "claw") {
    e.vx = e.time < 0.1 ? e.facing * 260 : 0;
    if (e.time >= d.attackSec) enter(e, "recover");
  } else if (e.state === "recover") {
    e.vx *= 1 - Math.min(1, dt * 9);
    if (e.open) {
      if (e.time >= e.stall) {
        e.open = e.baited = false;
        enter(e, "chase");
      }
    } else if (e.act === "dash" && e.next) {
      if (e.time >= 0.22) {
        const next = e.next;
        if (next === "dash") begin("dash"); // 後半は、向き直ってもう一度走り抜ける
        else begin(next);
      }
    } else if (e.act === "dash" && e.struck === false) kneel(KNEEL.miss);
    else if (e.time >= (rage && e.act === "claw" ? 0.35 : d.recover)) {
      if (rage && e.act === "claw") begin("shot");
      else enter(e, "chase");
    }
  }
  e.vy = Math.min(1700, e.vy + BACK_FALL * dt);
  if (map.moveX(e, e.vx * dt)) {
    e.vx = 0;
    if (e.state === "attack" && e.act === "dash") enter(e, "recover");
  }
  const air = e.state === "attack" && e.act === "leap", hit = map.moveY(e, e.vy * dt, air ? e.y < e.goal.y - 10 : e.state === "attack" && map.fallen); // 抜けた床からは、下の足場に引っかからずに底まで落ちる
  if (hit) e.vy = 0;
  e.grounded = hit === "floor";
  if (!e.grounded || e.state !== "attack" || (e.act !== "leap" && e.act !== "break")) return shot;
  if (e.act === "break" && map.room.drop && !map.fallen) { // 床ごと下の階へ落ちる。落ちる体には当たらない
    map.open(map.room.drop.id);
    e.struck = true;
    e.grounded = false;
    return null;
  }
  if (e.baited) e.wary = WARY_SEC;
  if (e.baited || e.act === "break" || !e.struck) kneel(e.baited ? KNEEL.lure : e.act === "break" ? KNEEL.fall : KNEEL.miss);
  else enter(e, "recover");
  return null;
}

const towards = (e: Enemy, t: Target): 1 | -1 => (t.x >= e.x ? 1 : -1);

/** 進む先の足元に床があるか */
const hasFloor = (e: Enemy, dir: number, map: TileMap): boolean => {
  const x = e.x + dir * (e.w / 2 + 4);
  return map.tile(Math.floor(x / TILE), Math.floor((e.y + 4) / TILE)) !== ".";
};

/** 重さと壁。壁に当たったら true */
function walkOn(e: Enemy, map: TileMap, dt: number): boolean {
  e.vy = Math.min(480, e.vy + GRAVITY * dt);
  const wall = map.moveX(e, e.vx * dt), hit = map.moveY(e, e.vy * dt, false);
  if (hit) e.vy = 0;
  e.grounded = hit === "floor";
  return !!wall;
}

/** ドロハミが届く高さの差と、狙う相手を見失う距離の割合 */
const MUD_RISE = 120, MUD_LOSE = 1.3;
/** 水音のそばでは、この割合の距離まで近づかないと、相手の足音に気づかない */
const MUD_DEAF = 0.5;

/** ドロハミ。泥に潜って待ち、水に入った相手の下へ寄って飛びかかる。水の外の相手には何もしない */
function stepMud(e: Enemy, t: Target, map: TileMap, dt: number): null {
  const d = e.def, gap = Math.abs(t.x - e.x);
  const inWater = (dx: number): boolean => map.surface(e.x + dx, e.y) !== null;
  const call = t.roar !== undefined && Math.abs(t.roar - e.x) < 1100 ? t.roar - e.x : null;
  const feels = (by: number, range = call !== null && Math.abs(call) < 200 ? by * MUD_DEAF : by): boolean => t.alive && !!t.wet && gap < range && Math.abs(t.y - e.y) < MUD_RISE && !map.raycast(e.x, e.y - e.h / 2, t.x, t.y - 20);
  const down = e.state === "windup" ? 0.55 : e.state === "idle" || e.state === "chase" ? 1 : 0;
  e.sunk = down > e.sunk ? Math.min(down, e.sunk + dt / 0.6) : Math.max(down, e.sunk - dt / (e.state === "windup" ? d.windup * 1.2 : 0.06));
  if (e.state === "idle") {
    e.vx = 0;
    if (feels(d.sight)) enter(e, "chase");
    else if (call !== null && Math.abs(call) > 40 + (e.slot % 4) * 22) { // 水の落ちる音へ寄っていく
      e.facing = call > 0 ? 1 : -1;
      if (inWater(e.facing * (e.w / 2 + 6))) e.vx = e.facing * d.speed;
      e.homeX = e.x;
    }
  } else if (e.state === "chase") { // 潜ったまま、泡を立てて寄る
    if (gap > 12) e.facing = towards(e, t);
    e.vx = gap > d.near * 0.5 && inWater(e.facing * (e.w / 2 + 6)) ? e.facing * d.speed : 0;
    if (!feels(d.sight * MUD_LOSE)) enter(e, "idle");
    else if (e.time > 0.7 && gap < d.near && e.sunk >= 1) enter(e, "windup");
  } else if (e.state === "windup") {
    e.vx = 0;
    if (e.time >= d.windup) {
      enter(e, "attack");
      e.struck = false;
      e.vx = e.facing * (d.leapX ?? 0);
      // 深い水では、浮いている相手に届くまで跳ねる
      e.vy = -Math.max(d.leapY ?? 0, Math.sqrt(2 * GRAVITY * Math.max(0, Math.min(MUD_RISE, e.y - t.y))));
      e.grounded = false;
    }
  } else if (e.state === "attack") {
    if (e.time >= d.attackSec || (e.grounded && e.time > 0.1)) enter(e, "recover");
  } else {
    const wet = inWater(0);
    if (e.time < 0.5 || wet) e.vx = e.grounded ? e.vx * 0.85 : e.vx;
    else { // 水の外では動きが遅い。相手を追わず、すみかへ這って戻る
      e.facing = e.homeX >= e.x ? 1 : -1;
      e.vx = e.facing * d.walk;
    }
    if (e.time >= d.recover && wet) enter(e, "idle");
  }
  walkOn(e, map, dt);
  return null;
}

/** 大きな音に驚く距離、相手が静かなときに気づく距離の割合、逃げるのをやめる距離 */
const BIRD_LOUD = 520, BIRD_QUIET = 0.35, BIRD_FAR = 460;

/** ドロツツキ。襲わない。走って近づくと、首を立ててから逃げる。部屋の端まで来たら、そのまま出ていく */
function stepBird(e: Enemy, t: Target, map: TileMap, dt: number): null {
  const d = e.def, far = Math.hypot(t.x - e.x, t.y - e.y);
  const away = (): void => { e.facing = towards(e, t) === 1 ? -1 : 1; };
  if (e.state === "idle") {
    if (Math.abs(e.x - e.homeX) > 80) e.facing = e.x > e.homeX ? -1 : 1;
    else if (e.grounded && !hasFloor(e, e.facing, map)) e.facing = e.facing === 1 ? -1 : 1;
    e.vx = e.time % 5 > 3.4 ? e.facing * d.walk : 0; // ついばんでは、少し歩く
    if (t.alive && ((t.loud && far < BIRD_LOUD) || (far < d.sight * (t.quiet ? BIRD_QUIET : 1) && canSee(e, t, map)))) enter(e, "windup");
  } else if (e.state === "windup") {
    e.vx = 0;
    if (e.time >= d.windup) {
      away();
      enter(e, "chase");
    }
  } else if (e.state === "chase") {
    e.vx = e.facing * d.speed;
    if (e.time > 1.2 && far > BIRD_FAR) {
      e.homeX = e.x;
      enter(e, "idle");
    }
    const edge = e.w / 2 + 2;
    if (e.time > 0.3 && (e.x <= edge || e.x >= map.width - edge)) e.gone = true;
  } else {
    e.vx *= 0.85;
    if (e.time >= d.recover) {
      away();
      enter(e, "chase");
    }
  }
  const from = e.x;
  if (walkOn(e, map, dt) && e.grounded) {
    if (e.state === "chase" && e.time % 1 < 0.6) e.vy = -430; // 羽ばたいて段差を越える
    else e.facing = e.facing === 1 ? -1 : 1;
    if (e.state === "idle") e.homeX = from + e.facing * 80;
  }
  return null;
}

function stepDog(e: Enemy, t: Target, map: TileMap, dt: number): null {
  const d = e.def;
  if (e.state === "idle") {
    if (Math.abs(e.x - e.homeX) > 90) e.facing = e.x > e.homeX ? -1 : 1;
    else if (e.grounded && !hasFloor(e, e.facing, map)) e.facing = e.facing === 1 ? -1 : 1;
    // 立ち止まって様子を見ては、少し走る
    e.vx = e.time % 3 > 2.3 ? e.facing * d.walk : 0;
  } else if (e.state === "chase") {
    const gap = Math.abs(t.x - e.x);
    if (gap > 12) e.facing = towards(e, t);
    e.vx = gap > d.near * 0.6 ? e.facing * d.speed : 0;
    if (e.grounded && e.time > 0.3 && gap < d.near && Math.abs(t.y - e.y) < 80 && canSee(e, t, map)) enter(e, "windup");
    else if (e.time > 1 && Math.hypot(t.x - e.x, t.y - e.y) > d.sight * 1.6) {
      e.homeX = e.x;
      enter(e, "idle");
    }
  } else if (e.state === "windup") {
    e.vx = 0;
    if (e.time >= d.windup) {
      enter(e, "attack");
      e.struck = false;
      e.vx = e.facing * (d.leapX ?? 0);
      e.vy = -(d.leapY ?? 0);
      e.grounded = false;
    }
  } else if (e.state === "attack") {
    if (e.time >= d.attackSec || (e.grounded && e.time > 0.1)) enter(e, "recover");
  } else {
    e.vx = e.grounded ? e.vx * 0.85 : e.vx;
    if (e.time >= d.recover) enter(e, "chase");
  }

  e.vy = Math.min(480, e.vy + GRAVITY * dt);
  if (map.moveX(e, e.vx * dt)) {
    if (e.state === "idle") {
      e.facing = e.facing === 1 ? -1 : 1;
      e.homeX = e.x + e.facing * 90;
    } else if (e.state === "chase" && e.grounded) e.vy = -400; // 低い段差は跳び越える
  }
  const hit = map.moveY(e, e.vy * dt, false);
  if (hit) e.vy = 0;
  e.grounded = hit === "floor";
  return null;
}

/** 狙いの上下の角度（度、下が正）。人の体で無理なく構えられる範囲に収める */
export const RAIDER_TILT = 32;
export const aimTilt = (e: Enemy): number => Math.max(-RAIDER_TILT, Math.min(RAIDER_TILT, (Math.atan2(e.aimY, Math.abs(e.aimX)) * 180) / Math.PI));

/** 今の狙いでの銃口の位置 */
export function muzzleOf(e: Enemy): { x: number; y: number } {
  const [mx, my] = e.def.muzzle ?? [0, -e.h / 2], [px, py] = e.def.pivot ?? [0, 0];
  const a = (aimTilt(e) * Math.PI) / 180;
  return { x: e.x + (px + (mx - px) * Math.cos(a) - (my - py) * Math.sin(a)) * e.facing, y: e.y + py + (mx - px) * Math.sin(a) + (my - py) * Math.cos(a) };
}

function stepRaider(e: Enemy, t: Target, map: TileMap, dt: number): EnemyShot | null {
  const d = e.def;
  const [close, far] = d.keep ?? [150, 240];
  let shot: EnemyShot | null = null;
  const rise = (): number => t.y - t.h * 0.55 - (e.y + (d.muzzle?.[1] ?? 0));
  const aim = (): void => {
    const gap = Math.max(1, Math.abs(t.x - e.x));
    if (gap > 12) e.facing = towards(e, t);
    const limit = Math.tan((RAIDER_TILT * Math.PI) / 180) * gap;
    const dy = Math.max(-limit, Math.min(limit, rise()));
    const n = Math.hypot(gap, dy);
    e.aimX = (gap / n) * e.facing;
    e.aimY = dy / n;
  };
  /** 相手を見たまま、間合いを保つ。端や壁では止まる */
  const keep = (sees: boolean): void => {
    const gap = Math.abs(t.x - e.x);
    if (gap > 12) e.facing = towards(e, t);
    const go = gap < close ? -0.8 : gap > far || !sees ? 1 : 0;
    e.vx = go && gap > 12 && (!e.grounded || hasFloor(e, go * e.facing, map)) ? go * e.facing * d.speed : 0;
  };
  if (e.state === "idle") {
    if (Math.abs(e.x - e.homeX) > 80) e.facing = e.x > e.homeX ? -1 : 1;
    else if (e.grounded && !hasFloor(e, e.facing, map)) e.facing = e.facing === 1 ? -1 : 1;
    e.vx = e.time % 4.5 > 2.7 ? e.facing * d.walk : 0; // 立ち止まって見張り、少し歩く
  } else if (e.state === "chase") {
    const sees = canSee(e, t, map), gap = Math.abs(t.x - e.x);
    keep(sees);
    if (sees && e.grounded && e.time > 0.5 && gap < d.near && Math.abs(rise()) < Math.tan((RAIDER_TILT * Math.PI) / 180) * gap + 20) {
      aim();
      enter(e, "windup");
    } else if (e.time > 3 && Math.hypot(t.x - e.x, t.y - e.y) > d.sight * 1.5) {
      e.homeX = e.x;
      enter(e, "idle");
    }
  } else if (e.state === "windup") {
    e.vx = 0;
    if (e.time < d.windup - LOCK_SEC) aim();
    if (e.time >= d.windup) {
      enter(e, "attack");
      const m = muzzleOf(e), v = d.shotSpeed ?? 400, y0 = e.y + (d.muzzle?.[1] ?? 0);
      const at = map.raycast(e.x, y0, m.x, m.y) ? { x: e.x, y: y0 } : m; // 銃口が壁の中なら、体の位置から撃つ
      shot = { ...at, vx: e.aimX * v, vy: e.aimY * v, damage: d.damage };
    }
  } else if (e.state === "attack") {
    if (e.time >= d.attackSec) enter(e, "recover");
  } else {
    keep(true);
    if (e.time < 0.35 || Math.abs(t.x - e.x) > far) e.vx = 0;
    if (e.time >= d.recover) enter(e, "chase");
  }

  e.vy = Math.min(480, e.vy + GRAVITY * dt);
  if (map.moveX(e, e.vx * dt)) {
    if (e.state === "idle") {
      e.facing = e.facing === 1 ? -1 : 1;
      e.homeX = e.x + e.facing * 80;
    } else if (e.state === "chase" && e.grounded && e.vx * e.facing > 0) e.vy = -400; // 低い段差は上る
  }
  const hit = map.moveY(e, e.vy * dt, false);
  if (hit) e.vy = 0;
  e.grounded = hit === "floor";
  return shot;
}

function stepDrone(e: Enemy, t: Target, map: TileMap, dt: number): EnemyShot | null {
  const d = e.def;
  let wantX = 0;
  let wantY = Math.sin(e.time * 2) * 10;
  let shot: EnemyShot | null = null;
  const aim = (): void => {
    const dx = t.x - e.x;
    const dy = t.y - t.h * 0.55 - (e.y - e.h / 2);
    const n = Math.hypot(dx, dy) || 1;
    e.aimX = dx / n;
    e.aimY = dy / n;
    e.facing = towards(e, t);
  };
  if (e.state === "idle") {
    if (Math.abs(e.x - e.homeX) > 70) e.facing = e.x > e.homeX ? -1 : 1;
    wantX = e.facing * d.walk;
  } else if (e.state === "chase") {
    aim();
    // 相手の斜め上で間合いを取る
    const goalX = t.x - towards(e, t) * 190;
    const goalY = t.y - 150;
    const n = Math.max(40, Math.hypot(goalX - e.x, goalY - e.y));
    wantX = ((goalX - e.x) / n) * d.speed;
    wantY = ((goalY - e.y) / n) * d.speed;
    if (e.time > 0.6 && Math.hypot(t.x - e.x, t.y - e.y) < d.near && canSee(e, t, map)) enter(e, "windup");
    else if (e.time > 4 && Math.hypot(t.x - e.x, t.y - e.y) > d.sight * 1.6) {
      e.homeX = e.x;
      enter(e, "idle");
    }
  } else if (e.state === "windup") {
    wantY = 0;
    if (e.time < d.windup - LOCK_SEC) aim();
    if (e.time >= d.windup) {
      enter(e, "attack");
      const v = d.shotSpeed ?? 300;
      shot = { x: e.x + e.aimX * 24, y: e.y - e.h / 2 + e.aimY * 24, vx: e.aimX * v, vy: e.aimY * v, damage: d.damage };
      e.vx -= e.aimX * 90;
    }
  } else if (e.state === "attack") {
    if (e.time >= d.attackSec) enter(e, "recover");
  } else if (e.time >= d.recover) enter(e, "chase");

  const k = Math.min(1, dt * 4);
  e.vx += (wantX - e.vx) * k;
  e.vy += (wantY - e.vy) * k;
  if (map.moveX(e, e.vx * dt)) {
    e.vx = 0;
    if (e.state === "idle") {
      e.facing = e.facing === 1 ? -1 : 1;
      e.homeX = e.x + e.facing * 70;
    }
  }
  if (map.moveY(e, e.vy * dt, true)) e.vy = 0;
  if (e.y < e.h) e.y = e.h;
  return shot;
}
