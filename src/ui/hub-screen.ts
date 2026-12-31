import atlas from "../../assets/hub.json";
import type { Cost, FacilityId, Hub, Need, Pay, Plan } from "../core/hub";
import { FACILITIES } from "../core/hub";
import type { PlayerTuning } from "../core/sim/world";
import { loadBitmap } from "../platform/assets";
import { meleeArt } from "../render/melee-art";
import { itemName } from "./bag-screen";
import { button, byId, el } from "./dom";
import { ITEMS, itemIcon } from "./icons";
import type { TextKey } from "./text";
import { t } from "./text";

type Frame = [x: number, y: number, w: number, h: number, ax: number, ay: number];
const FRAMES = atlas.frames as unknown as Record<string, Frame>;
const ROOM = { w: 1493, h: 640 };
/** 部屋の絵の上での足元の位置と大きさ。寝袋だけは、絵にあるベッドの上に敷く */
const PLACE: Record<FacilityId, { sheet: string; x: number; y: number; scale: number; lift?: number }> = {
  fac_bed: { sheet: "HB-BED", x: 268, y: 542, scale: 0.72, lift: 52 },
  fac_bench: { sheet: "HB-BNC", x: 785, y: 540, scale: 0.6 },
  fac_pc: { sheet: "HB-PCR", x: 1030, y: 530, scale: 0.6 },
  fac_locker: { sheet: "HB-LCK", x: 1240, y: 522, scale: 0.6 },
};
/** どの画面でも必ず見せる横幅 */
const KEEP_W = 1300;

let room: ImageBitmap | null = null;
let sheet: ImageBitmap | null = null;
export async function loadHubArt(): Promise<void> {
  [room, sheet] = await Promise.all([loadBitmap("HB-ROOM-1.webp"), loadBitmap("hub.webp")]);
}

type Panel = "room" | "sell" | "buy" | "gear" | "store" | "go" | FacilityId;
type Face = 0 | 1 | 2 | 3; // 普通、笑顔、不機嫌、心配

export interface HubActions {
  /** 何かが変わるたびに呼ぶ。保存に使う */
  changed(): void;
  depart(plan: Plan): void;
  toTitle(): void;
}

/** 拠点の画面。部屋の絵の上に、設備の札と操作の枠を重ねる */
export class HubScreen {
  private panel: Panel = "room";
  private picked: string | null = null;
  private want: Partial<Record<Need, Pay>> = {};
  private say: { face: Face; text: string } | null = null;
  private readonly canvas = el("canvas", { class: "hub-room" });

  constructor(private readonly hub: Hub, private readonly base: PlayerTuning, private readonly act: HubActions) {}

  private open(panel: Panel): void {
    this.panel = panel;
    this.picked = null;
    this.say = null;
    this.draw();
  }

  private commit(): void {
    this.act.changed();
    this.draw();
  }

  // ---- 部屋の絵 ----

  /** 部屋の絵を画面いっぱいに置き、設備の札の位置を合わせる */
  layout(): void {
    const box = this.canvas.parentElement;
    if (!box) return;
    const W = box.clientWidth, H = box.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
    const scale = Math.min(Math.max(W / ROOM.w, H / ROOM.h), W / KEEP_W);
    const left = (W - ROOM.w * scale) / 2, top = Math.min(0, H - ROOM.h * scale) + Math.max(0, H - ROOM.h * scale) / 2;
    this.canvas.width = Math.round(W * dpr);
    this.canvas.height = Math.round(H * dpr);
    const g = this.canvas.getContext("2d");
    if (g) {
      g.setTransform(dpr * scale, 0, 0, dpr * scale, left * dpr, top * dpr);
      if (room) g.drawImage(room, 0, 0, ROOM.w, ROOM.h);
      for (const id of FACILITIES) {
        const p = PLACE[id], stage = this.hub.stage(id), f = FRAMES[`${p.sheet}.${stage}`];
        if (!f || !sheet) continue;
        const k = p.scale / atlas.scale, y = p.y - (stage === 0 ? p.lift ?? 0 : 0);
        g.drawImage(sheet, f[0], f[1], f[2], f[3], p.x - f[4] * k, y - f[5] * k, f[2] * k, f[3] * k);
      }
      if (this.hub.save.arrears.power) { // 電気が止まった部屋は暗い
        g.fillStyle = "rgb(8 10 18 / .6)";
        g.fillRect(0, 0, ROOM.w, ROOM.h);
      }
    }
    for (const id of FACILITIES) {
      const tag = box.querySelector<HTMLElement>(`#hub-${id}`);
      const p = PLACE[id], f = FRAMES[`${p.sheet}.${this.hub.stage(id)}`];
      if (!tag || !f) continue;
      const h = Math.min(210, (f[5] * p.scale) / atlas.scale) + (this.hub.stage(id) === 0 ? p.lift ?? 0 : 0);
      tag.style.left = `${left + p.x * scale}px`;
      tag.style.top = `${top + (p.y - h) * scale}px`;
    }
  }

  private face(n: Face): HTMLCanvasElement {
    const c = el("canvas", { class: "face" });
    const f = FRAMES[`NP-SIS.${n}`];
    if (f) {
      c.width = f[2];
      c.height = f[3];
      if (sheet) c.getContext("2d")?.drawImage(sheet, f[0], f[1], f[2], f[3], 0, 0, f[2], f[3]);
    }
    return c;
  }

  // ---- 画面 ----

  draw(): void {
    const { save } = this.hub;
    const { rentDays } = this.hub.eco.upkeep;
    const rentIn = (rentDays - (save.day % rentDays)) % rentDays;
    const top = el("div", { class: "hub-top" },
      el("b", {}, t("hub.day", { day: save.day })),
      el("b", { id: "hub-credits" }, `${save.credits}C`),
      el("span", {}, t("hub.stock", { food: save.supplies.food, water: save.supplies.water })),
      el("span", { class: rentIn === 0 ? "warnText" : "" }, rentIn ? t("hub.rentIn", { n: rentIn }) : t("hub.rentToday")),
      save.debt > 0 && el("span", { class: "warnText", id: "hub-debt" }, t("hub.debt", { n: save.debt })),
      save.arrears.power && el("span", { class: "warnText" }, t("hub.dark")));

    const root = el("div", { class: "hub" }, this.canvas, top);
    if (this.panel === "room") {
      for (const id of FACILITIES) {
        const cost = this.hub.facilityCost(id);
        const ready = this.hub.affordable(cost) || (id === "fac_bench" && !this.hub.weaponCapped && this.hub.affordable(this.hub.weaponCost()));
        root.append(button(`${t(`fac.${id}` as TextKey)}${ready ? "　▲" : ""}`, () => this.open(id), `hub-${id}`, `hub-tag${ready ? " ready" : ""}`));
      }
      root.append(el("div", { class: "hub-bar" },
        button(t("hub.shop"), () => this.open("sell"), "btn-shop"),
        button(t("hub.store"), () => this.open("store"), "btn-store"),
        button(t("menu.toTitle"), this.act.toTitle, "btn-title"),
        button(t("hub.go"), () => this.open("go"), "btn-go", "main")));
    } else {
      root.append(el("div", { class: "hub-shade" }, this.body(this.panel)));
    }
    const old = document.querySelector(".hub-scroll")?.scrollTop ?? 0;
    byId("screen").replaceChildren(root);
    const list = root.querySelector(".hub-scroll");
    if (list) list.scrollTop = old;
    this.layout();
  }

  private body(panel: Panel): HTMLElement {
    if (panel === "sell" || panel === "buy" || panel === "gear") return this.shop(panel);
    if (panel === "store") return this.store();
    if (panel === "go") return this.go();
    return this.facility(panel as FacilityId);
  }

  private frame(title: string, ...body: (HTMLElement | false | null)[]): HTMLElement {
    return el("div", { class: "panel hub-panel" },
      el("div", { class: "head" }, el("h2", {}, title), button(t("common.back"), () => this.open("room"), "btn-back")), ...body);
  }

  /** 倉庫の品を並べる。印は「今日高い」と「強化に使う」 */
  private grid(ids: string[]): HTMLElement {
    const hot = this.hub.hot();
    const box = el("div", { class: "slots" });
    for (const id of ids) {
      const cell = button("", () => { this.picked = id; this.draw(); }, `st-${id}`, `slot r${ITEMS[id]?.rarity ?? 0}${this.picked === id ? " on" : ""}`);
      cell.setAttribute("aria-label", `${itemName(id)} ${this.hub.count(id)}`);
      cell.setAttribute("aria-pressed", String(this.picked === id));
      cell.append(itemIcon(id), el("i", { class: "count" }, String(this.hub.count(id))));
      if (hot.includes(id)) cell.append(el("i", { class: "mark hot" }, "高"));
      else if (this.hub.needed(id) > 0) cell.append(el("i", { class: "mark" }, "材"));
      box.append(cell);
    }
    return el("div", { class: "hub-scroll" }, ids.length ? box : el("p", { class: "dim" }, t("store.empty")));
  }

  private stored(): string[] {
    return Object.keys(ITEMS).filter((id) => this.hub.count(id) > 0);
  }

  private shop(tab: "sell" | "buy" | "gear"): HTMLElement {
    const { hub } = this;
    const { save } = hub;
    const talk = this.say ?? (save.debt > 0 ? { face: 2 as Face, text: t("sis.debt") }
      : save.credits < 100 && !this.stored().length ? { face: 3 as Face, text: t("sis.poor") }
      : { face: 0 as Face, text: t(tab === "sell" ? "sis.sell" : tab === "gear" ? "sis.gear" : "sis.buy") });
    const tabs = el("div", { class: "row tabs" },
      button(t("shop.sell"), () => this.open("sell"), "tab-sell", tab === "sell" ? "on" : ""),
      button(t("shop.buy"), () => this.open("buy"), "tab-buy", tab === "buy" ? "on" : ""),
      button(t("shop.gear"), () => this.open("gear"), "tab-gear", tab === "gear" ? "on" : ""));
    const sell = (list: [string, number][]): void => {
      const { gain, repaid } = hub.sell(list);
      this.say = { face: 1, text: t(repaid ? "sis.repaid" : "sis.sold", { gain, repaid }) };
      if (this.picked && !hub.count(this.picked)) this.picked = null;
      this.commit();
    };

    let main: HTMLElement;
    if (tab === "sell") {
      const id = this.picked, spare = hub.spare();
      const total = spare.reduce((n, [k, c]) => n + hub.price(k) * c, 0);
      const all = button(t("shop.sellSpare", { value: total }), () => sell(spare), "btn-sell-spare", id ? "" : "main");
      all.disabled = !spare.length;
      const need = id ? hub.needed(id) : 0;
      main = el("div", { class: "cols" }, this.grid(this.stored()), el("div", { class: "side" },
        id ? el("div", {},
          el("b", {}, itemName(id)),
          el("div", {}, t("shop.price", { value: hub.price(id), n: hub.count(id) })),
          hub.hot().includes(id) && el("div", { class: "msg0" }, t("shop.hot")),
          need > 0 && el("div", { class: "dim" }, t("shop.needed", { n: need })),
          el("div", { class: "row" },
            button(t("shop.one"), () => sell([[id, 1]]), "btn-sell-one", "main"),
            hub.count(id) > 1 ? button(t("shop.all"), () => sell([[id, hub.count(id)]]), "btn-sell-all") : null))
          : el("p", { class: "dim" }, t("shop.hint")),
        el("div", { class: "row" }, all)));
    } else if (tab === "gear") main = this.gear();
    else {
      main = el("div", { class: "hub-scroll wide" }, this.ammo(), ...hub.eco.shop.map(({ item, price }) => {
        const b = button(`${price}C`, () => {
          if (hub.buy(item)) this.say = { face: 1, text: t("sis.bought", { name: itemName(item) }) };
          this.commit();
        }, `buy-${item}`, "main");
        b.disabled = save.credits < price;
        const heal = ITEMS[item]?.use?.amount;
        return el("div", { class: "line" }, itemIcon(item),
          el("div", { class: "grow" }, el("b", {}, itemName(item)),
            el("div", { class: "dim" }, `${heal ? t("bag.heal", { n: heal }) : t(hub.eco.stock[item] === "food" ? "shop.food" : "shop.water")}・${t("shop.have", { n: hub.count(item) })}`)), b);
      }));
    }
    return el("div", { class: "panel hub-panel shop" },
      el("div", { class: "sis" }, this.face(talk.face)),
      el("div", { class: "grow" },
        el("div", { class: "head" }, el("p", { id: "sis-say" }, talk.text), button(t("common.back"), () => this.open("room"), "btn-back")),
        tabs, main));
  }

  private bought(name: string): void {
    this.say = { face: 1, text: t("sis.bought", { name }) };
    this.commit();
  }

  /** 弾を買う行 */
  private ammo(): HTMLElement {
    const { hub } = this;
    const buttons = [hub.eco.ammo.pack, hub.ammoRoom].map((want, i) => {
      const n = Math.min(want, hub.ammoRoom);
      const b = button(i ? t("ammo.fill", { n: hub.ammoPrice(n) }) : t("ammo.pack", { n: want, value: hub.ammoPrice(want) }), () => { if (hub.buyAmmo(want)) this.bought(t("ammo.name")); }, i ? "buy-ammo-max" : "buy-ammo", i ? "" : "main");
      b.disabled = n <= 0 || hub.save.credits < hub.ammoPrice(1);
      return b;
    });
    return el("div", { class: "line" }, el("div", { class: "grow" }, el("b", {}, t("ammo.name")), el("div", { class: "dim", id: "ammo-have" }, t("ammo.have", { n: hub.save.ammo, max: hub.ammoMax() }))), ...buttons);
  }

  /** 弾帯と近接武器 */
  private gear(): HTMLElement {
    const { hub } = this;
    const { equipment, credits, melees } = hub.save;
    const next = hub.eco.pouches[equipment.pouch];
    const pouch = next ? button(`${next.price}C`, () => { if (hub.buyPouch()) this.bought(t(`pouch.${equipment.pouch}` as TextKey)); }, "buy-pouch", "main") : el("span", { class: "now" }, t("gear.max"));
    if (next) (pouch as HTMLButtonElement).disabled = credits < next.price;
    return el("div", { class: "hub-scroll wide" },
      el("div", { class: "line" }, el("div", { class: "grow" },
        el("b", {}, t(`pouch.${Math.min(3, equipment.pouch + (next ? 1 : 0))}` as TextKey)),
        el("div", { class: "dim" }, next ? t("pouch.effect", { a: hub.ammoMax(), b: hub.ammoMax(equipment.pouch + 1) }) : t("ammo.have", { n: hub.save.ammo, max: hub.ammoMax() }))), pouch),
      ...Object.entries(hub.melees).map(([id, m]) => {
        const owned = melees.includes(id), name = t(`melee.${id}` as TextKey);
        const act = equipment.melee === id ? el("span", { class: "now" }, t("gear.now"))
          : button(owned ? t("gear.equip") : `${m.price}C`, () => { if (hub.takeMelee(id)) { if (owned) this.commit(); else this.bought(name); } }, `gear-${id}`, owned ? "" : "main");
        if (!owned && act instanceof HTMLButtonElement) act.disabled = credits < m.price;
        const art = meleeArt(m.art)?.canvas;
        art?.setAttribute("class", "arms");
        return el("div", { class: "line" }, art ?? null, el("div", { class: "grow" }, el("b", {}, name), el("div", { class: "dim" }, t(`melee.${id}.note` as TextKey))), act);
      }));
  }

  private store(): HTMLElement {
    const { hub } = this;
    const max = hub.bagSize(this.base.bagSize), { pack } = hub.save, id = this.picked;
    const packed = el("div", { class: "slots small", id: "pack" });
    pack.forEach((p, i) => {
      const cell = button("", () => { hub.unpack(i); this.commit(); }, `pack-${i}`, "slot");
      cell.setAttribute("aria-label", t("store.back", { name: itemName(p) }));
      cell.append(itemIcon(p));
      packed.append(cell);
    });
    const actions = el("div", { class: "row" });
    if (id) {
      const take = button(t("store.pack"), () => { hub.packItem(id, max); if (!hub.count(id)) this.picked = null; this.commit(); }, "btn-pack", "main");
      take.disabled = pack.length >= max;
      actions.append(take);
      if (hub.eco.stock[id]) actions.append(button(t("store.stock"), () => { hub.toStock(id); if (!hub.count(id)) this.picked = null; this.commit(); }, "btn-stock"));
    }
    const heal = id ? ITEMS[id]?.use?.amount : 0;
    return this.frame(t("store.title"), el("div", { class: "cols" }, this.grid(this.stored()), el("div", { class: "side" },
      id ? el("div", {}, el("b", {}, itemName(id)), el("span", { class: "dim" }, `　${heal ? t("bag.heal", { n: heal }) : t("bag.value", { value: hub.price(id) })}`)) : el("p", { class: "dim" }, t("store.hint")),
      actions,
      el("div", { class: "found0" }, t("store.packed", { n: pack.length, max })),
      pack.length ? packed : el("p", { class: "dim" }, t("store.noPack")))));
  }

  /** 費用の一覧と、実行のボタン */
  private cost(cost: Cost | null, label: string, id: string, run: () => void, blocked: string | null): HTMLElement {
    if (!cost) return el("p", { class: "dim" }, t("fac.max"));
    const go = button(label, () => { run(); this.commit(); }, id, "main");
    go.disabled = blocked !== null || !this.hub.affordable(cost);
    return el("div", { class: "buy" },
      el("div", { class: "costs grow" },
        cost.credits > 0 && el("span", { class: this.hub.save.credits < cost.credits ? "short" : "" }, `${cost.credits}C`),
        ...Object.entries(cost.items).map(([k, n]) => el("span", { class: this.hub.count(k) < n ? "short" : "" }, itemIcon(k), `${itemName(k)} ${this.hub.count(k)}/${n}`))),
      blocked && el("span", { class: "dim" }, blocked), go);
  }

  private facility(id: FacilityId): HTMLElement {
    const { hub } = this;
    const stage = hub.stage(id), text = (s: number): string => t(`fac.${id}.effect` as TextKey, { n: hub.effect(id, s) });
    const parts: HTMLElement[] = [
      el("p", {}, stage < 3 ? `${text(stage)}　→　${text(stage + 1)}` : text(stage)),
      this.cost(hub.facilityCost(id), t("fac.upgrade"), "btn-upgrade", () => hub.upgrade(id), null),
    ];
    if (id === "fac_bench") parts.push(el("div", { class: "sub" },
      el("b", {}, t("fac.weapon", { n: hub.weaponLevel, power: this.base.power + hub.weaponLevel * hub.eco.weapon.powerPerLevel })),
      this.cost(hub.weaponCost(), t("fac.weaponUp"), "btn-weapon", () => hub.upgradeWeapon(), hub.weaponCapped ? t("fac.capped") : null)));
    if (id === "fac_bench") {
      const { yield: n, items } = hub.eco.ammo;
      parts.push(el("div", { class: "sub" }, el("b", {}, `${t("ammo.name")}　${t("ammo.have", { n: hub.save.ammo, max: hub.ammoMax() })}`),
        this.cost({ credits: 0, items }, t("ammo.craft", { n }), "btn-craft-ammo", () => hub.craftAmmo(), hub.ammoRoom < n ? t("ammo.full", { n: hub.ammoRoom }) : null)));
    }
    if (id === "fac_pc") {
      const hot = hub.hot();
      parts.push(el("div", { class: "sub" }, el("b", {}, t(hot.length ? "fac.hot" : "fac.noPower")),
        el("div", { class: "costs", id: "hot-list" }, ...hot.map((k) => el("span", {}, itemIcon(k), `${itemName(k)} ${hub.price(k)}C`)))));
    }
    return this.frame(t("fac.title", { name: t(`fac.${id}` as TextKey), n: stage + 1 }), el("div", { class: "hub-scroll wide" }, ...parts));
  }

  private go(): HTMLElement {
    const { hub } = this;
    const plan = hub.plan(this.want);
    const free = (need: Need): boolean => plan.lines.find((l) => l.need === need)?.pay === "free";
    const tune = hub.tune(this.base, { hungry: free("food"), thirsty: free("water") });
    const lines = plan.lines.map(({ need, pay, options }) => el("div", { class: "line" },
      el("b", { class: "need" }, t(`need.${need}` as TextKey)),
      el("div", { class: "row pays" }, ...options.map((o) => {
        const label = o === "buy" ? t("pay.buy", { n: hub.eco.upkeep[need] })
          : o === "stock" ? t("pay.stock", { n: hub.save.supplies[need as "food" | "water"] }) : t(`pay.free.${need}` as TextKey);
        const b = button(label, () => { this.want = { ...this.want, [need]: o }; this.draw(); }, `pay-${need}-${o}`, pay === o ? "on" : "");
        b.setAttribute("aria-pressed", String(pay === o));
        return b;
      }))));
    return this.frame(t("go.title", { day: hub.save.day }),
      el("div", { class: "hub-scroll wide" }, ...lines),
      el("div", { class: "line go-foot" },
        el("div", { class: "grow" },
          plan.rent > 0 && el("div", { id: "go-rent", class: "warnText" }, `${t("need.rent")}　${plan.rentLent ? t("go.lent", { n: plan.rent }) : `${plan.rent}C`}`),
          el("div", { id: "go-total" }, t("go.total", { n: plan.total, left: hub.save.credits - plan.total })),
          el("div", { class: "dim" }, t("go.body", { hp: tune.hpMax, stamina: tune.staminaMax, n: hub.save.pack.length, max: tune.bagSize, ammo: hub.save.ammo, ammoMax: hub.ammoMax() }))),
        button(t("go.depart"), () => this.act.depart(plan), "btn-depart", "main")));
  }
}
