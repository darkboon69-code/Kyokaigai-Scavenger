import { describe, expect, it } from "vitest";
import enemies from "../../src/data/enemies.json";
import guns from "../../src/data/guns.json";
import items from "../../src/data/items.json";
import loot from "../../src/data/loot.json";
import melees from "../../src/data/melee.json";
import tuning from "../../src/data/player.json";
import data from "../../src/data/region-r1.json";
import { Rng } from "../../src/core/rng";
import type { Region } from "../../src/core/region";
import { Atlas } from "../../src/core/region";
import { STEP } from "../../src/core/loop";
import type { Enemy, EnemyDef } from "../../src/core/sim/enemy";
import { aimPoint, enter, raging, stallSec, weakRect } from "../../src/core/sim/enemy";
import type { LootData } from "../../src/core/sim/loot";
import { TILE, TileMap } from "../../src/core/sim/tilemap";
import type { InputFrame, MeleeDef, PlayerTuning, WorldStart } from "../../src/core/sim/world";
import { NO_INPUT, World } from "../../src/core/sim/world";

const defs = enemies as unknown as Record<string, EnemyDef>;
const room = new Atlas(data as unknown as Region).room("r1_yard");
const FLOOR = 12 * TILE;
const make = (at: Partial<WorldStart> = {}, tune: Partial<PlayerTuning> = {}): World =>
  new World(new TileMap(room), { ...tuning, ...tune }, defs, { x: 12 * TILE, y: FLOOR, ...at }, { ...loot, items, rng: new Rng(3) } as unknown as LootData & { rng: Rng });
const truck = (w: World): Enemy => {
  const e = w.enemies.find((o) => o.def.ai === "truck");
  if (!e) throw new Error("収集車がいません");
  return e;
};
/** 条件を満たすまで動かす。出た音も集める */
function until(w: World, done: () => boolean, input: Partial<InputFrame> = {}, max = 1200): string[] {
  const cues: string[] = [];
  for (let i = 0; i < max; i++) {
    if (done()) return cues;
    w.step({ ...NO_INPUT, ...input }, STEP);
    cues.push(...w.cues.map((c) => c.id));
  }
  throw new Error(`時間切れ：${truck(w).state}`);
}
/** 傷つかずに見ていられるようにする */
const safe = (w: World): World => { Object.defineProperty(w, "invincible", { get: () => true }); return w; };

describe("回収車", () => {
  it("近づくまで眠っていて、気づくと動き出し、突進は予備動作のあとに来る", () => {
    const w = safe(make({ x: 3 * TILE }));
    for (let i = 0; i < 120; i++) w.step(NO_INPUT, STEP);
    expect(truck(w).state).toBe("idle");
    w.player.x = 18 * TILE;
    const cues = until(w, () => truck(w).state === "attack");
    expect(cues).toEqual(expect.arrayContaining(["truck.chase", "truck.windup", "truck.attack"]));
    expect(defs["BO-R1-A"]?.windup).toBeGreaterThanOrEqual(1);
  });
  it("突進は壁で止まり、エンジンが見えている間だけ、そこが弱点になる", () => {
    const w = safe(make({ x: 18 * TILE }));
    const e = truck(w);
    until(w, () => e.state === "attack");
    expect(e.open).toBe(false);
    const cues = until(w, () => e.state === "recover");
    expect(cues).toContain("truck.crash");
    expect(e.open).toBe(true);
    const r = weakRect(e), at = aimPoint(e);
    expect(at.x).toBeGreaterThan(r.x0);
    expect(at.x).toBeLessThan(r.x1);
    until(w, () => e.state === "chase");
    expect(e.time + stallSec(e)).toBeGreaterThan(3);
    expect(e.open).toBe(false);
  });
  it("硬い車体には半分、止まっている間のエンジンには1.6倍の傷を与える", () => {
    const hit = (open: boolean): number => {
      const w = safe(make());
      const e = truck(w);
      enter(e, open ? "recover" : "chase");
      e.open = open;
      w.player.x = w.player.prevX = e.x - 330;
      for (let i = 0; i < 3; i++) w.step(NO_INPUT, STEP);
      w.step({ ...NO_INPUT, fire: true }, STEP);
      for (let i = 0; i < 30; i++) w.step(NO_INPUT, STEP);
      return Math.round((e.def.hp - e.hp) * 100) / 100;
    };
    expect(hit(false)).toBe(6);
    expect(hit(true)).toBeCloseTo(19.2);
  });
  it.each(["wpn_hg_1", "wpn_sg_1", "wpn_ar_1", "wpn_sg_2", "wpn_sr_1"] as const)("%sでエンジンに狙いが付いたら、どこに立っていても、弾はエンジンまで届いて当たる", (gun) => {
    for (const facing of [1, -1] as const) for (const [y, list] of [[12, [-250, -200, -150, -80, 0, 60, 110, 150]], [6, [-250, -200, -150, -80]]] as const) for (const d of list) {
      const w = safe(make({}, guns[gun].tune as Partial<PlayerTuning>)), e = truck(w), p = w.player;
      e.facing = facing;
      e.x = e.prevX = facing === 1 ? 43 * TILE - 190 : 190;
      enter(e, "recover");
      e.open = true;
      p.x = p.prevX = e.x + d * facing;
      p.y = p.prevY = y * TILE;
      for (let i = 0; i < 6; i++) w.step(NO_INPUT, STEP);
      w.step({ ...NO_INPUT, fire: true }, STEP);
      const label = `${facing}/${y}/${d}`, at = aimPoint(e), marks: { kind: string; gap: number }[] = [];
      expect(w.target, label).toBe(e);
      expect(Math.sign(at.x - p.x), label).toBe(p.facing); // 車体の中に立っていても、エンジンの側を向く
      for (let i = 0; i < 40; i++) { for (const s of w.sparks) if (s.kind !== "wall") marks.push({ kind: s.kind, gap: Math.hypot(s.x - at.x, s.y - at.y) }); w.step(NO_INPUT, STEP); }
      expect(marks.length, label).toBeGreaterThan(0);
      if (gun !== "wpn_sg_1") expect(marks.every((m) => m.kind === "weak" && m.gap < 62), `${label} ${JSON.stringify(marks[0])}`).toBe(true);
      else expect(marks.some((m) => m.kind === "weak" && m.gap < 62), label).toBe(true); // 散弾は広がるので、外れる粒もある
    }
  });
  it("近接も、届く所に立てばエンジンを打つ", () => {
    const w = safe(make({}, { melee: (melees as unknown as Record<string, MeleeDef>).mel_pipe as MeleeDef })), e = truck(w), p = w.player;
    enter(e, "recover");
    e.open = true;
    p.mode = "melee";
    p.x = p.prevX = aimPoint(e).x - e.facing * 70;
    for (let i = 0; i < 30 && !w.sparks.length; i++) w.step({ ...NO_INPUT, fire: true }, STEP);
    const r = weakRect(e), s = w.sparks[0]!;
    expect([s.kind, s.x >= r.x0 && s.x <= r.x1]).toEqual(["weak", true]);
  });
  it("突進は地面では当たり、高い通路の上では当たらない。押されず、よろめかない", () => {
    const ram = (x: number, y: number): number => {
      const w = make({ x: x * TILE, y });
      enter(truck(w), "chase");
      until(w, () => truck(w).state === "recover" && truck(w).open);
      return w.player.hp;
    };
    expect(ram(18, FLOOR)).toBe(74);
    expect(ram(13, 6 * TILE)).toBe(100);
    const w = safe(make({}, { melee: (melees as unknown as Record<string, MeleeDef>).mel_hammer as MeleeDef }));
    const e = truck(w);
    enter(e, "chase");
    w.player.mode = "melee";
    w.player.x = e.x - 230;
    const state: string[] = [];
    for (let i = 0; i < 100; i++) { w.step({ ...NO_INPUT, fire: true }, STEP); state.push(e.state); }
    expect(e.hp).toBeLessThan(e.def.hp);
    expect(state).not.toContain("recover");
  });
  it("出入り口のすき間にいても、突進は当たる", () => {
    const w = make({ x: 14 * TILE });
    const e = truck(w);
    enter(e, "chase");
    until(w, () => e.state === "attack");
    w.player.x = w.player.prevX = 3;
    until(w, () => e.state === "recover");
    expect(w.player.hp).toBe(74);
  });
  it("くずは弧を描いて飛び、止まっていれば当たり、歩けば避けられる", () => {
    const lob = (x: number): number => {
      const w = make({ x: 18 * TILE });
      const e = truck(w);
      enter(e, "chase");
      e.acts = 1;
      e.time = 1.3;
      until(w, () => e.state === "attack");
      expect(e.act).toBe("throw");
      w.player.hp = 100;
      for (let i = 0; i < 125; i++) w.step({ ...NO_INPUT, x }, STEP);
      return w.player.hp;
    };
    expect(lob(0)).toBe(88);
    expect(lob(-1)).toBe(100);
  });
  it("高い通路の上にいても、くずは届く", () => {
    const w = make({ x: 13 * TILE, y: 6 * TILE });
    enter(truck(w), "chase");
    until(w, () => w.player.hp < 100 || w.enemies.length === 0, {}, 2400);
    expect(w.player.hp).toBe(88);
  });
  it("残り半分を切ると、1回目の突進では止まらず、続けてもう一度突っ込む", () => {
    const w = safe(make({ x: 18 * TILE }));
    const e = truck(w);
    e.hp = e.def.hp * 0.4;
    expect(raging(e)).toBe(true);
    until(w, () => e.state === "recover");
    expect([e.open, e.chained]).toEqual([false, true]);
    until(w, () => e.state === "attack");
    until(w, () => e.state === "recover");
    expect([e.open, e.chained]).toEqual([true, false]);
  });
  it("倒すと品を3つ落とし、残骸が残る。次に来たときは残骸だけ", () => {
    const w = safe(make({ drops: [] }));
    const e = truck(w);
    e.hp = 1;
    w.player.x = e.x - 300;
    until(w, () => w.enemies.length === 0, { fire: true });
    expect(w.events.filter((v) => v.type === "boss")).toEqual([{ type: "boss", item: "BO-R1-A" }]);
    expect(w.drops).toHaveLength(3);
    expect(w.wreck).toMatchObject({ id: "BO-R1-A" });
    const again = make({ bosses: ["BO-R1-A"] });
    expect([again.enemies.length, again.wreck?.id]).toEqual([0, "BO-R1-A"]);
  });
  it.each(["wpn_hg_1", "wpn_sg_1"] as const)("強化なしの%sでも、手持ちの弾と近接で倒しきれる", (gun) => {
    // 突進は通路へ上がって避け、止まったら横から撃つ、という動きを単純な操作でまねる（傷は数えるだけにする）
    const melee = (melees as unknown as Record<string, MeleeDef>).mel_pipe as MeleeDef;
    const w = make({ x: 12 * TILE }, { ...(guns[gun].tune as Partial<PlayerTuning>), melee });
    const e = truck(w), p = w.player;
    let hurt = 0, sec = 0, opens = 0, was = false;
    while (e.hp > 0 && sec < 240) {
      const from = gun === "wpn_sg_1" ? 120 : 260;
      const want = e.open ? e.x + (e.facing === 1 ? -1 : 1) * from + e.facing * 90 : 21 * TILE;
      const gap = want - p.x;
      const face = Math.sign(e.x - p.x);
      const danger = e.state === "windup" && e.act === "ram" && e.time > 0.5;
      w.step({ ...NO_INPUT, x: Math.abs(gap) > 20 ? Math.sign(gap) : face * 0.4, fire: e.open && Math.abs(gap) < 80, jump: danger && p.grounded, jumpHeld: true, use: !!w.near }, STEP);
      sec += STEP;
      if (e.open && !was) opens++;
      was = e.open;
      if (p.hp < 100) { hurt += 100 - p.hp; p.hp = 100; }
    }
    console.log(gun, { sec: Math.round(sec), hurt, opens, rounds: w.rounds });
    expect(e.hp).toBeLessThanOrEqual(0);
    expect(sec).toBeGreaterThan(25);
    expect(sec).toBeLessThan(200);
  });
});
