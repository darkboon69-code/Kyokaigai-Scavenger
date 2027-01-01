import { describe, expect, it } from "vitest";
import defs from "../../src/data/enemies.json";
import items from "../../src/data/items.json";
import tuning from "../../src/data/player.json";
import type { Enemy, EnemyDef, EnemyShot, Target } from "../../src/core/sim/enemy";
import { LOCK_SEC, RAIDER_TILT, aimTilt, createEnemy, muzzleOf, stepEnemy } from "../../src/core/sim/enemy";
import type { LootData } from "../../src/core/sim/loot";
import { makeDrop } from "../../src/core/sim/loot";
import { Rng } from "../../src/core/rng";
import type { RoomData } from "../../src/core/sim/tilemap";
import { TILE, TileMap } from "../../src/core/sim/tilemap";
import { NO_INPUT, World } from "../../src/core/sim/world";
import { raiderFrame } from "../../src/render/foe-pose";

const DT = 1 / 60;
const DEF = defs["EN-R1-03"] as unknown as EnemyDef;
const room = (solid: string[]): RoomData => ({ id: "t", name: "t", solid, spawn: [2, 12], enemies: [], loot: [] }) as unknown as RoomData;
const FLAT = Array.from({ length: 14 }, (_, y) => (y >= 12 ? "#" : ".").repeat(60));
/** 左端の列までしか床がない足場 */
const LEDGE = FLAT.map((r, y) => (y >= 12 ? ".".repeat(20) + "#".repeat(40) : r));
const at = (x: number, y = 12 * TILE): Target => ({ x, y, h: 108, alive: true });
const raider = (x: number): Enemy => createEnemy("EN-R1-03", DEF, x, 12 * TILE);

function play(e: Enemy, target: (i: number) => Target, n: number, solid = FLAT): { shots: { shot: EnemyShot; i: number }[]; states: string[] } {
  const map = new TileMap(room(solid)), shots: { shot: EnemyShot; i: number }[] = [], states: string[] = [];
  for (let i = 0; i < n; i++) {
    const shot = stepEnemy(e, target(i), map, DT);
    if (shot) shots.push({ shot, i });
    if (states.at(-1) !== e.state) states.push(e.state);
  }
  return { shots, states };
}

describe("敵対スカベンジャー", () => {
  it("気づき、構え、撃ち、隙ができる", () => {
    const r = play(raider(1000), () => at(780), 200);
    expect(r.states.slice(0, 4)).toEqual(["chase", "windup", "attack", "recover"]);
    expect(r.shots[0]?.shot.vx).toBeLessThan(0);
  });
  it("遠ければ寄り、近ければ相手を見たまま下がる", () => {
    const far = raider(1000);
    play(far, () => at(640), 40);
    expect(far.x).toBeLessThan(980);
    const near = raider(1000);
    play(near, () => at(930), 28);
    expect(near.x).toBeGreaterThan(1008);
    expect(near.facing).toBe(-1);
  });
  it("下がっても、足場の端からは落ちない", () => {
    const e = raider(22 * TILE);
    play(e, () => at(24 * TILE), 600, LEDGE);
    expect(e.grounded).toBe(true);
    expect(e.y).toBe(12 * TILE);
  });
  it("撃つ直前に狙いが固定され、そのあと動けば外れる", () => {
    const e = raider(1000), map = new TileMap(room(FLAT));
    let locked: number | null = null, shot: EnemyShot | null = null;
    for (let i = 0; i < 300 && !shot; i++) {
      const lock = e.state === "windup" && e.time > DEF.windup - LOCK_SEC;
      if (lock) locked ??= e.aimY;
      shot = stepEnemy(e, at(780, lock ? 200 : 384), map, DT);
    }
    expect(locked).not.toBeNull();
    expect((shot?.vy ?? 9) / (DEF.shotSpeed ?? 1)).toBeCloseTo(locked ?? 0, 5);
  });
  it("弾は、傾けた銃の先から出る。体を反らしすぎない", () => {
    for (const facing of [1, -1] as const) for (const aimY of [-0.99, -0.3, 0, 0.3, 0.99]) {
      const e = { ...raider(1000), facing, aimX: Math.sqrt(1 - aimY ** 2) * facing, aimY };
      expect(Math.abs(aimTilt(e))).toBeLessThanOrEqual(RAIDER_TILT);
      const m = muzzleOf(e);
      expect((m.x - e.x) * facing).toBeGreaterThan(30);
      if (aimY) expect(Math.sign(m.y - (e.y + (DEF.muzzle?.[1] ?? 0)))).toBe(Math.sign(aimY));
    }
  });
  it("前へ歩くと順に、後ずさりでは逆の順にコマが進む", () => {
    for (const back of [1, -1]) {
      const seen: number[] = [];
      for (let i = 0; i < 200; i++) {
        const n = raiderFrame({ ...raider(500 + i * back), grounded: true, state: "chase", facing: 1, vx: 95 * back });
        if (seen.at(-1) !== n) seen.push(n);
      }
      expect(new Set(seen)).toEqual(new Set([2, 3, 4, 5]));
      for (let i = 1; i < seen.length; i++) expect(((seen[i] ?? 0) - (seen[i - 1] ?? 0) + 4) % 4).toBe(back === 1 ? 1 : 3);
    }
  });
});

describe("落ちている弾", () => {
  const world = (hg: number, bag: string[] = []): World => {
    const w = new World(new TileMap(room(FLAT)), { ...tuning, bagSize: 1 }, defs as unknown as Record<string, EnemyDef>, { x: 200, y: 384, ammo: 12, rounds: { hg }, bag },
      { items, tables: {}, foes: {}, rng: new Rng(1) } as unknown as LootData & { rng: Rng });
    w.drops.push(makeDrop("amm_rounds", 200, 384));
    for (let i = 0; i < 190; i++) w.step({ ...NO_INPUT, useHeld: true }, DT);
    return w;
  };
  it("荷物がいっぱいでも拾え、枠を使わずに弾が増える", () => {
    const w = world(22, ["itm_can"]);
    expect([w.rounds, w.bag.length, w.drops.length]).toEqual([28, 1, 0]);
  });
  it("上限を超えては持てず、満タンなら拾わずに残る", () => {
    expect(world(tuning.ammoMax.hg - 2).rounds).toBe(tuning.ammoMax.hg);
    const full = world(tuning.ammoMax.hg);
    expect([full.rounds, full.drops.length]).toEqual([tuning.ammoMax.hg, 1]);
  });
});
