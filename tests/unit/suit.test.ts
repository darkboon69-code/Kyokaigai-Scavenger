import { describe, expect, it } from "vitest";
import suit from "../../assets/PL-A1.json";
import base from "../../assets/player.json";

const frames = suit.frames as unknown as Record<string, number[]>, old = base.frames as unknown as Record<string, number[]>;

describe("補強作業服の絵", () => {
  it("荷物と弾倉のほかは、最初の服と同じコマがすべてそろっている", () => {
    const need = Object.keys(old).filter((n) => n.startsWith("PL-A0-") && !/\.bag$|-MAG$/.test(n));
    expect(Object.keys(frames).sort()).toEqual(need.sort());
  });
  it("部品がはみ出す分を除いて、基準点がずれない", () => {
    for (const [name, f] of Object.entries(frames)) {
      const o = old[name] ?? [];
      for (const k of [4, 5]) expect((f[k] ?? 0) - (o[k] ?? 0), name).toBeGreaterThanOrEqual(0);
      for (const k of [2, 3]) expect((f[k] ?? 0) - (o[k] ?? 0), name).toBeLessThan(45);
    }
  });
});
