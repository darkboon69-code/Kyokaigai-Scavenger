import type { Hub } from "../core/hub";
import type { QuestLog, Step } from "../core/quests";
import type { EnemyDef } from "../core/sim/enemy";
import { HOME } from "../data/regions";
import foes from "../data/enemies.json";
import { itemName } from "./bag-screen";
import { button, el } from "./dom";
import { itemIcon, uiIcon } from "./icons";
import type { TextKey } from "./text";
import { t } from "./text";

export const questName = (id: string): string => t(`quest.${id}` as TextKey);

/** 白い線の印を、紙の上では黒く見せる */
function sign(name: Parameters<typeof uiIcon>[0]): HTMLElement {
  const c = uiIcon(name);
  c.classList.add("sign");
  return c;
}

function stepText(s: Step): string {
  if (s.kind === "room") return t(s.have ? "quest.been" : "quest.visit", { name: t(HOME.room(s.id).name as TextKey) });
  if (s.kind === "found") return t("quest.find");
  const name = s.kind === "item" ? itemName(s.id) : t((foes as unknown as Record<string, EnemyDef>)[s.id]?.name as TextKey);
  return t(s.kind === "item" ? "quest.bring" : "quest.beat", { name, have: s.have, n: s.n });
}

/** 受けている依頼を1行ずつ。一時停止の画面に出す */
export const questNotes = (log: QuestLog, count: (id: string) => number): string[] =>
  log.active.map((q) => `${questName(q.id)}：${log.ready(q.id, count) ? t("quest.ready") : log.steps(q.id, count).map(stepText).join("・")}`);

/** 受けている依頼のうち、まだ行っていない部屋 */
export const questRooms = (log: QuestLog): string[] => log.active.flatMap((q) => (q.progress ? [] : log.data.list[q.id]?.room ?? []));

/** 依頼の一覧。受けている物が先で、そのあとに今日の依頼。guest なら、訪ねてきた人の依頼だけ */
export function questLines(hub: Hub, done: (note: string) => void, guest = false): HTMLElement[] {
  const log = hub.quests, count = (id: string): number => hub.count(id);
  const line = (id: string, due: number | null): HTMLElement => {
    const def = log.data.list[id], on = due !== null, ready = on && log.ready(id, count);
    const steps = log.steps(id, count), first = steps[0];
    const { credits, items = {} } = def?.reward ?? { credits: 0 };
    const reward = [`${credits}C`, ...Object.entries(items).map(([k, n]) => `${itemName(k)}${n > 1 ? `×${n}` : ""}`)].join("・");
    const limit = on ? (due ? (due > hub.save.day ? t("quest.due", { n: due - hub.save.day }) : t("quest.today")) : "") : def?.days ? t("quest.days", { n: def.days }) : t("quest.once");
    const act = ready ? button(t("quest.claim"), () => { if (hub.claim(id)) done(t(def?.found ? `quest.${id}.thanks` as TextKey : `quest.thanks.${def?.from ?? "op"}`, { reward })); }, `btn-claim-${id}`, "main")
      : on ? button(t("quest.drop"), () => { log.abandon(id); done(""); }, `btn-abandon-${id}`)
      : button(t("quest.accept"), () => { if (log.accept(id)) done(""); }, `btn-accept-${id}`, "main");
    act.disabled = !on && log.full;
    return el("div", { class: `line quest${ready ? " ready" : ""}`, id: `quest-${id}` },
      first?.kind === "item" ? itemIcon(first.id) : sign(first?.kind === "foe" ? "fire" : "map"),
      el("div", { class: "grow" },
        el("div", {}, el("b", {}, questName(id)), el("span", { class: "dim" }, `　${t(`quest.from.${def?.from ?? "op"}`)}${limit ? `・${limit}` : ""}`)),
        el("div", {}, ...steps.map((s) => el("span", { class: `step${on && s.have >= s.n ? " ok" : ""}` }, stepText(s))), el("span", { class: "pay" }, t("quest.reward", { text: reward }))),
        el("div", { class: "dim" }, t(`quest.${id}.note` as TextKey))), act);
  };
  const offers = log.offers(guest), { visitIn, data: { visit } } = log;
  const lines = [
    ...log.active.filter((q) => !guest || log.data.list[q.id]?.from === visit?.from).map((q) => line(q.id, q.dueDay)),
    el("p", { class: "dim" }, offers.length ? t(log.full ? "quest.fullNote" : guest ? "quest.guest" : "quest.offers") : t("quest.none")),
    ...offers.map((id) => line(id, null)),
    !guest && visitIn !== null && el("p", { class: "dim", id: "quest-visit" }, visitIn ? t("brk.in", { n: visitIn }) : t("brk.now")),
  ];
  return lines.filter((v): v is HTMLElement => v !== false);
}
