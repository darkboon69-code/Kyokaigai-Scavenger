import type { AccData } from "./accessory";
import { accBase, accNext, applyAccessories } from "./accessory";
import type { CraftData } from "./craft";
import { affixValue, applyAffixes, BODY_AFFIXES, roll } from "./craft";
import type { QuestData } from "./quests";
import { QuestLog } from "./quests";
import { reached } from "./region";
import { Rng } from "./rng";
import type { Affix, GearItem, SaveData } from "./save/schema";
import type { ItemDef } from "./sim/loot";
import type { MeleeDef, PlayerTuning, Rounds } from "./sim/world";

export interface Cost { credits: number; items: Record<string, number> }
export type FacilityId = "fac_bench" | "fac_bed" | "fac_pc" | "fac_locker" | "fac_stove" | "fac_lab" | "fac_fridge" | "fac_shower";
/** 料理の効き目。次の出撃だけ続く */
export interface Boost { hp?: number; stamina?: number; /** 攻撃力の上乗せの割合 */ power?: number; /** 水の中で遅くならない */ wade?: boolean; /** 毒の傷が減る割合 */ resist?: number }
/** 作れる料理。makes は倉庫に入る品、boost は出撃前に食べるもの。area があれば、そのエリアへ行くと、コンロの段階によらず作れる */
export interface Recipe { id: string; area?: string; icon: string; needs: Record<string, number>; makes?: { item: string; n: number }; boost?: Boost }
/** 解析の結果の1つ。w は出やすさ */
export interface Finding { item: string; n: number; w: number }
/** 出撃中の体の調子 */
export interface Body { hungry: boolean; thirsty: boolean; /** 食べた料理。なければ空 */ meal?: string; /** 電気を止めて出撃するか。なければ今の電気のとおり */ dark?: boolean }
export interface Economy {
  upkeep: { food: number; water: number; power: number; rent: number; rentDays: number };
  penalty: { hungryHp: number; thirstyStamina: number };
  /** 立て替えの上限。超える分は姉御が持つ */
  debtMax: number;
  /** 立て替えが残っている間、売値から返す割合 */
  repayRate: number;
  /** 無線で分かる「今日高く売れる品」の倍率 */
  hotRate: number;
  shop: { item: string; price: number }[];
  /** 弾の種類ごとの、拾う品、1箱の数と値段、作るときの数と材料 */
  ammo: Record<string, { item: string; pack: number; price: number; yield: number; items: Record<string, number> }>;
  /** 弾帯。上の段階を買うと、前の物と入れ替わる */
  pouches: { price: number; add: Rounds }[];
  bags: { price: number; add: number }[];
  /** 持っていると、from 段階目からのリュックが rate 倍の値段になる部品 */
  bagPart: { item: string; from: number; rate: number };
  /** 部屋の手入れ。2段階目から順に。area のエリアへ行くと頼める */
  rooms: { area: string; hp: number; stamina: number; cost: Cost }[];
  /** 簡易倉庫に入る数 */
  /** sendRate は、保管箱の品を本拠地へ送る代金の、売値に対する割合 */
  camp: { slots: number; sendRate: number };
  /** これから作れるようになる装備の材料。作れるようにしたら、ここから外す */
  later: Record<string, number>;
  /** 訪ねてくる買い手。未鑑定品と items を、もとの値の rate 倍で買う */
  broker: { rate: number; items: string[] };
  /** 備蓄に回せる品 */
  stock: Record<string, "food" | "water">;
  /** effect は段階ごとの効き目、next は次の段階への費用 */
  facilities: Record<FacilityId, { effect: number[]; next: Cost[] }>;
  /** stages は段階ごとの威力の倍率、next は段階ごとの強化の費用 */
  weapon: { powerPerLevel: number; stages: number[]; next: Cost[][] };
  armor: Record<string, ArmorDef>;
  craft: CraftData;
  /** 未鑑定品ごとの、中身の抽選表 */
  lab: Record<string, Finding[]>;
  /** コンロの段階が上がると、上から順に作れるようになる */
  recipes: Recipe[];
  accessories: AccData;
}

/** 銃の種類。blueprint があるものは、設計図を見つけて作業台で組み立てる */
export interface GunDef {
  art: string;
  blueprint?: string;
  build?: Cost;
  /** 武器の段階。書かなければ1 */
  stage?: number;
  /** いちばん上まで強化すると、作り替えられる銃 */
  evolve?: { to: string; cost: Cost };
  tune: Pick<PlayerTuning, "cal" | "power" | "fireRate" | "magazine" | "reloadSec" | "bulletRange" | "muzzleReach" | "muzzleRise"> & Partial<PlayerTuning>;
}

/** 防具。up は強化の費用、next は上の防具に仕立て直す費用 */
export interface ArmorDef { art: string; defense: number; perLevel: number; /** 回避で減るスタミナ。書かなければ、もとの値 */ dodgeCost?: number; up: Cost[]; next: { def: string; /** そのエリアへ行くまで、仕立て直せない */ area?: string; /** 仕立て直せる強化の段階。書かなければ、いちばん上 */ from?: number; cost: Cost } | null }
/** 防御の値から、減る傷の割合（%）を出す */
export const cutRate = (defense: number): number => Math.round(100 - 10000 / (100 + defense));

export const FACILITIES: FacilityId[] = ["fac_bench", "fac_bed", "fac_pc", "fac_locker", "fac_stove", "fac_lab", "fac_fridge", "fac_shower"];

export type Need = "food" | "water" | "power";
export type Pay = "stock" | "buy" | "free" | "meal" | "fridge";
export interface Line { need: Need; pay: Pay; cost: number; options: Pay[] }
export interface Plan { lines: Line[]; rent: number; rentLent: boolean; /** 借金に足す額。上限を超える分は姉御が持つ */ lend: number; total: number }

/** 拠点での売買・設備・支払い。セーブの中身を直接書き換える。 */
export class Hub {
  readonly quests: QuestLog;

  constructor(readonly save: SaveData, readonly eco: Economy, readonly items: Record<string, ItemDef>, readonly melees: Record<string, MeleeDef>, private readonly baseAmmo: Rounds = {}, readonly guns: Record<string, GunDef> = {}, quests: QuestData = { max: 0, daily: { op: 0, col: 0 }, list: {} }) {
    this.quests = new QuestLog(save, quests);
  }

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
    const pool = Object.keys(this.items).filter((id) => this.items[id]?.kind === "junk" && reached(this.save, this.items[id]?.area));
    return Array.from({ length: this.effect("fac_pc") }, () => pool.splice(rng.int(0, pool.length - 1), 1)[0] ?? "");
  }

  price(id: string): number {
    // 消耗品に売値の特性を付けると、買ってすぐ売るだけで増えてしまう
    const bonus = this.isMaterial(id) || this.items[id]?.kind === "bio" ? affixValue(this.affixes(), "afx_value") : 0;
    return Math.round((this.items[id]?.value ?? 0) * (this.hot().includes(id) ? this.eco.hotRate : 1) * (1 + bonus));
  }

  /** 奥のエリアの品は、まだ先の強化に使う分まで数える。めったに行けず、売ると集め直しが大変なため。エリア2に着いたら、手前のエリアの品も、服の分は数える */
  private ahead(id: string): number {
    const { eco, guns, save } = this;
    const sum = (list: Cost[]): number => list.reduce((n, c) => n + (c.items[id] ?? 0), 0);
    if (!this.items[id]?.area) return reached(save, "r2") ? sum(this.sewing()) : 0;
    const steps = Object.values(save.gear).filter((g) => guns[g.def]).map((g) => (eco.weapon.next[1] ?? []).slice((guns[g.def]?.stage ?? 1) === 2 ? g.level : 0));
    const builds = Object.keys(guns).filter((g) => !this.hasGun(g)).flatMap((g) => guns[g]?.build ?? []);
    const grow = Object.values(guns).flatMap((g) => (g.evolve && !this.hasGun(g.evolve.to) ? [g.evolve.cost] : [])), rooms = eco.rooms.slice(this.roomStage - 1).map((r) => r.cost);
    return Math.max(0, ...steps.map(sum)) + sum(builds) + sum(grow) + sum(rooms) + sum(this.sewing()) + (eco.later[id] ?? 0);
  }

  /** 次の設備と武器の強化と、受けている依頼に使う数 */
  needed(id: string): number {
    const costs = [...this.worn().map((a) => this.enhanceCost(a)), ...FACILITIES.map((f) => this.facilityCost(f)), this.weaponCost(), this.armorCost(), this.nextRoom?.cost ?? null, ...this.plans().map((g) => this.guns[g]?.build ?? null)];
    return Math.max(this.ahead(id), costs.reduce((n, c) => n + (c?.items[id] ?? 0), 0)) + this.quests.needed(id);
  }

  /** 拠点で毎日使う食料と水。まとめて売る対象から外し、1個ずつだけ売れる */
  isSupply(id: string): boolean {
    return id in this.eco.stock;
  }

  /** 廃品と旧時代品のうち、強化に使わない分。採れた物は料理に使うので入れない */
  spare(): [id: string, n: number][] {
    return Object.keys(this.save.storage.stacks)
      .filter((id) => this.isMaterial(id) && !this.isSupply(id))
      .map((id): [string, number] => [id, Math.max(0, this.count(id) - this.needed(id))])
      .filter(([, n]) => n > 0);
  }

  // ---- 闇ブローカー ----

  /** 今日、闇ブローカーが拠点に来ているか */
  get brokerHere(): boolean {
    return this.quests.visitIn === 0;
  }

  /** 闇ブローカーの買値。買わない品は0 */
  brokerPrice(id: string): number {
    const { rate, items } = this.eco.broker;
    return this.isUnknown(id) || items.includes(id) ? Math.round((this.items[id]?.value ?? 0) * rate) : 0;
  }

  /** 闇ブローカーに売る。姉御への立て替えは引かれない。受け取った額を返す */
  sellBroker(id: string, want: number): number {
    const n = Math.min(want, this.count(id)), gain = this.brokerHere ? n * this.brokerPrice(id) : 0;
    if (gain <= 0) return 0;
    this.add(id, -n);
    this.save.credits += gain;
    return gain;
  }

  sell(list: [id: string, n: number][]): { gain: number; repaid: number } {
    const total = list.reduce((sum, [id, n]) => sum + this.price(id) * n, 0);
    for (const [id, n] of list) this.add(id, -n);
    const repaid = Math.min(this.save.debt, Math.floor(total * this.eco.repayRate));
    this.save.debt -= repaid;
    this.save.credits += total - repaid;
    return { gain: total - repaid, repaid };
  }

  /** 立て替えを、残りと所持金の範囲で返す。返せた額を返す */
  repay(want: number): number {
    const n = Math.max(0, Math.min(Math.floor(want), this.save.debt, this.save.credits));
    this.save.debt -= n;
    this.save.credits -= n;
    return n;
  }

  buy(id: string): boolean {
    const price = this.eco.shop.find((s) => s.item === id)?.price;
    if (price === undefined || this.save.credits < price) return false;
    this.save.credits -= price;
    this.add(id, 1);
    return true;
  }

  // ---- 依頼 ----

  /** 依頼を報告して、品を渡し、報酬を受け取る */
  claim(id: string): boolean {
    const def = this.quests.data.list[id];
    if (!def || !this.quests.ready(id, (item) => this.count(item))) return false;
    for (const [item, n] of Object.entries(def.items ?? {})) this.add(item, -n);
    for (const [item, n] of Object.entries(def.reward.items ?? {})) this.add(item, n);
    this.save.credits += def.reward.credits;
    this.quests.close(id);
    return true;
  }

  // ---- 弾薬と近接武器（簡易拠点でも同じ処理を使う） ----

  /** 持っている銃で使う弾の種類 */
  cals(): string[] {
    const used = this.owned().map(([, id]) => this.guns[id]?.tune.cal);
    return Object.keys(this.eco.ammo).filter((cal) => used.includes(cal));
  }

  rounds(cal: string): number {
    return this.save.ammo[cal] ?? 0;
  }

  ammoMax(cal: string, pouch = this.save.equipment.pouch): number {
    return (this.baseAmmo[cal] ?? 0) + (this.eco.pouches[pouch - 1]?.add[cal] ?? 0);
  }

  ammoRoom(cal: string): number {
    return Math.max(0, this.ammoMax(cal) - this.rounds(cal));
  }

  private ammoOf(cal: string): Economy["ammo"][string] {
    const a = this.eco.ammo[cal];
    if (!a) throw new Error(`弾の種類がありません: ${cal}`);
    return a;
  }

  /** n発の値段。端数は切り上げ */
  ammoPrice(cal: string, n: number): number {
    const { price, pack } = this.ammoOf(cal);
    return Math.ceil((n * price) / pack);
  }

  /** 上限と所持金の範囲で買い、買えた数を返す */
  buyAmmo(cal: string, want: number): number {
    const { price, pack } = this.ammoOf(cal);
    const n = Math.min(want, this.ammoRoom(cal), Math.floor((this.save.credits * pack) / price));
    if (n <= 0) return 0;
    this.save.credits -= this.ammoPrice(cal, n);
    this.save.ammo[cal] = this.rounds(cal) + n;
    return n;
  }

  /** 作った弾があふれるときは作らない */
  craftAmmo(cal: string): boolean {
    const { items, yield: n } = this.ammoOf(cal);
    if (this.ammoRoom(cal) < n || !this.affordable({ credits: 0, items })) return false;
    this.spend({ credits: 0, items });
    this.save.ammo[cal] = this.rounds(cal) + n;
    return true;
  }

  buyPouch(): boolean {
    const next = this.eco.pouches[this.save.equipment.pouch];
    if (!next || this.save.credits < next.price) return false;
    this.save.credits -= next.price;
    this.save.equipment.pouch++;
    return true;
  }

  /** 次のリュックの値段。部品があれば安い。もう上がなければ null */
  get bagPrice(): number | null {
    const level = this.save.equipment.bag + 1;
    return level > this.eco.bags.length ? null : this.bagCost(level, this.save.blueprints.includes(this.eco.bagPart.item));
  }

  private bagCost(level: number, part: boolean): number {
    const { from, rate } = this.eco.bagPart;
    return Math.round((this.eco.bags[level - 1]?.price ?? 0) * (part && level >= from ? rate : 1));
  }

  /** 背負子の部品を見つけた。もう買ってある分は、差額を返す。返した額を返す */
  foundBagPart(): number {
    const { blueprints, equipment } = this.save, { item } = this.eco.bagPart;
    if (blueprints.includes(item)) return 0;
    blueprints.push(item);
    const back = this.eco.bags.slice(0, equipment.bag).reduce((n, _, i) => n + this.bagCost(i + 1, false) - this.bagCost(i + 1, true), 0);
    this.save.credits += back;
    return back;
  }

  // ---- 部屋の手入れ ----

  /** 部屋の段階。1が、雨漏りする最初の部屋 */
  get roomStage(): number {
    return 1 + Math.max(0, Math.min(this.eco.rooms.length, Number(this.save.world.flags.room ?? 0)));
  }

  /** 次の手入れ。まだ頼めないか、もう終わっていれば null */
  get nextRoom(): Economy["rooms"][number] | null {
    const next = this.eco.rooms[this.roomStage - 1];
    return next && reached(this.save, next.area) ? next : null;
  }

  improveRoom(): boolean {
    const next = this.nextRoom;
    if (!next || !this.affordable(next.cost)) return false;
    this.spend(next.cost);
    this.save.world.flags.room = this.roomStage;
    return true;
  }

  /** 部屋の手入れで増えた、体の強さ */
  private homely(key: "hp" | "stamina"): number {
    return this.eco.rooms.slice(0, this.roomStage - 1).reduce((n, r) => n + r[key], 0);
  }

  buyBag(): boolean {
    const price = this.bagPrice;
    if (price === null || this.save.credits < price) return false;
    this.save.credits -= price;
    this.save.equipment.bag++;
    return true;
  }

  /** 持っていれば装備し、なければ買って装備する */
  takeMelee(id: string): boolean {
    const def = this.melees[id];
    if (!def) return false;
    if (!this.save.melees.includes(id)) {
      if (this.save.credits < def.price) return false;
      this.save.credits -= def.price;
      this.save.melees.push(id);
    }
    this.save.equipment.melee = id;
    return true;
  }

  // ---- 生活小物 ----

  /** 買って、部屋に飾る。1つずつしか買えない */
  buyGood(id: string, price: number): boolean {
    if (this.save.goods.includes(id) || this.save.credits < price) return false;
    this.save.credits -= price;
    this.save.goods.push(id);
    return true;
  }

  /** 部屋に飾ってあるか */
  shown(id: string): boolean {
    return this.save.goods.includes(id) && !this.save.goodsAway.includes(id);
  }

  /** 飾る、しまうを切り替える */
  toggleGood(id: string): void {
    const { goods, goodsAway } = this.save;
    if (goods.includes(id)) this.save.goodsAway = goodsAway.includes(id) ? goodsAway.filter((g) => g !== id) : [...goodsAway, id];
  }

  // ---- アクセサリー ----

  get accSlots(): number {
    return Math.max(1, Math.min(this.eco.accessories.slots.length + 1, this.save.accessorySlots));
  }

  isAccessory(id: string): boolean {
    return accBase(id) in this.eco.accessories.defs;
  }

  /** 着けている品。着けた順 */
  worn(): string[] {
    return this.save.equipment.accessories.filter((id): id is string => id !== null && this.isAccessory(id)).slice(0, this.accSlots);
  }

  private dress(list: string[]): void {
    this.save.equipment.accessories = [0, 1, 2].map((i) => list[i] ?? null);
  }

  /** これを着けると外れる品。同じ種類は重ねられず、枠が埋まっていれば先に着けた物から外れる */
  displaced(id: string): string | null {
    const worn = this.worn();
    return worn.find((w) => accBase(w) === accBase(id)) ?? (worn.length >= this.accSlots ? worn[0] ?? null : null);
  }

  /** 外した品をしまえるか。give は代わりに着ける品。拠点の倉庫は無制限 */
  canStow(_give: string | null, _size: number): boolean {
    return true;
  }

  /** 着ける。外れた品は倉庫（簡易拠点では荷物）に戻る */
  wear(id: string, size = Infinity): boolean {
    const off = this.displaced(id);
    if (!this.isAccessory(id) || this.count(id) < 1 || (off && !this.canStow(id, size))) return false;
    this.add(id, -1);
    if (off) this.add(off, 1);
    this.dress([...this.worn().filter((w) => w !== off), id]);
    return true;
  }

  takeOff(id: string, size = Infinity): boolean {
    if (!this.worn().includes(id) || !this.canStow(null, size)) return false;
    this.add(id, 1);
    this.dress(this.worn().filter((w) => w !== id));
    return true;
  }

  enhanceCost(id: string): Cost | null {
    return accNext(id) ? this.eco.accessories.next[Number(accNext(id)?.slice(-1)) - 1] ?? null : null;
  }

  /** 1段階強くする。着けている物は、着けたまま強くなる */
  enhance(id: string): boolean {
    const cost = this.enhanceCost(id), next = accNext(id), worn = this.worn();
    if (!next || !this.isAccessory(id) || !(worn.includes(id) || this.count(id) > 0) || !this.affordable(cost)) return false;
    this.spend(cost);
    if (worn.includes(id)) this.dress(worn.map((w) => (w === id ? next : w)));
    else {
      this.add(id, -1);
      this.add(next, 1);
    }
    return true;
  }

  /** 次の枠の値段。最大なら null */
  get slotPrice(): number | null {
    return this.eco.accessories.slots[this.accSlots - 1] ?? null;
  }

  buySlot(): boolean {
    const price = this.slotPrice;
    if (price === null || this.save.credits < price) return false;
    this.save.credits -= price;
    this.save.accessorySlots = this.accSlots + 1;
    return true;
  }

  // ---- 荷造り ----

  /** 持てる数。リュックの段階とロッカーの分を足す */
  bagSize(base: number, level = this.save.equipment.bag): number {
    return base + (this.eco.bags[level - 1]?.add ?? 0) + this.effect("fac_locker");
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

  get gun(): GearItem | undefined {
    return this.save.gear[this.save.equipment.weapon];
  }

  /** 持っている銃。[装備の番号, 銃の種類] */
  owned(): [key: string, def: string][] {
    return Object.entries(this.save.gear).filter(([, g]) => g.def in this.guns).map(([key, g]) => [key, g.def]);
  }

  /** 設計図があり、まだ組み立てていない銃 */
  plans(): string[] {
    return Object.entries(this.guns).filter(([id, g]) => g.blueprint && this.save.blueprints.includes(g.blueprint) && !this.hasGun(id)).map(([id]) => id);
  }

  /** その銃か、作り替えた後の銃を持っているか */
  private hasGun(id: string): boolean {
    const next = this.guns[id]?.evolve?.to;
    return this.owned().some(([, def]) => def === id) || (next !== undefined && this.hasGun(next));
  }

  /** 設計図から組み立てて、そのまま装備する */
  assemble(id: string): boolean {
    const cost = this.guns[id]?.build ?? null;
    if (!this.plans().includes(id) || !this.affordable(cost)) return false;
    this.spend(cost);
    let n = 1;
    while (`g${n}` in this.save.gear) n++;
    this.save.gear[`g${n}`] = { def: id, level: 0, rarity: 0, affixes: [], pity: 0, pending: null };
    // 組み上がったらすぐ撃てるよう、1回の装填分の弾を付ける
    const { cal, magazine } = (this.guns[id] as GunDef).tune;
    this.save.ammo[cal] = this.rounds(cal) + Math.min(magazine, this.ammoRoom(cal));
    return this.takeGun(`g${n}`);
  }

  /** 手に持つ。2丁目が空いているか、2丁目の銃を選んだなら、今の銃が2丁目になる */
  takeGun(key: string): boolean {
    const eq = this.save.equipment;
    if (!this.owned().some(([k]) => k === key)) return false;
    if (key !== eq.weapon && (eq.weapon2 === "" || eq.weapon2 === key)) eq.weapon2 = eq.weapon;
    eq.weapon = key;
    return true;
  }

  /** 持っていく銃の特性。体と売値に効くものは、2丁のうち高いほうがいつも働く */
  private affixes(key = this.save.equipment.weapon): Affix[] {
    const { gear, equipment } = this.save, own = gear[key]?.affixes ?? [];
    const both = [equipment.weapon, equipment.weapon2].flatMap((k) => gear[k]?.affixes ?? []);
    const body = BODY_AFFIXES.map((id) => ({ id, value: Math.max(0, ...both.filter((a) => a.id === id).map((a) => a.value)) })).filter((a) => a.value > 0);
    return [...own.filter((a) => !BODY_AFFIXES.includes(a.id)), ...body];
  }

  get weaponLevel(): number {
    return this.gun?.level ?? 0;
  }

  private get gunSteps(): Cost[] {
    return this.eco.weapon.next[(this.guns[this.gun?.def ?? ""]?.stage ?? 1) - 1] ?? [];
  }

  /** 手の銃を作り替えられる先と、それに要る強化の段階。なければ null */
  get growth(): { to: string; level: number } | null {
    const next = this.guns[this.gun?.def ?? ""]?.evolve;
    return next ? { to: next.to, level: this.gunSteps.length } : null;
  }

  /** いま作り替えられるなら、次の銃のID */
  get nextGun(): string | null {
    return this.growth && this.weaponLevel >= this.growth.level ? this.growth.to : null;
  }

  /** 次の強化か作り替えの費用。終わりなら null */
  weaponCost(): Cost | null {
    return this.gunSteps[this.weaponLevel] ?? (this.nextGun ? this.guns[this.gun?.def ?? ""]?.evolve?.cost ?? null : null);
  }

  /** 作業台の段階が、武器を強化できる上限を決める */
  get weaponCapped(): boolean {
    return !this.nextGun && this.weaponLevel >= this.effect("fac_bench");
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
    const gear = this.gun, made = this.nextGun;
    if (!gear || this.weaponCapped || !this.affordable(cost)) return false;
    this.spend(cost);
    if (made) Object.assign(gear, { def: made, level: 0 }); // 等級・特性・決めていない再構築は引き継ぐ
    else gear.level++;
    return true;
  }

  // ---- 防具 ----

  get armor(): { id: string; level: number; def: ArmorDef } {
    const gear = this.save.gear[this.save.equipment.armor], id = gear && gear.def in this.eco.armor ? gear.def : "arm_0";
    return { id, level: gear?.level ?? 0, def: this.eco.armor[id] ?? { art: "", defense: 0, perLevel: 0, up: [], next: null } };
  }

  /** 仕立て直せるなら、次の防具のID */
  get nextArmor(): string | null {
    const { level, def } = this.armor;
    return level >= (def.next?.from ?? def.up.length) && reached(this.save, def.next?.area) ? def.next?.def ?? null : null;
  }

  /** 次の強化か仕立て直しの費用。終わりなら null */
  armorCost(): Cost | null {
    const { level, def } = this.armor;
    return (this.nextArmor ? def.next?.cost : def.up[level]) ?? null;
  }

  /** 次の服に着くまでの費用すべて。今の服の残りの強化と、仕立て直し */
  private sewing(): Cost[] {
    const { level, def } = this.armor, next = reached(this.save, def.next?.area) ? def.next : null;
    return [...def.up.slice(level, next ? next.from ?? def.up.length : def.up.length), ...(next ? [next.cost] : [])];
  }

  /** 強化の上限は、武器と同じく作業台の段階で決まる */
  get armorCapped(): boolean {
    return !this.nextArmor && this.armor.level >= this.effect("fac_bench");
  }

  /** 服だけの防御。next なら、次の段階での値 */
  armorDefense(next = false): number {
    const { level, def } = this.armor, made = next && this.nextArmor ? this.eco.armor[this.nextArmor] : undefined;
    return made ? made.defense : def.defense + def.perLevel * Math.min(def.up.length, level + (next ? 1 : 0));
  }

  improveArmor(): boolean {
    const cost = this.armorCost(), gear = this.save.gear[this.save.equipment.armor], made = this.nextArmor;
    if (!gear || this.armorCapped || !this.affordable(cost)) return false;
    this.spend(cost);
    if (made) Object.assign(gear, { def: made, level: 0 });
    else gear.level++;
    return true;
  }

  // ---- 再構築 ----

  /** 再構築に入れられるのは、廃品と旧時代品 */
  isMaterial(id: string): boolean {
    const kind = this.items[id]?.kind;
    return kind === "junk" || kind === "relic";
  }

  score(list: string[]): number {
    return list.reduce((n, id) => n + (this.items[id]?.rarity ?? 0), 0);
  }

  /** 空いている枠を、強化に使わない品のうち安い物から埋める */
  fillCheap(list: string[]): string[] {
    const rest = this.spare().flatMap(([id, n]) => Array.from({ length: Math.max(0, n - list.filter((v) => v === id).length) }, () => id));
    rest.sort((a, b) => (this.items[a]?.value ?? 0) - (this.items[b]?.value ?? 0));
    return [...list, ...rest].slice(0, this.eco.craft.slots);
  }

  /** 素材を使って結果を出す。採用を決めるまで、次の再構築はできない */
  reforge(list: string[]): boolean {
    const { gun, save, eco } = this;
    if (!gun || gun.pending || list.length !== eco.craft.slots || !list.every((id) => this.isMaterial(id) && this.count(id) >= list.filter((v) => v === id).length)) return false;
    for (const id of list) this.add(id, -1);
    const rng = new Rng(save.rng.craft ?? 1);
    const { result, pity } = roll(eco.craft, this.score(list), gun.pity, rng);
    save.rng.craft = rng.state;
    gun.pity = pity;
    gun.pending = result;
    return true;
  }

  /** 結果を採用するか、今のままにするか */
  settleReforge(adopt: boolean): void {
    const { gun } = this;
    if (!gun?.pending) return;
    if (adopt) Object.assign(gun, gun.pending);
    gun.pending = null;
  }

  // ---- 解析 ----

  isUnknown(id: string): boolean {
    return id in this.eco.lab;
  }

  /** 今日あと何回調べられるか。電気が止まると0 */
  get scansLeft(): number {
    const { lab, day, arrears } = this.save;
    return arrears.power ? 0 : Math.max(0, this.effect("fac_lab") - (lab.day === day ? lab.used : 0));
  }

  /** 中身の種類ごとの確率（%） */
  scanOdds(id: string): [kind: ItemDef["kind"], rate: number][] {
    const list = this.eco.lab[id] ?? [], all = list.reduce((n, f) => n + f.w, 0), sum = new Map<ItemDef["kind"], number>();
    for (const f of list) {
      const kind = this.items[f.item]?.kind ?? "junk";
      sum.set(kind, (sum.get(kind) ?? 0) + (f.w * 100) / all);
    }
    return [...sum];
  }

  /** 未鑑定品を1つ調べて、中身を倉庫に入れる。結果はその場で決まり、開き直しても変わらない */
  scan(id: string): Finding | null {
    const { save } = this, list = this.eco.lab[id];
    if (!list || this.scansLeft <= 0 || this.count(id) < 1) return null;
    const rng = new Rng(save.rng.lab ?? ((save.rng.loot ?? 1) ^ 0x5bd1e995) >>> 0);
    let left = rng.next() * list.reduce((n, f) => n + f.w, 0);
    const got = list.find((f) => (left -= f.w) < 0) ?? list.at(-1);
    if (!got) return null;
    save.rng.lab = rng.state;
    save.lab = { day: save.day, used: (save.lab.day === save.day ? save.lab.used : 0) + 1 };
    this.add(id, -1);
    this.add(got.item, got.n);
    return got;
  }

  // ---- 料理 ----

  /** 今の段階で作れる料理と、次の段階で増える料理 */
  recipes(): { known: Recipe[]; next: Recipe | null } {
    const n = this.effect("fac_stove");
    const base = this.eco.recipes.filter((r) => !r.area);
    return { known: [...base.slice(0, n), ...this.eco.recipes.filter((r) => r.area && reached(this.save, r.area))], next: base[n] ?? null };
  }

  /** 料理に使える数。倉庫の分に、備蓄を足す */
  larder(id: string): number {
    const kind = this.eco.stock[id];
    return this.count(id) + (kind ? this.save.supplies[kind] : 0);
  }

  canCook(r: Recipe): boolean {
    return this.recipes().known.includes(r) && !(r.boost && this.save.meal) && Object.entries(r.needs).every(([id, n]) => this.larder(id) >= n);
  }

  /** 材料は倉庫から先に使い、足りない分を備蓄から出す */
  cook(r: Recipe): boolean {
    if (!this.canCook(r)) return false;
    for (const [id, n] of Object.entries(r.needs)) {
      const own = Math.min(n, this.count(id)), kind = this.eco.stock[id];
      if (own) this.add(id, -own);
      if (kind) this.save.supplies[kind] -= n - own;
    }
    if (r.makes) this.add(r.makes.item, r.makes.n);
    if (r.boost) {
      this.save.meal = r.id;
      for (let i = this.leftovers().length; i < this.fridgeRoom; i++) this.save.fridge.push(r.id);
    }
    return true;
  }

  // ---- 冷蔵庫 ----

  /** 作り置きが入る数。電気が止まっている間は使えない */
  get fridgeRoom(): number {
    return this.save.arrears.power ? 0 : this.effect("fac_fridge");
  }

  /** いま食べられる作り置き。知らない料理は出さない */
  leftovers(): string[] {
    return this.fridgeRoom ? this.save.fridge.filter((id) => this.eco.recipes.some((r) => r.id === id && r.boost)) : [];
  }

  /** 作り置きを今日の食事にする */
  eatLeftover(id: string): boolean {
    if (this.save.meal || !this.leftovers().includes(id)) return false;
    this.save.fridge.splice(this.save.fridge.indexOf(id), 1);
    this.save.meal = id;
    return true;
  }

  // ---- 出撃前の支払い ----

  /** 選んだ払い方を、食料→水→電気の順に割り当てる。払えない分は無料の手段に落とす */
  plan(want: Partial<Record<Need, Pay>> = {}): Plan {
    const { save, eco } = this;
    let left = save.credits;
    const lines = (["food", "water", "power"] as const).map((need): Line => {
      if (need === "food" && save.meal) return { need, pay: "meal", cost: 0, options: ["meal"] }; // 料理がその日の食事になる
      const cost = eco.upkeep[need];
      const options: Pay[] = [];
      if (need === "food" && this.leftovers().length) options.push("fridge");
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
    const lend = rentLent ? Math.max(0, Math.min(rent, eco.debtMax - save.debt)) : 0;
    return { lines, rent, rentLent, lend, total: save.credits - left + (rentLent ? 0 : rent) };
  }

  /** 支払いを済ませ、この出撃での不調を返す */
  settle(plan: Plan): Required<Omit<Body, "dark">> {
    const { save } = this;
    const by = (need: Need): Pay => plan.lines.find((l) => l.need === need)?.pay ?? "free";
    save.credits -= plan.total;
    if (by("food") === "fridge") this.eatLeftover(this.leftovers()[0] ?? "");
    const { meal } = save;
    if (by("food") === "stock") save.supplies.food--;
    if (by("water") === "stock") save.supplies.water--;
    save.arrears.power = by("power") === "free";
    save.debt += plan.lend;
    save.meal = "";
    return { hungry: by("food") === "free", thirsty: by("water") === "free", meal };
  }

  /** 設備・武器・特性・不調を反映した主人公の性能 */
  tune(raw: PlayerTuning, state: Body | null, key = this.save.equipment.weapon): PlayerTuning {
    const { penalty, weapon } = this.eco;
    const { guns, save } = this, level = save.gear[key]?.level ?? 0, def = guns[save.gear[key]?.def ?? ""];
    // 強化の伸びは、どの銃でも同じ割合。近接は、いちばん育てた銃に合わせる
    const lift = (n: number): number => 1 + (n * weapon.powerPerLevel) / raw.power;
    const best = Math.max(lift(this.weaponLevel), ...this.owned().map(([k, id]) => (weapon.stages[(guns[id]?.stage ?? 1) - 1] ?? 1) * lift(save.gear[k]?.level ?? 0)));
    const base = applyAccessories(applyAffixes({ ...raw, defense: raw.defense + this.armorDefense(), suitArt: this.armor.def.art, dodgeCost: this.armor.def.dodgeCost ?? raw.dodgeCost, ...def?.tune, ...(def ? { gunArt: def.art, gunKey: key } : {}), power: (def?.tune.power ?? raw.power) * lift(level), basePower: raw.power * best }, this.affixes(key)), this.eco.accessories, this.worn());
    const meal = this.eco.recipes.find((r) => r.id === state?.meal)?.boost ?? {}, strong = 1 + (meal.power ?? 0);
    const wash = state?.dark ?? save.arrears.power ? 0 : this.effect("fac_shower");
    const hp = base.hpMax + this.effect("fac_bed") + this.homely("hp") + (meal.hp ?? 0);
    return {
      ...base,
      power: base.power * strong,
      basePower: (base.basePower ?? base.power) * strong,
      hpMax: Math.round(hp * (state?.hungry ? 1 - penalty.hungryHp : 1)),
      staminaMax: Math.round((base.staminaMax + wash + this.homely("stamina") + (meal.stamina ?? 0)) * (state?.thirsty ? 1 - penalty.thirstyStamina : 1)),
      wade: meal.wade ?? false,
      resist: meal.resist ?? 0,
      bagSize: this.bagSize(base.bagSize),
      bagLevel: this.save.equipment.bag,
      ammoMax: Object.fromEntries(Object.keys(this.eco.ammo).map((cal) => [cal, this.ammoMax(cal)])),
      ...(this.melees[this.save.equipment.melee] ? { melee: this.melees[this.save.equipment.melee] } : {}),
    };
  }

  /** 作り替えた後の、手の銃の威力 */
  grownPower(raw: PlayerTuning): number {
    const now = this.guns[this.gun?.def ?? ""], next = this.guns[this.growth?.to ?? ""];
    const lift = 1 + (this.weaponLevel * this.eco.weapon.powerPerLevel) / raw.power;
    return this.tune(raw, null).power * ((next?.tune.power ?? 0) / ((now?.tune.power ?? raw.power) * lift));
  }

  /** もう1丁を持ったときの性能。なければ null */
  tuneSecond(raw: PlayerTuning, state: Body | null): PlayerTuning | null {
    const { weapon2 } = this.save.equipment;
    return weapon2 ? this.tune(raw, state, weapon2) : null;
  }
}
