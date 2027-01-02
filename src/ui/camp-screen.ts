import type { Camp } from "../core/camp";
import { itemName } from "./bag-screen";
import { button, byId, el } from "./dom";
import { accLines, ammoLines, craftLines, gunLines, picture } from "./hub-parts";
import { ITEMS, itemIcon } from "./icons";
import type { TextKey } from "./text";
import { t } from "./text";

export interface CampActions {
  /** 何かが変わるたびに呼ぶ。世界への反映と保存に使う */
  changed(): void;
  close(): void;
  /** この出撃でもう休んだか */
  rested(): boolean;
  rest(): void;
  bagSize(): number;
}

/** まだ設営していないセーフゾーンの画面 */
export function safeZone(hasKit: boolean, build: () => void, close: () => void): void {
  const go = button(t("camp.build"), build, "btn-build", "main");
  go.disabled = !hasKit;
  byId("screen").replaceChildren(el("div", { class: "panel" },
    el("h2", {}, t("camp.safeTitle")),
    el("p", {}, t("camp.safeBody")),
    !hasKit && el("p", { class: "warnText", id: "camp-nokit" }, t("camp.noKit")),
    el("div", { class: "row" }, go, button(t("common.close"), close, "btn-camp-close"))));
}

/** 箱から探索スキルの装備や設計図を取ったときの説明 */
export function learned(item: string, close: () => void): void {
  byId("screen").replaceChildren(el("div", { class: "panel" },
    el("h2", { class: "learned" }, itemIcon(item), t("skill.got", { name: itemName(item) })),
    el("p", {}, t(`skill.${item.replace(/^key_(?!bp_)/, "")}` as TextKey)),
    el("div", { class: "row" }, button(t("common.close"), close, "btn-learned", "main"))));
}

type Tab = "box" | "ammo" | "gear";

/** 簡易拠点の画面。開いている間は時間が止まる */
export class CampScreen {
  private tab: Tab = "box";

  constructor(private readonly camp: Camp, private readonly act: CampActions, private note = "") {}

  private commit(note: string): void {
    this.note = note;
    this.act.changed();
    this.draw();
  }

  draw(): void {
    const old = [...document.querySelectorAll(".camp .hub-scroll")].map((v) => v.scrollTop);
    const rest = button(t(this.act.rested() ? "camp.rested" : "camp.rest"), () => { this.act.rest(); this.commit(t("camp.restNote")); }, "btn-rest", "main");
    rest.disabled = this.act.rested();
    const tabs = (["box", "ammo", "gear"] as const).map((id) =>
      button(t(`camp.${id}`), () => { this.tab = id; this.note = ""; this.draw(); }, `camp-${id}`, this.tab === id ? "on" : ""));
    const root = el("div", { class: "panel hub-panel camp" },
      el("div", { class: "head" }, el("h2", {}, t("camp.title")), el("b", { id: "camp-credits" }, `${this.camp.save.credits}C`), rest, button(t("common.close"), this.act.close, "btn-camp-close")),
      el("div", { class: "row tabs" }, ...tabs, el("span", { class: "dim", id: "camp-note" }, this.note)),
      this.tab === "box" ? this.box() : this.tab === "ammo" ? this.ammo() : this.gear());
    byId("screen").replaceChildren(root);
    root.querySelectorAll(".hub-scroll").forEach((v, i) => { v.scrollTop = old[i] ?? 0; });
  }

  private grid(title: string, list: readonly string[], size: number, kind: string, tap: (i: number) => void): HTMLElement {
    const slots = el("div", { class: "slots small" });
    for (let i = 0; i < Math.max(size, list.length); i++) {
      const id = list[i];
      const cell = button("", () => { if (id) tap(i); }, `${kind}-${i}`, `slot r${id ? ITEMS[id]?.rarity ?? 0 : 0}`);
      cell.setAttribute("aria-label", id ? itemName(id) : t("bag.empty"));
      if (id) cell.append(itemIcon(id));
      slots.append(cell);
    }
    return el("div", { class: "half" }, el("div", { class: "found0" }, title), el("div", { class: "hub-scroll" }, slots));
  }

  private box(): HTMLElement {
    const { camp } = this;
    const max = this.act.bagSize();
    const { bag, stored } = camp, n = stored.length, fee = camp.sendFee();
    const send = button(camp.sent ? t("camp.sent") : n ? t("camp.send", { n, fee }) : t("camp.sendNone"), () => { if (camp.send()) this.commit(t("camp.sendNote", { n })); }, "btn-send", "main");
    send.disabled = camp.sent || !n || camp.save.credits < fee;
    return el("div", { class: "box-tab" }, el("div", { class: "cols" },
      this.grid(t("camp.bag", { n: bag.length, max }), bag, max, "cbag", (i) => {
        const name = itemName(bag[i] ?? "");
        this.commit(camp.put(i) ? t("camp.put", { name }) : t("camp.boxFull"));
      }),
      this.grid(t("camp.stored", { n: stored.length, max: camp.slots }), stored, camp.slots, "cbox", (i) => {
        const name = itemName(stored[i] ?? "");
        this.commit(camp.take(i, max) ? t("camp.took", { name }) : t("camp.bagFull"));
      })),
      el("div", { class: "row send" }, el("span", { class: "dim" }, t(!camp.sent && n && camp.save.credits < fee ? "camp.sendShort" : "camp.sendHelp")), send));
  }

  private ammo(): HTMLElement {
    return el("div", { class: "hub-scroll wide" },
      ...ammoLines(this.camp, () => this.commit("")), ...craftLines(this.camp, () => this.commit("")),
      el("p", { class: "dim" }, t("camp.ammoNote")));
  }

  private gear(): HTMLElement {
    const { save, melees } = this.camp;
    return el("div", { class: "hub-scroll wide" }, ...accLines(this.camp, () => this.commit(""), this.act.bagSize()), ...gunLines(this.camp, () => this.commit("")), ...save.melees.filter((id) => melees[id]).map((id) => {
      const act = save.equipment.melee === id ? el("span", { class: "now" }, t("gear.now"))
        : button(t("gear.equip"), () => { this.camp.takeMelee(id); this.commit(""); }, `gear-${id}`, "main");
      return el("div", { class: "line" }, picture(melees[id]?.art ?? "", "arms"),
        el("div", { class: "grow" }, el("b", {}, t(`melee.${id}` as TextKey)), el("div", { class: "dim" }, t(`melee.${id}.note` as TextKey))), act);
    }), el("p", { class: "dim" }, t("camp.gearNote")));
  }
}
