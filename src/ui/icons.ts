import atlas from "../../assets/icons.json";
import economy from "../data/economy.json";
import items from "../data/items.json";
import type { AccData } from "../core/accessory";
import { withLevels } from "../core/accessory";
import type { ItemDef } from "../core/sim/loot";
import { loadBitmap } from "../platform/assets";
import { el } from "./dom";

export const ACC = economy.accessories as unknown as AccData;
export const ITEMS = withLevels(items as unknown as Record<string, ItemDef>, ACC);
export const UI = { fire: 0, jump: 1, dodge: 2, reload: 3, heal: 4, use: 5, bag: 6, map: 7, pause: 8, exit: 15 } as const;
const SHEETS = atlas.sheets as Record<string, number>;

let sheet: ImageBitmap | null = null;
const waiting = new Map<HTMLCanvasElement, number>();

function paint(canvas: HTMLCanvasElement, n: number): void {
  if (!sheet) return void waiting.set(canvas, n);
  const { cell, cols } = atlas;
  canvas.getContext("2d")?.drawImage(sheet, (n % cols) * cell, Math.floor(n / cols) * cell, cell, cell, 0, 0, cell, cell);
}

/** 読み込みが終わる前に作った絵も、終わった時点で描く */
export async function loadIcons(): Promise<ImageBitmap | null> {
  sheet = await loadBitmap("icons.webp");
  if (sheet) for (const [c, n] of waiting) paint(c, n);
  waiting.clear();
  return sheet;
}

function icon(n: number): HTMLCanvasElement {
  const c = el("canvas", { class: "icon" });
  c.width = c.height = atlas.cell;
  paint(c, n);
  return c;
}

export const uiIcon = (name: keyof typeof UI): HTMLCanvasElement => icon((SHEETS["UI-01"] ?? 0) + UI[name]);

/** 絵記号の番号。知らない品なら null */
export function itemCell(id: string): number | null {
  const d = ITEMS[id];
  return d ? (SHEETS[d.icon.sheet] ?? 0) + d.icon.index : null;
}

export function itemIcon(id: string): HTMLElement {
  const n = itemCell(id);
  return n === null ? el("span", {}, "？") : icon(n);
}
