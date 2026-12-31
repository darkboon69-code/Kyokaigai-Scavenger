import { describe, expect, it } from "vitest";
import tuning from "../../src/data/player.json";
import { STEP } from "../../src/core/loop";
import type { InputFrame } from "../../src/core/sim/world";
import { TILE, TileMap } from "../../src/core/sim/tilemap";
import { NO_INPUT, World } from "../../src/core/sim/world";

const FLAT = [...Array.from({ length: 12 }, () => ".".repeat(40)), "#".repeat(40)];
const FLOOR = 12 * TILE;
const make = (skills = ["double_jump"], solid = FLAT): World => {
  const w = new World(new TileMap({ id: "t", name: "t", spawn: [10, 12], solid }), tuning, {}, { x: 10.5 * TILE, y: FLOOR, skills });
  for (let i = 0; i < 3; i++) w.step(NO_INPUT, STEP);
  return w;
};
/** presses のコマで押す。いちばん高く上がった分と、鳴った音を返す */
const jump = (w: World, presses: number[], frames = 120, more: Partial<InputFrame> = {}): { rise: number; cues: string[] } => {
  let top = w.player.y;
  const from = w.player.y, cues: string[] = [];
  for (let i = 0; i < frames; i++) {
    w.step({ ...NO_INPUT, jumpHeld: true, ...more, jump: presses.includes(i) }, STEP);
    top = Math.min(top, w.player.y);
    cues.push(...w.cues.map((c) => c.id));
  }
  return { rise: from - top, cues };
};

describe("2段ジャンプ", () => {
  it("覚えていなければ、空中で押しても何も起きない", () => {
    const r = jump(make([]), [0, 20]);
    expect(r.rise).toBeCloseTo(tuning.jumpHeight, -1);
    expect(r.cues).not.toContain("boost");
  });
  it("頂点で押すと、80px高く上がる", () => {
    const r = jump(make(), [0, 23]);
    expect(Math.abs(r.rise - tuning.jumpHeight - tuning.airJumpHeight)).toBeLessThan(5);
    expect(r.cues.filter((c) => c === "boost")).toHaveLength(1);
  });
  it("落ちている途中でも、押せば上がる", () => {
    const w = make();
    jump(w, [0], 38);
    expect(w.player.vy).toBeGreaterThan(200);
    expect(jump(w, [0], 15).rise).toBeGreaterThan(70);
  });
  it("空中では1回だけ。着地すると、また使える", () => {
    const w = make();
    expect(jump(w, [0, 15, 30, 45], 120).cues.filter((c) => c === "boost")).toHaveLength(1);
    expect(w.player.grounded).toBe(true);
    expect(jump(w, [0, 23]).cues).toContain("boost");
  });
  it("足場から歩いて落ちたあとも、1回跳べる", () => {
    const solid = FLAT.map((r, y) => (y >= 8 && y < 12 ? "#".repeat(8) + ".".repeat(32) : r));
    const w = new World(new TileMap({ id: "t", name: "t", spawn: [6, 8], solid }), tuning, {}, { x: 6.5 * TILE, y: 8 * TILE, skills: ["double_jump"] });
    let fell = 0;
    for (let i = 0; i < 90 && fell < 10; i++) { w.step({ ...NO_INPUT, x: 1 }, STEP); if (!w.player.grounded && i > 3) fell++; }
    expect(jump(w, [0], 5).cues).toContain("boost");
  });
  it("回避中とひるんでいる間は噴射しない", () => {
    const w = make();
    jump(w, [0], 10);
    w.player.hurtTime = 0.3;
    expect(jump(w, [0], 8).cues).not.toContain("boost");
  });
  it("壁と天井は、画面の上でも抜けられない", () => {
    const map = new TileMap({ id: "t", name: "t", spawn: [1, 12], solid: FLAT.map((r, y) => (y < 4 ? r.slice(0, 20) + "####" + r.slice(24) : r)) });
    expect([map.tile(21, -3), map.tile(10, -3)]).toEqual(["#", "."]);
  });
});
