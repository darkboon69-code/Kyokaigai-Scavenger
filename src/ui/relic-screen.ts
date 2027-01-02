import { loadBitmap } from "../platform/assets";
import { button, byId, el } from "./dom";
import type { TextKey } from "./text";
import { t } from "./text";

/** 遺物を見つけた場面。一枚絵の下に短い文を重ねる。持ち帰る選択肢はない */
export function relicScreen(area: string, close: () => void): void {
  const art = el("canvas", { class: "scene-art" });
  byId("screen").replaceChildren(el("div", { class: "scene", id: "relic" }, art,
    el("div", { class: "scene-text" },
      el("div", { class: "grow" },
        el("h2", {}, t("relic.title")),
        el("p", {}, t(`relic.${area}` as TextKey)),
        el("p", { class: "say" }, t("relic.say")),
        el("p", { class: "dim" }, t("relic.next"))),
      button(t("relic.back"), close, "btn-relic", "main"))));
  void loadBitmap(`EV-${area.toUpperCase()}.webp`).then((img) => {
    if (!img) return;
    art.width = img.width;
    art.height = img.height;
    art.getContext("2d")?.drawImage(img, 0, 0);
    img.close();
  });
}
