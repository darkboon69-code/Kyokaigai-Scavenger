import config from "../data/pad.json";
import type { ButtonId, PadConfig } from "../platform/pad-model";
import { PadModel } from "../platform/pad-model";
import type { Drop } from "../core/sim/loot";
import { isAmmo, itemName, itemValue } from "./bag-screen";
import { button, el } from "./dom";
import { uiIcon } from "./icons";
import { t } from "./text";

const LABEL: Record<ButtonId, string> = { jump: t("pad.jump"), fire: t("pad.fire"), dodge: t("pad.dodge"), reload: t("pad.reload"), heal: t("pad.heal"), use: t("pad.use"), swap: t("pad.swap") };
/** 近接のときに射撃ボタンへ出す、刃物の絵記号 */
function blade(): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", "icon blade");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", "M21 2v5L10.5 17.5l-4-4L17 3zM5 13l6 6-1.7 1.7-2-2L4 22l-2-2 3.3-3.3-2-2z");
  path.setAttribute("fill", "#fff");
  svg.append(path);
  return svg;
}

export interface HudState { hp: number; hpMax: number; stamina: number; ammo: number; reserve: number; magazine: number; melee: boolean; reloading: boolean; kills: number; boss: { name: string; hp: number } | null; /** 毒のある部屋で、息があとどれだけ続くか（0〜1） */ breath: number | null; bag: number; bagSize: number; heals: number; /** 2丁持っているとき、手の銃ともう1丁 */ guns: { now: string; next: string; ammo: number; rounds: number } | null; /** 拾う長押しの進み（0〜1） */ hold: number; near: Drop | null; /** そばの品が、受けている依頼の品なら集めた数 */ quest: string; /** 手に持っている光り物と、荷物にある数 */ holding: { item: string; n: number } | null; /** 目の前の昇降機など。文言と、昇降機かどうか */ spot: { text: string; gate: boolean } | null }

export class Hud {
  readonly pad = new PadModel(config as PadConfig, { width: 0, height: 0, insetRight: 0, insetBottom: 0 });
  private readonly nodes = new Map<ButtonId, HTMLElement>();
  private readonly base = el("div", { class: "stick" });
  private readonly knob = el("div", { class: "knob" });
  private readonly fill = el("i");
  private readonly hpFill = el("i");
  private readonly hpText = el("span", { id: "hud-hp" });
  private readonly airFill = el("i");
  private readonly air = el("div", { class: "meter", id: "hud-air" }, t("hud.air"), el("div", { class: "bar air" }, this.airFill));
  private readonly kills = el("span");
  private readonly guns = el("div", { id: "hud-guns" });

  private readonly bag = button("", () => this.onBag(), "btn-bag");
  private readonly bagText = el("span", { id: "hud-bag" });
  private readonly healText = el("span");
  private readonly nearText = el("div", { class: "near", id: "hud-near" });
  private readonly toastText = el("div", { class: "toast", id: "hud-toast" });
  private readonly bossFill = el("i");
  private readonly bossName = el("span");
  private readonly boss = el("div", { class: "boss", id: "hud-boss" }, this.bossName, el("div", { class: "bar hp" }, this.bossFill));
  private toastTimer = 0;

  constructor(private readonly root: HTMLElement, onPause: () => void, onMap: () => void, private readonly onBag: () => void) {
    for (const b of (config as PadConfig).buttons) {
      const node = el("div", { class: "pad", id: `pad-${b.id}` }, b.id === "reload" || b.id === "swap" ? "" : uiIcon(b.id));
      node.setAttribute("aria-label", LABEL[b.id]);
      node.style.width = node.style.height = `${b.size}px`;
      this.nodes.set(b.id, node);
      root.append(node);
    }
    const r = config.stick.radius * 2;
    this.base.style.width = this.base.style.height = `${r}px`;
    this.nodes.get("heal")?.append(this.healText);
    this.nodes.get("use")?.append(uiIcon("exit"));
    this.nodes.get("fire")?.append(blade());
    this.bag.append(uiIcon("bag"), this.bagText);
    this.bag.setAttribute("aria-label", t("hud.bag"));
    const map = button("", onMap, "btn-map");
    map.append(uiIcon("map"));
    map.setAttribute("aria-label", t("map.open"));
    const pause = button("", onPause, "btn-pause");
    pause.append(uiIcon("pause"));
    pause.setAttribute("aria-label", t("menu.pause"));
    root.append(
      this.base, this.knob,
      el("div", { class: "top l" },
        el("div", { class: "meter" }, t("hud.hp"), el("div", { class: "bar hp" }, this.hpFill), this.hpText),
        el("div", { class: "meter" }, t("hud.stamina"), el("div", { class: "bar" }, this.fill), this.kills), this.air, this.guns),
      el("div", { class: "top r" }, this.bag, map, pause),
      this.nearText, this.boss, this.toastText,
    );

    const at = (e: PointerEvent): [number, number, number] => {
      const box = root.getBoundingClientRect();
      return [e.pointerId, e.clientX - box.left, e.clientY - box.top];
    };
    root.addEventListener("pointerdown", (e) => {
      if ((e.target as Element).closest("button") || (e.pointerType === "mouse" && e.button !== 0)) return;
      e.preventDefault();
      try {
        root.setPointerCapture(e.pointerId);
      } catch {
        // 捕捉できなくても、画面内の操作は続けられる
      }
      this.pad.down(...at(e));
    });
    root.addEventListener("pointermove", (e) => this.pad.move(...at(e)));
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const)
      root.addEventListener(type, (e) => this.pad.up(e.pointerId));
  }

  layout(): void {
    const style = getComputedStyle(document.documentElement);
    const inset = (name: string): number => parseFloat(style.getPropertyValue(name)) || 0;
    this.pad.area = { width: this.root.clientWidth, height: this.root.clientHeight, insetRight: inset("--sar"), insetBottom: inset("--sab") };
    for (const [id, node] of this.nodes) {
      const c = this.pad.center(id);
      node.style.left = `${c.x - c.r}px`;
      node.style.top = `${c.y - c.r}px`;
    }
  }

  toast(text: string, ms = 1600): void {
    this.toastText.textContent = text;
    this.toastText.classList.add("on");
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastText.classList.remove("on"), ms);
  }

  update(s0: HudState): void {
    this.bagText.textContent = `${s0.bag}/${s0.bagSize}`;
    this.bag.classList.toggle("full", s0.bag >= s0.bagSize);
    this.healText.textContent = `${s0.heals}`;
    this.nodes.get("heal")?.classList.toggle("off", s0.heals === 0 || s0.hp >= s0.hpMax);
    const use = this.nodes.get("use");
    const act = s0.near !== null || s0.spot !== null || s0.holding !== null;
    if (use) {
      use.hidden = !act;
      use.classList.toggle("gate", !s0.near && !!s0.spot?.gate);
    }
    if (act) this.pad.hidden.delete("use");
    else this.pad.hidden.add("use");
    this.nearText.hidden = !act;
    const rate = `${Math.round(Math.min(1, s0.hold) * 100)}%`;
    this.nearText.style.setProperty("--hold", rate);
    use?.style.setProperty("--hold", rate);
    use?.classList.toggle("holding", s0.hold > 0);
    if (s0.near) {
      const text = t(isAmmo(s0.near.item) ? "hud.nearAmmo" : "hud.near", { name: itemName(s0.near.item) + s0.quest, value: itemValue(s0.near.item) });
      this.nearText.textContent = s0.spot ? `${text}\n${t("hud.tap", { text: s0.spot.text })}` : text;
    }
    else if (s0.spot) this.nearText.textContent = s0.spot.text;
    else if (s0.holding) this.nearText.textContent = t("hud.throw", { name: itemName(s0.holding.item), n: s0.holding.n });
    this.hpFill.style.width = `${(s0.hp / s0.hpMax) * 100}%`;
    this.air.hidden = s0.breath === null;
    this.airFill.style.width = `${(s0.breath ?? 1) * 100}%`;
    this.air.classList.toggle("low", (s0.breath ?? 1) < 0.35);
    this.boss.hidden = !s0.boss;
    this.kills.hidden = !!s0.boss; // 狭い画面で、ボスの名前と重なる
    if (s0.boss) {
      this.bossName.textContent = s0.boss.name;
      this.bossFill.style.width = `${s0.boss.hp * 100}%`;
    }
    this.hpText.textContent = `${s0.hp}`;
    this.kills.textContent = t("hud.kills", { n: s0.kills });
    const reload = this.nodes.get("reload");
    if (reload) {
      reload.textContent = s0.reloading ? t("pad.reloading") : `${s0.ammo}/${s0.reserve}`;
      reload.classList.toggle("low", !s0.reloading && (s0.ammo <= s0.magazine / 4 || s0.ammo + s0.reserve <= s0.magazine));
      reload.classList.toggle("off", s0.melee);
    }
    this.nodes.get("fire")?.classList.toggle("melee", s0.melee);
    const swap = this.nodes.get("swap");
    if (swap) swap.textContent = t(s0.melee ? "pad.toGun" : "pad.toMelee");
    for (const [id, node] of this.nodes) node.classList.toggle("on", this.pad.isHeld(id));
    this.guns.hidden = !s0.guns;
    if (s0.guns) this.guns.textContent = t("hud.guns", { ...s0.guns, reserve: s0.guns.rounds - s0.guns.ammo });
    this.base.style.setProperty("--hold", `${s0.guns ? Math.round(Math.min(1, this.pad.flatRate) * 100) : 0}%`);
    const s = this.pad.stick();
    this.base.hidden = this.knob.hidden = !s.active;
    if (s.active) {
      const r = config.stick.radius;
      this.base.style.left = `${s.baseX - r}px`;
      this.base.style.top = `${s.baseY - r}px`;
      this.knob.style.left = `${s.baseX + s.x * r - 24}px`;
      this.knob.style.top = `${s.baseY + s.y * r - 24}px`;
    }
    this.fill.style.width = `${s0.stamina}%`;
  }
}
