import { describe, expect, it } from "vitest";
import enemies from "../../src/data/enemies.json";
import guns from "../../src/data/guns.json";
import items from "../../src/data/items.json";
import loot from "../../src/data/loot.json";
import melees from "../../src/data/melee.json";
import tuning from "../../src/data/player.json";
import { ATLASES, HOME } from "../../src/data/regions";
import { Rng } from "../../src/core/rng";
import { STEP } from "../../src/core/loop";
import type { Enemy, EnemyDef } from "../../src/core/sim/enemy";
import { aimPoint, enter, NEST_LOCK } from "../../src/core/sim/enemy";
import type { LootData } from "../../src/core/sim/loot";
import { TILE, TileMap } from "../../src/core/sim/tilemap";
import type { InputFrame, MeleeDef, PlayerTuning, WorldStart } from "../../src/core/sim/world";
import { NO_INPUT, World } from "../../src/core/sim/world";

// エリア3のボス「タナヌシ」
const ID = "BO-R3-A", defs = enemies as unknown as Record<string, EnemyDef>, room = (ATLASES[2] ?? HOME).room("r3_nest");
const UP = 18 * TILE, DOWN = 32 * TILE;
const make = (at: Partial<WorldStart> = {}, tune: Partial<PlayerTuning> = {}): World =>
  new World(new TileMap(room), { ...(tuning as unknown as PlayerTuning), ...tune }, defs, { x: 25 * TILE, y: UP, drops: [], ...at }, { ...loot, items, rng: new Rng(3) } as unknown as LootData & { rng: Rng });
const boss = (w: World): Enemy => { const e = w.enemies.find((o) => o.def.ai === "nest"); if (!e) throw new Error("タナヌシがいない"); return e; };
function until(w: World, done: () => boolean, input: Partial<InputFrame> = {}, max = 1500): string[] {
  const cues: string[] = [];
  for (let i = 0; i < max; i++) {
    if (done()) return cues;
    w.step({ ...NO_INPUT, ...input }, STEP);
    cues.push(...w.cues.map((c) => c.id));
  }
  throw new Error("時間切れ");
}
const safe = (w: World): World => { Object.defineProperty(w, "invincible", { get: () => true, configurable: true }); return w; };
/** 最初の降りてくる動きを済ませ、床に立って次を待つところまで */
function landed(at: Partial<WorldStart> = {}, tune: Partial<PlayerTuning> = {}): { w: World; e: Enemy } {
  const w = safe(make(at, tune)), e = boss(w);
  until(w, () => e.state === "recover");
  return { w, e };
}
const put = (w: World, x: number, y = w.player.y): void => { Object.assign(w.player, { x, prevX: x, y, prevY: y, vx: 0, vy: 0 }); };

describe("タナヌシ", () => {
  it("近づくまで天井で待つ。気づくと床へ降り、脚が刺さって腹が見える", () => {
    const w = safe(make({ x: 8 * TILE })), e = boss(w);
    for (let i = 0; i < 120; i++) w.step(NO_INPUT, STEP);
    expect([e.state, e.up]).toEqual(["idle", true]);
    put(w, 25 * TILE);
    const cues = until(w, () => e.state === "recover");
    expect(cues).toEqual(expect.arrayContaining(["nest.windup", "nest.attack", "nest.land", "nest.stuck"]));
    expect([e.y, e.open, e.up]).toEqual([UP, true, false]);
  });
  it("跳ぶ先は、着く1秒以上前に決まる。見てから走れば避けられ、立っていれば当たる", () => {
    expect([defs[ID]!.windup >= 1, NEST_LOCK + 0.8 > 1]).toEqual([true, true]);
    const leap = (x: number): number => {
      const { w, e } = landed();
      until(w, () => e.state === "chase");
      put(w, e.x - 330);
      until(w, () => e.state === "windup" && e.time > defs[ID]!.windup - NEST_LOCK);
      Object.defineProperty(w, "invincible", { get: () => false, configurable: true });
      w.player.hp = 100;
      until(w, () => e.state === "recover", { x });
      return w.player.hp;
    };
    expect(leap(0)).toBe(70);
    expect(leap(-1)).toBe(100);
  });
  it("光り物を投げると、相手ではなくそちらへ跳び、長く刺さる。光り物はつぶれる", () => {
    const { w, e } = landed();
    until(w, () => e.state === "chase");
    w.lure = { x: 48 * TILE, y: UP, w: 14, h: 14, item: "itm_can", vx: 0, vy: 0, rest: true, time: 6, spin: 0 };
    until(w, () => e.state === "attack");
    const long = e.goal.x;
    until(w, () => e.state === "recover");
    expect([Math.abs(long - 48 * TILE) < 1, Math.abs(e.x - 48 * TILE) < 20, e.open, e.stall > 3, w.lure]).toEqual([true, true, true, true, null]);
  });
  it("ふだんは傷が4割に減り、腹が見えている間はそこが弱点になる", () => {
    const hit = (open: boolean): number => {
      const { w, e } = landed();
      enter(e, open ? "recover" : "chase");
      e.open = open;
      e.stall = 9;
      e.turn = open ? 0 : 9;
      put(w, e.x - 260 * e.facing);
      for (let i = 0; i < 4; i++) w.step(NO_INPUT, STEP);
      const hp = e.hp;
      w.step({ ...NO_INPUT, fire: true }, STEP);
      for (let i = 0; i < 20; i++) w.step(NO_INPUT, STEP);
      return Math.round((hp - e.hp) * 10) / 10;
    };
    expect([hit(false), hit(true)]).toEqual([4.8, 19.2]);
  });
  it.each(["wpn_hg_2", "wpn_sg_2", "wpn_ar_1", "wpn_sr_1"] as const)("%sの弾は、左右どこから撃っても腹まで届く", (gun) => {
    for (const facing of [1, -1] as const) for (const d of [-240, -180, -80, 0, 90, 180, 240]) {
      const { w, e } = landed({}, guns[gun].tune as Partial<PlayerTuning>);
      Object.assign(e, { facing, stall: 9, x: 32 * TILE, prevX: 32 * TILE });
      put(w, e.x + d * facing);
      for (let i = 0; i < 4; i++) w.step(NO_INPUT, STEP);
      const at = aimPoint(e), marks: { kind: string; gap: number }[] = [];
      w.step({ ...NO_INPUT, fire: true }, STEP);
      for (let i = 0; i < 30; i++) { for (const s of w.sparks) if (s.kind === "weak" || s.kind === "hit") marks.push({ kind: s.kind, gap: Math.hypot(s.x - at.x, s.y - at.y) }); w.step(NO_INPUT, STEP); }
      expect(marks.some((m) => m.kind === "weak" && m.gap < 75), `${facing}/${d} ${JSON.stringify(marks[0])}`).toBe(true);
    }
  });
  it("荷は相手の真上から落ち、立っていれば当たり、歩けば避けられる", () => {
    const load = (x: number): number => {
      const { w, e } = landed();
      until(w, () => e.state === "chase");
      e.acts = 2;
      put(w, e.x - 320);
      until(w, () => w.bullets.some((b) => b.wide));
      expect(e.act).toBe("throw");
      Object.defineProperty(w, "invincible", { get: () => false, configurable: true });
      w.player.hp = 100;
      for (let i = 0; i < 65; i++) w.step({ ...NO_INPUT, x }, STEP);
      return w.player.hp;
    };
    expect([load(0), load(-1)]).toEqual([82, 100]);
  });
  it("残り半分で床を踏み抜き、下の階へ移る。落ちる体には当たらず、続けて2回跳ぶようになる", () => {
    const { w, e } = landed();
    e.hp = e.def.hp * 0.45;
    const cues = until(w, () => w.map.fallen);
    expect([cues.includes("nest.break"), w.events.some((v) => v.type === "fallen")]).toEqual([true, true]);
    Object.defineProperty(w, "invincible", { get: () => false, configurable: true });
    w.player.hp = 100;
    until(w, () => e.state === "recover");
    until(w, () => w.player.grounded);
    expect([e.y, e.open, w.player.hp, w.player.y > UP]).toEqual([DOWN, true, 100, true]);
    safe(w);
    until(w, () => e.state === "recover" && e.time < 0.1 && e.act === "ram");
    expect([e.open, e.chained]).toEqual([false, true]);
    until(w, () => e.state === "attack");
    until(w, () => e.state === "recover");
    expect([e.open, e.chained]).toEqual([true, false]);
  });
  it("下の階で中断すると、床の抜けた後半から続く", () => {
    const w = make({ y: DOWN, x: 10 * TILE });
    expect([w.map.fallen, boss(w).hp < boss(w).def.hp / 2]).toEqual([true, true]);
  });
  it("棚から空き缶を何度でも取れる。手に持っている間と、倒した後は取れない", () => {
    const { w } = landed();
    put(w, 8.5 * TILE);
    const tap = (): void => { w.step({ ...NO_INPUT, use: true, useHeld: true }, STEP); w.step(NO_INPUT, STEP); w.step(NO_INPUT, STEP); };
    w.step(NO_INPUT, STEP);
    expect(w.spot).toBe("shelf");
    tap();
    expect([w.bag, w.holding, w.spot]).toEqual([["itm_can"], "itm_can", null]);
    tap();
    expect([w.bag, w.lure?.item]).toEqual([[], "itm_can"]);
    until(w, () => w.player.throwTime <= 0);
    tap();
    expect(w.bag).toEqual(["itm_can"]);
    const done = make({ bosses: [ID], x: 8.5 * TILE, y: DOWN });
    for (let i = 0; i < 5; i++) done.step(NO_INPUT, STEP);
    expect(done.spot).toBe(null);
  });
  it("倒すと品を4つ落とし、ワイヤーの箱が現れる。次に来たときは、床が抜けて死骸だけがある", () => {
    const { w, e } = landed();
    const sealed = make({ y: DOWN, x: 46.5 * TILE });
    sealed.step(NO_INPUT, STEP);
    sealed.step(NO_INPUT, STEP);
    expect(sealed.spot).toBe(null);
    e.hp = 1;
    until(w, () => w.enemies.length === 0, { fire: true });
    expect([w.events.filter((v) => v.type === "boss"), w.drops.length, w.map.fallen, w.wreck?.y]).toEqual([[{ type: "boss", item: ID }], 4, true, DOWN]);
    until(w, () => w.player.grounded && w.player.y > UP);
    const again = make({ bosses: [ID], x: 46.5 * TILE, y: DOWN });
    for (let i = 0; i < 5; i++) again.step(NO_INPUT, STEP);
    expect([again.enemies.length, again.map.fallen, again.wreck?.y, again.spot]).toEqual([0, true, DOWN, "crate"]);
  });
  it.each([["wpn_hg_2", 2, true], ["wpn_sg_2", 0, true], ["wpn_ar_1", 2, true], ["wpn_sr_1", 0, true], ["wpn_hg_2", 2, false]] as const)("%s +%iで倒しきれる（光り物 %s）", (gun, level, shiny) => {
    const melee = (melees as unknown as Record<string, MeleeDef>).mel_pipe as MeleeDef, tune = guns[gun].tune as Partial<PlayerTuning>;
    const w = make({ x: 26 * TILE }, { ...tune, power: (tune.power ?? 0) * (1 + level * 0.15), melee }), e = boss(w), p = w.player;
    let hurt = 0, sec = 0, opens = 0, was = false, wait = 0;
    while (e.hp > 0 && sec < 400) {
      // 狙いが決まったら影から離れ、刺さったら腹の見える所まで寄って撃つ、という単純な操作
      const set = e.state === "attack" || (e.state === "windup" && e.time > e.def.windup * (e.chained ? 0.75 : 1) - NEST_LOCK);
      const danger = e.act === "break" ? e.x : e.goal.x, near = set && Math.abs(danger - p.x) < 200 && e.act !== "throw", load = w.bullets.find((b) => b.wide && Math.abs(b.x - p.x) < 60);
      // ボスと反対へ逃げる。壁まで間がなければ、下をくぐる
      const back = p.x > e.x ? 1 : -1, cornered = back > 0 ? p.x > 48 * TILE : p.x < 12 * TILE, flee = cornered ? -back : back;
      const from = (at: number): number => (p.x > at ? 1 : -1);
      const reach = w.reserve + p.ammo > 0 ? 260 : 60;
      const want = aimPoint(e).x - p.x, home = p.x < 18 * TILE ? 1 : p.x > 42 * TILE ? -1 : 0;
      const x = e.open ? (Math.abs(want) > reach ? Math.sign(want) : Math.sign(want) * 0.3) : near ? flee : load ? from(load.x) : Math.abs(e.x - p.x) < 300 && !cornered ? back : Math.abs(e.x - p.x) > 340 ? home : 0;
      if (shiny && e.state === "chase" && !w.lure && wait <= 0) { // 棚から取ったつもりで、9マス先へ投げる
        const dir = p.x < 30 * TILE ? 1 : -1;
        w.lure = { x: p.x + dir * 9 * TILE, y: e.y, w: 14, h: 14, item: "itm_can", vx: 0, vy: 0, rest: true, time: 6, spin: 0 };
        wait = 15;
      }
      wait -= STEP;
      const perched = p.grounded && p.y < w.map.floorBelow(p.x, p.y) - 1; // 落ちる途中で乗った足場からは降りる
      w.step({ ...NO_INPUT, x: perched ? 0 : x, y: perched ? 1 : 0, jump: perched, dodge: near && e.vy > 0 && Math.abs(e.x - p.x) < 200 && e.state === "attack", fire: e.open && Math.abs(want) < reach + 40, jumpHeld: true }, STEP);
      sec += STEP;
      if (e.open && !was) opens++;
      was = e.open;
      if (p.hp < 100) { hurt += 100 - p.hp; p.hp = 100; }
    }
    if (process.env.SIM) console.log(gun, `+${level}`, shiny, { sec: Math.round(sec), hurt, opens, shots: w.shots, rounds: w.ammo });
    expect(e.hp).toBeLessThanOrEqual(0);
    expect([sec > 30, sec < 150, hurt < 200], `${sec} ${hurt}`).toEqual([true, true, true]);
  });
});
