import { STEP } from "../../src/core/loop";
import { Rng } from "../../src/core/rng";
import type { EnemyDef } from "../../src/core/sim/enemy";
import { TileMap } from "../../src/core/sim/tilemap";
import type { PlayerTuning } from "../../src/core/sim/world";
import { NO_INPUT, World } from "../../src/core/sim/world";
import enemies from "../../src/data/enemies.json";

// 本番の戦闘処理で1体と戦わせ、かかる時間・受ける傷・使う弾を測る。暮らしの試算の元になる。

const FLAT = [...Array.from({ length: 12 }, () => `#${".".repeat(58)}#`), "#".repeat(60)];
export interface Duel { sec: number; hits: number; shots: number }

/** react は攻撃を見て避けられる割合、late は敵に気づかれてから撃ち返すまでの平均の秒数（拾っている最中や、よそ見）、aim は撃つべきときに撃てている割合 */
export interface Hand { react: number; late: number; aim: number }

export function duel(id: string, tune: PlayerTuning, { react, late, aim }: Hand, seed: number, defs = enemies as unknown as Record<string, EnemyDef>): Duel {
  const rng = new Rng(seed * 991 + 7);
  const w = new World(new TileMap({ id: "t", name: "t", spawn: [10, 12], solid: FLAT, enemies: [{ id, at: [28, 12] }] }), { ...tune, hpMax: 1e6, ammoMax: { hg: 999, sg: 999 } }, defs, { x: 320, y: 384 });
  let hits = 0, hp = w.player.hp, sec = 0, state = "", wait = -1, asleep = rng.next() * late * 2, trigger = true;
  const seen = new Set<object>();
  for (; w.enemies.length && sec < 120; sec += STEP) {
    const e = w.enemies[0];
    if (!e) break;
    const gap = e.x - w.player.x, dist = Math.abs(gap), toward = Math.sign(gap) || 1;
    if (state !== "" && state !== "idle") asleep -= STEP;
    if (Math.floor(sec / 0.25) !== Math.floor((sec - STEP) / 0.25)) trigger = rng.next() < aim;
    if (e.state !== state) {
      state = e.state;
      if (state === "attack" && e.def.leapX && rng.next() < react) wait = 0.04;
    }
    for (const b of w.bullets) if (b.hostile && !seen.has(b) && Math.abs(b.x - w.player.x) < 90) { seen.add(b); if (rng.next() < react) wait = 0.02; }
    let dodge = false;
    if (wait >= 0 && (wait -= STEP) < 0) dodge = true;
    const facing = w.player.facing === toward;
    // 遠ければ近づき、近すぎれば下がる。背を向けていれば振り向く
    const x = dodge ? toward : asleep > 0 && state !== "idle" ? 0 : dist > tune.bulletRange * 0.8 ? toward : !facing ? toward * 0.4 : 0;
    w.step({ ...NO_INPUT, x, dodge, fire: asleep <= 0 && trigger && dist < tune.bulletRange * 0.95 && w.player.ammo > 0, reload: w.player.ammo === 0 }, STEP);
    if (w.player.hp < hp) { hits++; hp = w.player.hp; }
  }
  return { sec, hits, shots: w.shots };
}
