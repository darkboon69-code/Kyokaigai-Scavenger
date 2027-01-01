import { describe, expect, it } from "vitest";
import tuning from "../../src/data/player.json";
import enemies from "../../src/data/enemies.json";
import data from "../../src/data/region-r1.json";
import type { Region } from "../../src/core/region";
import { Atlas, openBarrier, openedBarriers } from "../../src/core/region";
import { STEP } from "../../src/core/loop";
import { newSave } from "../../src/core/save/schema";
import type { RoomData } from "../../src/core/sim/tilemap";
import { TILE, TileMap } from "../../src/core/sim/tilemap";
import type { EnemyDef } from "../../src/core/sim/enemy";
import { NO_INPUT, World } from "../../src/core/sim/world";

const region = data as unknown as Region;
const atlas = new Atlas(region);
interface Spot { x: number; y: number }
interface Walk { spots: Spot[]; exits: Set<string>; opens: boolean }

/** 1つの入口から、走る・跳ぶ・降りる（覚えていれば滑る）で行ける場所をすべて調べる */
function walk(room: RoomData, from: Spot, skills: string[], opened: Set<string>): Walk {
  const map = new TileMap({ ...room, enemies: [], loot: [] }, new Set(opened));
  const seen = new Map<string, Spot>();
  const exits = new Set<string>();
  let opens = room.barrier?.from === "boss"; // ボスは必ず倒せるものとして調べる
  const queue = [from];
  const moves = [{ jump: false, y: 0 }, { jump: true, y: 0 }, { jump: true, y: 0.7 }, ...(skills.includes("slide") ? [{ jump: false, y: 0.8, dodge: true }] : []), ...(skills.includes("double_jump") ? [{ jump: true, y: 0, again: 22 }] : [])];
  for (let at = queue.pop(); at; at = queue.pop()) {
    const key = `${Math.round(at.x / 24)},${at.y}`;
    if (seen.has(key)) continue;
    seen.set(key, at);
    for (const x of [-1, 1]) for (const move of moves) for (const hold of [10, 90]) {
      const w = new World(map, tuning, {}, { ...at, skills });
      w.step(NO_INPUT, STEP);
      if (w.spot === "barrier") opens = true;
      for (let i = 0; i < 90; i++) {
        w.step({ ...NO_INPUT, x: i < hold ? x : 0, y: move.y, jump: (move.jump && i === 0) || ("again" in move && i === move.again), dodge: "dodge" in move && i === 0, jumpHeld: true }, STEP);
        const out = w.events.find((e) => e.type === "exit");
        if (out) { exits.add(out.item); break; }
        if (w.player.grounded && i > 3 && i % 6 === 0) queue.push({ x: w.player.x, y: w.player.y });
      }
    }
  }
  return { spots: [...seen.values()], exits, opens };
}

const cache = new Map<string, Walk>();
const enter = (key: string, skills: string[], opened: Set<string>): Walk => {
  const [roomId = "", at = ""] = key.split(":");
  const room = atlas.room(roomId);
  const id = [key, skills, room.barrier && opened.has(room.barrier.id)].join("|");
  const exit = room.exits?.find((e) => e.id === at);
  const inset = tuning.width / 2 + 6;
  const from = exit ? { x: exit.side === "l" ? inset : (room.solid[0]?.length ?? 0) * TILE - inset, y: exit.at * TILE } : { x: ((room.spawn?.[0] ?? 0) + 0.5) * TILE, y: (room.spawn?.[1] ?? 0) * TILE };
  const hit = cache.get(id) ?? walk(room, from, skills, opened);
  cache.set(id, hit);
  return hit;
};

/** 地域の全体を歩く。箱のスキルと、開けた近道も反映する */
function explore(start: string, opened0: string[] = [], skills0: string[] = [], learn = true): { rooms: Set<string>; spots: Map<string, Spot[]>; opened: Set<string>; skills: string[] } {
  const opened = new Set(opened0);
  const skills = [...skills0];
  for (;;) {
    const spots = new Map<string, Spot[]>();
    const done = new Set<string>();
    const queue = [start];
    let changed = false;
    for (let key = queue.pop(); key; key = queue.pop()) {
      if (done.has(key)) continue;
      done.add(key);
      const room = atlas.room(key.split(":")[0] ?? "");
      const w = enter(key, skills, opened);
      spots.set(room.id, [...spots.get(room.id) ?? [], ...w.spots]);
      for (const e of w.exits) queue.push(room.exits?.find((o) => o.id === e)?.to ?? "");
      if (w.opens && room.barrier && !opened.has(room.barrier.id)) { opened.add(room.barrier.id); changed = true; }
      const { crate } = room;
      if (learn && crate?.skill && !skills.includes(crate.skill) && near(w.spots, crate.at, 50)) { skills.push(crate.skill); changed = true; }
    }
    if (!changed) return { rooms: new Set(spots.keys()), spots, opened, skills };
  }
}
const near = (list: Spot[] | undefined, [c, r]: [number, number], by: number): boolean => !!list?.some((s) => s.y === r * TILE && Math.abs(s.x - (c + 0.5) * TILE) < by);

describe("R1の地図", { timeout: 120_000 }, () => {
  const all = region.rooms.map((r) => r.id).sort();
  it("出発点から、すべての部屋と昇降機、セーフゾーンへ行ける", () => {
    const got = explore(`${region.start}:`);
    expect([...got.rooms].sort()).toEqual(all);
    expect(got.skills).toEqual(["slide", "double_jump"]);
    for (const r of region.rooms) for (const at of [r.gate, r.safe?.at, r.crate?.at]) if (at) expect(near(got.spots.get(r.id), at, 50), r.id).toBe(true);
    expect([...got.opened].sort()).toEqual(["r1_deep", "r1_short_a", "r1_short_b", "r1_yard"]);
  });
  it("膝当てを取るまで、物資庫には入れない", () => {
    const got = explore(`${region.start}:`, [], [], false);
    expect(all.filter((id) => !got.rooms.has(id))).toEqual(["r1_depot"]);
  });
  it("どの出入り口から入っても、近道が閉じていても、昇降機まで戻れる", () => {
    for (const r of region.rooms) for (const e of r.exits ?? []) for (const skills of [[], ["slide"], ["slide", "double_jump"]]) {
      if (`${r.id}:${e.id}`.match(/depot|tunnel:low/) && !skills.length) continue; // 膝当てがないと来られない場所
      const got = explore(`${r.id}:${e.id}`, [], skills, false);
      expect(got.rooms.has(region.start) || got.rooms.has("r1_north"), `${r.id}:${e.id}`).toBe(true);
    }
  });
  it("品はすべて手が届く。高い足場の品は、2段ジャンプを覚えるまで届かない", () => {
    const late = (skills: string[]): string[] => {
      const got = explore(`${region.start}:`, [], skills, false);
      return region.rooms.flatMap((r) => (r.loot ?? []).filter((l) => !near(got.spots.get(r.id), l.at, tuning.pickReach)).map((l) => `${r.id} ${l.at}`));
    };
    const high = region.rooms.flatMap((r) => (r.loot ?? []).filter((l) => l.needs === "double_jump").map((l) => `${r.id} ${l.at}`));
    expect(high.length).toBeGreaterThanOrEqual(7);
    expect(late(["slide"])).toEqual(high);
    expect(late(["slide", "double_jump"])).toEqual([]);
  });
});

describe("部屋の行き来", () => {
  it("出口の先は、向かい合う出入り口の内側", () => {
    const room = atlas.room("r1_plaza");
    const to = atlas.beyond(room, "low", tuning.width);
    expect(to).toMatchObject({ room: { id: "r1_tunnel" }, y: 12 * TILE });
    expect(to.x).toBeLessThan(TILE);
  });
  it("端から出ると1度だけ知らせる。敵は部屋の外へ出ない", () => {
    const w = new World(new TileMap(atlas.room("r1_start")), tuning, {}, { x: 43 * TILE, y: 12 * TILE });
    const seen = [];
    for (let i = 0; i < 60; i++) { w.step({ ...NO_INPUT, x: 1 }, STEP); seen.push(...w.events.splice(0)); }
    expect(seen.filter((e) => e.type === "exit")).toEqual([expect.objectContaining({ item: "r" })]);
  });
  it("格子戸は決まった側からだけ開き、開けた記録は残る", () => {
    const room = atlas.room("r1_office"), save = newSave(1);
    const spotAt = (x: number): unknown => {
      const w = new World(new TileMap(room, openedBarriers(save)), tuning, {}, { x: x * TILE, y: 12 * TILE });
      w.step(NO_INPUT, STEP);
      return w.spot;
    };
    expect([spotAt(7.2), spotAt(9.8)]).toEqual(["locked", "barrier"]);
    openBarrier(save, "r1_short_a");
    expect([spotAt(7.2), spotAt(9.8)]).toEqual([null, null]);
  });
  it("倒した敵は、入り直しても戻らない", () => {
    const map = new TileMap(atlas.room("r1_street"));
    const w = new World(map, tuning, enemies as unknown as Record<string, EnemyDef>, { x: 60, y: 384, dead: [0, 2] });
    expect(w.enemies.map((e) => e.slot)).toEqual([1]);
  });
  it("出撃地点は、開通した昇降機だけ", () => {
    const save = newSave(1);
    expect(atlas.gates(save).map((g) => g.id)).toEqual(["r1_gate_a"]);
    save.world.gates.push("r1_gate_b");
    expect(atlas.gates(save).map((g) => g.id)).toEqual(["r1_gate_a", "r1_gate_b"]);
  });
});
