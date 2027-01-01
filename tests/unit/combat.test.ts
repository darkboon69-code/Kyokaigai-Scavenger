import { describe, expect, it } from "vitest";
import enemyDefs from "../../src/data/enemies.json";
import tuning from "../../src/data/player.json";
import testRoom from "../../src/data/room-test.json";
import { STEP } from "../../src/core/loop";
import { assist } from "../../src/core/sim/aim";
import type { Enemy, EnemyDef } from "../../src/core/sim/enemy";
import type { RoomData } from "../../src/core/sim/tilemap";
import { TileMap } from "../../src/core/sim/tilemap";
import type { InputFrame } from "../../src/core/sim/world";
import { NO_INPUT, World } from "../../src/core/sim/world";

const defs = enemyDefs as unknown as Record<string, EnemyDef>;
const DOG = "EN-R1-01";
const DRONE = "EN-R1-02";
const FLAT = [...Array.from({ length: 12 }, () => ".".repeat(50)), "#".repeat(50)];

function make(enemies: [string, number, number][], spawn: [number, number] = [20, 12], solid = FLAT): World {
  const w = new World(new TileMap({ id: "t", name: "t", spawn, solid, enemies: enemies.map(([id, x, y]) => ({ id, at: [x, y] })) }), tuning, defs);
  w.step(NO_INPUT, STEP);
  return w;
}
const run = (w: World, frames: number, input: Partial<InputFrame> = {}, each?: () => void): void => {
  for (let i = 0; i < frames; i++) {
    w.step({ ...NO_INPUT, ...input }, STEP);
    each?.();
  }
};
const first = (w: World): Enemy => {
  const e = w.enemies[0];
  if (!e) throw new Error("敵がいません");
  return e;
};
/** その場で動かない的にする */
const still = (w: World): World => {
  for (const e of w.enemies) e.def = { ...e.def, sight: 0, walk: 0, speed: 0, near: 0 };
  return w;
};

describe("自動照準", () => {
  it("撃つだけで、射程内の敵へ角度が合い、当たる", () => {
    const w = still(make([[DRONE, 26, 6]]));
    const e = first(w);
    run(w, 10, { fire: true });
    expect(w.player.aim).toBeGreaterThan(15);
    run(w, 30, { fire: true });
    expect(e.hp).toBeLessThan(e.def.hp);
  });
  it.each([[DRONE, 26, 6], [DRONE, 14, 6], [DRONE, 24, 5], [DRONE, 29, 9], [DOG, 23, 12], [DOG, 28, 12]] as const)("最初の1発から狙いが合い、当たる（%s %i,%i）", (id, x, y) => {
    const w = still(make([[id, x, y]]));
    const e = first(w);
    run(w, 1, { fire: true });
    expect(w.target).toBe(e);
    run(w, 45);
    expect([w.shots, e.hp < e.def.hp]).toEqual([1, true]);
  });
  it("続けて別の敵へ狙いを移しても、次の1発から当たる", () => {
    const w = still(make([[DOG, 24, 12], [DRONE, 25, 5]]));
    const [dog, drone] = w.enemies as [Enemy, Enemy];
    run(w, 1, { fire: true });
    run(w, 14, { fire: true });
    expect(w.target).toBe(dog);
    w.enemies = [drone];
    run(w, 2, { fire: true });
    expect(w.shots).toBe(2);
    run(w, 40);
    expect(drone.hp).toBeLessThan(drone.def.hp);
  });
  it("撃っていないときは狙わない", () => {
    const w = still(make([[DRONE, 26, 6]]));
    run(w, 40);
    expect(w.player.aim).toBe(0);
    expect(w.target).toBeNull();
  });
  it("壁の向こうと射程の外は狙わない", () => {
    const wall = FLAT.map((l, i) => (i < 12 ? `${l.slice(0, 24)}#${l.slice(25)}` : l));
    for (const w of [make([[DOG, 28, 12]], [20, 12], wall), make([[DOG, 45, 12]])]) {
      run(still(w), 20, { fire: true });
      expect(w.target).toBeNull();
    }
  });
  it("段差の真下にいる敵も、狙いがぶれずに当たる", () => {
    const ledge = FLAT.map((l, i) => (i >= 9 && i < 12 ? "#".repeat(22) + l.slice(22) : l));
    for (const x of [23, 24, 25]) {
      const w = still(make([[DOG, x, 12]], [21, 9], ledge));
      const e = first(w);
      run(w, 60, { fire: true }, () => { if (e.hp > 0) expect(w.target).toBe(e); });
      expect(e.hp).toBeLessThan(e.def.hp);
    }
  });
  it("後ろにしか敵がいなければ、そちらを向いたまま後ずさりする", () => {
    const w = still(make([[DOG, 16, 12]]));
    const x = w.player.x;
    run(w, 20, { x: 1, fire: true });
    expect(w.player.facing).toBe(-1);
    expect(w.player.x).toBeGreaterThan(x + 20);
  });
  it("前に敵がいれば、後ろの近い敵より前を狙う", () => {
    const w = still(make([[DOG, 17, 12], [DOG, 27, 12]]));
    run(w, 5, { x: 1, fire: true });
    expect(w.target).toBe(w.enemies[1]);
  });
  it("斜め上へ倒したら、地上の敵に吸われず倒した方向へ撃つ", () => {
    const w = still(make([[DOG, 26, 12]]));
    run(w, 30, { x: 0.7, y: -0.7, fire: true });
    expect(w.target).toBeNull();
    expect(w.player.aim).toBeCloseTo(45, 3);
  });
  it("敵の近くへ倒すと吸い付き、大きく外すと最大25度までずらせる", () => {
    expect(assist(30, null, 25)).toBe(30);
    expect(assist(30, 38, 25)).toBe(30);
    expect(assist(30, 52, 25)).toBeCloseTo(40);
    expect(assist(0, 58, 25)).toBe(25);
    expect(assist(0, -58, 25)).toBe(-25);
  });
});

describe("武器", () => {
  it("弾を撃ち切ると自動で装填し、装填中は撃てない", () => {
    const w = make([]);
    run(w, 210, { fire: true }, () => expect(w.player.ammo).toBeGreaterThanOrEqual(0));
    expect(w.shots).toBe(tuning.magazine);
    expect(w.player.reloadTime).toBeGreaterThan(0);
    run(w, 60, { fire: true });
    expect(w.shots).toBeGreaterThan(tuning.magazine);
  });
  it("途中でも装填できる。満タンなら何もしない", () => {
    const w = make([]);
    run(w, 1, { reload: true });
    expect(w.player.reloadTime).toBe(0);
    run(w, 10, { fire: true });
    run(w, 1, { reload: true });
    expect(w.player.reloadTime).toBeGreaterThan(0);
    run(w, 80);
    expect(w.player.ammo).toBe(tuning.magazine);
  });
  it("銃口より内側に入られても当たる", () => {
    const w = still(make([[DOG, 21, 12]]));
    const e = first(w);
    run(w, 40, { fire: true }); // 銃を下へ向ける時間を含む
    expect(e.hp).toBeLessThan(e.def.hp);
  });
  it("弱点に当てると傷が大きい", () => {
    const w = still(make([[DOG, 26, 12]]));
    const e = first(w);
    e.facing = -1;
    run(w, 40, { fire: true });
    const max = e.def.hp;
    expect(max - e.hp).toBeGreaterThan(0);
    expect(w.sparks.length + w.shots).toBeGreaterThan(0);
    // 胴だけを撃つ高さに弱点を動かし、普通の傷と比べる
    const v = still(make([[DOG, 26, 12]]));
    const o = first(v);
    o.def = { ...o.def, weak: [0, -500, 1, 1] };
    run(v, 40, { fire: true });
    expect((max - e.hp) / (max - o.hp)).toBeCloseTo(tuning.weakRate, 5);
  });
  it("体の判定より上へ出ている頭にも当たる", () => {
    const w = still(make([[DOG, 26, 12]]));
    const e = first(w);
    e.facing = -1;
    e.vx = 0;
    // 胴の上（高さ60）と頭のてっぺん（高さ74）の間を水平に通す
    w.bullets.push({ x: e.x - 100, y: e.y - 68, prevX: e.x - 100, prevY: e.y - 68, vx: 900, vy: 0, left: 300, damage: 10, hostile: false, pierce: 0, through: new Set() });
    run(w, 10);
    expect(e.def.hp - e.hp).toBeCloseTo(10 * tuning.weakRate, 5);
  });
  it("倒すと消え、撃破数が増える", () => {
    const w = still(make([[DOG, 26, 12]]));
    run(w, 200, { fire: true });
    expect(w.enemies).toHaveLength(0);
    expect(w.kills).toBe(1);
  });
});

describe("敵", () => {
  it("野犬は追ってきて、予備動作のあとに飛びかかる", () => {
    const w = make([[DOG, 28, 12]]);
    let windup = 0;
    let hurtAt = "";
    run(w, 240, {}, () => {
      const e = first(w);
      if (e.state === "windup") windup += STEP;
      if (!hurtAt && w.player.hp < tuning.hpMax) hurtAt = e.state;
    });
    expect(windup).toBeGreaterThanOrEqual(0.35);
    expect(hurtAt).toBe("attack");
  });
  it("体に触れただけでは傷を受けない", () => {
    const w = still(make([[DOG, 20, 12]]));
    run(w, 120);
    expect(w.player.hp).toBe(tuning.hpMax);
  });
  it("飛びかかりは回避で抜けられる", () => {
    const w = make([[DOG, 26, 12]]);
    const e = first(w);
    for (let i = 0; i < 300 && e.state !== "attack"; i++) run(w, 1);
    // 体が重なる直前に、相手の側へ転がる
    for (let i = 0; i < 30 && Math.abs(e.x - w.player.x) > 85; i++) run(w, 1);
    run(w, 1, { x: 1, dodge: true });
    expect(w.dodging).toBe(true);
    run(w, 25);
    expect(w.player.hp).toBe(tuning.hpMax);
  });
  it("ドローンは狙いを付けてから撃ち、横へ逃げれば当たらない", () => {
    const hit = make([[DRONE, 26, 8]]);
    run(hit, 240);
    expect(hit.player.hp).toBeLessThan(tuning.hpMax);
    const dodge = make([[DRONE, 26, 8]]);
    const e = first(dodge);
    for (let i = 0; i < 300 && e.state !== "attack"; i++) run(dodge, 1);
    run(dodge, 60, { x: -1 });
    expect(dodge.player.hp).toBe(tuning.hpMax);
  });
  it("一度傷を受けると、しばらく続けて受けない。HPが尽きると操作できない", () => {
    const w = make([]);
    expect(w.hurt(10, 0)).toBe(true);
    expect(w.hurt(10, 0)).toBe(false);
    expect(w.player.hp).toBe(tuning.hpMax - 10);
    run(w, 60);
    expect(w.hurt(999, 0)).toBe(true);
    expect(w.alive).toBe(false);
    run(w, 60);
    const x = w.player.x;
    run(w, 60, { x: 1, fire: true });
    expect(w.player.x).toBe(x);
    expect(w.shots).toBe(0);
  });
  it("長く戦わせても、敵が壁に埋まったり部屋の外へ出たりしない", () => {
    const room = testRoom as unknown as RoomData;
    for (let seed = 1; seed <= 4; seed++) {
      const w = new World(new TileMap(room), tuning, defs);
      for (const e of w.enemies) { e.hp = 1e9; e.def = { ...e.def, sight: 9999 }; }
      let s = seed;
      const rnd = (): number => (s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296;
      let input = NO_INPUT;
      for (let i = 0; i < 12_000; i++) {
        w.player.hp = tuning.hpMax;
        if (i % 14 === 0) input = { x: Math.round(rnd() * 2 - 0.8), y: 0, fire: rnd() < 0.5, jumpHeld: true, jump: rnd() < 0.4, dodge: rnd() < 0.2, reload: false, use: false, useHeld: false, swapGun: false, heal: false, swap: rnd() < 0.1 };
        w.step(input, STEP);
        for (const e of w.enemies) if (w.map.overlaps(e) || !Number.isFinite(e.x + e.y) || e.y > w.map.height || e.y < 0) throw new Error(`${e.id} ${i}: ${e.x},${e.y}`);
      }
    }
  });
});
