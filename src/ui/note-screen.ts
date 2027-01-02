import { button, byId, el } from "./dom";
import type { TextKey } from "./text";
import { t } from "./text";

/** 拾った書き置きを1枚読む。ids が2枚以上なら、めくって読める */
export function noteScreen(ids: string[], at: number, close: () => void, found = false): void {
  const id = ids[at] ?? "", go = (n: number): void => noteScreen(ids, n, close);
  const turn = (text: TextKey, n: number, name: string): HTMLButtonElement => {
    const b = button(t(text), () => go(n), name);
    b.disabled = n < 0 || n >= ids.length;
    return b;
  };
  byId("screen").replaceChildren(el("div", { class: "panel memo", id: "memo" },
    el("div", { class: "head" },
      el("div", {}, el("h2", {}, t("note.title")), el("span", { class: "dim" }, t(`note.${id}` as TextKey))),
      el("div", { class: "row" }, ids.length > 1 && turn("note.prev", at - 1, "btn-memo-prev"), ids.length > 1 && turn("note.next", at + 1, "btn-memo-next"), button(t("common.close"), close, "btn-memo-close", "main"))),
    el("div", { class: "hub-scroll" }, ...t(`note.${id}.body` as TextKey).split("\n").map((l) => el("p", { class: "hand" }, l))),
    found && el("p", { class: "dim" }, t("note.again"))));
}
