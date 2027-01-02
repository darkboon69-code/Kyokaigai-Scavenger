import { describe, expect, it } from "vitest";
import { ATLASES, HOME } from "../../src/data/regions";
import { explore, near } from "../sim/walk";

const { region } = ATLASES[1] ?? HOME;
const BASE = ["slide", "double_jump"];

describe("エリア2からの戻り道", { timeout: 120_000 }, () => {
  it("どの出入り口から入っても、どの水位でも、昇降機かエリア1まで戻れる", () => {
    for (const r of region.rooms) for (const e of r.exits ?? []) for (const high of [false, true]) for (const skills of [BASE, [...BASE, "gas", "r2_pass"]]) {
      const got = explore(`${r.id}:${e.id}`, [], skills, false, high);
      expect(got.rooms.has("r2_inlet") || near(got.spots.get("r2_spill"), [66, 12], 50), `${r.id}:${e.id} ${high}`).toBe(true);
    }
  });
});
