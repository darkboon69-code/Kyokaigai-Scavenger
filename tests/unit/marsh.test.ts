import { describe, expect, it } from "vitest";
import tuning from "../../src/data/player.json";
import defs from "../../src/data/enemies.json";
import sounds from "../../assets/sounds.json";
import cues from "../../src/data/sound.json";
import { REGIONS } from "../../src/data/regions";
import { foesOf } from "../../src/core/region";
import { STEP } from "../../src/core/loop";
import type { Enemy, EnemyDef } from "../../src/core/sim/enemy";
import { buried } from "../../src/core/sim/enemy";
import type { RoomData } from "../../src/core/sim/tilemap";
import { TILE, TileMap } from "../../src/core/sim/tilemap";
import type { InputFrame, WorldStart } from "../../src/core/sim/world";
import { NO_INPUT, World } from "../../src/core/sim/world";

const DEFS = defs as unknown as Record<string, EnemyDef>, MUD = "EN-R2-01", BIRD = "EN-R2-02";
const WIDE = [...Array.from({ length: 20 }, () => ".".repeat(80)), "#".repeat(80)];
const make = (foes: [string, number, number?][], at: Partial<WorldStart>, room: Partial<RoomData> = {}): World =>
  new World(new TileMap({ id: "t", name: "t", solid: WIDE, enemies: foes.map(([id, x, y = 20]) => ({ id, at: [x, y] })), ...room }), tuning, DEFS, { x: 320, y: 20 * TILE, ...at });
const POOL = { water: [{ at: [10, 60] as [number, number], low: 19.3 }] };
const only = (w: World): Enemy => { const e = w.enemies[0]; if (!e) throw new Error("敵がいません"); return e; };
function run(w: World, sec: number, input: Partial<InputFrame> | ((w: World) => Partial<InputFrame>) = {}): { cues: string[]; states: string[] } {
  const out = { cues: [] as string[], states: [] as string[] };
  for (let i = 0; i < sec * 60; i++) {
    w.step({ ...NO_INPUT, ...(typeof input === "function" ? input(w) : input) }, STEP);
    out.cues.push(...w.cues.map((c) => c.id));
    const s = w.enemies[0]?.state ?? "none";
    if (out.states.at(-1) !== s) out.states.push(s);
  }
  return out;
}

describe("ドロハミ", () => {
  it("潜っている間は、狙えず、撃っても近接でも当たらない", () => {
    const w = make([[MUD, 24]], { x: 21 * TILE }, { water: [{ at: [23, 60], low: 19.3 }] });
    expect(buried(only(w))).toBe(true);
    run(w, 2, { fire: true, y: 1 });
    expect([w.target, only(w).hp]).toEqual([null, 80]);
  });
  it("水に入ると、泡を立てて寄り、0.6秒の予備動作のあとに飛びかかる。立ったままなら当たる", () => {
    const w = make([[MUD, 30]], { x: 24 * TILE }, POOL);
    const got = run(w, 3);
    expect(got.states.slice(0, 4)).toEqual(["chase", "windup", "attack", "recover"]);
    expect(got.cues).toEqual(expect.arrayContaining(["mud.chase", "mud.windup", "mud.attack", "hurt"]));
    expect(w.player.hp).toBe(80);
  });
  it("「！」のあと、飛びかかる直前に下がれば避けられ、そのあと1.4秒の隙に撃てる", () => {
    const w = make([[MUD, 30]], { x: 24 * TILE }, POOL);
    run(w, 2.2, () => ({ dodge: only(w).state === "windup" && Math.abs(only(w).time - 0.5) < 0.01 })); // 「！」を見てから、後ろへ下がる
    expect(w.player.hp).toBe(100);
    const b = make([[MUD, 30]], { x: 24 * TILE }, POOL);
    while (only(b).state !== "recover") run(b, STEP);
    expect(buried(only(b))).toBe(false);
    run(b, 1.3, { fire: true });
    expect(b.enemies[0]?.hp ?? 0).toBeLessThan(80);
  });
  it("水の外にいる相手には、すぐそばでも何もしない", () => {
    const w = make([[MUD, 24]], { x: 21.4 * TILE }, { water: [{ at: [23, 60], low: 19.3 }] });
    expect(run(w, 5).states).toEqual(["idle"]);
  });
  it("深い水では、浮いている相手まで跳ねて届く", () => {
    const w = make([[MUD, 30]], { x: 28 * TILE, y: 18 * TILE }, { water: [{ at: [10, 60], low: 16.6 }] });
    run(w, 4);
    expect(w.player.hp).toBeLessThan(100);
  });
  it("岸へ飛び出したら、追わずに水へ這って戻り、また潜る", () => {
    const w = make([[MUD, 24]], { x: 10 * TILE }, { water: [{ at: [23, 60], low: 19.3 }] }), e = only(w);
    e.x = 20 * TILE;
    e.state = "recover";
    e.sunk = 0;
    run(w, 1.5);
    expect(e.vx).toBeGreaterThan(0);
    expect(e.vx).toBeLessThan(tuning.runSpeed * 0.5);
    run(w, 6);
    expect([e.state, buried(e)]).toEqual(["idle", true]);
  });
  it("暗渠は、管の上だけを渡れば一度も襲われない。水の中を急いで抜けても、倒れはしない", () => {
    const r2 = REGIONS.find((r) => r.id === "r2"), room = r2?.rooms.find((r) => r.id === "r2_culvert");
    if (!r2 || !room) throw new Error("部屋がありません");
    const start = (y: number, x: number): World => new World(new TileMap(room), tuning, foesOf(r2, DEFS), { x: x * TILE, y: y * TILE });
    const over = start(12, 7), ends = [10, 23, 36, 48, 65]; // 岸と足場の端で、1回ずつ跳ぶ
    run(over, 16, (w) => {
      const at = w.player.x / TILE;
      return { x: 1, jump: w.player.grounded && ends.some((c) => at > c - 0.1 && at < c + 0.4), jumpHeld: true };
    });
    expect(over.player.x / TILE).toBeGreaterThan(67);
    expect(over.player.hp).toBe(100);
    const through = start(13, 11);
    run(through, 16, (w) => ({ x: 1, jump: w.player.x > 66 * TILE && w.player.grounded, jumpHeld: true }));
    expect(through.player.x / TILE).toBeGreaterThan(67);
    expect(through.player.hp).toBeGreaterThan(30);
  });
});

describe("ドロツツキ", () => {
  it("走って近づくと、首を立ててから逃げる。主人公を傷つけない", () => {
    const w = make([[BIRD, 30]], { x: 20 * TILE });
    const got = run(w, 3, { x: 1 });
    expect(got.states).toEqual(expect.arrayContaining(["windup", "chase"]));
    expect(got.cues).toContain("bird.windup");
    expect((w.enemies[0]?.x ?? 9e9) - w.player.x).toBeGreaterThan(160);
    expect(w.player.hp).toBe(100);
  });
  it("立ち止まっていれば、同じ距離でも気づかない。銃声には遠くからでも驚く", () => {
    const w = make([[BIRD, 30]], { x: 25 * TILE });
    expect(run(w, 4).states).toEqual(["idle"]);
    const far = make([[BIRD, 30]], { x: 16 * TILE });
    run(far, 1, { fire: true });
    expect(only(far).state).not.toBe("idle");
  });
  it("部屋の端まで逃げると、いなくなる。倒した数には入らない", () => {
    const w = make([[BIRD, 72]], { x: 66 * TILE });
    run(w, 4, { x: 1 });
    expect([w.enemies.length, w.kills, w.dead]).toEqual([0, 0, []]);
  });
  it("自動の狙いは、襲ってくる敵を先に選ぶ", () => {
    const w = make([[BIRD, 24], ["EN-R1-01", 27]], { x: 20 * TILE });
    run(w, 0.1, { fire: true });
    expect(w.target?.id).toBe("EN-R1-01");
  });
});

describe("エリア2の敵と音", () => {
  it("エリア1から来た敵は、HPが1.4倍、威力が1.25倍で、色が違う。ほかは変わらない", () => {
    const [r1, r2] = REGIONS;
    if (!r1 || !r2) throw new Error("エリアがありません");
    const a = foesOf(r1, DEFS), b = foesOf(r2, DEFS);
    expect([a["EN-R1-01"]?.hp, b["EN-R1-01"]?.hp, b["EN-R1-01"]?.damage]).toEqual([48, 67, 20]);
    expect([a["EN-R1-01"]?.tint, typeof b["EN-R1-01"]?.tint]).toEqual([undefined, "number"]);
    expect([b[MUD], b["BO-R1-A"]]).toEqual([DEFS[MUD], DEFS["BO-R1-A"]]);
  });
  it("同じ敵でも、奥のエリアほど、HP・威力・速さが増え、隙が短くなる。予備動作は変わらない", () => {
    const at = (area: number): typeof DEFS => foesOf({ id: `r${area}` }, DEFS);
    for (const id of ["EN-R1-01", "EN-R1-02", "EN-R1-03"]) for (let a = 2; a <= 5; a++) {
      const [d, was] = [at(a)[id]!, at(a - 1)[id]!];
      expect([d.hp > was.hp, d.damage > was.damage, d.speed > was.speed, d.recover < was.recover, d.windup === was.windup], `${id} エリア${a}`).toEqual([true, true, true, true, true]);
    }
    // エリア2で初めて会う敵は、エリア2が基準になる。前のエリアにいても弱くはならない
    expect([at(1)[MUD], at(2)[MUD], at(3)[MUD]?.hp]).toEqual([DEFS[MUD], DEFS[MUD], Math.round((80 * 1.9) / 1.4)]);
    expect([at(5)["EN-R1-01"]?.hp, at(5)["BO-R1-A"]]).toEqual([168, DEFS["BO-R1-A"]]);
  });
  it("敵の数は設計図のとおり", () => {
    const n = (id: string): number[] => ["canal", "sluice", "culvert", "reeds", "settling", "filter", "chlor", "tower", "spill"].map((r) => REGIONS[1]?.rooms.find((v) => v.id === `r2_${r}`)?.enemies?.filter((e) => e.id === id && !e.late).length ?? 0);
    expect(n(MUD)).toEqual([0, 0, 3, 1, 2, 0, 0, 2, 0]);
    expect(n(BIRD)).toEqual([2, 0, 0, 4, 0, 0, 0, 0, 0]);
  });
  it("新しい敵の出来事には、どれも音が付いていて、録音がそろっている", () => {
    const list = cues.cues as unknown as Record<string, { s: string }[]>, have = JSON.stringify(sounds);
    for (const id of ["mud.chase", "mud.windup", "mud.attack", "mud.die", "mud.step", "bird.windup", "bird.yelp", "bird.die", "bird.step"]) {
      expect(list[id]?.length, id).toBeGreaterThan(0);
      for (const l of list[id] ?? []) expect(have, l.s).toContain(`"${l.s}`);
    }
    for (const a of cues.ambient) expect(have, a.s).toContain(`"${a.s}`);
  });
});
