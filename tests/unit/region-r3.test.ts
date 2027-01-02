import { describe, expect, it } from "vitest";
import tuning from "../../src/data/player.json";
import { ATLASES, HOME } from "../../src/data/regions";
import { explore, near } from "../sim/walk";

const { region } = ATLASES[2] ?? HOME, all = region.rooms.map((r) => r.id).sort();
const BASE = ["slide", "double_jump", "gas", "r2_pass"], START = "r3_ramp:l";
const without = (...list: string[]): string[] => all.filter((id) => !list.includes(id));

describe("エリア3の地図", { timeout: 120_000 }, () => {
  it("エリア2までの力で入り、ワイヤーを得て、冷凍室のほかのすべての部屋と昇降機へ行ける", () => {
    const got = explore(START, [], BASE);
    expect([...got.rooms].sort()).toEqual(without("r3_cold"));
    expect(got.skills.slice(BASE.length)).toEqual(["grapple"]);
    expect([...got.opened].sort()).toEqual(["r3_nest", "r3_short_a"]);
    for (const r of region.rooms) for (const at of [r.gate, r.safe?.at, r.crate?.at]) if (at) expect(near(got.spots.get(r.id), at, 50), r.id).toBe(true);
  });
  it("爆破の力があれば冷凍室へも入れて、品はすべて手が届く", () => {
    const got = explore(START, [], [...BASE, "blast"]);
    expect([...got.rooms].sort()).toEqual(all);
    expect(region.rooms.flatMap((r) => (r.loot ?? []).filter((l) => !near(got.spots.get(r.id), l.at, tuning.pickReach)).map((l) => `${r.id} ${l.at}`))).toEqual([]);
  });
  it("滑れないと、橋脚の森の穴は通れない", () => {
    expect(explore("r3_under:l", [], ["double_jump"], false).doors[0].has("r3_under:r")).toBe(false);
  });
  it("ワイヤーがないと、クレーンと出荷口へは行けない", () => {
    expect([...explore(START, [], BASE, false).rooms].sort()).toEqual(without("r3_cold", "r3_crane", "r3_ship"));
  });
});
