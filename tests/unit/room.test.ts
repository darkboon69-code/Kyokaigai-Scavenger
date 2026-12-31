import { describe, expect, it } from "vitest";
import tuning from "../../src/data/player.json";
import testRoom from "../../src/data/room-test.json";
import { STEP } from "../../src/core/loop";
import type { RoomData } from "../../src/core/sim/tilemap";
import { TILE, TileMap } from "../../src/core/sim/tilemap";
import { NO_INPUT, World } from "../../src/core/sim/world";

/** 走る・跳ぶ・降りる（覚えていれば滑る）を総当たりし、立てる場所をすべて調べる */
function reach(room: RoomData, from: [number, number], skills: string[] = []): { x: number; y: number }[] {
  const map = new TileMap({ ...room, enemies: [], loot: [] });
  const seen = new Map<string, { x: number; y: number }>();
  const queue = [{ x: (from[0] + 0.5) * TILE, y: from[1] * TILE }];
  for (let at = queue.pop(); at; at = queue.pop()) {
    const key = `${Math.round(at.x / 16)},${at.y}`;
    if (seen.has(key)) continue;
    seen.set(key, at);
    for (const x of [-1, 1]) for (const move of [{ jump: false, y: 0 }, { jump: true, y: 0 }, { jump: true, y: 0.7 }, ...(skills.length ? [{ jump: false, y: 0.8, dodge: true }] : [])]) for (const hold of [10, 90]) {
      const w = new World(map, tuning, {}, { ...at, skills });
      w.step(NO_INPUT, STEP);
      for (let i = 0; i < 90; i++) {
        w.step({ ...NO_INPUT, x: i < hold ? x : 0, y: move.y, jump: move.jump && i === 0, dodge: "dodge" in move && i === 0, jumpHeld: true }, STEP);
        if (w.player.grounded && i > 3 && i % 6 === 0) queue.push({ x: w.player.x, y: w.player.y });
      }
    }
  }
  return [...seen.values()];
}

describe("部屋の通り抜け", () => {
  const room = testRoom as unknown as RoomData;
  const spawn = room.spawn ?? [0, 0];
  const early = reach(room, spawn);
  const spots = reach(room, spawn, ["slide"]);
  const near = (list: { x: number; y: number }[], [c, r]: [number, number], by: number): boolean => list.some((s) => s.y === r * TILE && Math.abs(s.x - (c + 0.5) * TILE) < by);
  const right = (room.solid[0]?.length ?? 0) - 3;
  it("右の端まで行けて、そこから出発点へ戻れる", () => {
    expect(Math.max(...spots.map((s) => s.x)) / TILE).toBeGreaterThan(right);
    const back = reach(room, [right, 9], ["slide"]);
    expect(Math.min(...back.map((s) => s.x)) / TILE).toBeLessThan(4);
  });
  it("昇降機の前に立てる", () => {
    expect(near(early, room.gate ?? [0, 0], 60)).toBe(true);
  });
  it("セーフゾーンと膝当ての箱には、滑れなくても行ける", () => {
    expect(near(early, room.safe?.at ?? [0, 0], 80)).toBe(true);
    expect(near(early, room.crate?.at ?? [0, 0], 50)).toBe(true);
  });
  it("狭い通路の奥には、滑れないと行けない", () => {
    expect(Math.max(...early.map((s) => s.x)) / TILE).toBeLessThan(115);
  });
  it("置いてある品は、すべて手が届く", () => {
    const far = (room.loot ?? []).filter(({ at: [c, r] }) => !spots.some((s) => s.y === r * TILE && Math.abs(s.x - (c + 0.5) * TILE) < tuning.pickReach));
    expect(far.map((l) => l.at)).toEqual([]);
  });
});
