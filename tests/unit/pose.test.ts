import sharp from "sharp";
import { describe, expect, it } from "vitest";
import atlas from "../../assets/player.json";
import tuning from "../../src/data/player.json";
import testRoom from "../../src/data/room-test.json";
import type { RoomData } from "../../src/core/sim/tilemap";
import { TileMap } from "../../src/core/sim/tilemap";
import { World } from "../../src/core/sim/world";
import type { Joint } from "../../src/render/bend";
import { bendPoint } from "../../src/render/bend";
import { choosePose } from "../../src/render/pose";

describe("走りの絵", () => {
  const ms = atlas.suits["PL-A0"].runMs;
  it("1周で12コマを順番に使い、どのコマも画像にある", () => {
    const w = new World(new TileMap({ ...(testRoom as unknown as RoomData), enemies: [] }), tuning);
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

describe("体の傾き", () => {
  const j = atlas.joints["PL-A0-ACT.0"] as unknown as Joint;
  it("足は動かず、頭は狙う側へ動く", () => {
    expect(bendPoint(j, [0, 0], 15)).toEqual([0, 0]);
    expect(bendPoint(j, [12, -110], 15)[0]).toBeLessThan(0); // 上を狙うと後ろへ反る
    expect(bendPoint(j, [12, -110], -15)[0]).toBeGreaterThan(24);
  });
  it.each([15, -15])("%i度傾けても、描かれた所がつぶれたり裏返ったりしない", async (lean) => {
    const { data, info } = await sharp("assets/player.webp").ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const frames = atlas.frames as unknown as Record<string, number[]>;
    const d = atlas.density;
    const bad: string[] = [];
    let checked = 0;
    for (const [name, joint] of Object.entries(atlas.joints) as unknown as [string, Joint][]) {
      if (joint.rigid) continue;
      const [fx = 0, fy = 0, w = 0, h = 0, ox = 0, oy = 0] = frames[name] ?? [];
      for (let py = 0; py < h; py += 4) for (let px = 0; px < w; px += 4) {
        if ((data[((fy + py) * info.width + fx + px) * 4 + 3] ?? 0) < 128) continue;
        checked++;
        const x = (px - ox) / d;
        const y = (py - oy) / d;
        const [ax, ay] = bendPoint(joint, [x, y], lean);
        const [bx, by] = bendPoint(joint, [x + 1, y], lean);
        const [cx, cy] = bendPoint(joint, [x, y + 1], lean);
        const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
        if (area < 0.25 || area > 2.2) bad.push(`${name} ${x},${y}: ${area.toFixed(2)}`);
      }
    }
    expect(checked).toBeGreaterThan(5000);
    expect(bad).toEqual([]);
  });
});
