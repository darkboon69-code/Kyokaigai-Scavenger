import { describe, expect, it } from "vitest";
import atlas from "../../assets/player.json";
import type { MeleeDef } from "../../src/core/sim/world";
import melees from "../../src/data/melee.json";
import { swingFrame } from "../../src/render/swing";

describe("両手の近接攻撃の絵", () => {
  it.each(Object.entries(melees))("%s：構えから振りかぶり、攻撃、戻りへ順に進み、最後は構えに戻る", (_, def) => {
    const m = def as MeleeDef;
    const seen: number[] = [];
    for (let t = 0; t < 1; t += 0.005) if (swingFrame(m, t) !== seen.at(-1)) seen.push(swingFrame(m, t));
    expect(seen).toEqual([1, 2, 3, 4, 5, 0]);
    expect([swingFrame(m, null), swingFrame(m, m.from), swingFrame(m, m.to - 0.01)]).toEqual([0, 3, 4]); // 当たる間は攻撃の絵
    for (let i = 0; i < 6; i++) for (const part of ["up", "low", "fist"]) expect(atlas.frames).toHaveProperty([`PL-A0-${m.pose}.${i}.${part}`]);
  });
});
