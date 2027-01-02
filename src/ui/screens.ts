import type { Volumes } from "../audio/engine";
import { loadBitmap } from "../platform/assets";
import type { SaveData } from "../core/save/schema";
import type { LoadResult } from "../core/save/store";
import { button, byId, el } from "./dom";
import { itemIcon } from "./icons";
import { soundPanel } from "./sound-panel";
import type { TextKey } from "./text";
import { t } from "./text";

export interface ScreenActions {
  start(): void;
  resume(): void;
  toTitle(): void;
  save(): TextKey;
  exportText(): string;
  exportFile(): Promise<TextKey | null>;
  /** 読み込めるかを調べる。書き込みはまだしない */
  inspect(text: string): { data: SaveData } | { error: TextKey };
  adopt(data: SaveData): TextKey;
  reset(): TextKey;
  diagnostics(): [string, string][];
  volumes(): Volumes;
  setVolumes(v: Volumes): void;
}

export class Screens {
  private readonly root = byId("screen");

  constructor(private readonly act: ScreenActions) {}

  hide(): void {
    this.root.replaceChildren();
  }

  get open(): boolean {
    return this.root.childElementCount > 0;
  }

  /** タイトルの後ろに敷く、拠点の外の景色 */
  private readonly outside = el("canvas", { class: "outside" });
  async loadArt(): Promise<void> {
    const art = await loadBitmap("HB-OUT.webp");
    if (!art) return;
    this.outside.width = art.width;
    this.outside.height = art.height;
    this.outside.getContext("2d")?.drawImage(art, 0, 0);
    art.close();
  }

  title(state: LoadResult, info: { storage: boolean; install: boolean; boots: number }): void {
    const notes: TextKey[] = [];
    if (!info.storage) notes.push("title.noStorage");
    if (state.status === "broken") notes.push("title.broken");
    if (state.status === "future") notes.push("title.future");
    if (state.status === "ok" && state.recovered) notes.push("title.recovered");
    if (info.install) notes.push("title.install");
    const when = state.status === "ok" ? new Date(state.savedAt) : null;
    const time = when && !Number.isNaN(when.getTime()) ? when.toLocaleString("ja-JP", { dateStyle: "short", timeStyle: "short" }) : "-";
    const back = (): void => this.title(state, info);
    this.root.replaceChildren(
      this.outside,
      el("div", { class: "title" },
        el("h1", {}, t("app.title")),
        el("p", { class: "dim" }, `${t("app.phase")}　v${__APP_VERSION__}`),
        el("div", { class: "row" },
          button(t(state.status === "ok" && info.boots > 1 ? "title.continue" : "title.start"), this.act.start, "btn-start", "main"),
          button(t("title.data"), () => this.data(this.act.toTitle), "btn-data"),
          button(t("menu.sound"), () => this.sound(back), "btn-sound"),
          button(t("title.diag"), () => this.diag(back), "btn-diag"),
        ),
        el("p", { class: "dim", id: "save-info" }, state.status === "ok" ? t("title.boots", { n: info.boots, time }) : t("title.noSave")),
        ...notes.map((k) => el("p", { class: "msg" }, t(k))),
      ),
    );
  }

  private sound(back: () => void): void {
    this.root.replaceChildren(soundPanel(this.act.volumes(), (v) => this.act.setVolumes(v), back));
  }

  pause(quests: string[] = []): void {
    this.root.replaceChildren(
      el("div", { class: "panel" },
        el("h2", {}, t("menu.pause")),
        el("div", { class: "row" },
          button(t("menu.resume"), this.act.resume, "btn-resume", "main"),
          button(t("menu.sound"), () => this.sound(() => this.pause(quests)), "btn-sound"),
          button(t("title.data"), () => this.data(() => this.pause(quests)), "btn-data"),
          button(t("title.diag"), () => this.diag(() => this.pause(quests)), "btn-diag"),
          button(t("menu.toTitle"), this.act.toTitle, "btn-title"),
        ),
        quests.length > 0 && el("div", { class: "sub", id: "pause-quests" }, el("b", {}, t("quest.pause")), ...quests.map((q) => el("div", {}, q))),
      ),
    );
  }

  down(retry: () => void, lost: { n: number; value: number }): void {
    this.root.replaceChildren(
      el("div", { class: "title" },
        el("h1", {}, t("down.title")),
        el("p", { class: "dim" }, lost.n ? t("down.lost", lost) : t("down.body")),
        el("div", { class: "row" }, button(t("down.retry"), retry, "btn-retry", "main"), button(t("menu.toTitle"), this.act.toTitle, "btn-title")),
      ),
    );
  }

  /** 持ち帰った品の一覧 */
  home(bag: string[], value: number, next: () => void, ready = 0): void {
    this.root.replaceChildren(
      el("div", { class: "title" },
        el("h1", {}, t("home.title")),
        el("p", {}, bag.length ? t("home.body", { n: bag.length, value }) : t("home.none")),
        el("div", { class: "haul" }, ...bag.map((id) => itemIcon(id))),
        ready > 0 ? el("p", { class: "msg0", id: "home-quest" }, t("quest.home", { n: ready })) : el("p", { class: "dim" }, t("home.note")),
        el("div", { class: "row" }, button(t("home.next"), next, "btn-next", "main"), button(t("menu.toTitle"), this.act.toTitle, "btn-title")),
      ),
    );
  }

  data(back: () => void): void {
    const msg = el("p", { class: "msg", id: "data-msg" });
    msg.setAttribute("role", "status");
    const say = (k: TextKey): void => void (msg.textContent = t(k));
    const box = el("textarea", { id: "data-text" });
    box.placeholder = t("data.placeholder");
    box.spellcheck = false;
    const file = el("input", { id: "data-file" });
    file.type = "file";
    file.accept = ".json,application/json,text/plain";
    file.hidden = true;

    const ask = (text: string, yes: () => TextKey): void => {
      const row = el("div", { class: "row" },
        button(t("common.yes"), () => { row.remove(); say(yes()); }, "btn-yes", "warn"),
        button(t("common.no"), () => { row.remove(); msg.textContent = ""; }, "btn-no"));
      byId("data-ask").replaceChildren(row);
      msg.textContent = text;
    };
    const take = (text: string): void => {
      const found = this.act.inspect(text);
      if ("error" in found) return say(found.error);
      ask(t("data.confirmImport", { day: found.data.day, credits: found.data.credits }), () => this.act.adopt(found.data));
    };
    file.addEventListener("change", () => {
      const picked = file.files?.[0];
      file.value = "";
      if (picked) picked.text().then(take, () => say("data.broken"));
    });

    this.root.replaceChildren(
      el("div", { class: "panel" },
        el("h2", {}, t("data.title")),
        el("div", { class: "row" },
          button(t("data.save"), () => say(this.act.save()), "btn-save"),
          button(t("data.exportFile"), () => { this.act.exportFile().then((k) => k && say(k), () => say("data.exportBlocked")); }, "btn-export-file"),
          button(t("data.exportText"), () => { box.value = this.act.exportText(); this.copy(box, say); }, "btn-export-text"),
          button(t("data.importFile"), () => file.click(), "btn-import-file"),
          button(t("data.importText"), () => take(box.value), "btn-import-text"),
          button(t("data.reset"), () => ask(t("data.confirmReset"), this.act.reset), "btn-reset", "warn"),
          button(t("common.close"), back, "btn-close"),
        ),
        msg, el("div", { id: "data-ask" }), box, file,
      ),
    );
  }

  private copy(box: HTMLTextAreaElement, say: (k: TextKey) => void): void {
    box.select();
    const write = navigator.clipboard?.writeText(box.value) ?? Promise.reject(new Error("clipboard"));
    write.then(() => say("data.copied"), () => say("data.copyManual"));
  }

  diag(back: () => void): void {
    const list = this.act.diagnostics();
    const box = el("textarea", { id: "diag-text" });
    box.readOnly = true;
    box.value = list.map(([k, v]) => `${k}: ${v}`).join("\n");
    const msg = el("p", { class: "msg" });
    this.root.replaceChildren(
      el("div", { class: "panel" },
        el("h2", {}, t("diag.title")),
        el("p", { class: "dim" }, t("diag.note")),
        el("div", { class: "row" },
          button(t("common.copy"), () => this.copy(box, (k) => void (msg.textContent = t(k))), "btn-copy", "main"),
          button(t("common.close"), back, "btn-close")),
        msg,
        el("dl", {}, ...list.flatMap(([k, v]) => [el("dt", {}, k), el("dd", {}, v)])),
        box,
      ),
    );
  }
}
