import tuning from "../../src/data/player.json";
import { atlasOf, HOME } from "../../src/data/regions";
import { STEP } from "../../src/core/loop";
import type { RoomData } from "../../src/core/sim/tilemap";
import { TILE, TileMap } from "../../src/core/sim/tilemap";
import { NO_INPUT, World } from "../../src/core/sim/world";

export interface Spot { x: number; y: number }
interface Walk { spots: Spot[]; exits: Set<string>; opens: boolean; valve: boolean; surge: boolean }

/** 1つの入口から、走る・跳ぶ・降りる（覚えていれば滑る）で行ける場所をすべて調べる */
function walk(room: RoomData, from: Spot, skills: string[], opened: Set<string>, high: boolean): Walk {
  const map = new TileMap({ ...room, enemies: [], loot: [] }, new Set(opened), high);
  const seen = new Map<string, Spot>();
  const exits = new Set<string>();
  let opens = room.barrier?.from === "boss"; // ボスは必ず倒せるものとして調べる
  let valve = false, surge = false;
  const queue = [from];
  const moves = [{ jump: false, y: 0 }, { jump: true, y: 0 }, { jump: true, y: 0.7 }, ...(skills.includes("slide") ? [{ jump: false, y: 0.8, dodge: true }] : []), ...(skills.includes("double_jump") ? [{ jump: true, y: 0, again: 22 }] : [])];
  for (let at = queue.pop(); at; at = queue.pop()) {
    const key = `${Math.round(at.x / 24)},${at.y}`;
    if (seen.has(key)) continue;
    seen.set(key, at);
    for (const x of [-1, 1]) for (const move of moves) for (const hold of [10, 90]) {
      const w = new World(map, tuning, {}, { ...at, skills });
      w.step(NO_INPUT, STEP);
      if (w.spot === "barrier") opens = true;
      if (w.spot === "valve") valve = true;
      if (w.spot === "surge") surge = true;
      for (let i = 0; i < 90; i++) {
        w.step({ ...NO_INPUT, x: i < hold ? x : 0, y: move.y, jump: (move.jump && i === 0) || ("again" in move && i === move.again), dodge: "dodge" in move && i === 0, jumpHeld: true }, STEP);
        const out = w.events.find((e) => e.type === "exit");
        if (out) { exits.add(out.item); break; }
        if (w.player.grounded && i > 3 && i % 6 === 0 && Math.abs(w.player.y - w.player.prevY) < 0.01) queue.push({ x: w.player.x, y: w.player.y });
      }
    }
  }
  return { spots: [...seen.values()], exits, opens, valve, surge };
}

const cache = new Map<string, Walk>();
const enter = (key: string, skills: string[], opened: Set<string>, high: boolean): Walk => {
  const [roomId = "", at = ""] = key.split(":");
  const room = HOME.room(roomId);
  const id = [key, skills.filter((s) => ["slide", "double_jump"].includes(s) || s === room.barrier?.needs), room.barrier && opened.has(room.barrier.id), room.surge && opened.has(room.surge.id), high && room.water?.some((w) => w.high)].join("|");
  const exit = room.exits?.find((e) => e.id === at);
  const inset = tuning.width / 2 + 6;
  const from = exit ? { x: exit.side === "l" ? inset : (room.solid[0]?.length ?? 0) * TILE - inset, y: exit.at * TILE } : { x: ((room.spawn?.[0] ?? 0) + 0.5) * TILE, y: (room.spawn?.[1] ?? 0) * TILE };
  const hit = cache.get(id) ?? walk(room, from, skills, opened, high);
  cache.set(id, hit);
  return hit;
};

/** エリアの全体を歩く。箱のスキル、開けた近道、水門も反映する。ほかのエリアへは出ない */
export function explore(start: string, opened0: string[] = [], skills0: string[] = [], learn = true, high0 = false): { rooms: Set<string>; spots: Map<string, Spot[]>; opened: Set<string>; skills: string[]; /** 水位が低いとき、高いときの、立てる場所と通れた出口 */ levels: [Map<string, Spot[]>, Map<string, Spot[]>]; doors: [Set<string>, Set<string>] } {
  const opened = new Set(opened0);
  const skills = [...skills0];
  for (;;) {
    const spots = new Map<string, Spot[]>(), levels: [Map<string, Spot[]>, Map<string, Spot[]>] = [new Map(), new Map()], doors: [Set<string>, Set<string>] = [new Set(), new Set()];
    const done = new Set<string>();
    const area = atlasOf(start.split(":")[0] ?? "");
    const queue = [`${start}|${high0 ? 1 : 0}`];
    let changed = false;
    for (let key = queue.pop(); key; key = queue.pop()) {
      if (done.has(key)) continue;
      done.add(key);
      const [door = "", level] = key.split("|"), high = level === "1", room = HOME.room(door.split(":")[0] ?? "");
      if (!area.has(room.id)) continue;
      const w = enter(door, skills, opened, high);
      for (const m of [spots, levels[high ? 1 : 0]]) m.set(room.id, [...m.get(room.id) ?? [], ...w.spots]);
      for (const e of w.exits) doors[high ? 1 : 0].add(`${room.id}:${e}`);
      for (const e of w.exits) queue.push(`${room.exits?.find((o) => o.id === e)?.to}|${level}`);
      if (w.valve) queue.push(`${door}|${high ? 0 : 1}`);
      if (w.opens && room.barrier && !opened.has(room.barrier.id)) { opened.add(room.barrier.id); changed = true; }
      if (w.surge && room.surge && !opened.has(room.surge.id)) { opened.add(room.surge.id); changed = true; }
      const { crate } = room;
      if (learn && crate?.skill && !skills.includes(crate.skill) && near(w.spots, crate.at, 50)) { skills.push(crate.skill); changed = true; }
    }
    if (!changed) return { rooms: new Set(spots.keys()), spots, opened, skills, levels, doors };
  }
}
export const near = (list: Spot[] | undefined, [c, r]: [number, number], by: number): boolean => !!list?.some((s) => s.y === r * TILE && Math.abs(s.x - (c + 0.5) * TILE) < by);
