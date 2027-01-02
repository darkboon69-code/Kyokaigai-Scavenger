import { Graphics } from "pixi.js";
import type { TileMap } from "../core/sim/tilemap";
import { TILE } from "../core/sim/tilemap";
import type { World } from "../core/sim/world";
import { fallNow } from "../core/sim/world";
import { MARGIN } from "./stage";

const WAVE = 12;
/** 水面のゆれ。2つの波を重ねて、繰り返しに見えないようにする */
const wave = (x: number, t: number): number => Math.sin(x * 0.045 + t * 1.9) * 1.1 + Math.sin(x * 0.021 - t * 1.3) * 0.9;

/** その列で、水底になる行 */
const bottom = (map: TileMap, c: number, row: number): number => (row >= map.rows || map.raw(c, row) === "#" ? row : bottom(map, c, row + 1));

/** 水と、漂う毒。主人公より手前に描き、浸かった足が水ごしに見えるようにする */
export class WaterView {
  readonly root = new Graphics();

  /** left から width の幅だけを描く */
  draw(world: World, left: number, width: number): void {
    const g = this.root.clear(), { map, time } = world;
    for (const w of map.room.water ?? []) {
      const top = map.top(w), row = Math.ceil(top / TILE);
      const c0 = Math.max(w.at[0] === 0 ? -MARGIN.l : w.at[0], Math.floor(left / TILE) - 1), c1 = Math.min(w.at[1] === map.cols - 1 ? w.at[1] + MARGIN.r : w.at[1], Math.ceil((left + width) / TILE) + 1);
      let from = c0, deep = 0;
      for (let c = c0; c <= c1 + 1; c++) {
        const wet = c > c1 || map.raw(c, Math.floor(top / TILE)) === "#" ? 0 : bottom(map, c, row) * TILE - top;
        if (c > c0 && wet === deep) continue;
        if (deep > 0) this.pool(g, from * TILE, c * TILE, top, deep, time);
        from = c;
        deep = wet;
      }
    }
    this.falls(g, world);
    for (const s of world.sparks) {
      if (s.kind !== "splash") continue;
      const t = 0.4 - s.time;
      for (let i = -4; i <= 4; i++) {
        const up = 120 + ((i * 53 + 400) % 90);
        g.circle(s.x + i * (4 + 70 * t), s.y - up * t + 420 * t * t, 2.4 - t * 3).fill({ color: 0xcfe0d8, alpha: 0.85 - t * 1.8 });
      }
    }
    for (const e of world.enemies) { // ドロハミの泡。潜んでいる間は小さく、飛びかかる前は激しく
      if (e.def.ai !== "mud" || e.sunk < 0.5) continue;
      const top = map.surface(e.x, e.y), boil = e.state === "windup", swim = e.state === "chase";
      if (top === null || e.x < left - 80 || e.x > left + width + 80) continue;
      const n = boil ? 15 : swim ? 6 : 2, rate = boil ? 2.6 : swim ? 1.5 : 0.45;
      for (let i = 0; i < n; i++) {
        const k = (time * rate + i * 0.618) % 1, turn = Math.floor(time * rate + i * 0.618);
        if (!boil && !swim && turn % 3) continue; // 潜んでいるときは、ときどきだけ
        const x = e.x + e.facing * 26 + (((i * 37 + turn * 53) % 100) / 50 - 1) * (boil ? 44 : 24), deep = Math.max(8, e.y - top - 8);
        const rise = Math.min(1, k * 1.25), y = top + deep * (1 - rise), r = (boil ? 2.6 : 1.9) + ((i * 7) % 3) * 0.7;
        if (rise < 1) g.circle(x, y, r).stroke({ color: 0xe2eee6, width: 1.2, alpha: 0.75 });
        else g.ellipse(x, top, r * 2 + (k - 0.8) * 40, 1.6).stroke({ color: 0xe2eee6, width: 1.2, alpha: (1 - k) * 4 });
      }
    }
    const p = world.player, top = map.surface(p.x, p.y);
    if (top !== null && world.depth > 4 && p.grounded) { // 体のまわりに広がる輪
      const k = (time * (Math.abs(p.vx) > 20 ? 2.2 : 0.8)) % 1;
      g.ellipse(p.x, top + 1, 20 + k * 24, 2 + k * 2).stroke({ color: 0xdbe8e0, width: 1.4, alpha: 0.6 * (1 - k) });
    }
    const { gas } = map.room;
    if (!gas) return;
    const x0 = gas[0] * TILE, x1 = (gas[1] + 1) * TILE + (gas[1] === map.cols - 1 ? MARGIN.r * TILE : 0);
    for (let i = 0; i < 5; i++) g.rect(x0 + i * 14, 0, x1 - x0 - i * 14, map.height).fill({ color: 0xa9ad4a, alpha: 0.035 });
    for (let i = 0; i * 110 < x1 - x0 - 120; i++) { // 床に近いほど濃い、ゆっくり動くもや
      const x = x0 + 80 + i * 110 + Math.sin(time * 0.35 + i * 2.1) * 34, y = map.height - 2 * TILE - 26 - ((i * 47) % 90) + Math.sin(time * 0.5 + i) * 7;
      if (x < left - 120 || x > left + width + 120) continue;
      for (const r of [1, 0.72, 0.45]) g.ellipse(x, y, 96 * r, 34 * r).fill({ color: 0xbcc05a, alpha: 0.06 });
    }
  }

  /** 放水。前ぶれのしずくと、落ちる水の柱、足元のしぶき */
  private falls(g: Graphics, world: World): void {
    const s = world.map.room.surge, t = world.surge, { time, map } = world;
    if (!s || t === null) return;
    for (const [i, f] of s.falls.entries()) {
      const now = fallNow(s, i, t);
      const x0 = f.at[0] * TILE, w = (f.at[1] - f.at[0] + 1) * TILE, y0 = f.from * TILE, y1 = map.surface(x0 + w / 2, y0) ?? map.height;
      if (now === "off") continue;
      if (now === "warn") {
        for (let n = 0; n < 16; n++) { // しずくが、だんだん増える
          const k = (time * (1.1 + (n % 3) * 0.2) + n * 0.37) % 1, x = x0 + 8 + ((n * 41) % (w - 16)), y = y0 + (y1 - y0) * k * k;
          g.rect(x, y, 2, 10 + 16 * k).fill({ color: 0xd9e8e2, alpha: 0.75 });
        }
        continue;
      }
      const [all, warn, on] = s.cycle, k = ((t - f.phase) % all) - warn, head = Math.min(y1, y0 + 1500 * k * (0.35 + k)), tail = Math.min(y1, k > on - 0.35 ? y0 + 1500 * (k - on + 0.35) * (k - on + 0.7) * 2.2 : y0);
      if (head <= tail) continue;
      const edge = (y: number, side: number): number => Math.sin(y * 0.031 - time * 21 + side * 2) * 2.6 + Math.sin(y * 0.083 - time * 34 + side) * 1.6 + (y - y0) * 0.012;
      const left: number[] = [], right: number[] = [];
      for (let y = tail; ; y = Math.min(head, y + 18)) {
        left.push(x0 + 7 - edge(y, 0), y);
        right.unshift(x0 + w - 7 + edge(y, 3), y);
        if (y >= head) break;
      }
      g.poly([...left, ...right]).fill({ color: 0x8fb0ab, alpha: 0.5 });
      g.rect(x0 + 18, tail, w - 42, head - tail).fill({ color: 0xc8dbd5, alpha: 0.2 });
      for (let n = 0; n < 26; n++) { // 流れ落ちる白いすじ
        const long = 50 + ((n * 37) % 90), y = y0 - long + ((time * (820 + ((n * 71) % 300)) + n * 211) % (y1 - y0 + long)), a = Math.max(tail, y), b = Math.min(head, y + long);
        if (b > a) g.rect(x0 + 8 + ((n * 47) % (w - 18)), a, 1.5 + (n % 3), b - a).fill({ color: n % 4 ? 0xeaf4ef : 0x5d7f7c, alpha: 0.5 });
      }
      if (head < y1) continue;
      for (const [r, h, a] of [[78, 15, 0.16], [58, 22, 0.22], [38, 28, 0.3]] as const) g.ellipse(x0 + w / 2, y1, r + Math.sin(time * 17 + r) * 4, h).fill({ color: 0xe3efea, alpha: a });
      for (let n = 0; n < 22; n++) { // 跳ね返るしぶき
        const q = (time * 2.1 + n * 0.618) % 1, side = ((n * 53) % 100) / 50 - 1, up = 90 + ((n * 29) % 110);
        g.circle(x0 + w / 2 + side * (26 + 78 * q), y1 - up * q * 1.9 + up * 2.1 * q * q, 2.8 * (1 - q) + 0.6).fill({ color: 0xedf6f2, alpha: 0.85 * (1 - q) });
      }
    }
    // 落ち口の鉄の枠
    for (const f of s.falls) g.rect(f.at[0] * TILE - 4, f.from * TILE - 5, (f.at[1] - f.at[0] + 1) * TILE + 8, 9).fill(0x3a3229).rect(f.at[0] * TILE - 4, f.from * TILE - 5, (f.at[1] - f.at[0] + 1) * TILE + 8, 2).fill(0x7a5f45);
  }

  private pool(g: Graphics, x0: number, x1: number, top: number, deep: number, t: number): void {
    const line: number[] = [];
    for (let x = x0; x < x1 + WAVE; x += WAVE) line.push(Math.min(x, x1), top + wave(Math.min(x, x1), t));
    g.poly([...line, x1, top + deep, x0, top + deep]).fill({ color: 0x38524f, alpha: 0.5 });
    for (const [d, a] of [[10, 0.1], [34, 0.14], [80, 0.16]] as const) if (deep > d) g.rect(x0, top + d, x1 - x0, deep - d).fill({ color: 0x1c2f30, alpha: a }); // 深いほど暗い
    for (let x = Math.ceil(x0 / 74) * 74; x < x1 - 20; x += 74) { // 水面に映る光のすじ
      const y = top + 5 + ((x / 74) % 3) * 3, w = 12 + Math.sin(t * 0.9 + x) * 7;
      if (y < top + deep - 2) g.rect(Math.min(x + Math.sin(t * 0.6 + x) * 8, x1 - w), y, w, 1.3).fill({ color: 0xc9d9d0, alpha: 0.3 });
    }
    g.moveTo(line[0] ?? x0, line[1] ?? top);
    for (let i = 2; i < line.length; i += 2) g.lineTo(line[i] ?? x1, line[i + 1] ?? top);
    g.stroke({ color: 0xc6d8cf, width: 1.6, alpha: 0.75 });
  }
}
