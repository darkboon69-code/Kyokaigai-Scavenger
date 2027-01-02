import type { Drop } from "../core/sim/loot";
import type { World } from "../core/sim/world";
import { button, byId, el } from "./dom";
import { accBase, accEffect, accLevel } from "../core/accessory";
import { ACC, ITEMS, itemIcon } from "./icons";
import type { TextKey } from "./text";
import { t } from "./text";
import texts from "../data/text.ja.json";

export const itemName = (id: string): string => (ITEMS[id] ? `${t(`item.${accBase(id)}` as TextKey)}${accLevel(id) ? ` +${accLevel(id)}` : ""}` : t("bag.unknown"));
/** アクセサリーの効き目。ほかの品なら空 */
export function accText(id: string): string {
  const e = accEffect(ACC, id);
  if (!e) return "";
  // 防御は、受けるダメージが減る割合にして見せる
  const n = e.stat === "pick" ? e.value.toFixed(1) : e.stat === "hp" ? e.value : Math.round((e.stat === "guard" ? e.value / (100 + e.value) : e.value) * 100);
  return t(`acc.${e.stat}`, { n });
}
/** 品の使い道。書いてなければ空 */
export const itemHint = (id: string): string => (`hint.${id}` in texts ? t(`hint.${id}` as TextKey) : "");
export const isAmmo = (id: string): boolean => ITEMS[id]?.kind === "ammo";
export const itemValue = (id: string): number => ITEMS[id]?.value ?? 0;
export const totalValue = (bag: string[]): number => bag.reduce((n, id) => n + itemValue(id), 0);

/** 荷物の画面。found があれば「入れ替え」として開く */
export class BagScreen {
  private picked: number | null = null;

  constructor(private readonly world: World, private readonly found: Drop | null, private readonly close: () => void) {}

  private detail(id: string, label = ""): HTMLElement {
    const d = ITEMS[id];
    const heal = this.world.healOf(id);
    if (this.found) { // 2つを見比べる画面。高さが足りないので、種類と値段を1行にまとめる
      const facts = [t("bag.value", { value: itemValue(id) }), heal > 0 && t("bag.heal", { n: heal }), accText(id)].filter(Boolean).join("・");
      return el("div", { class: "detail" },
        el("div", { class: "big" }, itemIcon(id)),
        el("div", {}, label && el("div", { class: "dim" }, label), el("b", label ? {} : { id: "bag-name" }, itemName(id)), el("div", {}, facts), itemHint(id) && el("div", { class: "dim hint" }, itemHint(id))));
    }
    return el("div", { class: "detail" },
      el("div", { class: "big" }, itemIcon(id)),
      el("div", {},
        el("b", { id: "bag-name" }, itemName(id)),
        el("div", { class: "dim" }, d ? t(`kind.${d.kind}` as TextKey) : ""),
        el("div", {}, t("bag.value", { value: itemValue(id) })),
        accText(id) && el("div", { class: "msg0" }, accText(id)),
        !!ITEMS[id]?.lure && el("div", { class: "dim hint" }, t("bag.lure")),
        itemHint(id) && el("div", { class: "dim hint" }, itemHint(id)),
        heal > 0 && el("div", {}, t("bag.heal", { n: heal }))));
  }

  draw(): void {
    const { world, found } = this;
    const { bag } = world;
    const max = world.tune.bagSize;
    const grid = el("div", { class: `slots${["", " many", " many lots", " many lots most"][[12, 18, 28].filter((n) => Math.max(max, bag.length) > n).length]}`, id: "bag-slots" });
    for (let i = 0; i < Math.max(max, bag.length); i++) {
      const id = bag[i];
      const cell = button("", () => { this.picked = id ? i : null; this.draw(); }, `slot-${i}`, `slot r${id ? ITEMS[id]?.rarity ?? 0 : 0}${this.picked === i ? " on" : ""}`);
      cell.setAttribute("aria-label", id ? itemName(id) : t("bag.empty"));
      cell.setAttribute("aria-pressed", String(this.picked === i));
      if (id) cell.append(itemIcon(id));
      grid.append(cell);
    }

    const i = this.picked;
    const id = i === null ? undefined : bag[i];
    const row = el("div", { class: "row" });
    if (i !== null && id) {
      if (found) row.append(button(t("bag.swap"), () => { world.swap(i, found); this.close(); }, "btn-swap", "main"));
      else {
        if (world.healOf(id) > 0) {
          const use = button(t("bag.use"), () => { if (world.useItem(i)) this.picked = null; this.draw(); }, "btn-use", "main");
          use.disabled = world.player.hp >= world.tune.hpMax;
          row.append(use);
        }
        if (ITEMS[id]?.lure) row.append(button(t(world.holding === id ? "bag.unhold" : "bag.hold"), () => { world.grip(id); this.close(); }, "btn-hold"));
        row.append(button(t("bag.drop"), () => { world.discard(i); this.picked = null; this.draw(); }, "btn-drop"));
      }
    }
    row.append(button(t(found ? "bag.leave" : "common.close"), this.close, "btn-bag-close"));

    byId("screen").replaceChildren(
      el("div", { class: "panel bag" },
        el("div", { class: "head" },
          el("h2", {}, found ? t("bag.swapTitle") : t("bag.title", { n: bag.length, max })),
          el("span", { id: "bag-total" }, t("bag.total", { value: totalValue(bag) }))),
        el("div", { class: "cols" },
          grid,
          el("div", { class: "side" },
            found && el("div", { class: "found" }, this.detail(found.item, t("bag.found"))),
            id ? this.detail(id) : el("p", { class: "dim" }, t(found ? "bag.swapHint" : "bag.pick")),
            row))));
  }
}
