import atlas from "../../assets/hub.json";
import type { Cost, Hub } from "../core/hub";
import { cutRate } from "../core/hub";
import { loadBitmap } from "../platform/assets";
import { accNext } from "../core/accessory";
import { accText, itemName } from "./bag-screen";
import { button, el } from "./dom";
import { ITEMS, itemIcon } from "./icons";
import type { TextKey } from "./text";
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

/** 弾の名前。「散弾」など */
export const ammoName = (cal = ""): string => t(`ammo.${cal}` as TextKey);
const ammoHave = (hub: Hub, cal: string): string => t("ammo.have", { n: hub.rounds(cal), max: hub.ammoMax(cal) });
/** 持っている弾の一覧。「拳銃弾 50/50発・散弾 5/15発」 */
export const ammoAll = (hub: Hub, sep = "・"): string => hub.cals().map((cal) => `${ammoName(cal)} ${ammoHave(hub, cal)}`).join(sep);

/** 弾を買う行。持っている銃の種類ごとに1行 */
export function ammoLines(hub: Hub, done: (name: string) => void): HTMLElement[] {
  return hub.cals().map((cal) => {
    const room = hub.ammoRoom(cal);
    const buttons = [hub.eco.ammo[cal]?.pack ?? 0, room].map((want, i) => {
      const n = Math.min(want, room);
      const b = button(i ? t("ammo.fill", { n: hub.ammoPrice(cal, n) }) : t("ammo.pack", { n: want, value: hub.ammoPrice(cal, want) }), () => { if (hub.buyAmmo(cal, want)) done(ammoName(cal)); }, `buy-ammo-${i ? "max-" : ""}${cal}`, i ? "" : "main");
      b.disabled = n <= 0 || hub.save.credits < hub.ammoPrice(cal, 1);
      return b;
    });
    return el("div", { class: "line" }, itemIcon(hub.eco.ammo[cal]?.item ?? ""), el("div", { class: "grow" }, el("b", {}, ammoName(cal)), el("div", { class: "dim", id: `ammo-have-${cal}` }, ammoHave(hub, cal))), ...buttons);
  });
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

/** 防具の行。今の服と、次に仕立てる服の費用 */
export function armorLine(hub: Hub, done: () => void): HTMLElement {
  const { id, level, def } = hub.armor, next = hub.nextArmor, cost = hub.armorCost(), now = cutRate(hub.armorDefense());
  return el("div", { class: "line suit-line", id: "armor" }, picture(`SUIT.${def.art}`, "suit"), cost && next && el("span", { class: "dim" }, "→"), cost && next && picture(`SUIT.${hub.eco.armor[next]?.art}`, "suit"),
    el("div", { class: "grow" },
      el("b", { id: "armor-name" }, `${t(`arm.${id}` as TextKey)}${def.up.length ? ` +${level}` : ""}`), el("span", { class: "dim" }, `　${t(`arm.${id}.note` as TextKey)}`),
      el("div", {}, cost ? t("arm.cutNow", { n: now, next: cutRate(hub.armorDefense(true)) }) : t("arm.cut", { n: now })),
      cost ? costLine(hub, cost, next ? t("arm.make", { name: t(`arm.${next}` as TextKey) }) : t("arm.up"), "btn-armor", () => { if (hub.improveArmor()) done(); }, hub.armorCapped ? t("fac.capped") : null)
        : el("div", { class: "dim" }, t("arm.max"))));
}

/** 弾を作る行。持っている銃の種類ごとに1行 */
export function craftLines(hub: Hub, done: () => void): HTMLElement[] {
  return hub.cals().map((cal) => {
    const { yield: n, items } = hub.eco.ammo[cal] ?? { yield: 0, items: {} }, room = hub.ammoRoom(cal);
    return el("div", { class: "sub" }, el("b", {}, `${ammoName(cal)}　${ammoHave(hub, cal)}`),
      costLine(hub, { credits: 0, items }, t("ammo.craft", { n }), `btn-craft-ammo-${cal}`, () => { hub.craftAmmo(cal); done(); }, room < n ? t("ammo.full", { n: room }) : null));
  });
}

/** 銃の特徴と、使う弾 */
export const gunNote = (hub: Hub, id: string): string => `${t(`gun.${id}.note` as TextKey)}・${ammoName(hub.guns[id]?.tune.cal)}`;

/** 銃の威力。散弾は「1粒×粒の数」で書く */
export function gunPower(power: number, pellets = 1): string {
  const n = Math.round(power * 10) / 10;
  return pellets > 1 ? t("gun.powerMany", { power: n, n: pellets }) : t("gun.power", { power: n });
}

/** 持っている銃の一覧。押すと持ち替える */
export function gunLines(hub: Hub, done: () => void): HTMLElement[] {
  return hub.owned().map(([key, id]) => {
    const { weapon, weapon2 } = hub.save.equipment, two = weapon2 !== "";
    const act = weapon === key ? el("span", { class: "now" }, t(two ? "gun.inHand" : "gear.now"))
      : button(t(weapon2 === key ? "gun.swap" : "gear.equip"), () => { if (hub.takeGun(key)) done(); }, `gear-${id}`, "main");
    const level = hub.save.gear[key]?.level ?? 0;
    return el("div", { class: "line" }, picture(hub.guns[id]?.art ?? "", "arms"),
      el("div", { class: "grow" }, el("b", {}, `${t(`gun.${id}` as TextKey)}${level ? ` +${level}` : ""}${weapon2 === key ? `（${t("gun.second")}）` : ""}`), el("div", { class: "dim" }, gunNote(hub, id))), act);
  });
}

/** 着けている物と持っている物の一覧。size は、外した品をしまえる数。forge があれば強化もできる */
export function accLines(hub: Hub, done: () => void, size = Infinity, forge = false): HTMLElement[] {
  const line = (id: string, on: boolean): HTMLElement => {
    const off = on ? null : hub.displaced(id), next = accNext(id), cost = forge ? hub.enhanceCost(id) : null;
    const go = button(t(on ? "acc.off" : off ? "acc.swap" : "acc.wear"), () => { if (on ? hub.takeOff(id, size) : hub.wear(id, size)) done(); }, `btn-${on ? "off" : "wear"}-${id}`, on ? "" : "main");
    go.disabled = (on || off !== null) && !hub.canStow(on ? null : id, size);
    const up = cost && button(t("acc.up"), () => { if (hub.enhance(id)) done(); }, `btn-enhance-${on ? "on-" : ""}${id}`);
    if (up) up.disabled = !hub.affordable(cost);
    return el("div", { class: "line acc-line" }, itemIcon(id),
      el("div", { class: "grow" }, el("b", {}, itemName(id)), !on && hub.count(id) > 1 && ` ×${hub.count(id)}`, on && el("span", { class: "worn" }, t("gear.now")),
        el("div", {}, accText(id), cost && next && el("span", { class: "dim" }, `　→ ${accText(next)}`), off && el("span", { class: "dim" }, `　${t("acc.displace", { name: itemName(off) })}`)),
        cost && el("div", { class: "costs small" }, el("span", { class: hub.save.credits < cost.credits ? "short" : "" }, `${cost.credits}C`),
          ...Object.entries(cost.items).map(([k, n]) => el("span", { class: hub.count(k) < n ? "short" : "" }, itemIcon(k), `${itemName(k)} ${hub.count(k)}/${n}`)))),
      up, go);
  };
  return [...hub.worn().map((id) => line(id, true)), ...Object.keys(ITEMS).filter((id) => hub.isAccessory(id) && hub.count(id) > 0).map((id) => line(id, false))];
}
