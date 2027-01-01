import type { Volumes } from "../audio/engine";
import { button, el } from "./dom";
import { t } from "./text";

/** 音量の画面。動かすとすぐに変わる */
export function soundPanel(now: Volumes, set: (v: Volumes) => void, back: () => void): HTMLElement {
  const v = { ...now };
  const row = (key: keyof Volumes): HTMLElement => {
    const show = el("span", { class: "num" }, `${Math.round(v[key] * 100)}`);
    const bar = el("input", { id: `vol-${key}` });
    bar.type = "range";
    bar.min = "0";
    bar.max = "100";
    bar.step = "5";
    bar.value = `${Math.round(v[key] * 100)}`;
    bar.setAttribute("aria-label", t(`sound.${key}`));
    bar.addEventListener("input", () => {
      v[key] = Number(bar.value) / 100;
      show.textContent = bar.value;
      set({ ...v });
    });
    return el("label", { class: "volume" }, el("b", {}, t(`sound.${key}`)), bar, show);
  };
  return el("div", { class: "panel" },
    el("h2", {}, t("sound.title")), row("sfx"), row("amb"), row("bgm"),
    el("p", { class: "dim" }, t("sound.note")),
    el("div", { class: "row" }, button(t("common.close"), back, "btn-sound-close", "main")));
}
