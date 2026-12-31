import type { SaveData } from "./schema";
import { decode, encode } from "./codec";

export interface KeyValue {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type LoadResult =
  | { status: "empty" }
  | { status: "ok"; data: SaveData; savedAt: string; recovered: boolean }
  | { status: "broken" }
  /** 新しい版のアプリで作られたセーブ。上書きしてはいけない */
  | { status: "future" };

export type WriteResult = "ok" | "failed" | "locked";

/** 1枠につき2世代を交互に書く。書き込みに失敗しても、直前のセーブは残る。 */
export class SaveStore {
  constructor(
    private readonly kv: KeyValue,
    private readonly appVersion: string,
    private readonly now: () => string,
    private readonly prefix = "kyokaigai",
  ) {}

  private keys(slot: string): [string, string] {
    return [`${this.prefix}:${slot}:a`, `${this.prefix}:${slot}:b`];
  }

  private read(slot: string) {
    return this.keys(slot).map((key) => {
      let text: string | null = null;
      try {
        text = this.kv.getItem(key);
      } catch {
        // 保存領域が使えない環境。空として扱う
      }
      return { key, result: text === null ? null : decode(text) };
    });
  }

  load(slot: string): LoadResult {
    const found = this.read(slot);
    if (found.some((f) => f.result && !f.result.ok && f.result.reason === "future")) return { status: "future" };
    const good = found.flatMap((f) => (f.result?.ok ? [f.result] : [])).sort((a, b) => b.seq - a.seq);
    const best = good[0];
    if (best) return { status: "ok", data: best.data, savedAt: best.savedAt, recovered: found.some((f) => f.result && !f.result.ok) };
    return { status: found.some((f) => f.result) ? "broken" : "empty" };
  }

  write(slot: string, data: SaveData): WriteResult {
    const found = this.read(slot);
    if (found.some((f) => f.result && !f.result.ok && f.result.reason === "future")) return "locked";
    const seqOf = (f: (typeof found)[number]): number => (f.result?.ok ? f.result.seq : -1);
    const [a, b] = found as [(typeof found)[number], (typeof found)[number]];
    const target = seqOf(a) <= seqOf(b) ? a : b;
    const text = encode(data, { appVersion: this.appVersion, savedAt: this.now(), seq: Math.max(seqOf(a), seqOf(b)) + 1 });
    try {
      this.kv.setItem(target.key, text);
      return this.kv.getItem(target.key) === text ? "ok" : "failed";
    } catch {
      return "failed";
    }
  }

  export(data: SaveData): string {
    return encode(data, { appVersion: this.appVersion, savedAt: this.now(), seq: 0 });
  }
}
