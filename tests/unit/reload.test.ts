import { describe, expect, it } from "vitest";
import atlas from "../../assets/player.json";
import { reloadPose } from "../../src/render/reload";

describe("装填の動き", () => {
  it("7コマを順番に1回ずつ使い、最初と最後は普段の構えに戻る", () => {
    const seen: (number | null)[] = [];
    for (let i = 0; i <= 72; i++) {
      const { arm } = reloadPose(i / 72);
      if (seen.at(-1) !== arm || seen.length === 0) seen.push(arm);
    }
    expect(seen).toEqual([null, 0, 1, 2, 3, 4, 5, 6, null]);
    for (let i = 0; i < 7; i++) expect(Object.keys(atlas.frames)).toContain(`PL-A0-RLD.${i}`);
  });
  it("手に弾倉があるあいだは、銃に弾倉がない", () => {
    for (let i = 0; i <= 72; i++) {
      const r = reloadPose(i / 72);
      expect(r.loaded).toBe(r.arm === null || r.arm === 6);
    }
    expect(reloadPose(0).pull).toBe(0);
    expect(reloadPose(1).pull).toBe(0);
  });
});
