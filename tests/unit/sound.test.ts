import { describe, expect, it } from "vitest";
import index from "../../assets/sounds.json";
import type { AudioEngine } from "../../src/audio/engine";
import { cover, Soundscape } from "../../src/audio/soundscape";
import { STEP } from "../../src/core/loop";
import type { EnemyDef } from "../../src/core/sim/enemy";
import type { MeleeDef, InputFrame, WorldStart } from "../../src/core/sim/world";
import { NO_INPUT, World } from "../../src/core/sim/world";
import { TILE, TileMap } from "../../src/core/sim/tilemap";
import enemies from "../../src/data/enemies.json";
import melees from "../../src/data/melee.json";
import tuning from "../../src/data/player.json";
import sound from "../../src/data/sound.json";

const defs = enemies as unknown as Record<string, EnemyDef>;
const FLAT = [...Array.from({ length: 12 }, () => ".".repeat(60)), "#".repeat(60)];
const make = (o: { at?: Partial<WorldStart>; foes?: [string, number, number][]; solid?: string[]; melee?: string } = {}): World => {
  const map = new TileMap({ id: "t", name: "t", spawn: [10, 12], solid: o.solid ?? FLAT, enemies: (o.foes ?? []).map(([id, x, y]) => ({ id, at: [x, y] })) });
  const w = new World(map, o.melee ? { ...tuning, melee: (melees as unknown as Record<string, MeleeDef>)[o.melee] as MeleeDef } : tuning, defs, { x: 10.5 * TILE, y: 12 * TILE, ...o.at });
  if (!o.foes) run(w, 5);
  return w;
};
/** 動かして、出た音の名前を順に集める */
function run(w: World, frames: number, input: Partial<InputFrame> = {}): string[] {
  const out: string[] = [];
  for (let i = 0; i < frames; i++) {
    w.step({ ...NO_INPUT, ...input }, STEP);
    out.push(...w.cues.map((c) => c.id));
  }
  return out;
}

describe("動きの音", () => {
  it("走ると、絵の足運びに合わせて足音が続く。止まると鳴らない", () => {
    const w = make();
    const steps = run(w, 120, { x: 1 }).filter((c) => c === "step.stone").length;
    expect(steps).toBeGreaterThanOrEqual(5);
    expect(steps).toBeLessThanOrEqual(7);
    run(w, 30);
    expect(run(w, 60)).toEqual([]);
  });
  it("鉄の足場では、鉄の足音と着地音になる", () => {
    const solid = [...Array.from({ length: 11 }, () => ".".repeat(60)), "=".repeat(60), ".".repeat(60), "#".repeat(60)];
    const w = make({ solid, at: { y: 11 * TILE } });
    expect(run(w, 30, { x: 1 })).toContain("step.metal");
    expect([...run(w, 1, { jump: true }), ...run(w, 80)]).toEqual(["jump", "land.metal"]);
  });
  it("跳ぶ、着く、転がる、しゃがむの音は1回ずつ", () => {
    const w = make();
    expect([...run(w, 1, { jump: true }), ...run(w, 90)]).toEqual(["jump", "land.stone"]);
    expect([...run(w, 1, { x: 1, dodge: true }), ...run(w, 40)].filter((c) => c === "roll")).toHaveLength(1);
    run(w, 30);
    expect(run(w, 20, { y: 1 })).toEqual(["crouch"]);
  });
});

describe("戦いの音", () => {
  it("撃った数だけ銃声がし、壁に当たれば着弾の音がする", () => {
    const solid = FLAT.map((r) => r.slice(0, 18) + "#" + r.slice(19));
    const w = make({ solid });
    const heard = run(w, 90, { fire: true });
    expect(heard.filter((c) => c === "shot")).toHaveLength(w.shots);
    expect(heard.filter((c) => c === "bullet.stone")).toHaveLength(w.shots);
  });
  it("犬は吠え、うなり、飛びかかる。撃たれた側の材質で音が変わる", () => {
    const w = make({ foes: [["EN-R1-01", 18, 12]] });
    const heard = run(w, 240);
    for (const id of ["dog.chase", "dog.step", "dog.windup", "dog.attack", "hurt"]) expect(heard).toContain(id);
    expect(heard.indexOf("dog.windup")).toBeLessThan(heard.indexOf("dog.attack"));
    const d = make({ foes: [["EN-R1-02", 15, 9]] });
    expect(run(d, 300, { fire: true })).toEqual(expect.arrayContaining(["bullet.metal", "drone.die"]));
  });
  it.each(Object.entries(melees))("%s は、重さと形に合った音がする", (id, m) => {
    const w = make({ melee: id, foes: [["EN-R1-01", 12, 12]] });
    run(w, 1, { swap: true });
    const heard = run(w, 200, { fire: true });
    expect(heard).toContain(`swing.${m.swish}`);
    expect(heard).toContain(`flesh.${m.blow}`);
  });
});

describe("ボス戦の曲", () => {
  /** 鳴らした繰り返しの音と、その音量を記録する、音の出口の代わり */
  const fake = (): { out: AudioEngine; live: Map<string, number> } => {
    const live = new Map<string, number>();
    const loop = (name: string): object => { live.set(name, 0); return { set: (v: number) => live.set(name, v), stop: () => live.delete(name) }; };
    return { live, out: { state: "running", music: true, loop, play: () => undefined, dip: () => undefined, enclose: () => undefined, setMuffled: () => undefined } as unknown as AudioEngine };
  };
  const fight = (foe: string, x = 24): { w: World; s: Soundscape; live: Map<string, number>; out: AudioEngine } => {
    const w = make({ foes: [[foe, x, 12]] }), { out, live } = fake(), s = new Soundscape(out);
    s.setScene("field");
    return { w, s, live, out };
  };
  it("ボスが気づくと鳴り、スピーカーの曲と入れ替わる。倒すと止まる", () => {
    const { w, s, live } = fight("BO-R1-A");
    const boss = w.enemies[0];
    if (!boss) throw new Error("ボスがいない");
    boss.state = "idle";
    s.frame(0.016, w, true, false);
    expect([s.music, (live.get("truck.song") ?? 0) > 0]).toEqual([false, true]);
    boss.state = "chase";
    s.frame(0.016, w, true, false);
    expect([s.music, live.get("bgm.boss"), live.get("truck.song")]).toEqual([true, sound.bgm.v, 0]);
    s.frame(0.016, w, false, false); // 一時停止
    expect(live.get("bgm.boss")).toBeLessThan(sound.bgm.v / 2);
    w.enemies.length = 0;
    s.frame(0.016, w, true, false);
    expect([s.music, live.has("bgm.boss")]).toEqual([false, false]);
  });
  it("倒れたときと拠点に戻ったときは止まる。BGMを0にすると、スピーカーの曲が残る", () => {
    const { w, s, live, out } = fight("BO-R1-A");
    for (const e of w.enemies) e.state = "chase";
    s.frame(0.016, w, true, false);
    expect(s.music).toBe(true);
    s.setScene("room");
    expect(s.music).toBe(false);
    s.setScene("field");
    (out as { music: boolean }).music = false;
    s.frame(0.016, w, true, false);
    expect([s.music, (live.get("truck.song") ?? 0) > 0]).toEqual([false, true]);
    (out as { music: boolean }).music = true;
    s.frame(0.016, w, true, false);
    w.player.hp = 0;
    s.frame(0.016, w, true, false);
    expect([w.alive, s.music]).toEqual([false, false]);
  });
  it.each(["EN-R1-01", "EN-R1-02", "EN-R1-03"])("ふつうの敵 %s との戦いでは鳴らない", (id) => {
    const { w, s, live } = fight(id, 15);
    for (let i = 0; i < 120; i++) { w.step(NO_INPUT, STEP); s.frame(STEP, w, true, false); }
    expect(live.has("bgm.boss")).toBe(false);
  });
});

describe("音の割り当て", () => {
  const names = Object.keys(index);
  it("よく鳴る音は、続けて同じに聞こえないよう3種類以上ある", () => {
    for (const s of ["shot", "casing", "step.stone", "step.metal", "cloth", "bullet.stone", "bullet.flesh", "metal.hit", "flesh.blunt", "dog.step"]) {
      expect(names.filter((n) => n.startsWith(`${s}.`) && /\.\d+$/.test(n)).length, s).toBeGreaterThanOrEqual(3);
    }
  });
  it("敵の状態ごとに音がある", () => {
    for (const ai of ["dog", "drone", "raider"]) for (const s of ["chase", "windup", "attack", "die"]) expect(sound.cues).toHaveProperty([`${ai}.${s}`]);
  });
  it("屋根の下にいるかを見分ける", () => {
    const roof = FLAT.map((r, i) => (i === 8 ? "#".repeat(60) : r));
    expect(cover(make())).toBe(0);
    expect(cover(make({ solid: roof }))).toBe(1);
  });
});
