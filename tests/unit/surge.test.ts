import { describe, expect, it } from "vitest";
import enemies from "../../src/data/enemies.json";
import tuning from "../../src/data/player.json";
import { ATLASES, HOME } from "../../src/data/regions";
import { foesOf } from "../../src/core/region";
import { STEP } from "../../src/core/loop";
import type { EnemyDef } from "../../src/core/sim/enemy";
import { TILE, TileMap } from "../../src/core/sim/tilemap";
import type { InputFrame, WorldStart } from "../../src/core/sim/world";
import { fallNow, FLOAT_DEPTH, NO_INPUT, World } from "../../src/core/sim/world";

// エリア2の山場：高架水槽の放水
const ROOM = HOME.room("r2_tower"), SURGE = ROOM.surge!, FOES = foesOf(ATLASES[1]!.region, enemies as unknown as Record<string, EnemyDef>);
const SKILLS = ["slide", "double_jump"];
const at = (c: number, r: number, more: Partial<WorldStart> = {}, opened: string[] = [], foes = true): World =>
  new World(new TileMap(foes ? ROOM : { ...ROOM, enemies: [] }, new Set(opened)), { ...tuning }, FOES, { x: (c + 0.5) * TILE, y: r * TILE, skills: SKILLS, ...more });
const run = (w: World, sec: number, input: Partial<InputFrame> = {}): void => { for (let i = 0; i < sec * 60; i++) w.step({ ...NO_INPUT, ...input }, STEP); };
const open = (w: World): void => { run(w, 0.1); w.step({ ...NO_INPUT, use: true }, STEP); };
const mud = (w: World): World["enemies"] => w.enemies.filter((e) => e.def.ai === "mud");

describe("高架水槽の放水", () => {
  it("弁を開けるまで、水槽の底の箱には手が届かない。開けると水が抜け、底に立てる", () => {
    const full = at(31, 4, {}, [], false);
    run(full, 3);
    expect([full.spot, full.player.y]).toEqual([null, 4.4 * TILE + FLOAT_DEPTH]);
    const w = at(...SURGE.at, {}, [], false);
    open(w);
    expect([w.events.map((e) => e.type), w.surge !== null]).toEqual([["surge"], true]);
    w.player.x = 31.5 * TILE;
    run(w, 10);
    expect([w.spot, w.player.y]).toEqual(["crate", 9 * TILE]);
  });
  it("一度だけ。開けた後に来ると、水槽は空で、足元の水は浅く、集まった敵もいない", () => {
    const w = at(...SURGE.at, {}, [SURGE.id]);
    run(w, 0.1);
    expect([w.spot, w.surge, w.map.level, w.map.swell, mud(w).length]).toEqual([null, null, 1, 0, 2]);
  });
  it("始まると足元が深くなり、ドロハミが2体増える。終わると水が引く", () => {
    const w = at(...SURGE.at);
    open(w);
    expect(mud(w)).toHaveLength(4);
    w.player.hp = w.tune.hpMax = 1e6;
    run(w, 6);
    expect(w.map.swell).toBe(1);
    run(w, SURGE.sec);
    expect([w.surge, w.map.swell]).toEqual([null, 0]);
  });
  it("柱は1本ずつ順に落ちる。落ちる前に、1秒以上の前ぶれがある", () => {
    for (let t = 10; t < 40; t += 0.05) expect(SURGE.falls.filter((_, i) => fallNow(SURGE, i, t) === "on").length).toBeLessThanOrEqual(1);
    const seen = SURGE.falls.map(() => 0);
    for (let t = 0; t < 30; t += STEP) SURGE.falls.forEach((_, i) => { if (fallNow(SURGE, i, t) === "on" && fallNow(SURGE, i, t - STEP) !== "on") { seen[i]!++; expect(fallNow(SURGE, i, t - 1)).toBe("warn"); } });
    expect(Math.min(...seen)).toBeGreaterThan(2);
  });
  it("柱の下では足場から流され、外と、転がって抜けるときは流されない", () => {
    const land = (c: number): number => {
      const w = at(c, 26, { surge: 2 + SURGE.cycle[1] + 0.05 }, [SURGE.id], false);
      run(w, 1.5);
      return w.player.y;
    };
    expect([land(20), land(23) > 27 * TILE]).toEqual([26 * TILE, true]);
    const w = at(21, 26, { surge: 2 + SURGE.cycle[1] }, [SURGE.id], false);
    w.step({ ...NO_INPUT, x: 1, dodge: true }, STEP);
    run(w, 0.33, { x: 1 });
    expect(w.player.y).toBe(26 * TILE);
    expect(w.player.x).toBeGreaterThan(25 * TILE);
  });
  it("水音に、ドロハミが寄ってくる。落ちる所のそばでは、足音に気づきにくい", () => {
    const w = at(50, 21, { surge: 4.5 + SURGE.cycle[1] }, [SURGE.id]), x = ((32 + 35) / 2) * TILE;
    const gap = (): number => mud(w).reduce((n, e) => n + Math.abs(e.x - x), 0), before = gap();
    run(w, 2.4);
    expect(gap()).toBeLessThan(before - 200);
  });
  it("途中で部屋を出ても、戻れば続きから落ちる", () => {
    const w = at(3, 32, { surge: 30 }, [SURGE.id]);
    expect([w.surge, w.map.swell, mud(w).length]).toEqual([30, 1, 4]);
  });
});

describe("放水の難しさ", () => {
  /** 左下から右の出口まで。high なら足場を渡り、柱が止まるのを待つ。そうでなければ水の中を突っ切る */
  const cross = (high: boolean, start: number): { hp: number; sec: number } => {
    const w = at(high ? 12 : 4, high ? 29 : 32, { surge: start }, [SURGE.id]);
    w.enemies = w.enemies.filter((e) => e.def.ai === "mud");
    let sec = 0;
    for (; sec < 60 && w.alive && !w.events.some((e) => e.type === "exit"); sec += STEP) {
      const p = w.player, c = p.x / TILE, t = w.surge ?? 999;
      if (!high) { w.step({ ...NO_INPUT, x: 1 }, STEP); continue; }
      if (c > 50 && p.y < 25 * TILE) { w.step({ ...NO_INPUT, y: 0.8, jump: p.grounded }, STEP); continue; } // 右の足場からは、下りて出口へ
      // 行く手の柱が落ちそうなら、手前で待つ
      const soon = SURGE.falls.some((f, i) => f.at[0] - c > -0.5 && f.at[0] - c < 2.2 && [0, 0.4, 0.8, 1.2].some((d) => fallNow(SURGE, i, t + d) === "on"));
      const edge = p.grounded && w.map.tile(Math.floor((p.x + 30) / TILE), Math.round(p.y / TILE)) === ".";
      const rise = p.grounded && p.y > 24.5 * TILE && c > 37 && c < 40;
      const go = !(soon && p.grounded), jump = go && (edge || rise || w.depth > 40);
      w.step({ ...NO_INPUT, x: go ? 1 : 0, jump: jump || (!p.grounded && !p.boosted && p.vy > 60 && c < 46), jumpHeld: true }, STEP);
    }
    return { hp: w.player.hp, sec };
  };
  it("足場を渡れば傷は少なく、水の中を突っ切ると深手を負う。どちらも抜けられる", () => {
    const starts = [10, 12, 14, 16, 18], mean = (high: boolean): number => starts.reduce((n, s) => n + cross(high, s).hp, 0) / starts.length;
    const [safe, rash] = [mean(true), mean(false)];
    if (process.env.SIM) for (const h of [true, false]) console.log(h ? "足場" : "水中", starts.map((s) => { const r = cross(h, s); return `${r.hp}HP ${r.sec.toFixed(0)}秒`; }).join("、"));
    expect(safe).toBeGreaterThan(75);
    expect(rash).toBeLessThan(70);
    expect(rash).toBeGreaterThan(15);
  });
});
