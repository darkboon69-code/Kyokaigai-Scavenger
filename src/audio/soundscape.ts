import data from "../data/sound.json";
import type { Enemy } from "../core/sim/enemy";
import { TILE } from "../core/sim/tilemap";
import type { Cue, World } from "../core/sim/world";
import type { AudioEngine, Loop } from "./engine";

interface Layer { s: string; v: number; r?: number; p?: number; d?: number; e?: number }
interface Ambient { s: string; every: [number, number]; v: number; near?: boolean; /** 聞こえるエリア。なければ、どこでも */ in?: string[] }
const CUES = data.cues as unknown as Record<string, Layer[]>;
const AMBIENT = data.ambient as unknown as Ambient[];
const UI = data.ui as unknown as [string, string, number][];

/** 半分の大きさになる距離（px） */
const HALF = 300;
/** 装填の動きの、何割で何の音がするか（render/reload.ts の動きに合わせる） */
export const RELOAD_SOUNDS: [number, string][] = [[0.166, "rel.out"], [0.4, "rel.drop"], [0.36, "rel.pouch"], [0.7, "rel.in"], [0.83, "rel.rack"]];
/** 散弾を1発ずつ込める動きの音 */
export const SHELL_SOUNDS: [number, string][] = [[0.08, "rel.pouch"], [0.24, "shell.in"], [0.36, "rel.pouch"], [0.49, "shell.in"], [0.61, "rel.pouch"], [0.74, "shell.in"], [0.82, "shell.pump"]];
export type Scene = "menu" | "room" | "field";

const between = ([a, b]: [number, number]): number => a + Math.random() * (b - a);
const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

/** 聞く人の頭上がどれだけふさがっているか（0〜1） */
export function cover(world: World): number {
  const p = world.player;
  let n = 0;
  for (const dx of [-1.5, 0, 1.5]) {
    const col = Math.floor(p.x / TILE + dx), row = Math.floor((p.y - 4) / TILE);
    for (let up = 2; up <= 7; up++) if (row - up >= 0 && world.map.tile(col, row - up) === "#") { n++; break; }
  }
  return n / 3;
}

/** 出来事と場所から、何をどう鳴らすかを決める。 */
export class Soundscape {
  private scene: Scene | null = null;
  private power = true;
  private readonly beds = new Map<string, Loop>();
  private readonly rotors = new Map<Enemy, Loop>();
  /** 収集車のエンジンと、スピーカーの曲 */
  private truckLoops: Loop[] = [];
  /** ボス戦の曲。ほかの場面では鳴らさない */
  private bgm: Loop | null = null;
  private readonly wait = new Map<string, number>();
  private time = 0;
  private wind = 0.5;
  private gust = 0;
  private inside = 0;
  private reload = 0;
  private breath = 3;
  private beat = 0;
  private world: World | null = null;
  private dripAt = 1;
  private flapAt = 2;
  private cluck = 1;

  constructor(private readonly out: AudioEngine) {
    // 最初の1分で、ひととおりの気配が聞こえるようにする
    for (const a of AMBIENT) this.wait.set(a.s, a.every[0] * (0.15 + Math.random() * 0.7));
  }

  setScene(scene: Scene, power = true): void {
    this.power = power;
    if (scene === this.scene) return;
    this.scene = scene;
    this.silence();
  }

  /** 曲が鳴っているか（確認用） */
  get music(): boolean {
    return this.bgm !== null;
  }

  private silence(): void {
    this.bgm?.stop(0.3);
    this.bgm = null;
    for (const l of this.rotors.values()) l.stop();
    this.rotors.clear();
    for (const l of this.truckLoops) l.stop();
    this.truckLoops = [];
  }

  /** ボタンに合った音 */
  tap(id: string): void {
    const hit = UI.find(([head]) => id.startsWith(head));
    if (hit) this.out.play(hit[1], { v: hit[2] });
  }

  /** 決まった出来事を、聞く人からの距離と向きに応じて鳴らす */
  cue(c: Cue, world: World): void {
    const layers = CUES[c.id];
    if (!layers) return;
    const p = world.player;
    const dx = c.x - p.x, dist = Math.hypot(dx, c.y - p.y);
    const near = 1 / (1 + (dist / HALF) ** 2);
    const m = world.tune.melee;
    // 振る音は、武器がいちばん速い時に山が来るように遅らせる
    const late = c.id.startsWith("swing.") && m ? Math.max(0, m.sec * m.from - 0.05) : 0;
    for (const l of layers) {
      if (l.p !== undefined && Math.random() > l.p) continue;
      this.out.play(l.s, {
        v: l.v * c.v * near, rate: l.r ?? 1, delay: (l.d ?? 0) + late + dist / 9000,
        echo: (l.e ?? 0) * (1 + this.inside * 0.6), dull: dist > 60 ? 18000 * Math.exp(-dist / 420) + 500 : 20000, ...(dist > 20 ? { pan: dx / 420 } : {}),
      });
    }
    if (c.id === "shot") this.out.dip(0.55);
    else if (c.id === "shot.wide" || c.id === "shot.pump" || c.id === "shot.heavy" || c.id === "truck.crash" || c.id === "returner.land" || c.id === "returner.break") this.out.dip(0.75);
    else if (c.id === "shot.auto") this.out.dip(0.4);
    else if (c.id === "drone.die" || c.id === "hurt") this.out.dip(0.35);
  }

  /** ヌケミチが逃げ出す声と足音 */
  flee(at: { x: number; y: number }, world: World): void {
    this.cue({ id: "nuke.run", ...at, v: 1 }, world);
  }

  /** 1計算ごとの出来事 */
  step(world: World): void {
    for (const c of world.cues) this.cue(c, world);
    const p = world.player, now = p.reloadTime > 0 ? 1 - p.reloadTime / world.tune.reloadSec : 0;
    for (const [at, id] of world.tune.reloadStyle === "shell" ? SHELL_SOUNDS : RELOAD_SOUNDS) if (this.reload < at && now >= at) this.cue({ id, x: p.x, y: p.y, v: 1 }, world);
    this.reload = now;
  }

  /** 毎フレーム。live は、探索が動いているか */
  frame(dt: number, world: World, live: boolean, camp: boolean): void {
    if (this.out.state !== "running" || !this.scene) return;
    dt = Math.min(dt, 0.1);
    this.time += dt;
    if (world !== this.world) {
      this.world = world;
      this.silence();
    }
    this.out.setMuffled(this.scene === "field" && !live);
    this.air(dt, world, live);
    this.events(dt, this.scene === "field" ? world.map.room.id.split("_")[0] ?? "" : "r1");
    if (this.scene !== "field") return this.silence();
    this.gateHum(world);
    this.stream(world, live);
    this.drones(world, live);
    if (live) this.creatures(dt, world);
    this.battle(world, live);
    this.truck(world, live);
    if (live) this.body(dt, world);
    this.flapAt -= dt;
    const at = world.map.room.safe?.at;
    if (camp && at && this.flapAt < 0) { // 天幕が風にはためく
      this.flapAt = between([1.2, 4]) * (1.4 - this.wind);
      this.place("flap", (at[0] + 0.5) * TILE, at[1] * TILE, 0.32 * (0.4 + this.wind), world);
    }
  }

  private bed(name: string, v: number, dull?: number): void {
    let l = this.beds.get(name);
    if (!l) {
      if (v <= 0) return;
      l = this.out.loop(name, { bus: "amb", dull: 15000 }) ?? undefined;
      if (!l) return;
      this.beds.set(name, l);
    }
    l.set(v, undefined, undefined, dull);
  }

  /** 風と、遠くの町のうなり。風はゆっくり強弱し、屋根の下では弱くこもる */
  private air(dt: number, world: World, live: boolean): void {
    const t = this.time;
    this.gust = Math.max(0, this.gust - dt / 4);
    this.wind = clamp01(0.5 + 0.24 * Math.sin(t * 0.21) + 0.18 * Math.sin(t * 0.083 + 1) + 0.12 * Math.sin(t * 0.57 + 2) + this.gust * 0.35);
    const field = this.scene === "field", room = this.scene === "room";
    this.inside += ((room ? 1 : field ? cover(world) : 0) - this.inside) * Math.min(1, dt * 5);
    this.out.enclose(this.inside);
    const k = field && !live ? 0.6 : 1;
    this.bed("wind", (room ? 0.07 : 0.06 + this.wind * 0.12) * (1 - this.inside * (room ? 0 : 0.5)) * k, room ? 420 : 900 + this.wind * 3800 * (1 - this.inside * 0.85));
    this.bed("town", (room ? 0.05 : 0.08) * k);
    this.bed("fridge", room && this.power ? 0.09 : 0);
    this.dripAt -= dt * (field ? this.inside : room ? 0.18 : 0);
    if (this.dripAt < 0) {
      this.dripAt = between([0.9, 3.2]);
      this.out.play("drip", { v: 0.16, pan: Math.random() * 1.4 - 0.7, bus: "amb" });
    }
  }

  /** ときどき聞こえる、遠くの気配 */
  private events(dt: number, area: string): void {
    for (const a of AMBIENT) {
      if (a.in && !a.in.includes(area)) continue;
      const left = (this.wait.get(a.s) ?? 0) - dt;
      this.wait.set(a.s, left > 0 ? left : between(a.every));
      if (left > 0) continue;
      if (a.near) this.gust = 1;
      const room = this.scene === "room";
      this.out.play(a.s, { v: a.v * (room ? 0.55 : 1 - this.inside * 0.45), pan: a.near ? Math.random() * 0.6 - 0.3 : Math.random() * 1.6 - 0.8, bus: "amb", dull: room ? 700 : 20000 - this.inside * 17500, rate: 0.94 + Math.random() * 0.12 });
    }
  }

  private place(name: string, x: number, y: number, v: number, world: World): void {
    const dx = x - world.player.x, d = Math.hypot(dx, y - world.player.y);
    this.out.play(name, { v: v / (1 + (d / 220) ** 2), pan: dx / 420, bus: "amb" });
  }

  /** 昇降機のそばの発電機。遠くから聞こえ始め、帰り道の目印になる */
  private gateHum(world: World): void {
    const g = world.map.room.gate;
    let l = this.beds.get("generator");
    if (!l && g) {
      l = this.out.loop("generator", { bus: "amb", pan: 0, dull: 9000 }) ?? undefined;
      if (l) this.beds.set("generator", l);
    }
    if (!l || !g) return;
    const dx = (g[0] + 0.5) * TILE - world.player.x, d = Math.hypot(dx, g[1] * TILE - world.player.y);
    l.set(0.17 / (1 + (d / 190) ** 2), 1, dx / 420, 5000 * Math.exp(-d / 420) + 180);
  }

  /** 水の流れ。水辺に近づくほど、はっきり聞こえる。水門を動かしている間は大きくなる */
  private stream(world: World, live: boolean): void {
    const { x, y } = world.player, { map } = world, move = Math.abs(map.level - (map.high ? 1 : 0)) > 0.01 ? 1 : 0;
    let near = 0, pan = 0;
    for (const w of map.room.water ?? []) {
      const at = Math.max(w.at[0] * TILE, Math.min((w.at[1] + 1) * TILE, x)), d = Math.hypot(at - x, map.top(w) - y), v = 1 / (1 + (d / 210) ** 2);
      if (v > near) { near = v; pan = (at - x) / 420; }
    }
    let l = this.beds.get("stream");
    if (!l && near > 0) {
      l = this.out.loop("stream", { bus: "amb", pan: 0, dull: 9000 }) ?? undefined;
      if (l) this.beds.set("stream", l);
    }
    l?.set((0.15 + move * 0.2) * near * (live ? 1 : 0.5), 1, pan, 700 + 7000 * near);
  }

  /** 水辺の生き物の気配。潜んでいるドロハミの泡と、鳥のつぶやき、天井のカゲバリが脚を鳴らす音。姿より先に、耳で分かる */
  private creatures(dt: number, world: World): void {
    this.cluck -= dt;
    if (this.cluck > 0) return;
    this.cluck = between([0.7, 1.9]);
    const list = world.enemies.filter((e) => (e.def.ai === "mud" && e.sunk >= 1) || ((e.def.ai === "bird" || e.def.ai === "lurk") && e.state === "idle"));
    const e = list[Math.floor(Math.random() * list.length)];
    if (!e) return;
    const [name, v] = e.def.ai === "mud" ? ["mud.bubble", 0.4] as const : e.def.ai === "bird" ? ["bird.cluck", 0.26] as const : ["lurk.tick", 0.34] as const;
    this.place(name, e.x, e.y, v, world);
  }

  /** ドローンの羽音。近さ、速さ、狙っているかで変わる */
  private drones(world: World, live: boolean): void {
    for (const [e, l] of this.rotors) if (!world.enemies.includes(e)) {
      l.stop();
      this.rotors.delete(e);
    }
    for (const e of world.enemies) {
      if (e.def.ai !== "drone") continue;
      const dx = e.x - world.player.x, d = Math.hypot(dx, e.y - world.player.y);
      let l = this.rotors.get(e);
      if (!l) {
        if (d > 900) continue;
        l = this.out.loop("drone.loop", { pan: 0, dull: 12000 }) ?? undefined;
        if (!l) return;
        this.rotors.set(e, l);
      }
      const push = Math.min(1, Math.hypot(e.vx, e.vy) / 140) * 0.14 + (e.state === "windup" ? 0.2 : 0);
      l.set(live ? 0.26 / (1 + (d / 200) ** 2) : 0.03, 0.95 + push, dx / 420, 13000 * Math.exp(-d / 330) + 350);
    }
  }

  /** ボスがこちらに気づいてから、倒すか倒れるまで曲を鳴らす。止まっている間は小さくする */
  private battle(world: World, live: boolean): void {
    const on = this.out.music && world.alive && world.enemies.some((e) => e.def.boss && e.state !== "idle");
    if (!on) {
      this.bgm?.stop(0.7);
      this.bgm = null;
      return;
    }
    this.bgm ??= this.out.loop(world.enemies.some((e) => e.def.ai === "returner") ? "bgm.returner" : "bgm.boss", { bus: "bgm", head: true });
    this.bgm?.set(live ? data.bgm.v : data.bgm.v * 0.35);
  }

  /** 収集車のエンジンと、歪んだ収集の曲。止まると、曲も間延びする */
  private truck(world: World, live: boolean): void {
    const e = world.enemies.find((o) => o.def.ai === "truck");
    if (!e) {
      for (const l of this.truckLoops) l.stop();
      this.truckLoops = [];
      return;
    }
    if (!this.truckLoops.length) {
      const engine = this.out.loop("truck.loop", { pan: 0, dull: 12000 });
      const song = this.out.loop("truck.song", { pan: 0, dull: 6000 });
      if (!engine || !song) {
        engine?.stop();
        song?.stop();
        return;
      }
      this.truckLoops = [engine, song];
    }
    const dx = e.x - world.player.x, near = 1 / (1 + (dx / 420) ** 2), k = live ? 1 : 0.15;
    const ram = e.state === "attack" && e.act === "ram", push = ram ? 0.35 + Math.abs(e.vx) / 1400 : e.state === "windup" ? 0.3 : Math.abs(e.vx) / 500;
    this.truckLoops[0]?.set((e.state === "idle" || e.open ? 0.05 : 0.3 + push * 0.3) * near * k, 0.9 + push, dx / 420, 9000 * Math.exp(-Math.abs(dx) / 700) + 500);
    // 戦いの曲は同じ節なので、重ねずに入れ替える
    this.truckLoops[1]?.set((this.bgm ? 0 : e.open ? 0.1 : 0.2) * (0.35 + near * 0.65) * k, e.open ? 0.62 : 1, dx / 420, 5000 * Math.exp(-Math.abs(dx) / 700) + 700);
  }

  /** マスク越しの息と、弱ったときの鼓動 */
  private body(dt: number, world: World): void {
    const p = world.player, k = world.tune;
    if (!world.alive) return;
    const tired = 1 - p.stamina / k.staminaMax, weak = clamp01(1 - p.hp / (k.hpMax * 0.4));
    const effort = Math.max(tired, weak);
    this.breath -= dt;
    if (this.breath < 0) {
      this.breath = 4.6 - effort * 2.7;
      this.out.play("breath", { v: 0.035 + effort * 0.17, rate: 1 + effort * 0.18 });
    }
    this.beat -= dt;
    if (weak > 0 && this.beat < 0) {
      this.beat = 1 - weak * 0.35;
      this.out.play("heart", { v: 0.2 + weak * 0.3 });
    }
  }
}
