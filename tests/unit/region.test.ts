import { describe, expect, it } from "vitest";
import tuning from "../../src/data/player.json";
import enemies from "../../src/data/enemies.json";
import { HOME } from "../../src/data/regions";
import { openBarrier, openedBarriers } from "../../src/core/region";
import { STEP } from "../../src/core/loop";
import { newSave } from "../../src/core/save/schema";
import { TILE, TileMap } from "../../src/core/sim/tilemap";
import type { EnemyDef } from "../../src/core/sim/enemy";
import { NO_INPUT, World } from "../../src/core/sim/world";
import { explore, near } from "../sim/walk";

const atlas = HOME, { region } = atlas;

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
      expect(got.rooms.has("r1_start") || got.rooms.has("r1_north"), `${r.id}:${e.id}`).toBe(true);
    }
  });
  it("品はすべて手が届く。高い足場の品は、2段ジャンプを覚えるまで届かない", () => {
    const late = (skills: string[]): string[] => {
      const got = explore(`${region.start}:`, [], skills, false);
      return region.rooms.flatMap((r) => (r.loot ?? []).filter((l) => !near(got.spots.get(r.id), l.at, tuning.pickReach)).map((l) => `${r.id} ${l.at}`));
    };
    const only = (skill: string): string[] => region.rooms.flatMap((r) => (r.loot ?? []).filter((l) => l.needs === skill).map((l) => `${r.id} ${l.at}`)), high = only("double_jump"), back = only("grapple");
    expect(high.length).toBeGreaterThanOrEqual(7);
    expect(late(["slide"]).sort()).toEqual([...high, ...back].sort());
    // エリア3のワイヤーを持って戻ると、屋上と駐車場の高い足場へも届く
    expect(back.length).toBe(4);
    expect(late(["slide", "double_jump"])).toEqual(back);
    expect(late(["slide", "double_jump", "grapple"])).toEqual([]);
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
