import { describe, expect, it } from "vitest";
import defs from "../../src/data/enemies.json";
import type { Enemy, EnemyDef } from "../../src/core/sim/enemy";
import { createEnemy } from "../../src/core/sim/enemy";
import { dogFrame } from "../../src/render/foe-pose";

const dog = (over: Partial<Enemy>): Enemy =>
  ({ ...createEnemy("EN-R1-01", defs["EN-R1-01"] as unknown as EnemyDef, 500, 384), grounded: true, ...over });

describe("野犬のコマ", () => {
  it("左右どちらへ走っても、4コマが正しい順に進む", () => {
    for (const facing of [1, -1] as const) {
      const seen: number[] = [];
      for (let i = 0; i < 160; i++) {
        const n = dogFrame(dog({ state: "chase", facing, vx: facing * 165, x: 500 + facing * i }));
        if (seen.at(-1) !== n) seen.push(n);
      }
      for (let i = 1; i < seen.length; i++) expect(seen[i]).toBe(2 + (((seen[i - 1] ?? 0) - 1) % 4));
      expect(new Set(seen).size).toBe(4);
    }
  });
  it("予備動作と攻撃は専用のコマになる", () => {
    expect(dogFrame(dog({ state: "windup" }))).toBe(6);
    expect(dogFrame(dog({ state: "attack", grounded: false, vx: 380 }))).toBe(7);
    expect(dogFrame(dog({ state: "recover", time: 0.05 }))).toBe(5);
    expect([0, 1]).toContain(dogFrame(dog({ state: "idle", vx: 0 })));
  });
});
