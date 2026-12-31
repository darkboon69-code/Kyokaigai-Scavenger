import type { KeyValue } from "../core/save/store";

/** 保存領域が使えない環境でも止まらないよう、包んで渡す。 */
export function openStorage(): { kv: KeyValue; ok: boolean } {
  try {
    const kv = window.localStorage;
    const key = "kyokaigai:probe";
    kv.setItem(key, "1");
    const ok = kv.getItem(key) === "1";
    kv.removeItem(key);
    if (ok) return { kv, ok };
  } catch {
    // 下の一時領域を使う
  }
  const memory = new Map<string, string>();
  return {
    ok: false,
    kv: {
      getItem: (k) => memory.get(k) ?? null,
      setItem: (k, v) => void memory.set(k, v),
      removeItem: (k) => void memory.delete(k),
    },
  };
}
