import type { Economy, GunDef } from "./hub";
import { Hub } from "./hub";
import type { SaveData } from "./save/schema";
import type { ItemDef } from "./sim/loot";
import type { MeleeDef, Rounds } from "./sim/world";

export const CAMP_KIT = "use_campkit";

/** 荷物の中のキットを使って設営する。すでにあるか、キットがなければ false */
export function buildCamp(save: SaveData, id: string, bag: string[], slots: number): boolean {
  const at = bag.indexOf(CAMP_KIT);
  if (at < 0 || save.world.camps[id]) return false;
  bag.splice(at, 1);
  save.world.camps[id] = { slots, items: [] };
  return true;
}

/** 簡易拠点。弾の売買と製作は拠点と同じ処理で、材料だけを荷物と保管箱から出す */
export class Camp extends Hub {
  readonly slots: number;
  private readonly box: string[];

  constructor(save: SaveData, id: string, readonly bag: string[], eco: Economy, items: Record<string, ItemDef>, melees: Record<string, MeleeDef>, baseAmmo: Rounds, guns: Record<string, GunDef> = {}) {
    super(save, eco, items, melees, baseAmmo, guns);
    const camp = save.world.camps[id];
    if (!camp) throw new Error(`簡易拠点がありません: ${id}`);
    this.box = camp.items;
    this.slots = camp.slots;
  }

  get stored(): readonly string[] {
    return this.box;
  }

  override count(id: string): number {
    return [...this.bag, ...this.box].filter((v) => v === id).length;
  }

  /** 減らすときは、失うかもしれない荷物のほうから使う */
  override add(id: string, n: number): void {
    if (this.count(id) + n < 0) throw new Error(`${id} が足りません`);
    for (; n < 0; n++) {
      const from = this.bag.includes(id) ? this.bag : this.box;
      from.splice(from.indexOf(id), 1);
    }
    for (; n > 0; n--) this.bag.push(id);
  }

  /** 外した品は荷物に入る。着ける品を荷物から出すなら、その分だけ空く */
  override canStow(give: string | null, size: number): boolean {
    return this.bag.length + 1 - (give && this.bag.includes(give) ? 1 : 0) <= size;
  }

  /** 荷物から保管箱へ */
  put(index: number): boolean {
    return this.box.length < this.slots && this.move(this.bag, this.box, index);
  }

  /** 保管箱から荷物へ */
  take(index: number, bagSize: number): boolean {
    return this.bag.length < bagSize && this.move(this.box, this.bag, index);
  }

  private move(from: string[], to: string[], index: number): boolean {
    const [id] = from.splice(index, 1);
    if (id === undefined) return false;
    to.push(id);
    return true;
  }
}
