import { describe, expect, it } from "vitest";
import enemyDefs from "../../src/data/enemies.json";
import meleeDefs from "../../src/data/melee.json";
import tuning from "../../src/data/player.json";
import { STEP } from "../../src/core/loop";
import type { EnemyDef } from "../../src/core/sim/enemy";
import { TileMap } from "../../src/core/sim/tilemap";
import type { InputFrame, MeleeDef } from "../../src/core/sim/world";
import { NO_INPUT, World } from "../../src/core/sim/world";

const defs = enemyDefs as unknown as Record<string, EnemyDef>;
const melees = meleeDefs as unknown as Record<string, MeleeDef>;
const DOG = "EN-R1-01";
const FLAT = [...Array.from({ length: 12 }, () => ".".repeat(50)), "#".repeat(50)];
const dps = (m: MeleeDef): number => (tuning.power * m.ratio) / m.sec;

function make(id: string, enemies: [string, number, number][] = [], at: { ammo?: number; rounds?: Record<string, number> } = {}, solid = FLAT): World {
  const map = new TileMap({ id: "t", name: "t", spawn: [20, 12], solid, enemies: enemies.map(([e, x, y]) => ({ id: e, at: [x, y] })) });
  const w = new World(map, { ...tuning, melee: melees[id] as MeleeDef }, defs, { x: 656, y: 384, ...at });
  for (const e of w.enemies) e.def = { ...e.def, sight: 0, walk: 0, speed: 0, near: 0, hp: 1e6 };
  for (const e of w.enemies) e.hp = 1e6;
  w.step(NO_INPUT, STEP);
  return w;
}
const run = (w: World, frames: number, input: Partial<InputFrame> = {}): void => {
  for (let i = 0; i < frames; i++) w.step({ ...NO_INPUT, ...input }, STEP);
};

describe("弾薬", () => {
  it("撃った数だけ減り、撃ち切ると装填できない", () => {
    const w = make("mel_pipe", [], { ammo: 12, rounds: { hg: 17 } });
    delete (w.tune as { melee?: MeleeDef }).melee;
    run(w, 900, { fire: true });
    expect([w.shots, w.player.ammo, w.reserve, w.player.reloadTime]).toEqual([17, 0, 0, 0]);
  });
  it("途中で装填しても、総数は変わらない", () => {
    const w = make("mel_pipe");
    expect(w.rounds).toBe(50);
    run(w, 40, { fire: true });
    const left = w.rounds;
    expect(left).toBe(50 - w.shots);
    run(w, 1, { reload: true });
    run(w, 90);
    expect([w.player.ammo, w.rounds]).toEqual([12, left]);
  });
  it("弾が尽きて撃とうとすると、近接に持ち替わる", () => {
    const w = make("mel_pipe", [], { ammo: 1, rounds: { hg: 1 } });
    run(w, 60, { fire: true });
    expect([w.player.mode, w.events.map((e) => e.type)]).toEqual(["melee", ["empty"]]);
    expect(w.player.swing).toBeGreaterThan(0);
  });
});

describe("近接攻撃", () => {
  it("切り替えられ、弾を使わない。装填は中断する", () => {
    const w = make("mel_pipe");
    run(w, 20, { fire: true });
    const left = w.rounds;
    run(w, 1, { reload: true });
    run(w, 1, { swap: true });
    expect([w.player.mode, w.player.reloadTime]).toEqual(["melee", 0]);
    run(w, 200, { fire: true });
    expect(w.rounds).toBe(left);
    run(w, 60);
    run(w, 1, { swap: true });
    expect(w.player.mode).toBe("gun");
  });
  it("5種類あり、時間あたりの威力は、装填を含めた拳銃の約8割", () => {
    const gun = (tuning.power * tuning.magazine) / (tuning.magazine / tuning.fireRate + tuning.reloadSec);
    expect(Object.keys(melees)).toHaveLength(5);
    for (const m of Object.values(melees)) {
      expect(dps(m) / gun).toBeGreaterThan(0.75);
      expect(dps(m) / gun).toBeLessThan(0.85);
    }
  });
  it.each(Object.keys(melees))("%s：一振りで同じ敵に1回だけ当たる", (id) => {
    const m = melees[id] as MeleeDef;
    const w = make(id, [[DOG, 22, 12]]);
    run(w, 1, { swap: true });
    run(w, 12);
    run(w, 1, { fire: true });
    run(w, Math.ceil(m.sec * 60) + 5);
    expect(1e6 - (w.enemies[0]?.hp ?? 0)).toBeCloseTo(tuning.power * m.ratio, 5);
  });
  it("持ち替えた直後や、振り終わる直前に軽く押しても、次の一振りが出る", () => {
    const w = make("mel_hammer");
    run(w, 5);
    run(w, 1, { swap: true });
    run(w, 1, { fire: true });
    run(w, 10);
    expect(w.player.swing).toBeGreaterThan(0.7);
    run(w, 34); // 残り約0.2秒
    run(w, 1, { fire: true });
    run(w, 14);
    expect(w.player.swing).toBeGreaterThan(0.7);
    run(w, 60); // 1回押しただけなら、それ以上は続かない
    expect(w.player.swing).toBe(0);
  });
  it("届かない敵、壁の向こうの敵には当たらない", () => {
    const wall = FLAT.map((l, i) => (i < 12 ? `${l.slice(0, 22)}#${l.slice(23)}` : l));
    for (const w of [make("mel_pipe", [[DOG, 27, 12]]), make("mel_spear", [[DOG, 25, 12]], {}, wall)]) {
      run(w, 1, { swap: true });
      run(w, 120, { fire: true });
      expect(w.enemies[0]?.hp).toBe(1e6);
    }
  });
  it("刃物は、範囲の中の敵をまとめて斬る", () => {
    const w = make("mel_machete", [[DOG, 22, 12], [DOG, 23, 12]]);
    run(w, 1, { swap: true });
    run(w, 40, { fire: true });
    expect(w.enemies.every((e) => e.hp < 1e6)).toBe(true);
  });
  it("叩き続けるとよろめくが、反撃できないほど止め続けられない", () => {
    for (const id of Object.keys(melees)) {
      const w = make(id, [[DOG, 22, 12]]);
      const dog = w.enemies[0];
      if (dog) dog.def = { ...(defs[DOG] as EnemyDef), hp: 1e6 };
      run(w, 1, { swap: true });
      let struck = 0;
      for (let i = 0; i < 1200; i++) {
        const hp = w.player.hp;
        w.step({ ...NO_INPUT, fire: true }, STEP);
        if (w.player.hp < hp) { struck++; w.player.hp = 100; }
      }
      expect(struck, id).toBeGreaterThan(1);
      expect(1e6 - (dog?.hp ?? 0), id).toBeGreaterThan(48); // 20秒あれば、野犬1頭は倒せる
    }
  });
});
