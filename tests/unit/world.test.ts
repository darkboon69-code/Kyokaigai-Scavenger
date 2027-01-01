import { describe, expect, it } from "vitest";
import tuning from "../../src/data/player.json";
import enemyDefs from "../../src/data/enemies.json";
import testRoom from "../../src/data/room-test.json";
import type { EnemyDef } from "../../src/core/sim/enemy";
import type { RoomData } from "../../src/core/sim/tilemap";
import { TILE, TileMap } from "../../src/core/sim/tilemap";
import type { InputFrame } from "../../src/core/sim/world";
import { NO_INPUT, World } from "../../src/core/sim/world";
import { STEP } from "../../src/core/loop";

const defs = enemyDefs as unknown as Record<string, EnemyDef>;

function make(solid: string[], spawn: [number, number]): World {
  const w = new World(new TileMap({ id: "t", name: "t", spawn, solid }), tuning);
  run(w, 5);
  return w;
}
function run(w: World, frames: number, input: Partial<InputFrame> = {}): void {
  for (let i = 0; i < frames; i++) w.step({ ...NO_INPUT, ...input }, STEP);
}
const FLAT = [...Array.from({ length: 9 }, () => ".".repeat(40)), "#".repeat(40)];

describe("移動", () => {
  it("走る速さが設計値になり、離すと止まる", () => {
    const w = make(FLAT, [5, 9]);
    run(w, 60, { x: 1 });
    expect(w.player.vx).toBeCloseTo(tuning.runSpeed, 3);
    run(w, 30);
    expect(w.player.vx).toBe(0);
  });
  it("押し続けたジャンプは設計の高さまで上がる", () => {
    const w = make(FLAT, [5, 9]);
    const y0 = w.player.y;
    w.step({ ...NO_INPUT, jump: true, jumpHeld: true }, STEP);
    let top = y0;
    for (let i = 0; i < 80; i++) { run(w, 1, { jumpHeld: true }); top = Math.min(top, w.player.y); }
    expect(y0 - top).toBeGreaterThan(tuning.jumpHeight - 2);
    expect(y0 - top).toBeLessThan(tuning.jumpHeight + 2);
    expect(w.player.grounded).toBe(true);
    expect(w.player.y).toBe(y0);
  });
  it("すぐ離すと低く跳ぶ", () => {
    const w = make(FLAT, [5, 9]);
    const y0 = w.player.y;
    let top = y0;
    run(w, 1, { jump: true });
    for (let i = 0; i < 60; i++) { run(w, 1); top = Math.min(top, w.player.y); }
    expect(y0 - top).toBeGreaterThan(10);
    expect(y0 - top).toBeLessThan(tuning.jumpHeight * 0.5);
  });
  it("足場を離れた直後でも跳べるが、遅れると跳べない", () => {
    const ledge = [...Array.from({ length: 6 }, () => ".".repeat(20)), "#####" + ".".repeat(15), ".".repeat(20), ".".repeat(20), "#".repeat(20)];
    for (const [wait, ok] of [[3, true], [10, false]] as const) {
      const w = make(ledge, [2, 6]);
      while (w.player.grounded) run(w, 1, { x: 1 });
      run(w, wait);
      run(w, 1, { jump: true, jumpHeld: true });
      expect(w.player.vy < 0).toBe(ok);
    }
  });
  it("着地の直前に押したジャンプも効く", () => {
    const w = make(FLAT, [5, 9]);
    run(w, 1, { jump: true, jumpHeld: true });
    while (!(w.player.vy > 0 && 9 * TILE - w.player.y < 20)) run(w, 1, { jumpHeld: true });
    run(w, 1, { jump: true, jumpHeld: true });
    let again = false;
    for (let i = 0; i < 8; i++) { run(w, 1, { jumpHeld: true }); again ||= w.player.vy < -100; }
    expect(again).toBe(true);
  });
  it("回避は設計の距離だけ進み、スタミナを使い、無敵は途中で切れる", () => {
    const w = make(FLAT, [5, 9]);
    const x0 = w.player.x;
    run(w, 1, { x: 1, dodge: true });
    expect(w.dodging).toBe(true);
    expect(w.invincible).toBe(true);
    let safe = 1;
    let frames = 1;
    while (w.dodging) { run(w, 1); frames++; if (w.invincible) safe++; }
    expect(w.player.x - x0).toBeGreaterThan(tuning.dodgeDistance - 8);
    expect(w.player.x - x0).toBeLessThan(tuning.dodgeDistance + 8);
    expect(safe).toBeLessThan(frames);
    expect(w.player.stamina).toBeLessThan(80);
  });
  it("入力なしの回避は向きを変えずに後ろへ下がる", () => {
    const w = make(FLAT, [10, 9]);
    const x0 = w.player.x;
    run(w, 10, { dodge: false });
    run(w, 1, { dodge: true });
    run(w, 10);
    expect(w.player.x).toBeLessThan(x0);
    expect(w.player.facing).toBe(1);
  });
  it("スタミナが足りなければ回避できない", () => {
    const w = make(FLAT, [5, 9]);
    w.player.stamina = 10;
    run(w, 1, { x: 1, dodge: true });
    expect(w.dodging).toBe(false);
  });
});

describe("地形", () => {
  it("薄い足場は下から抜けられ、上に乗れ、下＋ジャンプで降りられる", () => {
    const room = [...Array.from({ length: 6 }, () => ".".repeat(12)), "...======...", ".".repeat(12), ".".repeat(12), "#".repeat(12)];
    const w = make(room, [5, 9]);
    run(w, 1, { jump: true, jumpHeld: true });
    run(w, 70, { jumpHeld: true });
    expect(w.player.y).toBe(6 * TILE);
    expect(w.player.grounded).toBe(true);
    run(w, 1, { y: 1, jump: true, jumpHeld: true });
    run(w, 60);
    expect(w.player.y).toBe(9 * TILE);
  });
  it("高さ3タイルの隙間には、立ったままでは入れない", () => {
    const room = [...Array.from({ length: 3 }, () => ".".repeat(20)), ...Array.from({ length: 3 }, () => "..........####......"), ...Array.from({ length: 3 }, () => ".".repeat(20)), "#".repeat(20)];
    const w = make(room, [7, 9]);
    run(w, 60, { x: 1 });
    expect(w.player.x).toBeLessThanOrEqual(10 * TILE);
  });
  it("高さ2タイルの隙間には、立っても回避しても入れない", () => {
    const room = [...Array.from({ length: 4 }, () => ".".repeat(20)), ...Array.from({ length: 3 }, () => "..........####......"), ".".repeat(20), ".".repeat(20), "#".repeat(20)];
    const w = make(room, [7, 9]);
    run(w, 60, { x: 1 });
    run(w, 1, { x: 1, dodge: true });
    run(w, 60, { x: 1 });
    expect(w.player.x).toBeLessThanOrEqual(10 * TILE);
  });
  it("でたらめな操作を長く続けても、壁に埋まらず部屋の外へ出ない", () => {
    const w = new World(new TileMap({ ...(testRoom as unknown as RoomData), enemies: [] }), tuning);
    let s = 12345;
    const rnd = (): number => (s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296;
    let input = NO_INPUT;
    for (let i = 0; i < 120_000; i++) {
      if (i % 9 === 0) input = { x: Math.round(rnd() * 2 - 1), y: Math.round(rnd() * 2 - 1), fire: rnd() < 0.4, jumpHeld: rnd() < 0.6, jump: rnd() < 0.3, dodge: rnd() < 0.15, reload: rnd() < 0.05, use: false, useHeld: false, swapGun: false, heal: false, swap: false };
      w.step(input, STEP);
      if (w.map.overlaps(w.player)) throw new Error(`${i}回目に壁へ埋まりました: ${w.player.x},${w.player.y}`);
    }
    expect(w.player.y).toBeLessThanOrEqual(w.map.height);
    expect(w.player.x).toBeGreaterThan(TILE);
    expect(w.player.x).toBeLessThan(w.map.width - TILE);
  });
});

describe("射撃としゃがみ", () => {
  it("射撃中の下入力ではしゃがまず、照準が下がる", () => {
    const w = make(FLAT, [5, 9]);
    run(w, 30, { fire: true, y: 1 });
    expect(w.player.crouching).toBe(false);
    expect(w.player.aim).toBeCloseTo(-tuning.aimMaxDeg, 3);
    run(w, 12);
    expect(w.player.aim).toBe(0);
  });
  it("走りながら少し傾けただけでは、照準は水平のまま", () => {
    const w = make(FLAT, [5, 9]);
    run(w, 30, { x: 0.9, y: -0.4, fire: true });
    expect(w.player.aim).toBe(0);
    run(w, 30, { x: 0.7, y: -0.7, fire: true });
    expect(w.player.aim).toBeCloseTo(45, 3); // 斜め45度なら、そのまま45度を狙う
  });
  it("左斜め上に撃つと、体は左を向き、弾も左上へ飛ぶ", () => {
    const w = make(FLAT, [20, 9]);
    run(w, 40, { x: -0.7, y: -0.7, fire: true });
    expect(w.player.facing).toBe(-1);
    const b = w.bullets.at(-1);
    expect(b && b.vx < 0 && b.vy < 0).toBe(true);
  });
  it("しゃがみ撃ちのまま、反対側へ向き直れる", () => {
    const w = make(FLAT, [20, 9]);
    run(w, 5, { y: 1 });
    run(w, 5, { x: -0.3, y: 0.9, fire: true });
    expect(w.player.crouching).toBe(true);
    expect(w.player.facing).toBe(-1);
  });
  it("上を狙うと肩が後ろへ、下を狙うと前へ動く", () => {
    const w = make(FLAT, [20, 9]);
    const base = w.shoulder().x;
    w.player.aim = 60;
    expect(w.shoulder().x).toBeLessThan(base);
    w.player.aim = -60;
    expect(w.shoulder().x).toBeGreaterThan(base);
  });
  it("しゃがんでから撃つと姿勢を保つ", () => {
    const w = make(FLAT, [5, 9]);
    run(w, 5, { y: 1 });
    expect(w.player.crouching).toBe(true);
    run(w, 20, { y: 1, fire: true });
    expect(w.player.crouching).toBe(true);
    expect(w.player.h).toBe(tuning.crouchH);
    expect(w.player.aim).toBe(0); // 床ではなく、前へ撃つ
    expect(w.bullets.length).toBeGreaterThan(0);
    run(w, 2);
    expect(w.player.h).toBe(tuning.standH);
  });
  it("押し続けると設計の連射速度で撃つ", () => {
    const w = make(FLAT, [5, 9]);
    run(w, 120, { fire: true });
    expect(w.shots).toBeGreaterThanOrEqual(7);
    expect(w.shots).toBeLessThanOrEqual(9);
  });
  it("壁に密着して撃っても、弾が壁の向こうへ出ない", () => {
    const wall = [...Array.from({ length: 9 }, () => "..........#........."), "#".repeat(20)];
    const w = make(wall, [8, 9]);
    run(w, 60, { x: 1 });
    run(w, 1, { fire: true });
    expect(w.bullets).toHaveLength(0);
    expect(w.sparks).toHaveLength(1);
  });
});

describe("再開位置", () => {
  it("壁の中や部屋の外なら、出現位置に戻す", () => {
    const map = new TileMap(testRoom as unknown as RoomData);
    const spawnX = ((map.room.spawn?.[0] ?? 0) + 0.5) * TILE;
    for (const at of [{ x: 10, y: 400 }, { x: -500, y: 100 }, { x: NaN, y: 100 }, { x: 200, y: 99_999 }]) expect(new World(map, tuning, defs, at).player.x).toBe(spawnX);
    expect(new World(map, tuning, defs, { x: 200, y: 384 }).player.x).toBe(200);
  });
});
