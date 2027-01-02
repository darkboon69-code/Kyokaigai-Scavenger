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
import { aimPoint, BACK_LOCK, BACK_WIND, CLAW_REACH, enter } from "../../src/core/sim/enemy";
import type { LootData } from "../../src/core/sim/loot";
import { TILE, TileMap } from "../../src/core/sim/tilemap";
import type { InputFrame, MeleeDef, PlayerTuning, WorldStart } from "../../src/core/sim/world";
import { NO_INPUT, World } from "../../src/core/sim/world";

// エリア3のボス「カエリビト」
const ID = "BO-R3", defs = enemies as unknown as Record<string, EnemyDef>, room = (ATLASES[2] ?? HOME).room("r3_nest");
const UP = 18 * TILE, DOWN = 32 * TILE;
const make = (at: Partial<WorldStart> = {}, tune: Partial<PlayerTuning> = {}): World =>
  new World(new TileMap(room), { ...(tuning as unknown as PlayerTuning), ...tune }, defs, { x: 25 * TILE, y: UP, drops: [], ...at }, { ...loot, items, rng: new Rng(3) } as unknown as LootData & { rng: Rng });
const boss = (w: World): Enemy => { const e = w.enemies.find((o) => o.def.ai === "returner"); if (!e) throw new Error("カエリビトがいない"); return e; };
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
/** 気づいて、次の動きを待っているところまで */
function awake(at: Partial<WorldStart> = {}, tune: Partial<PlayerTuning> = {}): { w: World; e: Enemy } {
  const w = safe(make(at, tune)), e = boss(w);
  until(w, () => e.state === "chase");
  return { w, e };
}
const put = (w: World, x: number, y = w.player.y): void => { Object.assign(w.player, { x, prevX: x, y, prevY: y, vx: 0, vy: 0 }); };

describe("カエリビト", () => {
  /** その動きの予備動作まで進める。gap は相手までの距離 */
  const ready = (act: Enemy["act"], gap: number, next: Enemy["next"] = null): { w: World; e: Enemy } => {
    const { w, e } = awake();
    put(w, e.x - gap);
    w.step(NO_INPUT, STEP);
    Object.assign(e, { act, next, facing: -1, goal: { x: e.x - gap - 200, y: e.y } });
    enter(e, "windup");
    return { w, e };
  };
  const open = (w: World): void => { Object.defineProperty(w, "invincible", { get: () => false, configurable: true }); w.player.hp = 100; };

  it("近づくまでは立って息をしている。気づくと間合いを計り、走り抜けて撃つ、走り寄って爪、跳びかかる、の順に出す", () => {
    const w = safe(make({ x: 8 * TILE })), e = boss(w);
    for (let i = 0; i < 120; i++) w.step(NO_INPUT, STEP);
    expect(e.state).toBe("idle");
    put(w, 25 * TILE);
    const acts: string[] = [];
    let was = "";
    const cues = until(w, () => { const now = e.state === "attack" ? e.act : ""; if (now && now !== was) acts.push(now); was = now; return acts.length >= 5; });
    expect(acts).toEqual(["dash", "shot", "dash", "claw", "leap"]);
    expect(cues).toEqual(expect.arrayContaining(["returner.wake", "returner.coil", "returner.dash", "returner.stop", "returner.aim", "returner.shot", "returner.raise", "returner.claw", "returner.crouch", "returner.leap"]));
  });
  it("予備動作は0.5秒以上あり、向きは0.35秒前に決まる。後半も短くならない", () => {
    expect([Math.min(...Object.values(BACK_WIND)) >= 0.5, BACK_LOCK]).toEqual([true, 0.35]);
    for (const act of ["dash", "shot", "claw", "leap"] as const) for (const rage of [false, true]) {
      const { w, e } = ready(act, 200);
      if (rage) { w.map.open("r3_den"); put(w, w.player.x, DOWN); Object.assign(e, { y: DOWN, prevY: DOWN, hp: 500 }); }
      let sec = 0;
      until(w, () => { sec += STEP; return e.state === "attack"; });
      expect(Math.abs(sec - BACK_WIND[act]) < 0.05, `${act} ${rage} ${sec}`).toBe(true);
    }
  });
  it("高速移動は22。跳び越えるか、向かって転がれば避けられる", () => {
    const run = (how: "stand" | "jump" | "dodge"): number => {
      const { w, e } = ready("dash", 300);
      until(w, () => e.state === "attack");
      open(w);
      if (how !== "stand") delete (w as unknown as Record<string, unknown>).invincible;
      let done = false;
      until(w, () => { const go = !done && how !== "stand" && (w.player.x - e.x) * e.facing < (how === "jump" ? 260 : 150); if (go) { done = true; w.step({ ...NO_INPUT, jump: how === "jump", jumpHeld: true, x: how === "dodge" ? 1 : 0, dodge: how === "dodge" }, STEP); } return e.state !== "attack"; }, { jumpHeld: true });
      return w.player.hp;
    };
    expect([run("stand"), run("jump"), run("dodge")]).toEqual([78, 100, 100]);
  });
  it("爪は前だけに届く。下がるか、後ろへ回れば当たらない", () => {
    const claw = (gap: number): number => {
      const { w, e } = ready("claw", 80);
      until(w, () => e.time > BACK_WIND.claw - BACK_LOCK);
      put(w, e.x - gap);
      open(w);
      until(w, () => e.state === "recover" && e.time > 0.2);
      return w.player.hp;
    };
    expect([claw(80), claw(CLAW_REACH + 90), claw(-60)]).toEqual([74, 100, 100]);
  });
  it("射撃は3発。立っていれば1発は14で、狙いが決まってから跳べば当たらない", () => {
    const { w, e } = ready("shot", 300);
    open(w);
    let shots = 0;
    until(w, () => { shots += w.cues.filter((c) => c.id === "returner.shot").length; return e.state === "recover" && e.time > 0.6; });
    expect([shots, [86, 72, 58].includes(w.player.hp)]).toEqual([3, true]);
  });
  it("跳びかかりは、着く1秒近く前に先が決まる。走れば避けられ、外すと膝をついて結晶が見える", () => {
    const leap = (x: number): [number, boolean] => {
      const { w, e } = ready("leap", 260);
      until(w, () => e.time > BACK_WIND.leap - BACK_LOCK);
      open(w);
      until(w, () => e.state === "recover", { x });
      return [w.player.hp, e.open];
    };
    expect([leap(0), leap(-1)]).toEqual([[70, false], [100, true]]);
  });
  it("光り物を投げると、そちらへ跳びかかって長い隙ができる。つぶれた後しばらくは、もう効かない", () => {
    const { w, e } = awake(), can = (x: number): void => { w.lure = { x, y: UP, w: 14, h: 14, item: "itm_can", vx: 0, vy: 0, rest: true, time: 6, spin: 0 }; };
    can(48 * TILE);
    until(w, () => e.state === "attack");
    expect([e.act, Math.abs(e.goal.x - 48 * TILE) < 1]).toEqual(["leap", true]);
    until(w, () => e.state === "recover");
    expect([Math.abs(e.x - 48 * TILE) < 20, e.open, e.stall > 3, w.lure, e.wary > 10]).toEqual([true, true, true, null, true]);
    can(12 * TILE);
    until(w, () => e.state === "attack");
    expect([e.act, e.baited]).toEqual(["dash", false]);
  });
  it("ふだんは傷が4割に減り、膝をついている間は背中の結晶が弱点になる", () => {
    const hit = (bare: boolean): number => {
      const { w, e } = awake();
      enter(e, bare ? "recover" : "chase");
      Object.assign(e, { open: bare, stall: 9, acts: 1 });
      put(w, e.x - 220 * e.facing);
      for (let i = 0; i < 4; i++) w.step(NO_INPUT, STEP);
      const hp = e.hp;
      w.step({ ...NO_INPUT, fire: true }, STEP);
      for (let i = 0; i < 20; i++) w.step(NO_INPUT, STEP);
      return Math.round((hp - e.hp) * 10) / 10;
    };
    expect([hit(false), hit(true)]).toEqual([4.8, 19.2]);
  });
  it.each(["wpn_hg_2", "wpn_sg_2", "wpn_ar_1", "wpn_sr_1"] as const)("%sの弾は、左右どこから撃っても背中の結晶まで届く", (gun) => {
    for (const facing of [1, -1] as const) for (const d of [-240, -180, -80, 0, 90, 180, 240]) {
      const { w, e } = awake({}, guns[gun].tune as Partial<PlayerTuning>);
      Object.assign(e, { facing, state: "recover", time: 0, open: true, stall: 9, x: 32 * TILE, prevX: 32 * TILE });
      put(w, e.x + d * facing);
      for (let i = 0; i < 4; i++) w.step(NO_INPUT, STEP);
      const at = aimPoint(e), marks: { kind: string; gap: number }[] = [];
      w.step({ ...NO_INPUT, fire: true }, STEP);
      for (let i = 0; i < 30; i++) { for (const s of w.sparks) if (s.kind === "weak" || s.kind === "hit") marks.push({ kind: s.kind, gap: Math.hypot(s.x - at.x, s.y - at.y) }); w.step(NO_INPUT, STEP); }
      expect(marks.some((m) => m.kind === "weak" && m.gap < 75), `${facing}/${d} ${JSON.stringify(marks[0])}`).toBe(true);
    }
  });
  it("残り半分で吠えて床を叩き抜き、下の階へ移る。落ちる体には当たらず、走り抜けを続けて2回出すようになる", () => {
    const { w, e } = awake();
    e.hp = e.def.hp * 0.45;
    const cues = until(w, () => w.map.fallen);
    expect([cues.includes("returner.roar"), cues.includes("returner.break"), w.events.some((v) => v.type === "fallen")]).toEqual([true, true, true]);
    open(w);
    until(w, () => e.state === "recover");
    until(w, () => w.player.grounded);
    expect([e.y, e.open, w.player.hp, w.player.y > UP]).toEqual([DOWN, true, 100, true]);
    safe(w);
    put(w, 30 * TILE, DOWN);
    until(w, () => e.state === "chase");
    e.acts = 3;
    const acts: string[] = [];
    let was = "";
    until(w, () => { if (e.state === "attack" && was !== "attack") acts.push(e.act); was = e.state; return e.open; });
    expect(acts).toEqual(["dash", "dash"]);
  });
  it("どこへ走っても、壁や床にめりこまず、部屋の外へ出ない", () => {
    const { w, e } = awake();
    for (let i = 0; i < 60 * 90; i++) {
      if (i % 200 === 0) put(w, (4 + ((i * 7) % 51)) * TILE, w.map.fallen ? DOWN : UP);
      if (i === 60 * 45) e.hp = 900;
      w.step(NO_INPUT, STEP);
      expect(e.x > 20 && e.x < w.map.width - 3 * TILE && e.y <= DOWN).toBe(true);
    }
  });
  it("下の階で中断すると、床の抜けた後半から続く", () => {
    const w = make({ y: DOWN, x: 10 * TILE });
    expect([w.map.fallen, boss(w).hp < boss(w).def.hp / 2]).toEqual([true, true]);
  });
  it("棚から空き缶を何度でも取れる。手に持っている間と、倒した後は取れない", () => {
    const { w } = awake();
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
  it("倒すと品を4つ落とし、ワイヤーの箱が現れる。次に来たときは、床が抜けて倒れた姿だけがある", () => {
    const { w, e } = awake();
    const sealed = make({ y: DOWN, x: 46.5 * TILE });
    sealed.step(NO_INPUT, STEP);
    sealed.step(NO_INPUT, STEP);
    expect([sealed.spot, sealed.relic]).toEqual([null, null]);
    e.hp = 1;
    until(w, () => w.enemies.length === 0, { fire: true });
    expect([w.events.filter((v) => v.type === "boss"), w.drops.length, w.map.fallen, w.wreck?.y]).toEqual([[{ type: "boss", item: ID }], 4, true, DOWN]);
    const again = make({ bosses: [ID], x: 46.5 * TILE, y: DOWN });
    for (let i = 0; i < 5; i++) again.step(NO_INPUT, STEP);
    expect([again.enemies.length, again.map.fallen, again.wreck?.y, again.spot]).toEqual([0, true, DOWN, "crate"]);
  });
  it("倒した後は遺物が残り、調べられる。荷物には入らない", () => {
    const w = make({ bosses: [ID], x: 30.5 * TILE, y: DOWN });
    for (let i = 0; i < 3; i++) w.step(NO_INPUT, STEP);
    expect([w.spot, w.relic?.id]).toEqual(["relic", "relic_r3"]);
    w.step({ ...NO_INPUT, use: true, useHeld: true }, STEP);
    w.step(NO_INPUT, STEP);
    w.step(NO_INPUT, STEP);
    expect([w.events.map((v) => v.type), w.bag]).toEqual([["relic"], []]);
  });
  it("前のボスを倒した記録があっても、カエリビトは現れる", () => {
    const w = make({ bosses: ["BO-R3-A"] });
    expect([boss(w).id, w.map.fallen]).toEqual([ID, false]);
  });
  it.each([["wpn_hg_2", 2, true], ["wpn_sg_2", 0, true], ["wpn_ar_1", 2, true], ["wpn_sr_1", 0, true], ["wpn_hg_2", 2, false]] as const)("%s +%iで倒しきれる（光り物 %s）", (gun, level, shiny) => {
    const melee = (melees as unknown as Record<string, MeleeDef>).mel_pipe as MeleeDef, tune = guns[gun].tune as Partial<PlayerTuning>;
    const w = make({ x: 26 * TILE }, { ...tune, power: (tune.power ?? 0) * (1 + level * 0.15), melee }), e = boss(w), p = w.player;
    const by: Record<string, number> = {};
    let hurt = 0, sec = 0, opens = 0, was = false, wait = 0;
    while (e.hp > 0 && sec < 400) {
      // 予告を見て、走る道は跳び越え、爪と跳びかかりからは離れ、膝をついたら寄って撃つ、という単純な操作
      const warn = e.state === "windup", back = p.x > e.x ? 1 : -1, gap = Math.abs(p.x - e.x), wall = p.x > 52 * TILE ? -1 : p.x < 7 * TILE ? 1 : 0, flee = wall || back;
      const reach = w.reserve + p.ammo > 0 ? 260 : 60, want = aimPoint(e).x - p.x;
      const falling = (e.act === "leap" || e.act === "break") && (e.state === "attack" || (warn && e.time > 0.5)), mark = e.act === "leap" ? e.goal.x : e.x;
      let x = 0, jump = false, dodge = false;
      if (e.open) x = Math.abs(want) > reach ? Math.sign(want) : Math.sign(want) * 0.3;
      else if (e.act === "dash" && e.state === "attack") jump = (p.x - e.x) * e.facing > 0 && gap < 300;
      else if (e.act === "claw" && (warn || e.state === "attack")) { x = flee; dodge = e.time > BACK_WIND.claw - 0.1 && gap < 190; }
      else if (falling && Math.abs(mark - p.x) < 190) { x = wall || (Math.abs(p.x - mark) > 24 ? Math.sign(p.x - mark) : back); dodge = e.vy > 0 && Math.abs(e.x - p.x) < 130; }
      else if (e.act === "shot" && warn) jump = e.time > BACK_WIND.shot - 0.02;
      if (shiny && e.state === "chase" && !w.lure && wait <= 0) { // 棚から取ったつもりで、9マス先へ投げる
        const dir = p.x < 30 * TILE ? 1 : -1;
        w.lure = { x: p.x + dir * 9 * TILE, y: e.y, w: 14, h: 14, item: "itm_can", vx: 0, vy: 0, rest: true, time: 6, spin: 0 };
        wait = 15;
      }
      wait -= STEP;
      const perched = p.grounded && p.y < w.map.floorBelow(p.x, p.y) - 1; // 落ちる途中で乗った足場からは降りる
      w.step({ ...NO_INPUT, x: perched ? 0 : x, y: perched ? 1 : 0, jump: perched || (jump && p.grounded), dodge, fire: e.open && Math.abs(want) < reach + 40, jumpHeld: true }, STEP);
      sec += STEP;
      if (e.open && !was) opens++;
      was = e.open;
      if (p.hp < 100) { by[e.act] = (by[e.act] ?? 0) + 100 - p.hp; hurt += 100 - p.hp; p.hp = 100; }
    }
    if (process.env.SIM) console.log(gun, `+${level}`, shiny, { sec: Math.round(sec), hurt, by: JSON.stringify(by), opens, shots: w.shots, rounds: w.ammo });
    expect(e.hp).toBeLessThanOrEqual(0);
    expect([sec > 30, sec < 190, hurt < 260], `${sec} ${hurt}`).toEqual([true, true, true]);
  });
});
