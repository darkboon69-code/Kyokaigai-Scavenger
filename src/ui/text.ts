import table from "../data/text.ja.json";

export type TextKey = keyof typeof table;

export function t(key: TextKey, values: Record<string, string | number> = {}): string {
  return table[key].replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ""));
}
