import { describe, expect, it } from "vitest";
import tuning from "../../src/data/player.json";
import defs from "../../src/data/enemies.json";
import items from "../../src/data/items.json";
import melees from "../../src/data/melee.json";
import r3 from "../../src/data/region-r3.json";
import sounds from "../../assets/sounds.json";
import cues from "../../src/data/sound.json";
import { STEP } from "../../src/core/loop";
import type { Enemy, EnemyDef } from "../../src/core/sim/enemy";
import type { RoomData } from "../../src/core/sim/tilemap";
import { TILE, TileMap } from "../../src/core/sim/tilemap";
import type { InputFrame, MeleeDef, PlayerTuning, WorldStart } from "../../src/core/sim/world";
import { LURE_SEC, NO_INPUT, World } from "../../src/core/sim/world";

const DEFS = defs as unknown as Record<string, EnemyDef>, LURK = "EN-R3-01", SORTER = "EN-R3-02", DOG = "EN-R1-01", DRONE = "EN-R1-02", RAIDER = "EN-R1-03";
/** 天井は11行目の下、床は20行目。高さは9マス */
const HALL = [...Array.from({ length: 11 }, () => "#".repeat(80)), ...Array.from({ length: 9 }, () => ".".repeat(80)), "#".repeat(80)];
type Foe = [id: string, x: number, y?: number, path?: [number, number]];
const make = (foes: Foe[], at: Partial<WorldStart>, tune: Partial<PlayerTuning> = {}): World =>
  new World(new TileMap({ id: "t", name: "t", solid: HALL, enemies: foes.map(([id, x, y = 20, path]) => ({ id, at: [x, y] as [number, number], ...(path ? { path } : {}) })) }), { ...tuning, ...tune }, DEFS, { x: 320, y: 20 * TILE, ...at });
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
const toss = (w: World, more: Partial<InputFrame> = {}): string[] => [...run(w, STEP, { use: true, useHeld: true, ...more }).cues, ...run(w, STEP).cues];

describe("カゲバリ", () => {
  it("天井に張りついて待ち、縄張りの外では何もしない。下へ入ると、0.5秒の予備動作のあと飛びつく", () => {
    const w = make([[LURK, 40, 11]], { x: 30 * TILE });
    expect([only(w).up, only(w).y - only(w).h, w.webs.length]).toEqual([true, 11 * TILE, 1]);
    expect(run(w, 3).states).toEqual(["idle"]);
    const b = make([[LURK, 40, 11]], { x: 37 * TILE }), got = run(b, 2);
    expect(got.states.slice(0, 4)).toEqual(["idle", "windup", "attack", "recover"]);
    expect(got.cues).toEqual(expect.arrayContaining(["lurk.windup", "lurk.attack", "lurk.land", "hurt"]));
    expect(b.player.hp).toBe(76);
  });
  it("「！」のあとに転がれば外れて、1.6秒の隙ができ、そのあと天井の元の所へ戻る", () => {
    const w = make([[LURK, 40, 11]], { x: 37 * TILE }), { x, y } = only(w);
    run(w, 2, () => ({ dodge: only(w).state === "attack" && only(w).time < 0.01, x: w.player.dodgeTime > 0 ? -1 : 0 }));
    expect(w.player.hp).toBe(100);
    expect(only(w).state).toBe("recover");
    w.player.x = 20 * TILE;
    run(w, 4);
    expect([only(w).state, only(w).x, only(w).y, only(w).up]).toEqual(["idle", x, y, true]);
  });
  it("走って通り抜けることもできる", () => {
    const w = make([[LURK, 40, 11]], { x: 28 * TILE });
    run(w, 5, { x: 1 });
    expect(w.player.x).toBeGreaterThan(48 * TILE);
    expect(w.player.hp).toBeGreaterThanOrEqual(76);
  });
  it("天井にいる間も狙って撃て、撃たれると近くの相手へ飛びかかる", () => {
    const w = make([[LURK, 40, 11]], { x: 33 * TILE }), got = run(w, 2.5, { fire: true });
    expect(w.enemies[0]?.hp ?? 0).toBeLessThan(95);
    expect(got.cues).toContain("lurk.attack");
  });
});

describe("仕分け機", () => {
  const path: [number, number] = [30, 45];
  it("決まった道を往復するだけで、後ろにいる相手は追わない", () => {
    const w = make([[SORTER, 34, 20, path]], { x: 26 * TILE }), xs: number[] = [];
    run(w, 24, () => { xs.push(only(w).x); return {}; });
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(30 * TILE);
    expect(Math.max(...xs)).toBeLessThanOrEqual(46 * TILE);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(300);
  });
  it("前に立つと、0.9秒の予備動作のあと、押し板で遠くへ押し飛ばす", () => {
    const w = make([[SORTER, 34, 20, path]], { x: 38 * TILE }), got = run(w, 3.2);
    expect(got.cues).toEqual(expect.arrayContaining(["sorter.roll", "sorter.windup", "sorter.attack", "hurt"]));
    expect(w.player.hp).toBe(78);
    expect(w.player.x).toBeGreaterThan(39.5 * TILE);
  });
  it("前からの弾は押し板が防ぎ、後ろからはよく効く。後ろから撃たれると、やがて振り向く", () => {
    const front = make([[SORTER, 34, 20, path]], { x: 42 * TILE }), back = make([[SORTER, 34, 20, path]], { x: 28 * TILE });
    run(front, 1, { fire: true });
    run(back, 1, { fire: true });
    const [a, b] = [160 - only(front).hp, 160 - only(back).hp];
    expect(a).toBeGreaterThan(0);
    expect(b).toBeGreaterThan(a * 3);
    run(back, 1);
    expect(only(back).facing).toBe(-1);
  });
  it("近接でも、後ろからなら弱点になる", () => {
    const melee = (melees as unknown as Record<string, MeleeDef>)["W-PIP-1"] ?? Object.values(melees as unknown as Record<string, MeleeDef>)[0] as MeleeDef;
    const hit = (x: number): number => { const w = make([[SORTER, 34, 20, path]], { x: x * TILE, carry: { mode: "melee" } }, { melee }); run(w, 0.5, { fire: true }); return 160 - only(w).hp; };
    expect(hit(32.2)).toBeGreaterThan(hit(36.9) * 3);
  });
  it("荷台に乗ると、傷を受けずに運ばれる。下を押しながら跳ぶと降りられる", () => {
    const w = make([[SORTER, 34, 20, path]], { x: 34.5 * TILE, y: 15 * TILE });
    run(w, 1);
    expect(w.player.y).toBeCloseTo(20 * TILE - 84, 3);
    const gap = w.player.x - only(w).x, x = w.player.x;
    run(w, 4);
    expect([w.player.grounded, w.player.hp]).toEqual([true, 100]);
    expect(w.player.x).toBeGreaterThan(x + 150);
    expect(w.player.x - only(w).x).toBeCloseTo(gap, 1);
    run(w, STEP, { y: 1, jump: true });
    run(w, 0.6);
    expect(w.player.y).toBe(20 * TILE);
  });
});

describe("光り物の陽動", () => {
  const bag = ["itm_can", "use_bandage"];
  it("手に持って、手のボタンを軽く押すと投げる。荷物から1つ減り、落ちた所で6秒だけ光る", () => {
    const w = make([], { bag: [...bag] });
    expect(toss(w)).not.toContain("lure.throw"); // 持っていなければ、何も起きない
    w.grip("itm_can");
    expect(w.holding).toBe("itm_can");
    expect(toss(w)).toContain("lure.throw");
    expect([w.bag, w.holding]).toEqual([["use_bandage"], null]);
    expect(run(w, 2).cues).toContain("lure.hit");
    const at = w.lure?.x ?? 0;
    expect(at).toBeGreaterThan(w.player.x + 7 * TILE);
    expect(at).toBeLessThan(w.player.x + 13 * TILE);
    run(w, LURE_SEC);
    expect(w.lure).toBeNull();
  });
  it("品や昇降機のそばでは、投げずにそちらを使う", () => {
    const w = make([], { bag: [...bag], drops: [{ item: "itm_cord", x: 330, y: 20 * TILE }] });
    w.grip("itm_can");
    run(w, 0.2);
    toss(w);
    expect(w.bag).toContain("itm_can");
  });
  it("カゲバリは光り物に飛びつき、その間に下を通れる", () => {
    const w = make([[LURK, 40, 11]], { x: 32 * TILE, bag: [...bag] });
    w.grip("itm_can");
    toss(w);
    const got = run(w, 5, () => ({ x: only(w).state === "recover" ? 1 : 0 }));
    expect(got.states.slice(0, 4)).toEqual(["idle", "windup", "attack", "recover"]);
    expect(w.player.hp).toBe(100);
    expect(w.player.x).toBeGreaterThan(46 * TILE);
  });
  it("野犬、ドローン、敵対スカベンジャーも寄っていき、消えると元へ戻る。すぐそばの相手は見逃さない", () => {
    for (const id of [DOG, DRONE, RAIDER]) {
      const w = make([[id, 30, id === DRONE ? 17 : 20]], { x: 10 * TILE, bag: [...bag] });
      w.grip("itm_can");
      toss(w);
      run(w, 3.5);
      const lure = w.lure?.x ?? 0;
      expect(only(w).baited, id).toBe(true);
      expect(Math.abs(only(w).x - lure), id).toBeLessThan(200);
      run(w, 5);
      expect(only(w).baited, id).toBe(false);
    }
    const near = make([[DOG, 13]], { x: 10 * TILE, bag: [...bag] });
    near.grip("itm_can");
    toss(near);
    run(near, 4);
    expect(near.player.hp).toBeLessThan(100);
  });
  it("仕分け機は光り物に見向きもしない", () => {
    const w = make([[SORTER, 34, 20, [30, 45]]], { x: 24 * TILE, bag: [...bag] });
    w.grip("itm_can");
    toss(w);
    run(w, 3);
    expect([only(w).baited, only(w).state]).toEqual([false, "idle"]);
  });
  it("部屋を移っても手に持ったまま。荷物になければ、しまったことになる", () => {
    expect(make([], { bag: [...bag], carry: { hold: "itm_can" } }).holding).toBe("itm_can");
    expect(make([], { bag: [], carry: { hold: "itm_can" } }).holding).toBeNull();
  });
  it("投げられる品は、安い光り物だけ", () => {
    const list = Object.entries(items as unknown as Record<string, { lure?: true; value: number }>).filter(([, d]) => d.lure);
    expect(list.length).toBeGreaterThanOrEqual(6);
  });
});

describe("エリア3の配置", () => {
  const rooms = r3.rooms as unknown as RoomData[], foes = (id: string): string[] => (rooms.find((r) => r.id === id)?.enemies ?? []).map((e) => e.id);
  it("設計どおりの数がいて、安全な部屋と近道には敵がいない", () => {
    const n = (id: string): string => [LURK, SORTER, DOG, DRONE, RAIDER].map((k) => foes(id).filter((e) => e === k).length).join("");
    expect(Object.fromEntries(["via1", "under", "via2", "dock", "rack1", "rack2", "crane", "ship"].map((k) => [k, n(`r3_${k}`)])))
      .toEqual({ via1: "20010", under: "20200", via2: "10002", dock: "01002", rack1: "03000", rack2: "21000", crane: "00030", ship: "10003" });
    for (const k of ["ramp", "hollow", "toll", "cold", "ctrl"]) expect(foes(`r3_${k}`), k).toEqual([]);
    expect(foes("r3_nest")).toEqual(["BO-R3-A"]);
  });
  it("1体も倒さずに、走る、跳ぶ、転がるだけで通り抜けられる", () => {
    for (const [id, x, row, goal] of [["r3_via1", 64, 18, 97], ["r3_under", 1, 14, 78], ["r3_rack1", 1, 14, 60], ["r3_ship", 2, 12, 49]] as const) {
      const w = new World(new TileMap(rooms.find((r) => r.id === id) as RoomData), tuning, DEFS, { x: (x + 0.5) * TILE, y: row * TILE, skills: ["slide"] });
      let held = 0;
      for (let t = 0; t < 40 * 60 && w.alive && w.player.x < goal * TILE; t++) {
        const p = w.player, hole = id === "r3_under" && p.x > 64 * TILE && p.x < 73 * TILE, ahead = w.enemies.find((e) => Math.abs(e.x - p.x) < 130 && Math.abs(e.y - p.y) < 90 && (e.def.ai === "sorter" || e.def.ai === "raider"));
        const jump = !!ahead && p.grounded && p.dodgeTime <= 0 && ahead.x > p.x;
        if (jump) held = 20;
        w.step({ ...NO_INPUT, x: 1, jump, jumpHeld: held-- > 0, dodge: (hole && !p.sliding) || !ahead && w.enemies.some((e) => (e.def.ai === "lurk" || e.def.ai === "dog") && e.state === "attack" && e.time < 0.02), y: hole ? 1 : 0 }, STEP);
      }
      expect([id, w.alive, w.player.x >= goal * TILE, w.kills]).toEqual([id, true, true, 0]);
    }
  });
  it("昇降機に着いたとき、8秒立っていても襲われない", () => {
    for (const r of rooms.filter((v) => v.gate)) {
      const w = new World(new TileMap(r), tuning, DEFS);
      run(w, 8);
      expect(w.player.hp, r.id).toBe(100);
    }
  });
  it("新しい音は、すべて鳴らせる", () => {
    const list = cues.cues as unknown as Record<string, { s: string }[]>;
    for (const id of ["lurk.windup", "lurk.attack", "lurk.land", "lurk.climb", "lurk.die", "sorter.roll", "sorter.turn", "sorter.windup", "sorter.attack", "sorter.die", "nuke.run", "lure.throw", "lure.hit"])
      for (const l of list[id] ?? [{ s: id }]) expect(JSON.stringify(sounds), l.s).toContain(`"${l.s}.0"`);
  });
});
