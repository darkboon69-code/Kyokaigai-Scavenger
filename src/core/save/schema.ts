export const SAVE_FORMAT = "kyokaigai-save";
export const SAVE_VERSION = 13;

export interface Affix { id: string; value: number }
/** 再構築の結果。等級と特性 */
export interface Roll { rarity: number; affixes: Affix[] }
/** pending は、採用するか決めていない再構築の結果。pity は逸品以上が出なかった回数 */
export interface GearItem extends Roll { def: string; level: number; pity: number; pending: Roll | null }

/** 部屋の状態。落ちている品と、倒した敵の番号 */
export interface RoomState { drops: { item: string; x: number; y: number }[]; dead: number[] }
/** 出撃中の中断データ。rooms にない部屋は、この出撃でまだ入っていない */
export interface RunState { room: string; x: number; y: number; hp: number; ammo: number; /** もう1丁に装填済みの弾 */ ammo2: number; bag: string[]; rooms: Record<string, RoomState>; hungry: boolean; thirsty: boolean; /** 出撃前に食べた料理。なければ空 */ meal: string; /** この出撃で、もう簡易拠点で休んだか */ rested: boolean; /** この出撃で、もう本拠地へ品を送ったか */ sent?: boolean }

const DROP = { item: "", x: 0, y: 0 };
const isRun = (v: unknown): boolean => sameShape(v, { room: "", x: 0, y: 0, hp: 0, ammo: 0, ammo2: 0, bag: [], hungry: false, thirsty: false, meal: "", rested: false })
  && (v as RunState).bag.every((id) => typeof id === "string")
  && isObj((v as RunState).rooms) && Object.values((v as RunState).rooms).every((r) => sameShape(r, { drops: [], dead: [] }) && r.drops.every((d) => sameShape(d, DROP)) && r.dead.every((n) => Number.isInteger(n)));

export interface SaveData {
  day: number;
  credits: number;
  debt: number;
  supplies: { food: number; water: number };
  arrears: { power: boolean };
  equipment: { /** 手に持つ銃 */ weapon: string; /** もう1丁の銃。なければ空 */ weapon2: string; armor: string; /** 着けているアクセサリーの品ID */ accessories: (string | null)[]; melee: string; /** 弾帯の段階。0は無し */ pouch: number; /** リュックの段階。0は最初のもの */ bag: number };
  /** 弾の種類ごとの総数。出撃中は装填済みの分も含む。ない種類は0 */
  ammo: Record<string, number>;
  /** 買った近接武器 */
  melees: string[];
  gear: Record<string, GearItem>;
  storage: { stacks: Record<string, number>; gear: string[] };
  /** 次の出撃に持っていく品 */
  pack: string[];
  /** 作って、まだ出撃していない料理。なければ空 */
  meal: string;
  /** 冷蔵庫の作り置き。料理のIDが古い順に並ぶ */
  fridge: string[];
  /** 解析機を最後に使った日と、その日の回数 */
  lab: { day: number; used: number };
  accessorySlots: number;
  facilities: Record<string, number>;
  /** 買った生活小物 */
  goods: string[];
  /** そのうち、飾らずにしまってある物 */
  goodsAway: string[];
  skills: string[];
  keyItems: string[];
  blueprints: string[];
  world: {
    gates: string[];
    camps: Record<string, { slots: number; items: string[] }>;
    bosses: string[];
    visitedRooms: string[];
    flags: Record<string, number | boolean | string>;
    bestDepth: number;
  };
  quests: { active: { id: string; progress: number; dueDay: number }[]; done: string[] };
  run: RunState | null;
  rng: Record<string, number>;
}

export function newSave(seed: number): SaveData {
  return {
    day: 1, credits: 500, debt: 0,
    supplies: { food: 1, water: 1 },
    arrears: { power: false },
    equipment: { weapon: "g1", weapon2: "", armor: "g2", accessories: [null, null, null], melee: "mel_pipe", pouch: 0, bag: 0 },
    ammo: { hg: 50, sg: 0 }, melees: ["mel_pipe"],
    gear: {
      g1: { def: "wpn_hg_1", level: 0, rarity: 0, affixes: [], pity: 0, pending: null },
      g2: { def: "arm_0", level: 0, rarity: 0, affixes: [], pity: 0, pending: null },
    },
    storage: { stacks: {}, gear: [] },
    pack: [],
    meal: "",
    fridge: [],
    lab: { day: 0, used: 0 },
    accessorySlots: 1,
    facilities: { fac_bench: 0, fac_bed: 0, fac_pc: 0, fac_locker: 0, fac_stove: 0, fac_lab: 0, fac_fridge: 0, fac_shower: 0 },
    goods: [], goodsAway: [], skills: [], keyItems: [], blueprints: [],
    world: { gates: [], camps: {}, bosses: [], visitedRooms: [], flags: {}, bestDepth: 0 },
    quests: { active: [], done: [] },
    run: null,
    rng: { loot: seed >>> 0, craft: (seed ^ 0x9e3779b9) >>> 0 },
  };
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** 見本と同じ形かを確かめる。知らない項目は消さずに残す。 */
function sameShape(v: unknown, sample: unknown): boolean {
  if (Array.isArray(sample)) return Array.isArray(v);
  if (isObj(sample)) return isObj(v) && Object.keys(sample).every((k) => sameShape(v[k], sample[k]));
  if (typeof sample === "number") return typeof v === "number" && Number.isFinite(v);
  return typeof v === typeof sample;
}

const isRoll = (v: unknown): boolean => sameShape(v, { rarity: 0, affixes: [] }) && [0, 1, 2, 3, 4].includes((v as Roll).rarity) && (v as Roll).affixes.every((a) => sameShape(a, { id: "", value: 0 }));
const isGear = (v: unknown): boolean => sameShape(v, { def: "", level: 0, pity: 0 }) && isRoll(v) && ((v as GearItem).pending === null || isRoll((v as GearItem).pending));

export function isSaveData(v: unknown): v is SaveData {
  const { run: _run, gear: _gear, facilities: _fac, rng: _rng, ...sample } = newSave(0);
  if (!isObj(v) || !sameShape(v, sample)) return false;
  if (!isObj(v.gear) || !isObj(v.facilities) || !isObj(v.rng)) return false;
  if (!Object.values(v.gear).every(isGear)) return false;
  const eq = v.equipment;
  if (!isObj(eq) || !((eq.weapon as string) in v.gear) || !((eq.armor as string) in v.gear)) return false;
  if (eq.weapon2 !== "" && (eq.weapon2 === eq.weapon || !((eq.weapon2 as string) in v.gear))) return false;
  if (!(eq.accessories as unknown[]).every((id) => id === null || typeof id === "string")) return false;
  if (!Object.values(v.ammo as object).every((n) => Number.isInteger(n) && n >= 0) || !(v.melees as unknown[]).includes((eq as { melee: string }).melee)) return false;
  const texts = (list: unknown): boolean => Array.isArray(list) && list.every((id) => typeof id === "string");
  if (!texts(v.skills) || !texts(v.goods) || !texts(v.goodsAway) || !texts(v.fridge) || !texts(v.blueprints) || !Object.values((v.world as SaveData["world"]).camps).every((c) => sameShape(c, { slots: 0, items: [] }) && texts(c.items))) return false;
  const { active, done } = v.quests as SaveData["quests"];
  if (!texts(done) || !active.every((q) => sameShape(q, { id: "", progress: 0, dueDay: 0 }))) return false;
  if (!(v.pack as unknown[]).every((id) => typeof id === "string")) return false;
  if (!Object.values((v.storage as SaveData["storage"]).stacks).every((n) => Number.isInteger(n) && n >= 0)) return false;
  return v.run === null || isRun(v.run);
}
