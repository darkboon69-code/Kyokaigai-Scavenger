import type { SaveData } from "./save/schema";
import type { RoomData } from "./sim/tilemap";
import type { EnemyDef } from "./sim/enemy";
import { TILE } from "./sim/tilemap";
import strength from "../data/strength.json";

export interface Region { id: string; name: string; /** 第1隔離壁からの距離（km）。入口と、いちばん奥 */ depthKm: [number, number]; /** いつでも出撃できる昇降機の部屋。拠点に近いエリアだけが持つ */ start?: string; rooms: RoomData[] }

/** エリアごとの敵の強さ。エリア1を1とした倍率で、pace は動きと弾の速さ、rest は攻撃のあとの隙 */
interface Strength { hp: number; damage: number; pace: number; rest: number; tint: number }
const STRENGTH = strength as Record<string, Strength>;

/** そのエリアでの敵の性能。同じ敵でも、初めて出るエリア（IDの R の後の番号）より奥ほど強い。見てかわせるよう、予備動作の長さは変えない */
export function foesOf(region: { id: string }, defs: Record<string, EnemyDef>): Record<string, EnemyDef> {
  const here = STRENGTH[region.id];
  return Object.fromEntries(Object.entries(defs).map(([id, d]) => {
    const home = STRENGTH[`r${/-R(\d+)-/.exec(id)?.[1]}`];
    if (!here || !home || d.boss || here.hp <= home.hp) return [id, d];
    const rate = (k: keyof Strength): number => here[k] / home[k], near = (n: number): number => Math.round(n * 100) / 100;
    return [id, { ...d, hp: Math.round(d.hp * rate("hp")), damage: Math.round(d.damage * rate("damage")), speed: near(d.speed * rate("pace")), ...(d.shotSpeed ? { shotSpeed: near(d.shotSpeed * rate("pace")) } : {}), recover: near(d.recover * rate("rest")), tint: here.tint }];
  }));
}

/** 部屋のつながりと、昇降機・近道の状態。地図の画面もここから描く */
export class Atlas {
  private readonly rooms: Map<string, RoomData>;
  private readonly own: Set<string>;

  /** all は、出口の先になりうるほかのエリア */
  constructor(readonly region: Region, all: Region[] = [region]) {
    this.rooms = new Map(all.flatMap((a) => a.rooms).map((r) => [r.id, r]));
    this.own = new Set(region.rooms.map((r) => r.id));
  }

  has(id: string): boolean {
    return this.own.has(id);
  }

  room(id: string): RoomData {
    const r = this.rooms.get(id);
    if (!r) throw new Error(`部屋がありません: ${id}`);
    return r;
  }

  /** 出口の先の部屋と、そこで現れる位置 */
  beyond(from: RoomData, exitId: string, width: number): { room: RoomData; x: number; y: number } {
    const [roomId = "", id] = (from.exits?.find((e) => e.id === exitId)?.to ?? "").split(":");
    const room = this.room(roomId);
    const exit = room.exits?.find((e) => e.id === id);
    if (!exit) throw new Error(`出口がありません: ${roomId}:${id}`);
    const inset = width / 2 + 6;
    return { room, x: exit.side === "l" ? inset : (room.solid[0]?.length ?? 0) * TILE - inset, y: exit.at * TILE };
  }

  /** 第1隔離壁からの距離（km）。部屋の地図での横の位置から決める */
  depth(roomId: string, x = 0): number {
    const room = this.room(roomId), [from, to] = this.region.depthKm;
    const left = Math.min(...this.region.rooms.map((r) => r.map?.[0] ?? 0)), right = Math.max(...this.region.rooms.map((r) => (r.map ? r.map[0] + r.map[2] : 0)));
    const [mx, , mw] = room.map ?? [left, 0, 0, 0];
    return from + ((to - from) * (mx + (mw * x) / ((room.solid[0]?.length ?? 1) * TILE) - left)) / (right - left);
  }

  /** 歩いた部屋の数。0なら、まだ来ていないエリア */
  walked(save: SaveData): number {
    return save.world.visitedRooms.filter((id) => this.has(id)).length;
  }

  /** 開通した昇降機。最初の1つは、いつでも使える */
  gates(save: SaveData): { id: string; room: RoomData }[] {
    return this.region.rooms.flatMap((room) => (room.gateId && (room.id === this.region.start || save.world.gates.includes(room.gateId)) ? [{ id: room.gateId, room }] : []));
  }
}

/** これまでに着いた、いちばん奥の距離（km）。記録がない古いセーブは、歩いた部屋の入口から求める */
export const deepest = (atlases: Atlas[], save: SaveData): number =>
  Math.max(save.world.bestDepth, ...atlases.flatMap((a) => save.world.visitedRooms.filter((id) => a.has(id)).map((id) => a.depth(id))));

/** そのエリアへ行ったことがあるか。area がなければ、いつでも true */
export const reached = (save: SaveData, area?: string): boolean => !area || save.world.visitedRooms.some((id) => id.startsWith(`${area}_`));

const NOTE = "note:";
/** 読んだ書き置き。倒れても残る */
export const readNotes = (save: SaveData): string[] => Object.keys(save.world.flags).filter((k) => k.startsWith(NOTE) && save.world.flags[k]).map((k) => k.slice(NOTE.length)).sort();
/** 遺物を見つけて、封鎖した部屋か */
export const sealedOff = (save: SaveData, relic?: { id: string }): boolean => !!relic && !!save.world.flags[NOTE + relic.id];
export const keepNote = (save: SaveData, id: string): void => { save.world.flags[NOTE + id] = true; };

const WATER = "water:";
/** 水門で水を入れてあるエリアか。出撃のたびに元へ戻る */
export const flooded = (save: SaveData, region: string): boolean => !!save.world.flags[WATER + region];
export const flood = (save: SaveData, region: string, on: boolean): void => { save.world.flags[WATER + region] = on; };
export const drain = (save: SaveData): void => { for (const k of Object.keys(save.world.flags)) if (k.startsWith(WATER)) delete save.world.flags[k]; };

const KEY = "open:";
/** 開けた近道。倒れても残る */
export const openedBarriers = (save: SaveData): Set<string> => new Set(Object.keys(save.world.flags).filter((k) => k.startsWith(KEY) && save.world.flags[k]).map((k) => k.slice(KEY.length)));
export const openBarrier = (save: SaveData, id: string): void => { save.world.flags[KEY + id] = true; };
