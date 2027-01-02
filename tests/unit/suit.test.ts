import { describe, expect, it } from "vitest";
import suit1 from "../../assets/PL-A1.json";
import suit2 from "../../assets/PL-A2.json";
import base from "../../assets/player.json";

const old = base.frames as unknown as Record<string, number[]>;

describe.each([["補強作業服", suit1], ["軽装タクティカル", suit2]])("%sの絵", (_, suit) => {
  const frames = suit.frames as unknown as Record<string, number[]>;
  it("重ねる部品は、どれもコマの中に収まる", () => {
    for (const [name, p] of Object.entries(suit.parts as unknown as Record<string, number[]>)) {
      const f = frames[name] ?? [], dx = (f[4] ?? 0) - (p[4] ?? 0), dy = (f[5] ?? 0) - (p[5] ?? 0);
      expect(dx >= 0 && dy >= 0 && dx + (p[2] ?? 0) <= (f[2] ?? 0) && dy + (p[3] ?? 0) <= (f[3] ?? 0), name).toBe(true);
    }
  });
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
