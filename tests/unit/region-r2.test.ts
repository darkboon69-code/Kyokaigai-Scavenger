import { describe, expect, it } from "vitest";
import tuning from "../../src/data/player.json";
import { ATLASES, HOME } from "../../src/data/regions";
import { explore, near } from "../sim/walk";

const { region } = ATLASES[1] ?? HOME, all = region.rooms.map((r) => r.id).sort();
const BASE = ["slide", "double_jump"], START = "r2_inlet:l";
const without = (...list: string[]): string[] => all.filter((id) => !list.includes(id));

describe("エリア2の地図", { timeout: 120_000 }, () => {
  it("エリア1の力だけで入り、力を順に得て、すべての部屋と昇降機、セーフゾーンへ行ける", () => {
    const got = explore(START, [], BASE);
    expect([...got.rooms].sort()).toEqual(all);
    expect(got.skills.slice(2).sort()).toEqual(["gas", "r2_pass"]);
    expect([...got.opened].sort()).toEqual(["r2_short_a", "r2_tank", "r2_wall"]);
    for (const r of region.rooms) for (const at of [r.gate, r.safe?.at, r.crate?.at, r.valve?.at]) if (at) expect(near(got.spots.get(r.id), at, 50), r.id).toBe(true);
  });
  it("品はすべて手が届く。取水口の高い足場の品だけは、エリア3のワイヤーを持って戻るまで届かない", () => {
    const left = (skills: string[]): string[] => { const got = explore(START, [], skills); return region.rooms.flatMap((r) => (r.loot ?? []).filter((l) => !near(got.spots.get(r.id), l.at, tuning.pickReach)).map((l) => `${r.id} ${l.at} ${l.needs}`)); };
    expect(left(BASE)).toEqual(["r2_inlet 33,4 grapple", "r2_inlet 35,4 grapple"]);
    expect(left([...BASE, "grapple"])).toEqual([]);
  });
  it("2段ジャンプがないと、高架水槽と、その先の放水路へは行けない", () => {
    expect([...explore(START, [], ["slide"]).rooms].sort()).toEqual(without("r2_tower", "r2_spill"));
  });
  it("水位で行ける所が変わる。高いときだけ水槽への足場に届き、低いときだけ池の底の品に届く", () => {
    const level = (high: boolean): { tower: boolean; low: boolean } => {
      const got = explore("r2_settling:l", ["r2_short_a"], BASE, false, high), spots = got.levels[high ? 1 : 0].get("r2_settling");
      return { tower: got.doors[high ? 1 : 0].has("r2_settling:top"), low: near(spots, [24, 24], tuning.pickReach) };
    };
    expect([level(false), level(true)]).toEqual([{ tower: false, low: true }, { tower: true, low: false }]);
  });
  it("通行証がないと、放水路の扉は開かない", () => {
    const got = explore("r2_spill:l", [], BASE, false);
    expect(near(got.spots.get("r2_spill"), [66, 12], 50)).toBe(false);
  });
});
