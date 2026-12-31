import { Rng } from "./rng";
import type { SaveData } from "./save/schema";
import type { ItemDef } from "./sim/loot";
import type { PlayerTuning } from "./sim/world";

export interface Cost { credits: number; items: Record<string, number> }
export type FacilityId = "fac_bench" | "fac_bed" | "fac_pc" | "fac_locker";
export interface Economy {
  upkeep: { food: number; water: number; power: number; rent: number; rentDays: number };
  penalty: { hungryHp: number; thirstyStamina: number };
  /** 立て替えが残っている間、売値から返す割合 */
  repayRate: number;
  /** 無線で分かる「今日高く売れる品」の倍率 */
  hotRate: number;
  shop: { item: string; price: number }[];
  /** 備蓄に回せる品 */
  stock: Record<string, "food" | "water">;
  /** effect は段階ごとの効き目、next は次の段階への費用 */
  facilities: Record<FacilityId, { effect: number[]; next: Cost[] }>;
  weapon: { powerPerLevel: number; next: Cost[] };
}

export const FACILITIES: FacilityId[] = ["fac_bench", "fac_bed", "fac_pc", "fac_locker"];

export type Need = "food" | "water" | "power";
export type Pay = "stock" | "buy" | "free";
export interface Line { need: Need; pay: Pay; cost: number; options: Pay[] }
export interface Plan { lines: Line[]; rent: number; rentLent: boolean; total: number }

/** 拠点での売買・設備・支払い。セーブの中身を直接書き換える。 */
export class Hub {
  constructor(readonly save: SaveData, readonly eco: Economy, readonly items: Record<string, ItemDef>) {}

  count(id: string): number {
    return this.save.storage.stacks[id] ?? 0;
  }

  add(id: string, n: number): void {
    const left = this.count(id) + n;
    if (left < 0) throw new Error(`${id} が足りません`);
    if (left > 0) this.save.storage.stacks[id] = left;
    else delete this.save.storage.stacks[id];
  }

  stage(id: FacilityId): number {
    return Math.max(0, Math.min(3, this.save.facilities[id] ?? 0));
  }

  effect(id: FacilityId, stage = this.stage(id)): number {
    return this.eco.facilities[id].effect[stage] ?? 0;
  }

  // ---- 売買 ----

  /** 今日高く売れる品。日付だけで決まり、開き直しても変わらない。電気が止まると分からない */
  hot(): string[] {
    if (this.save.arrears.power) return [];
    const rng = new Rng(this.save.day * 7919 + 17);
    const pool = Object.keys(this.items).filter((id) => this.items[id]?.kind === "junk");
    return Array.from({ length: this.effect("fac_pc") }, () => pool.splice(rng.int(0, pool.length - 1), 1)[0] ?? "");
  }

  price(id: string): number {
    return Math.round((this.items[id]?.value ?? 0) * (this.hot().includes(id) ? this.eco.hotRate : 1));
  }

  /** 次の設備と武器の強化に使う数 */
  needed(id: string): number {
    const costs = [...FACILITIES.map((f) => this.facilityCost(f)), this.weaponCost()];
    return costs.reduce((n, c) => n + (c?.items[id] ?? 0), 0);
  }

  /** 廃品と旧時代品のうち、強化に使わない分 */
  spare(): [id: string, n: number][] {
    return Object.keys(this.save.storage.stacks)
      .filter((id) => this.items[id]?.kind === "junk" || this.items[id]?.kind === "relic")
      .map((id): [string, number] => [id, Math.max(0, this.count(id) - this.needed(id))])
      .filter(([, n]) => n > 0);
  }

  sell(list: [id: string, n: number][]): { gain: number; repaid: number } {
    const total = list.reduce((sum, [id, n]) => sum + this.price(id) * n, 0);
    for (const [id, n] of list) this.add(id, -n);
    const repaid = Math.min(this.save.debt, Math.floor(total * this.eco.repayRate));
    this.save.debt -= repaid;
    this.save.credits += total - repaid;
    return { gain: total - repaid, repaid };
  }

  buy(id: string): boolean {
    const price = this.eco.shop.find((s) => s.item === id)?.price;
    if (price === undefined || this.save.credits < price) return false;
    this.save.credits -= price;
    this.add(id, 1);
    return true;
  }

  // ---- 荷造り ----

  bagSize(base: number): number {
    return base + this.effect("fac_locker");
  }

  packItem(id: string, size: number): boolean {
    if (this.count(id) < 1 || this.save.pack.length >= size) return false;
    this.add(id, -1);
    this.save.pack.push(id);
    return true;
  }

  unpack(index: number): void {
    const [id] = this.save.pack.splice(index, 1);
    if (id) this.add(id, 1);
  }

  toStock(id: string): boolean {
    const kind = this.eco.stock[id];
    if (!kind || this.count(id) < 1) return false;
    this.add(id, -1);
    this.save.supplies[kind]++;
    return true;
  }

  // ---- 設備と武器 ----

  facilityCost(id: FacilityId): Cost | null {
    return this.eco.facilities[id].next[this.stage(id)] ?? null;
  }

  get weaponLevel(): number {
    return this.save.gear[this.save.equipment.weapon]?.level ?? 0;
  }

  weaponCost(): Cost | null {
    return this.eco.weapon.next[this.weaponLevel] ?? null;
  }

  /** 作業台の段階が、武器を強化できる上限を決める */
  get weaponCapped(): boolean {
    return this.weaponLevel >= this.effect("fac_bench");
  }

  affordable(cost: Cost | null): cost is Cost {
    return cost !== null && this.save.credits >= cost.credits && Object.entries(cost.items).every(([id, n]) => this.count(id) >= n);
  }

  private spend(cost: Cost): void {
    this.save.credits -= cost.credits;
    for (const [id, n] of Object.entries(cost.items)) this.add(id, -n);
  }

  upgrade(id: FacilityId): boolean {
    const cost = this.facilityCost(id);
    if (!this.affordable(cost)) return false;
    this.spend(cost);
    this.save.facilities[id] = this.stage(id) + 1;
    return true;
  }

  upgradeWeapon(): boolean {
    const cost = this.weaponCost();
    const gear = this.save.gear[this.save.equipment.weapon];
    if (!gear || this.weaponCapped || !this.affordable(cost)) return false;
    this.spend(cost);
    gear.level++;
    return true;
  }

  // ---- 出撃前の支払い ----

  /** 選んだ払い方を、食料→水→電気の順に割り当てる。払えない分は無料の手段に落とす */
  plan(want: Partial<Record<Need, Pay>> = {}): Plan {
    const { save, eco } = this;
    let left = save.credits;
    const lines = (["food", "water", "power"] as const).map((need): Line => {
      const cost = eco.upkeep[need];
      const options: Pay[] = [];
      if (need !== "power" && save.supplies[need] > 0) options.push("stock");
      if (left >= cost) options.push("buy");
      options.push("free");
      const pick = want[need];
      const pay = pick && options.includes(pick) ? pick : options[0] ?? "free";
      if (pay === "buy") left -= cost;
      return { need, pay, cost: pay === "buy" ? cost : 0, options };
    });
    const rent = save.day % eco.upkeep.rentDays === 0 ? eco.upkeep.rent : 0;
    const rentLent = rent > left;
    return { lines, rent, rentLent, total: save.credits - left + (rentLent ? 0 : rent) };
  }

  /** 支払いを済ませ、この出撃での不調を返す */
  settle(plan: Plan): { hungry: boolean; thirsty: boolean } {
    const { save } = this;
    const by = (need: Need): Pay => plan.lines.find((l) => l.need === need)?.pay ?? "free";
    save.credits -= plan.total;
    if (by("food") === "stock") save.supplies.food--;
    if (by("water") === "stock") save.supplies.water--;
    save.arrears.power = by("power") === "free";
    if (plan.rentLent) save.debt += plan.rent;
    return { hungry: by("food") === "free", thirsty: by("water") === "free" };
  }

  /** 設備・武器・不調を反映した主人公の性能 */
  tune(base: PlayerTuning, state: { hungry: boolean; thirsty: boolean } | null): PlayerTuning {
    const { penalty, weapon } = this.eco;
    const hp = base.hpMax + this.effect("fac_bed");
    return {
      ...base,
      hpMax: Math.round(hp * (state?.hungry ? 1 - penalty.hungryHp : 1)),
      staminaMax: Math.round(base.staminaMax * (state?.thirsty ? 1 - penalty.thirstyStamina : 1)),
      power: base.power + this.weaponLevel * weapon.powerPerLevel,
      bagSize: this.bagSize(base.bagSize),
    };
  }
}
