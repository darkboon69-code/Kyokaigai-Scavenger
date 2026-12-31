import atlas from "../../assets/hub.json";
import type { Cost, Hub } from "../core/hub";
import { loadBitmap } from "../platform/assets";
import { itemName } from "./bag-screen";
import { button, el } from "./dom";
import { itemIcon } from "./icons";
import { t } from "./text";

// 拠点と簡易拠点の画面で、同じ物を使う部品

export type Frame = [x: number, y: number, w: number, h: number, ax: number, ay: number];
export const FRAMES = atlas.frames as unknown as Record<string, Frame>;
export let sheet: ImageBitmap | null = null;
export async function loadSheet(): Promise<void> {
  sheet = await loadBitmap("hub.webp");
}

export function picture(name: string, kind: string): HTMLCanvasElement {
  const c = el("canvas", { class: kind });
  const f = FRAMES[name];
  if (f) {
    c.width = f[2];
    c.height = f[3];
    if (sheet) c.getContext("2d")?.drawImage(sheet, f[0], f[1], f[2], f[3], 0, 0, f[2], f[3]);
  }
  return c;
}

/** 弾を買う行 */
export function ammoLine(hub: Hub, done: () => void): HTMLElement {
  const buttons = [hub.eco.ammo.pack, hub.ammoRoom].map((want, i) => {
    const n = Math.min(want, hub.ammoRoom);
    const b = button(i ? t("ammo.fill", { n: hub.ammoPrice(n) }) : t("ammo.pack", { n: want, value: hub.ammoPrice(want) }), () => { if (hub.buyAmmo(want)) done(); }, i ? "buy-ammo-max" : "buy-ammo", i ? "" : "main");
    b.disabled = n <= 0 || hub.save.credits < hub.ammoPrice(1);
    return b;
  });
  return el("div", { class: "line" }, el("div", { class: "grow" }, el("b", {}, t("ammo.name")), el("div", { class: "dim", id: "ammo-have" }, t("ammo.have", { n: hub.save.ammo, max: hub.ammoMax() }))), ...buttons);
}

/** 費用の一覧と、実行のボタン */
export function costLine(hub: Hub, cost: Cost | null, label: string, id: string, run: () => void, blocked: string | null): HTMLElement {
  if (!cost) return el("p", { class: "dim" }, t("fac.max"));
  const go = button(label, run, id, "main");
  go.disabled = blocked !== null || !hub.affordable(cost);
  return el("div", { class: "buy" },
    el("div", { class: "costs grow" },
      cost.credits > 0 && el("span", { class: hub.save.credits < cost.credits ? "short" : "" }, `${cost.credits}C`),
      ...Object.entries(cost.items).map(([k, n]) => el("span", { class: hub.count(k) < n ? "short" : "" }, itemIcon(k), `${itemName(k)} ${hub.count(k)}/${n}`))),
    blocked && el("span", { class: "dim" }, blocked), go);
}

/** 弾を作る行 */
export function craftLine(hub: Hub, done: () => void): HTMLElement {
  const { yield: n, items } = hub.eco.ammo;
  return el("div", { class: "sub" }, el("b", {}, `${t("ammo.name")}　${t("ammo.have", { n: hub.save.ammo, max: hub.ammoMax() })}`),
    costLine(hub, { credits: 0, items }, t("ammo.craft", { n }), "btn-craft-ammo", () => { hub.craftAmmo(); done(); }, hub.ammoRoom < n ? t("ammo.full", { n: hub.ammoRoom }) : null));
}
