import type { SaveData } from "./save/schema";
import type { RoomData } from "./sim/tilemap";
import { TILE } from "./sim/tilemap";

export interface Region { id: string; start: string; rooms: RoomData[] }

/** 部屋のつながりと、昇降機・近道の状態。地図の画面もここから描く */
export class Atlas {
  private readonly rooms: Map<string, RoomData>;

  constructor(readonly region: Region) {
    this.rooms = new Map(region.rooms.map((r) => [r.id, r]));
  }

  has(id: string): boolean {
    return this.rooms.has(id);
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

  /** 開通した昇降機。最初の1つは、いつでも使える */
  gates(save: SaveData): { id: string; room: RoomData }[] {
    return this.region.rooms.flatMap((room) => (room.gateId && (room.id === this.region.start || save.world.gates.includes(room.gateId)) ? [{ id: room.gateId, room }] : []));
  }
}

const KEY = "open:";
/** 開けた近道。倒れても残る */
export const openedBarriers = (save: SaveData): Set<string> => new Set(Object.keys(save.world.flags).filter((k) => k.startsWith(KEY) && save.world.flags[k]).map((k) => k.slice(KEY.length)));
export const openBarrier = (save: SaveData, id: string): void => { save.world.flags[KEY + id] = true; };
