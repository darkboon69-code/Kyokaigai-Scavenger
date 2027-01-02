import { describe, expect, it } from "vitest";
import { ATLASES, HOME } from "../../src/data/regions";
import { explore, near } from "../sim/walk";

const { region } = ATLASES[2] ?? HOME;
const BASE = ["slide", "double_jump", "gas", "r2_pass"];

describe("エリア3からの戻り道", { timeout: 120_000 }, () => {
  it("どの出入り口から入っても、昇降機かエリア2まで戻れる", () => {
    for (const r of region.rooms) for (const e of r.exits ?? []) for (const skills of [BASE, [...BASE, "grapple", "blast"]]) {
      const inside = r.id === "r3_cold" || (r.id === "r3_rack1" && e.id === "low"); // がれきを崩さないと来られない場所
      if (inside && !skills.includes("blast")) continue;
      const got = explore(`${r.id}:${e.id}`, inside ? ["r3_rubble"] : [], skills, false);
      expect(got.rooms.has("r3_ramp") || ["r3_dock", "r3_ship"].some((id) => near(got.spots.get(id), HOME.room(id).gate ?? [0, 0], 50)), `${r.id}:${e.id} ${skills.length}`).toBe(true);
    }
  });
});
