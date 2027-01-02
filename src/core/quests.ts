import { Rng } from "./rng";
import { reached } from "./region";
import type { SaveData } from "./save/schema";

export type Client = "op" | "col" | "brk";
/** 依頼の中身。items は届ける品、foe は倒す敵、room は行く部屋、found は見つけて報告する遺物で、どれか1つを持つ */
export interface QuestDef {
  from: Client;
  /** 受けられるようになる信用（これまでに達成した数） */
  trust: number;
  /** そのエリアへ行くまで並ばない */
  area?: string;
  /** 1度きりの依頼。期限がなく、達成するまで並び続ける */
  once?: boolean;
  /** 受けた日から数えた期限 */
  days?: number;
  items?: Record<string, number>;
  foe?: string; n?: number;
  room?: string;
  /** 遺物の記録。依頼としては並ばず、見つけたときに報告だけが残る */
  found?: string;
  reward: { credits: number; items?: Record<string, number> };
}
export interface QuestData { max: number; /** 1日に並ぶ、くり返しの依頼の数 */ daily: Partial<Record<Client, number>>; /** 決まった日にだけ拠点へ来る依頼人。その日しか、依頼を受けられない */ visit?: { from: Client; every: number; area: string }; list: Record<string, QuestDef> }
/** 倒した数や届けた数の、目標に対する進み */
export interface Step { kind: "item" | "foe" | "room" | "found"; id: string; have: number; n: number }

const TRUST = "trust", TAKEN = "quest:";

/** 受けた依頼の帳簿。進みと期限をセーブに書く。品の受け渡しは Hub がする */
export class QuestLog {
  constructor(private readonly save: SaveData, readonly data: QuestData) {}

  /** 受けている依頼。知らない依頼は出さないが、セーブからは消さない */
  get active(): SaveData["quests"]["active"] {
    return this.save.quests.active.filter((q) => q.id in this.data.list);
  }

  get trust(): number {
    return Number(this.save.world.flags[TRUST]) || 0;
  }

  /** 受けている依頼の数。遺物の報告は数えない */
  get taken(): number {
    return this.active.filter((q) => !this.data.list[q.id]?.found).length;
  }

  get full(): boolean {
    return this.taken >= this.data.max;
  }

  /** 拠点を訪ねてくる依頼人が来るまでの日数。今日なら0、まだ来ないなら null */
  get visitIn(): number | null {
    const { visit } = this.data;
    return visit && reached(this.save, visit.area) ? (visit.every - (this.save.day % visit.every)) % visit.every : null;
  }

  /** 今日受けられる依頼。日付で決まり、開き直しても変わらない。受けた物や済ませた物の穴は、その日は埋めない。guest なら、訪ねてきた人の依頼 */
  offers(guest = false): string[] {
    const { day, quests, world } = this.save, { list, daily } = this.data;
    const open = Object.keys(list).filter((id) => !list[id]?.found && (list[id]?.trust ?? 0) <= this.trust && reached(this.save, list[id]?.area));
    const rng = new Rng(day * 6151 + 29), left = { ...daily }, { visit } = this.data;
    if (guest && this.visitIn !== 0) return [];
    const pool = Object.keys(list).filter((id) => !list[id]?.once && reached(this.save, list[id]?.area)), today: string[] = [];
    while (pool.length) { // 信用が上がっても並びが入れ替わらないよう、行けるエリアの全部を並べてから選ぶ
      const [id = ""] = pool.splice(rng.int(0, pool.length - 1), 1), from = list[id]?.from ?? "op";
      const room = left[from] ?? 0;
      if (!open.includes(id) || room <= 0) continue;
      left[from] = room - 1;
      today.push(id);
    }
    return [...open.filter((id) => list[id]?.once && !quests.done.includes(id)), ...today]
      .filter((id) => (list[id]?.from === visit?.from) === guest && !quests.active.some((q) => q.id === id) && world.flags[TAKEN + id] !== day);
  }

  accept(id: string): boolean {
    const def = this.data.list[id];
    if (!def || this.full || !this.offers(def.from === this.data.visit?.from).includes(id)) return false;
    const beaten = def.foe !== undefined && this.save.world.bosses.includes(def.foe); // もう倒したボスは、報告だけで済む
    this.save.quests.active.push({ id, progress: beaten ? def.n ?? 1 : 0, dueDay: def.days ? this.save.day + def.days : 0 });
    return true;
  }

  abandon(id: string): void {
    this.save.quests.active = this.save.quests.active.filter((q) => q.id !== id);
  }

  /** 目標ごとの進み。count は、品を今いくつ持っているか */
  steps(id: string, count: (item: string) => number): Step[] {
    const def = this.data.list[id], progress = this.active.find((q) => q.id === id)?.progress ?? 0;
    if (def?.items) return Object.entries(def.items).map(([item, n]) => ({ kind: "item", id: item, have: Math.min(n, count(item)), n }));
    if (def?.foe) return [{ kind: "foe", id: def.foe, have: Math.min(def.n ?? 1, progress), n: def.n ?? 1 }];
    if (def?.found) return [{ kind: "found", id: def.found, have: Math.min(1, progress), n: 1 }];
    return [{ kind: "room", id: def?.room ?? "", have: Math.min(1, progress), n: 1 }];
  }

  ready(id: string, count: (item: string) => number): boolean {
    return this.active.some((q) => q.id === id) && this.steps(id, count).every((s) => s.have >= s.n);
  }

  /** 受けている依頼で届ける品の数 */
  needed(item: string): number {
    return this.active.reduce((n, q) => n + (this.data.list[q.id]?.items?.[item] ?? 0), 0);
  }

  /** 敵を倒した、部屋に入った。進んだ依頼を返す */
  note(kind: "foe" | "room", id: string): { id: string; have: number; n: number }[] {
    return this.active.flatMap((q) => {
      const def = this.data.list[q.id], n = kind === "foe" ? def?.n ?? 1 : 1;
      if (def?.[kind] !== id || q.progress >= n) return [];
      q.progress++;
      return [{ id: q.id, have: q.progress, n }];
    });
  }

  /** 遺物を見つけた。拠点で報告することとして、帳簿に残す。受けられる数には数えない */
  discover(note: string): string | null {
    const id = Object.keys(this.data.list).find((k) => this.data.list[k]?.found === note);
    if (!id || this.save.quests.done.includes(id) || this.active.some((q) => q.id === id)) return null;
    this.save.quests.active.push({ id, progress: 1, dueDay: 0 });
    return id;
  }

  /** 期限を過ぎた依頼を外し、その一覧を返す。達成していれば、遅れても報告できる */
  lapse(count: (item: string) => number): string[] {
    const late = this.active.filter((q) => q.dueDay > 0 && this.save.day > q.dueDay && !this.ready(q.id, count)).map((q) => q.id);
    for (const id of late) this.abandon(id);
    return late;
  }

  /** 達成を記録する */
  close(id: string): void {
    this.abandon(id);
    const { flags } = this.save.world;
    flags[TRUST] = this.trust + 1;
    flags[TAKEN + id] = this.save.day;
    if (this.data.list[id]?.once) this.save.quests.done.push(id);
  }
}
