import { describe, expect, it } from "vitest";
import atlas from "../../assets/player.json";
import tuning from "../../src/data/player.json";
import testRoom from "../../src/data/room-test.json";
import type { RoomData } from "../../src/core/sim/tilemap";
import { TileMap } from "../../src/core/sim/tilemap";
import { World } from "../../src/core/sim/world";
import { choosePose } from "../../src/render/pose";

describe("走りの絵", () => {
  const ms = atlas.suits["PL-A0"].runMs;
  it("1周で12コマを順番に使い、どのコマも画像にある", () => {
    const w = new World(new TileMap(testRoom as RoomData), tuning);
    w.player.grounded = true;
    const seen: string[] = [];
    for (let t = 1; t < ms.reduce((a, b) => a + b, 0); t += 5) {
      w.player.runTime = t / 1000;
      const f = choosePose(w, ms).frame;
      if (seen.at(-1) !== f) seen.push(f);
    }
    expect(seen).toHaveLength(12);
    expect(seen).toEqual([...seen].sort());
    for (const f of seen) expect(Object.keys(atlas.frames)).toContain(`PL-A0-${f}`);
  });
});
