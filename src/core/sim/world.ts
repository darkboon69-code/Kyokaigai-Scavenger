import type { Box, TileMap } from "./tilemap";
import { TILE } from "./tilemap";

export interface PlayerTuning {
  width: number; standH: number; crouchH: number;
  runSpeed: number; accelGround: number; accelAir: number;
  jumpHeight: number; jumpApexSec: number; jumpCut: number; maxFall: number;
  coyoteSec: number; bufferSec: number;
  dodgeDistance: number; dodgeSec: number; invincibleSec: number;
  staminaMax: number; dodgeCost: number; staminaRegen: number;
  aimMaxDeg: number; aimDead: number; aimReturnSec: number;
  shoulderStand: number; shoulderCrouch: number; muzzleReach: number;
  fireRate: number; bulletSpeed: number; bulletRange: number;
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
}

export const NO_INPUT: InputFrame = { x: 0, y: 0, fire: false, jumpHeld: false, jump: false, dodge: false };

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
  fireCooldown: number;
  /** 見た目用の経過時間 */
  runTime: number; stateTime: number; landTime: number; flashTime: number;
}

export interface Bullet { x: number; y: number; prevX: number; prevY: number; vx: number; vy: number; left: number }
export interface Spark { x: number; y: number; time: number }

const approach = (v: number, to: number, by: number): number =>
  v < to ? Math.min(to, v + by) : Math.max(to, v - by);

export class World {
  readonly player: Player;
  bullets: Bullet[] = [];
  sparks: Spark[] = [];
  time = 0;
  shots = 0;
  private readonly gravity: number;
  private readonly jumpSpeed: number;

  constructor(readonly map: TileMap, readonly tune: PlayerTuning, at?: { x: number; y: number }) {
    this.gravity = (2 * tune.jumpHeight) / tune.jumpApexSec ** 2;
    this.jumpSpeed = (2 * tune.jumpHeight) / tune.jumpApexSec;
    const spawn = { x: (map.room.spawn[0] + 0.5) * TILE, y: map.room.spawn[1] * TILE };
    let start = spawn;
    if (at && Number.isFinite(at.x) && Number.isFinite(at.y) && at.y > 0 && at.y <= map.height
      && !map.overlaps({ ...at, w: tune.width, h: tune.standH })) start = { x: at.x, y: at.y };
    this.player = {
      ...start, prevX: start.x, prevY: start.y, w: tune.width, h: tune.standH,
      vx: 0, vy: 0, facing: 1, grounded: false, crouching: false, aim: 0, stamina: tune.staminaMax,
      coyote: 0, jumpBuffer: 0, dodgeBuffer: 0, dropTimer: 0,
      dodgeTime: 0, dodgeDir: 1, backstep: false, fireCooldown: 0,
      runTime: 0, stateTime: 0, landTime: 0, flashTime: 0,
    };
  }

  get dodging(): boolean {
    return this.player.dodgeTime > 0;
  }

  get invincible(): boolean {
    return this.dodging && this.tune.dodgeSec - this.player.dodgeTime < this.tune.invincibleSec;
  }

  shoulderY(): number {
    return this.player.y - (this.player.crouching ? this.tune.shoulderCrouch : this.tune.shoulderStand);
  }

  step(input: InputFrame, dt: number): void {
    this.time += dt;
    const p = this.player;
    const k = this.tune;
    p.prevX = p.x;
    p.prevY = p.y;
    p.stateTime += dt;
    for (const key of ["coyote", "jumpBuffer", "dodgeBuffer", "dropTimer", "dodgeTime", "fireCooldown", "landTime", "flashTime"] as const)
      p[key] = p[key] - dt > 1e-9 ? p[key] - dt : 0; // 小数の誤差で1回余分に続くのを防ぐ
    if (input.jump) p.jumpBuffer = k.bufferSec;
    if (input.dodge) p.dodgeBuffer = k.bufferSec;
    if (p.grounded) p.coyote = k.coyoteSec;
    if (!this.dodging) p.stamina = Math.min(k.staminaMax, p.stamina + k.staminaRegen * dt);

    this.updateStance(input);
    this.updateDodge(input);
    this.updateMove(input, dt);
    this.updateAim(input, dt);
    this.updateFire(input);
    this.updateShots(dt);
  }

  private setCrouch(on: boolean): void {
    const p = this.player;
    if (on === p.crouching) return;
    if (!on && this.map.overlaps({ x: p.x, y: p.y, w: p.w, h: this.tune.standH })) return;
    p.crouching = on;
    p.h = on ? this.tune.crouchH : this.tune.standH;
  }

  private updateStance(input: InputFrame): void {
    const p = this.player;
    const down = input.y > 0.6 && Math.abs(input.x) < 0.5;
    if (!p.grounded || this.dodging) this.setCrouch(false);
    // 射撃中は新しくしゃがまず、しゃがんでいれば保つ
    else if (input.fire) this.setCrouch(p.crouching && input.y > -0.6 && Math.abs(input.x) < 0.5);
    else this.setCrouch(down);
  }

  private updateDodge(input: InputFrame): void {
    const p = this.player;
    const k = this.tune;
    if (p.dodgeBuffer <= 0 || this.dodging || !p.grounded || p.stamina < k.dodgeCost) return;
    this.setCrouch(false);
    if (p.crouching) return;
    p.dodgeBuffer = 0;
    p.stamina -= k.dodgeCost;
    p.dodgeTime = k.dodgeSec;
    p.stateTime = 0;
    p.backstep = Math.abs(input.x) < 0.3;
    if (!p.backstep) p.facing = input.x > 0 ? 1 : -1;
    p.dodgeDir = p.backstep ? (p.facing === 1 ? -1 : 1) : p.facing;
  }

  private updateMove(input: InputFrame, dt: number): void {
    const p = this.player;
    const k = this.tune;
    if (this.dodging) {
      p.vx = (p.dodgeDir * k.dodgeDistance) / k.dodgeSec;
    } else {
      const want = p.crouching || Math.abs(input.x) < 0.2 ? 0 : Math.sign(input.x) * k.runSpeed;
      // 回避の直後に滑らないよう、走る速さより上は残さない
      p.vx = Math.max(-k.runSpeed, Math.min(k.runSpeed, p.vx));
      p.vx = approach(p.vx, want, (p.grounded ? k.accelGround : k.accelAir) * dt);
      if (want !== 0) p.facing = want > 0 ? 1 : -1;
    }

    if (p.jumpBuffer > 0 && !this.dodging) {
      const g = this.map.ground(p);
      if (p.grounded && g.thin && input.y > 0.6) {
        p.jumpBuffer = 0;
        p.coyote = 0;
        p.dropTimer = 0.2;
        p.grounded = false;
      } else if (p.coyote > 0) {
        this.setCrouch(false);
        if (!p.crouching) {
          p.jumpBuffer = 0;
          p.coyote = 0;
          p.vy = -this.jumpSpeed;
          p.grounded = false;
          p.stateTime = 0;
        }
      }
    }

    const before = p.vy;
    if (before < 0 && !input.jumpHeld) p.vy = Math.max(before, -this.jumpSpeed * k.jumpCut);
    const v0 = p.vy;
    p.vy = Math.min(k.maxFall, p.vy + this.gravity * dt);

    if (this.map.moveX(p, p.vx * dt)) p.vx = 0;
    const hit = this.map.moveY(p, ((v0 + p.vy) / 2) * dt, p.dropTimer > 0);
    const was = p.grounded;
    if (hit) p.vy = 0;
    p.grounded = hit === "floor";
    if (p.grounded && !was) p.landTime = 0.12;
    if (p.grounded && Math.abs(p.vx) > 20 && !this.dodging) p.runTime += (dt * Math.abs(p.vx)) / k.runSpeed;
    else p.runTime = 0;
  }

  private updateAim(input: InputFrame, dt: number): void {
    const p = this.player;
    const k = this.tune;
    // 走りながらの小さな傾きでは照準を動かさない
    const tilt = Math.max(0, (Math.abs(input.y) - k.aimDead) / (1 - k.aimDead));
    const want = input.fire && tilt > 0 ? -Math.sign(input.y) * tilt * k.aimMaxDeg : 0;
    p.aim = approach(p.aim, want, (k.aimMaxDeg / k.aimReturnSec) * dt);
  }

  private updateFire(input: InputFrame): void {
    const p = this.player;
    const k = this.tune;
    if (!input.fire || p.fireCooldown > 0 || this.dodging) return;
    p.fireCooldown = 1 / k.fireRate;
    p.flashTime = 0.06;
    this.shots++;
    const rad = (p.aim * Math.PI) / 180;
    const dx = Math.cos(rad) * p.facing;
    const dy = -Math.sin(rad);
    const sy = this.shoulderY();
    const x = p.x + dx * k.muzzleReach;
    const y = sy + dy * k.muzzleReach;
    // 銃口が壁の中なら、その場で当たったことにする
    const blocked = this.map.raycast(p.x, sy, x, y);
    if (blocked) {
      this.sparks.push({ ...blocked, time: 0.15 });
      return;
    }
    this.bullets.push({ x, y, prevX: x, prevY: y, vx: dx * k.bulletSpeed, vy: dy * k.bulletSpeed, left: k.bulletRange });
  }

  private updateShots(dt: number): void {
    this.sparks = this.sparks.filter((s) => (s.time -= dt) > 0);
    this.bullets = this.bullets.filter((b) => {
      b.prevX = b.x;
      b.prevY = b.y;
      const nx = b.x + b.vx * dt;
      const ny = b.y + b.vy * dt;
      const hit = this.map.raycast(b.x, b.y, nx, ny);
      if (hit) {
        this.sparks.push({ ...hit, time: 0.15 });
        return false;
      }
      b.x = nx;
      b.y = ny;
      b.left -= Math.hypot(b.vx, b.vy) * dt;
      return b.left > 0;
    });
  }
}
