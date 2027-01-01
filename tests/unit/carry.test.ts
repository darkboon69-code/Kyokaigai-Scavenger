import { describe, expect, it } from "vitest";
import atlas from "../../assets/player.json";
import foes from "../../src/data/enemies.json";
import items from "../../src/data/items.json";
import tuning from "../../src/data/player.json";
import testRoom from "../../src/data/room-test.json";
import type { EnemyDef } from "../../src/core/sim/enemy";
import type { LootData } from "../../src/core/sim/loot";
import { makeDrop } from "../../src/core/sim/loot";
import type { RoomData } from "../../src/core/sim/tilemap";
import { TileMap } from "../../src/core/sim/tilemap";
import { NO_INPUT, World, turnUp } from "../../src/core/sim/world";
import { Rng } from "../../src/core/rng";
import type { Reach } from "../../src/render/arms";
import { claspSet, solveArm, tuckGun } from "../../src/render/arms";
import { armSwing, carryArms, carrySway, pickFrame, raised, searchFrame, stride } from "../../src/render/carry";
import { choosePose } from "../../src/render/pose";

const DT = 1 / 60, ms = atlas.suits["PL-A0"].runMs;
const loot = { items, tables: {}, foes: {} } as unknown as LootData;
function make(): World {
  const room = { ...(testRoom as unknown as RoomData), enemies: [], loot: [] };
  const w = new World(new TileMap(room), tuning, foes as unknown as Record<string, EnemyDef>, undefined, { ...loot, rng: new Rng(1) });
  for (let i = 0; i < 30; i++) w.step(NO_INPUT, DT);
  return w;
}
const run = (w: World, n: number, input = {}): void => { for (let i = 0; i < n; i++) w.step({ ...NO_INPUT, ...input }, DT); };

describe("銃を下ろして持つ", () => {
  it("撃つまでは下ろし、撃った瞬間に構え、やめると少しおいて下ろす", () => {
    const w = make();
    expect(raised(w.player.readyTime)).toBe(0);
    run(w, 1, { fire: true });
    expect(w.shots).toBe(1); // 構えに戻る時間で、初撃が遅れない
    expect(raised(w.player.readyTime)).toBe(1);
    run(w, 20);
    expect(raised(w.player.readyTime)).toBe(1);
    run(w, 20);
    expect(raised(w.player.readyTime)).toBe(0);
  });
  it("走ると、両手で持ったまま沈む、引き寄せる、浮くをくり返し、銃は跳ねない", () => {
    const w = make();
    expect([stride(w, ms), carrySway(null)]).toEqual([null, [0, 0, 0]]);
    let last: number[] | null = null;
    const turns: number[] = [];
    for (let i = 0; i < 90; i++) {
      run(w, 1, { x: 1 });
      const s = stride(w, ms);
      if (s === null) continue;
      const a = carrySway(s);
      if (last) for (const [k, v] of a.entries()) expect(Math.abs(v - (last[k] ?? 0))).toBeLessThan(5);
      turns.push((last = a)[2]);
    }
    expect([Math.min(...turns) < -3, Math.max(...turns) > 8]).toEqual([true, true]);
  });
  it.each(Object.entries(atlas.weapons))("%s は、どの向きでも両手が銃に届く", (_, g) => {
    const { arms, farOffset, clasp } = atlas.suits["PL-A0"], poses: [number, number, number][] = [];
    for (let deg = -80; deg <= 80; deg += 10) poses.push([...turnUp(g.aim[0] ?? 0, g.aim[1] ?? 0, deg), deg]);
    if ("low" in g && g.low) for (let s = 0; s < 1; s += 0.05) { const [x, y, t] = carrySway(s).map((v) => v * g.sway) as [number, number, number]; poses.push([(g.low[0] ?? 0) + x, (g.low[1] ?? 0) + y, g.lowAngle + t]); }
    for (const [gx, gy, deg] of poses) {
      const clasped = "hold" in g && g.hold === "grip", front = g.support as [number, number], near = arms[clasped ? claspSet(deg) : "TWO"].near;
      const [x, y] = tuckGun([[near, [0, 0], [0, 0]], ...(clasped ? [] : [[arms.TWO.far, [farOffset, 0], front] as Reach])], [gx, gy], deg);
      if (Math.abs(deg) <= 30) expect(Math.hypot(x - gx, y - gy)).toBeLessThan(5); // ふだんの向きでは、ほとんど引かない
      expect([deg, solveArm(near, [0, 0], [x, y], deg).short < 1]).toEqual([deg, true]);
      const [sx, sy] = turnUp(...front, deg);
      if (!clasped) expect([deg, solveArm(arms.TWO.far, [farOffset, 0], [x + sx, y + sy], deg).short < 1]).toEqual([deg, true]);
      else if (deg === 0) expect([x > 35, Math.hypot(x - (clasp[0] ?? 0), y - (clasp[1] ?? 0)) > 30]).toEqual([true, true]); // 両腕とも前へ伸びている
    }
  });
  it("拳銃は、まっすぐ狙うときと上を狙うときで、両手の絵を替える", () => {
    expect([claspSet(0), claspSet(-60), claspSet(45)]).toEqual(["GRP.aim", "GRP.aim", "GRP.up"]);
  });
  it("下ろした拳銃は片手で持ち、走ると手前の腕は手前の脚と逆に振れる", () => {
    const w = make();
    const seen = new Set<number>();
    for (let i = 0; i < 90; i++) {
      run(w, 1, { x: 1 });
      const s = armSwing(w, ms);
      if (s !== null) { const a = carryArms(s); seen.add(a.near.cell); seen.add(a.far.cell); expect(Math.abs(a.near.turn)).toBeLessThan(20); expect(Math.abs(a.far.turn)).toBeLessThan(26); }
    }
    expect([...seen].sort()).toEqual([0, 1, 2, 4, 5, 6]);
    w.player.runTime = 1e-6;
    expect(armSwing(w, ms)).toBeCloseTo(-1); // 手前の足が前に出るコマでは、腕は後ろ
  });
  it("使う絵がすべて画像にある", () => {
    for (const n of [...[0, 1, 2, 4, 5, 6].map((i) => `LOW.${i}`), "ARM.near1", ...["near", "far"].flatMap((s) => ["upper", "fore", "hand"].map((p) => `TWO.${s}.${p}`))]) expect(Object.keys(atlas.frames)).toContain(`PL-A0-${n}`);
    for (let i = 0; i < 6; i++) for (const s of ["", ".bag", ".fist"]) expect(Object.keys(atlas.frames)).toContain(`PL-A0-PCK.${i}${s}`);
  });
});

describe("品を拾う動き", () => {
  const near = (): World => { const w = make(); w.drops.push(makeDrop("itm_can", w.player.x - 20, w.player.y)); run(w, 1); return w; };
  const HOLD = Math.round(tuning.pickSec * 60);
  it("3秒押し続けると手に入る。品の側を向き、探ってから6コマ目まで見せる", () => {
    const w = near(), seen: string[] = [];
    const show = (n: number, input = {}): void => { for (let i = 0; i < n; i++) { run(w, 1, input); const f = choosePose(w, ms).frame; if (seen.at(-1) !== f) seen.push(f); } };
    show(HOLD - 1, { useHeld: true });
    expect([w.bag.length, w.player.facing, new Set(seen)]).toEqual([0, -1, new Set(["PCK.0", "PCK.1", "PCK.2"])]);
    show(1, { useHeld: true });
    expect(w.bag).toEqual(["itm_can"]);
    seen.length = 0;
    show(40);
    expect(seen.slice(0, 5)).toEqual([1, 2, 3, 4, 5].map((n) => `PCK.${n}`));
    expect(seen[5]).toMatch(/^ACT/);
  });
  it("途中で離すと、始めからやり直しになる", () => {
    const w = near();
    run(w, HOLD - 5, { useHeld: true });
    run(w, 1);
    expect(w.player.pickHold).toBe(0);
    run(w, HOLD - 5, { useHeld: true });
    expect(w.bag).toEqual([]);
  });
  it("拾うのにかかる時間は、調整値で縮められる", () => {
    const w = near();
    w.tune.pickSec = 1;
    run(w, 61, { useHeld: true });
    expect(w.bag).toEqual(["itm_can"]);
  });
  it.each([["歩く", { x: 1 }], ["撃つ", { fire: true }], ["跳ぶ", { jump: true, jumpHeld: true }], ["回避する", { dodge: true }]])("%sと、押していても手が止まる", (_, input) => {
    const w = near();
    run(w, 60, { useHeld: true });
    expect(w.player.pickHold).toBeGreaterThan(0.9);
    run(w, 1, { useHeld: true, ...input });
    expect(w.player.pickHold).toBe(0);
  });
  it("傷を受けると、手が止まる", () => {
    const w = near();
    run(w, 60, { useHeld: true });
    w.player.hurtTime = 0.2;
    run(w, 1, { useHeld: true });
    expect(w.player.pickHold).toBe(0);
  });
  it.each([["歩く", { x: 1 }], ["撃つ", { fire: true }], ["跳ぶ", { jump: true, jumpHeld: true }], ["回避する", { dodge: true }]])("%sと、すぐに打ち切る", (_, input) => {
    const w = near();
    run(w, HOLD, { useHeld: true });
    run(w, 5);
    expect(w.player.pickTime).toBeGreaterThan(0);
    run(w, 1, input);
    expect(w.player.pickTime).toBe(0);
  });
  it("しゃがんだままなら、立ち上がるコマを使わない", () => {
    for (let t = 0.01; t < 0.54; t += 0.02) { const { cell } = pickFrame(t, true); expect(cell).toBeGreaterThanOrEqual(1); expect(cell).toBeLessThanOrEqual(3); }
    expect([searchFrame(0.01), searchFrame(0.01, true)]).toEqual([0, 1]);
  });
});
