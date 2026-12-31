import { describe, expect, it } from "vitest";
import { STEP } from "../../src/core/loop";
import type { EnemyDef } from "../../src/core/sim/enemy";
import type { RoomData } from "../../src/core/sim/tilemap";
import { TILE, TileMap } from "../../src/core/sim/tilemap";
import type { InputFrame, WorldStart } from "../../src/core/sim/world";
import { NO_INPUT, World } from "../../src/core/sim/world";
import enemies from "../../src/data/enemies.json";
import tuning from "../../src/data/player.json";
import { choosePose } from "../../src/render/pose";

const blank = (n: number): string[] => Array.from({ length: n }, () => ".".repeat(40));
const FLAT = [...blank(9), "#".repeat(40)];
/** 高さ3マスの通路。from〜to の列に天井がある */
const tunnel = (from: number, to: number, end = "."): string[] => {
  const roof = ".".repeat(from) + "#".repeat(to - from + 1) + ".".repeat(39 - to);
  const open = ".".repeat(to + 1) + end.repeat(39 - to);
  return [...Array.from({ length: 6 }, () => roof), open, open, open, "#".repeat(40)];
};
const make = (solid: string[], col: number, at: Partial<WorldStart> = { skills: ["slide"] }): World => {
  const w = new World(new TileMap({ id: "t", name: "t", spawn: [2, 9], solid }), tuning, {}, { x: (col + 0.5) * TILE, y: 9 * TILE, ...at });
  run(w, 3);
  return w;
};
function run(w: World, frames: number, input: Partial<InputFrame> = {}): void {
  for (let i = 0; i < frames; i++) w.step({ ...NO_INPUT, ...input }, STEP);
}
const col = (w: World): number => w.player.x / TILE;

describe("スライディング", () => {
  it("下＋回避で設計の距離だけ滑り、立ち上がる", () => {
    const w = make(FLAT, 5);
    const x = w.player.x;
    run(w, 1, { y: 1, dodge: true });
    expect([w.player.sliding, w.player.h, choosePose(w, [100]).frame]).toEqual([true, tuning.slideH, "ACT.6"]);
    run(w, 40);
    expect(w.player.x - x).toBeGreaterThan(tuning.slideDistance - 4);
    expect(w.player.x - x).toBeLessThan(tuning.slideDistance + 30);
    expect([w.player.sliding, w.player.h]).toEqual([false, tuning.standH]);
    expect(w.player.stamina).toBeGreaterThan(tuning.staminaMax - tuning.dodgeCost);
  });
  it("斜め下に倒した側へ滑る", () => {
    const w = make(FLAT, 20);
    run(w, 1, { x: -0.7, y: 0.7, dodge: true });
    run(w, 10);
    expect(col(w)).toBeLessThan(20);
    expect(w.player.facing).toBe(-1);
  });
  it("覚えていなければ、いつもの回避になる", () => {
    const w = make(FLAT, 20, {});
    run(w, 1, { y: 1, dodge: true });
    expect([w.player.sliding, w.player.backstep, w.dodging]).toEqual([false, true, true]);
  });
  it("無敵にはならず、撃てない", () => {
    const w = make(FLAT, 5);
    run(w, 1, { y: 1, dodge: true });
    run(w, 5, { fire: true });
    expect([w.invincible, w.shots]).toEqual([false, 0]);
  });
  it("長い通路も最後まで抜ける。走りとローリングでは入れない", () => {
    const w = make(tunnel(10, 22), 7);
    run(w, 60, { x: 1 });
    run(w, 1, { x: 1, dodge: true });
    run(w, 40, { x: 1 });
    expect(col(w)).toBeLessThan(10);
    run(w, 60);
    run(w, 1, { x: 0.7, y: 0.7, dodge: true });
    run(w, 90);
    expect(col(w)).toBeGreaterThan(23);
    expect(w.player.h).toBe(tuning.standH);
  });
  it("行き止まりでは引き返し、立てる所まで戻る", () => {
    const w = make(tunnel(10, 16, "#"), 7);
    run(w, 1, { x: 0.7, y: 0.7, dodge: true });
    run(w, 200);
    expect(col(w)).toBeLessThan(10);
    expect([w.player.sliding, w.player.h]).toEqual([false, tuning.standH]);
  });
  it("通路の中で傷を受けても、抜けられる。倒れたらその場に残る", () => {
    const w = make(tunnel(10, 22), 7);
    run(w, 1, { x: 0.7, y: 0.7, dodge: true });
    run(w, 18);
    expect(w.hurt(10, w.player.x + 50)).toBe(true);
    expect(choosePose(w, [100]).frame).toBe("ACT.6"); // 立ち姿になると天井に重なる
    run(w, 200);
    expect(w.player.sliding).toBe(false);
    const d = make(tunnel(10, 22), 7);
    run(d, 1, { x: 0.7, y: 0.7, dodge: true });
    run(d, 18);
    d.hurt(999, d.player.x - 50);
    run(d, 60);
    const x = d.player.x;
    run(d, 60);
    expect(d.player.x).toBe(x);
  });
  it("通路の中で中断しても、同じ所から続けて外へ出る", () => {
    const w = make(tunnel(10, 22), 16);
    expect(w.player.sliding).toBe(true);
    expect(col(w)).toBeGreaterThan(16);
    run(w, 120);
    expect(col(w)).toBeGreaterThan(22);
    expect(w.player.sliding).toBe(false);
  });
});

describe("目の前の物", () => {
  const room = { id: "t", name: "t", spawn: [2, 9] as [number, number], solid: FLAT, safe: { id: "s", at: [10, 9] as [number, number] }, crate: { skill: "slide", at: [20, 9] as [number, number] } };
  const at = (c: number, skills: string[] = []): World => {
    const w = new World(new TileMap(room), tuning, {}, { x: (c + 0.5) * TILE, y: 9 * TILE, skills });
    run(w, 3);
    return w;
  };
  it("セーフゾーンと箱は、拾うボタンで開く", () => {
    for (const [c, type] of [[10, "camp"], [20, "crate"]] as const) {
      const w = at(c);
      expect(w.spot).toBe(type);
      run(w, 1, { use: true });
      expect(w.events).toEqual([{ type, item: "" }]);
    }
  });
  it("セーフゾーンでは敵に見つからず、攻撃すると見つかる", () => {
    const w = new World(new TileMap({ ...room, enemies: [{ id: "EN-R1-02", at: [16, 5] }] }), tuning, enemies as unknown as Record<string, EnemyDef>, { x: 10.5 * TILE, y: 9 * TILE });
    run(w, 300);
    expect([w.enemies[0]?.state, w.player.hp]).toEqual(["idle", tuning.hpMax]);
    run(w, 1, { fire: true, y: 0.7, x: -0.7 }); // 当てなくても、音で気づかれる
    run(w, 60);
    expect(w.enemies[0]?.state).not.toBe("idle");
    const far = new World(new TileMap({ ...room, safe: undefined, enemies: [{ id: "EN-R1-02", at: [16, 5] }] } as unknown as RoomData), tuning, enemies as unknown as Record<string, EnemyDef>, { x: 10.5 * TILE, y: 9 * TILE });
    run(far, 60);
    expect(far.enemies[0]?.state).not.toBe("idle");
  });
  it("覚えた後の箱は開かない", () => {
    expect(at(20, ["slide"]).spot).toBeNull();
  });
});
