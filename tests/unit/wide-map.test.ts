import { describe, expect, it } from "vitest";
import data from "../../src/data/region-r1.json";
import type { Region } from "../../src/core/region";
import { Atlas, deepest } from "../../src/core/region";
import { newSave } from "../../src/core/save/schema";

const region = data as unknown as Region;
const atlas = new Atlas(region);

describe("第1隔離壁からの距離", () => {
  it("エリアの端から端までが、決めた距離に収まる", () => {
    const all = region.rooms.flatMap((r) => [atlas.depth(r.id, 0), atlas.depth(r.id, (r.solid[0]?.length ?? 0) * 32)]);
    expect(Math.min(...all)).toBeCloseTo(0);
    expect(Math.max(...all)).toBeCloseTo(2.4);
  });

  it("部屋の中でも、奥へ進むほど遠くなる", () => {
    expect(atlas.depth("r1_street", 1000)).toBeGreaterThan(atlas.depth("r1_street", 200));
    expect(atlas.depth("r1_north")).toBeGreaterThan(atlas.depth("r1_plaza"));
  });

  it("次のエリアは、前のエリアの終わりから始まる", () => {
    const next = new Atlas({ ...region, id: "r2", depthKm: [2.4, 6] });
    expect(next.depth("r1_start")).toBeCloseTo(2.4);
  });

  it("いちばん奥は、記録がない古いセーブでも歩いた部屋から分かる", () => {
    const save = newSave(1);
    expect(deepest([atlas], save)).toBe(0);
    save.world.visitedRooms = ["r1_start", "r1_north", "r1_plaza"];
    expect(deepest([atlas], save)).toBeCloseTo(atlas.depth("r1_north"));
    save.world.bestDepth = 2.2;
    expect(deepest([atlas], save)).toBe(2.2);
  });

  it("歩いた部屋は、そのエリアの分だけ数える", () => {
    const save = newSave(1);
    save.world.visitedRooms = ["r1_start", "r2_canal"];
    expect(atlas.walked(save)).toBe(1);
  });
});
