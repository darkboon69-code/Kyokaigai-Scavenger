import atlas from "../../assets/hub.json";
import { oddsFor, RARITIES, sure } from "../core/craft";
import GOODS from "../data/goods.json";
import type { Roll } from "../core/save/schema";
import type { Boost, FacilityId, Finding, Hub, Need, Pay, Plan, Recipe } from "../core/hub";
import { cutRate, FACILITIES } from "../core/hub";
import type { Atlas } from "../core/region";
import type { PlayerTuning } from "../core/sim/world";
import { loadBitmap, loadFonts } from "../platform/assets";
import { accText, itemHint, itemName } from "./bag-screen";
import { readNotes } from "../core/region";
import { noteScreen } from "./note-screen";
import { button, byId, el } from "./dom";
import { accLines, armorLine, ammoAll, ammoLines, ammoName, costLine, craftLines, FRAMES, gunLines, gunNote, gunPower, loadSheet, picture, sheet } from "./hub-parts";
import { ITEMS, itemIcon } from "./icons";
import { areaPanel, widePanel } from "./map-screen";
import { questLines, questName, questRooms } from "./quest-parts";
import type { TextKey } from "./text";
import { t } from "./text";

const ROOM = { w: 1493, h: 640 };
/** 部屋の絵の上での足元の位置と大きさ。寝袋だけは、絵にあるベッドの上に敷く */
const PLACE: Record<FacilityId, { sheet: string; x: number; y: number; scale: number; lift?: number }> = {
  fac_bed: { sheet: "HB-BED", x: 268, y: 542, scale: 0.72, lift: 52 },
  fac_stove: { sheet: "HB-STV", x: 486, y: 506, scale: 0.5 },
  fac_shower: { sheet: "HB-SHW", x: 372, y: 486, scale: 0.5 },
  fac_fridge: { sheet: "HB-FRG", x: 632, y: 490, scale: 0.5 },
  fac_bench: { sheet: "HB-BNC", x: 758, y: 542, scale: 0.54 },
  fac_lab: { sheet: "HB-ANL", x: 944, y: 520, scale: 0.5 },
  fac_pc: { sheet: "HB-PCR", x: 1110, y: 532, scale: 0.52 },
  fac_locker: { sheet: "HB-LCK", x: 1284, y: 522, scale: 0.52 },
};
/** 最初の段階では、まだ働かない設備 */
const NONE = new Set<FacilityId>(["fac_lab", "fac_fridge", "fac_shower"]);
/** 雨漏りを受けるバケツ。奥に置くコンロより手前に描き直す */
const BUCKET: [number, number][] = [[534, 430], [626, 430], [626, 462], [614, 530], [550, 530], [534, 462]];
const SHOP_NOTE: Record<string, TextKey> = { use_coffee: "shop.coffee", use_canfood: "shop.food", use_water: "shop.water", use_campkit: "shop.campkit" };
/** 部屋の絵にある棚板。小物を載せる棚は、これを写して作る */
const SHELF = { x: 166, y: 279, w: 125, h: 39 };
const SHELF_CUT = [
  [[166, 280], [207, 280], [290, 285], [291, 292], [274, 293], [255, 312], [255, 318], [248, 318], [248, 292], [201, 289], [182, 309], [182, 317], [174, 317], [173, 288], [166, 288]],
  [[181, 290], [193, 290], [181, 306]], [[255, 293], [267, 293], [255, 308]], // 腕木のすきま
];
/** 訪ねてきた闇ブローカーの札を置く所（部屋の絵の上） */
const GUEST = { x: 1020, y: 262 };
/** どの画面でも必ず見せる横幅 */
const KEEP_W = 1300;

let rooms: (ImageBitmap | null)[] = [];
export async function loadHubArt(): Promise<void> {
  [rooms] = await Promise.all([Promise.all(["HB-ROOM-1.webp", "HB-ROOM-2.webp"].map(loadBitmap)), loadSheet(), loadFonts()]);
}

/** できることがある札に、赤い「!」を書き足す */
function marked(b: HTMLButtonElement, on: boolean): HTMLButtonElement {
  if (on) b.append(el("i", { class: "new" }));
  return b;
}

type ShopTab = "sell" | "buy" | "gear" | "room-goods" | "repay";
type Panel = "room" | "quest" | "wide" | "area" | ShopTab | "store" | "wear" | "go" | "forge" | "broker" | "backjob" | FacilityId;
type Face = 0 | 1 | 2 | 3; // 普通、笑顔、不機嫌、心配

export interface HubActions {
  /** 何かが変わるたびに呼ぶ。保存に使う */
  changed(): void;
  depart(plan: Plan, gate: string): void;
  /** 出撃地点に選べる昇降機 */
  gates(): { id: string; name: string }[];
  toTitle(): void;
  /** 広域地図に載せるエリア。手前から順に */
  atlases: Atlas[];
}

/** 拠点の画面。部屋の絵の上に、設備の札と操作の枠を重ねる */
export class HubScreen {
  private panel: Panel = "room";
  private picked: string | null = null;
  /** 再構築に入れた素材 */
  private mats: string[] = [];
  private from: string | null = null;
  /** 部屋の地図を開いているエリア */
  private area: Atlas | null = null;
  private want: Partial<Record<Need, Pay>> = {};
  /** さっき調べた品の中身か、作った料理 */
  private done = "";
  private say: { face: Face; text: string } | null = null;
  private readonly canvas = el("canvas", { class: "hub-room" });

  constructor(private readonly hub: Hub, private readonly base: PlayerTuning, private readonly act: HubActions, private lapsed: string[] = []) {}

  /** 今の段階の部屋の絵 */
  private get room(): ImageBitmap | null {
    return rooms[this.hub.roomStage - 1] ?? null;
  }

  private open(panel: Panel): void {
    this.panel = panel;
    this.picked = null;
    this.mats = [];
    this.say = null;
    this.done = "";
    document.querySelector(".hub-scroll")?.scrollTo(0, 0); // 前の画面で送った位置を、次の画面に持ち込まない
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
    const g = this.canvas.getContext("2d"), { room } = this;
    if (g) {
      g.setTransform(dpr * scale, 0, 0, dpr * scale, left * dpr, top * dpr);
      if (room) g.drawImage(room, 0, 0, ROOM.w, ROOM.h);
      this.goods(g, "wall");
      const byDepth = [...FACILITIES].sort((a, b) => PLACE[a].y - PLACE[b].y); // 奥の物から描く
      for (const id of byDepth) {
        const p = PLACE[id], stage = this.hub.stage(id), f = FRAMES[`${p.sheet}.${stage}`];
        if (!f || !sheet) continue;
        const k = p.scale / atlas.scale, y = p.y - (stage === 0 ? p.lift ?? 0 : 0);
        g.drawImage(sheet, f[0], f[1], f[2], f[3], p.x - f[4] * k, y - f[5] * k, f[2] * k, f[3] * k);
        if (id !== "fac_stove" || !room || this.hub.roomStage > 1) continue; // 雨漏りが直れば、バケツもない
        g.save();
        g.beginPath();
        for (const [bx, by] of BUCKET) g.lineTo(bx, by);
        g.clip();
        g.drawImage(room, 0, 0, ROOM.w, ROOM.h);
        g.restore();
      }
      this.goods(g, "floor");
      if (this.hub.save.arrears.power) { // 電気が止まった部屋は暗い
        g.fillStyle = "rgb(8 10 18 / .6)";
        g.fillRect(0, 0, ROOM.w, ROOM.h);
      }
    }
    this.tags(box, left, top, scale);
  }

  /** 飾ってある生活小物。壁の物は設備の奥、床の物は設備の手前に描く */
  private goods(g: CanvasRenderingContext2D, on: string): void {
    const { room } = this;
    const list = GOODS.list.map((good, i) => ({ ...good, f: FRAMES[`${GOODS.sheet}.${i}`] })).filter((good) => good.on === on && this.hub.shown(good.id)).sort((a, b) => a.y - b.y);
    if (on === "wall") for (const s of GOODS.shelves) if (room && s.holds.some((id) => this.hub.shown(id))) {
      const k = s.w / SHELF.w;
      g.save();
      g.translate(s.x - SHELF.x * k, s.y - 4 - SHELF.y * k);
      g.scale(k, k);
      g.beginPath();
      for (const ring of SHELF_CUT) {
        ring.forEach(([x = 0, y = 0], i) => { if (i) g.lineTo(x, y); else g.moveTo(x, y); });
        g.closePath();
      }
      g.clip("evenodd");
      g.drawImage(room, SHELF.x, SHELF.y, SHELF.w, SHELF.h, SHELF.x, SHELF.y, SHELF.w, SHELF.h);
      g.restore();
    }
    for (const { f, x, y, scale: k } of list) {
      if (!f || !sheet) continue;
      if (on === "floor") {
        g.fillStyle = "rgb(0 0 0 / .3)";
        g.beginPath();
        g.ellipse(x, y - 2, f[2] * k * 0.42, 6, 0, 0, Math.PI * 2);
        g.fill();
      }
      g.drawImage(sheet, f[0], f[1], f[2], f[3], x - f[4] * k, y - f[5] * k, f[2] * k, f[3] * k);
    }
    if (this.hub.save.arrears.power) return;
    g.save();
    g.globalCompositeOperation = "lighter";
    for (const { glow, x, y } of list) {
      const [dx, dy, r] = glow ?? [];
      if (dx === undefined || dy === undefined || r === undefined) continue;
      const light = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
      light.addColorStop(0, "rgb(255 190 90 / .3)");
      light.addColorStop(1, "rgb(255 190 90 / 0)");
      g.fillStyle = light;
      g.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
    }
    g.restore();
  }

  /** 設備の札を、設備の頭の上に置く */
  private tags(box: HTMLElement, left: number, top: number, scale: number): void {
    const tags: { el: HTMLElement; x: number; y: number }[] = [];
    for (const id of FACILITIES) {
      const tag = box.querySelector<HTMLElement>(`#hub-${id}`);
      const p = PLACE[id], f = FRAMES[`${p.sheet}.${this.hub.stage(id)}`];
      if (!tag || !f) continue;
      const h = Math.min(165, (f[5] * p.scale) / atlas.scale) + (this.hub.stage(id) === 0 ? p.lift ?? 0 : 0);
      tags.push({ el: tag, x: left + p.x * scale, y: top + (p.y - h) * scale });
    }
    const guest = box.querySelector<HTMLElement>("#hub-broker");
    if (guest) tags.push({ el: guest, x: left + GUEST.x * scale, y: top + GUEST.y * scale });
    // 札どうしが重なるときは、後ろの札を上へ逃がす
    tags.sort((a, b) => b.y - a.y);
    tags.forEach((tag, i) => {
      const w = tag.el.offsetWidth, h = tag.el.offsetHeight;
      for (let moved = true; moved;) {
        moved = false;
        for (const o of tags.slice(0, i)) if (Math.abs(o.x - tag.x) < (w + o.el.offsetWidth) / 2 + 2 && Math.abs(o.y - tag.y) < h + 2) { tag.y = o.y - h - 3; moved = true; }
      }
      tag.el.style.left = `${tag.x}px`;
      tag.el.style.top = `${tag.y}px`;
    });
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
      this.lapsed.length > 0 && el("span", { class: "warnText" }, t("quest.lapsed", { name: this.lapsed.map(questName).join("・") })),
      save.arrears.power && el("span", { class: "warnText" }, t("hub.dark")));

    const root = el("div", { class: "hub" }, this.canvas, top);
    this.canvas.onclick = this.panel === "room" ? () => root.classList.toggle("look") : null; // 何もない所を押すと、札をよけて部屋を眺める
    if (this.panel === "room") {
      for (const id of FACILITIES) {
        const cost = this.hub.facilityCost(id);
        const ready = this.hub.affordable(cost) || (id === "fac_lab" && this.hub.scansLeft > 0 && this.unknowns().length > 0) || (id === "fac_bench" && (!!this.hub.gun?.pending || (!this.hub.weaponCapped && this.hub.affordable(this.hub.weaponCost())) || (!this.hub.armorCapped && this.hub.affordable(this.hub.armorCost()))));
        root.append(marked(button(id === "fac_stove" ? t("fac.stoveTag") : t(`fac.${id}` as TextKey), () => this.open(id), `hub-${id}`, "hub-tag"), ready));
      }
      if (this.hub.brokerHere) {
        const guest = button("", () => this.open("broker"), "hub-broker", "hub-tag guest");
        guest.append(picture("NP-BRK.0", "guest-face"), t("brk.tag"));
        root.append(marked(guest, this.brokerGoods().length > 0));
      }
      root.append(el("div", { class: "hub-bar" },
        button(t("hub.shop"), () => this.open("sell"), "btn-shop"),
        button(t("hub.store"), () => this.open("store"), "btn-store"),
        marked(button(t("quest.btn"), () => this.open("quest"), "btn-quest"), this.questMark()),
        marked(button(t("hub.wear"), () => this.open("wear"), "btn-wear"), this.hub.worn().length < this.hub.accSlots && this.stored().some((id) => this.hub.isAccessory(id))),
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
    if (panel === "sell" || panel === "buy" || panel === "gear" || panel === "room-goods" || panel === "repay") return this.shop(panel);
    if (panel === "store") return this.store();
    if (panel === "wear") return this.wear();
    if (panel === "quest") return this.quest();
    if (panel === "broker" || panel === "backjob") return this.broker(panel);
    if (panel === "go") return this.go();
    if (panel === "wide") return widePanel(this.act.atlases, this.hub.save, null, (a) => { this.area = a; this.open("area"); }, button(t("common.back"), () => this.open("fac_pc"), "btn-back"));
    if (panel === "area" && this.area) return areaPanel(this.area, this.hub.save, null, questRooms(this.hub.quests), button(t("common.back"), () => this.open("wide"), "btn-back"));
    if (panel === "forge") return this.hub.gun?.pending ? this.compare(this.hub.gun, this.hub.gun.pending) : this.forge();
    return this.facility(panel as FacilityId);
  }

  private frame(title: string, ...body: (HTMLElement | false | null)[]): HTMLElement {
    return el("div", { class: "panel hub-panel" },
      el("div", { class: "head" }, el("h2", {}, title), button(t("common.back"), () => this.open(this.panel === "forge" ? "fac_bench" : "room"), "btn-back")), ...body);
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
      else if (this.hub.isSupply(id)) cell.append(el("i", { class: "mark" }, "備"));
      else if (this.hub.needed(id) > 0) cell.append(el("i", { class: "mark" }, "材"));
      box.append(cell);
    }
    return el("div", { class: "hub-scroll" }, ids.length ? box : el("p", { class: "dim" }, t("store.empty")));
  }

  private stored(): string[] {
    return Object.keys(ITEMS).filter((id) => this.hub.count(id) > 0);
  }

  private shop(tab: ShopTab): HTMLElement {
    const { hub } = this;
    const { save } = hub;
    const talk = this.say ?? (save.debt > 0 ? { face: 2 as Face, text: t("sis.debt") }
      : save.credits < 100 && !this.stored().length ? { face: 3 as Face, text: t("sis.poor") }
      : { face: 0 as Face, text: t(tab === "sell" ? "sis.sell" : tab === "gear" ? "sis.gear" : tab === "room-goods" ? "sis.room" : "sis.buy") });
    const tabs = el("div", { class: "row tabs" },
      button(t("shop.sell"), () => this.open("sell"), "tab-sell", tab === "sell" ? "on" : ""),
      button(t("shop.buy"), () => this.open("buy"), "tab-buy", tab === "buy" ? "on" : ""),
      button(t("shop.gear"), () => this.open("gear"), "tab-gear", tab === "gear" ? "on" : ""),
      button(t("shop.room"), () => this.open("room-goods"), "tab-room", tab === "room-goods" ? "on" : ""),
      (save.debt > 0 || tab === "repay") && button(t("shop.repay"), () => this.open("repay"), "tab-repay", tab === "repay" ? "on" : ""));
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
          itemHint(id) && el("div", { class: "dim hint" }, itemHint(id)),
          hub.isSupply(id) && el("div", { class: "dim", id: "sell-supply" }, t("shop.supply")),
          accText(id) && el("div", { class: "msg0" }, accText(id)),
          hub.isUnknown(id) && el("div", { class: "dim" }, t("shop.unknown")),
          need > 0 && el("div", { class: "dim" }, t("shop.needed", { n: need })),
          el("div", { class: "row" },
            button(t("shop.one"), () => sell([[id, 1]]), "btn-sell-one", "main"),
            hub.count(id) > 1 && !hub.isSupply(id) ? button(t("shop.all"), () => sell([[id, hub.count(id)]]), "btn-sell-all") : null))
          : el("p", { class: "dim" }, t("shop.hint")),
        el("div", { class: "row" }, all)));
    } else if (tab === "gear") main = this.gear();
    else if (tab === "room-goods") main = this.goodsList();
    else if (tab === "repay") main = this.repay();
    else {
      main = el("div", { class: "hub-scroll wide" }, ...ammoLines(hub, (name) => this.bought(name)), ...hub.eco.shop.map(({ item, price }) => {
        const b = button(`${price}C`, () => {
          if (hub.buy(item)) this.say = { face: 1, text: t("sis.bought", { name: itemName(item) }) };
          this.commit();
        }, `buy-${item}`, "main");
        b.disabled = save.credits < price;
        const heal = ITEMS[item]?.use?.amount;
        return el("div", { class: "line" }, itemIcon(item),
          el("div", { class: "grow" }, el("b", {}, itemName(item)),
            el("div", { class: "dim" }, `${heal ? t("bag.heal", { n: heal }) : accText(item) || t(SHOP_NOTE[item] ?? "shop.water")}・${t("shop.have", { n: hub.count(item) })}`)), b);
      }));
    }
    return el("div", { class: "panel hub-panel shop" },
      el("div", { class: "sis" }, picture(`NP-SIS.${talk.face}`, "face")),
      el("div", { class: "grow" },
        el("div", { class: "head" }, el("p", { id: "sis-say" }, talk.text), button(t("common.back"), () => this.open("room"), "btn-back")),
        tabs, main));
  }

  /** 生活小物。強さは変わらない。買うと部屋に飾られ、あとからしまえる */
  /** 部屋の手入れ。設備や小物でなく、部屋そのものが良くなる */
  private repair(): HTMLElement | null {
    const { hub } = this, { nextRoom: next, roomStage: stage } = hub;
    if (!next) return stage > 1 ? el("div", { class: "line", id: "room-now" }, el("div", { class: "grow" }, el("b", {}, t(`repair.${stage}` as TextKey)), el("div", { class: "dim" }, t(`repair.${stage}.done` as TextKey))), el("span", { class: "now" }, t("repair.ok"))) : null;
    return el("div", { class: "line", id: "room-next" }, el("div", { class: "grow" }, el("b", {}, t(`repair.${stage + 1}` as TextKey)),
      el("div", { class: "dim" }, t("repair.effect", { hp: next.hp, stamina: next.stamina })),
      costLine(hub, next.cost, t("repair.go"), "btn-repair", () => { if (hub.improveRoom()) this.bought(t(`repair.${hub.roomStage}` as TextKey)); }, null)));
  }

  private goodsList(): HTMLElement {
    const { hub } = this;
    return el("div", { class: "hub-scroll wide" }, this.repair(), el("p", { class: "dim" }, t("goods.look")), ...GOODS.list.map(({ id, price }, i) => {
      const owned = hub.save.goods.includes(id), name = t(`goods.${id}` as TextKey);
      const act = button(owned ? t(hub.shown(id) ? "goods.away" : "goods.put") : `${price}C`, () => {
        if (owned) { hub.toggleGood(id); this.commit(); } else if (hub.buyGood(id, price)) this.bought(name);
      }, `good-${id}`, owned ? "" : "main");
      act.disabled = !owned && hub.save.credits < price;
      return el("div", { class: "line" }, picture(`${GOODS.sheet}.${i}`, "good"), el("div", { class: "grow" }, el("b", {}, name), el("div", { class: "dim" }, t(`goods.${id}.note` as TextKey))), act);
    }));
  }

  /** 立て替えの返済。一部だけでも返せる */
  private repay(): HTMLElement {
    const { hub } = this;
    const { debt, credits } = hub.save;
    if (debt <= 0) return el("div", { class: "hub-scroll wide" }, el("p", { class: "dim", id: "repay-left" }, t("repay.none")));
    const pay = (want: number, label: string, id: string, main = ""): HTMLButtonElement => {
      const b = button(label, () => {
        const n = hub.repay(want);
        this.say = { face: 1, text: hub.save.debt > 0 ? t("sis.paid", { n, left: hub.save.debt }) : t("sis.paidOff", { n }) };
        this.commit();
      }, id, main);
      b.disabled = credits < want;
      return b;
    };
    const all = Math.min(debt, credits);
    return el("div", { class: "hub-scroll wide" },
      el("div", { class: "line" }, el("div", { class: "grow" },
        el("b", { id: "repay-left" }, t("hub.debt", { n: debt })),
        el("div", { class: "dim" }, t("repay.have", { n: credits })))),
      el("div", { class: "row" },
        debt > 100 && pay(100, t("repay.some", { n: 100 }), "repay-100"),
        all > 0 && all !== 100 || debt <= 100 ? pay(Math.max(1, all), t(all === debt ? "repay.all" : "repay.most", { n: all }), "repay-all", "main") : null),
      el("p", { class: "dim" }, t("repay.note", { n: Math.round(hub.eco.repayRate * 100) })));
  }

  private bought(name: string): void {
    this.say = { face: 1, text: t("sis.bought", { name }) };
    this.commit();
  }

  /** 弾帯と近接武器 */
  private gear(): HTMLElement {
    const { hub } = this;
    const { equipment, credits, melees } = hub.save;
    const next = hub.eco.pouches[equipment.pouch];
    const pouch = next ? button(`${next.price}C`, () => { if (hub.buyPouch()) this.bought(t(`pouch.${equipment.pouch}` as TextKey)); }, "buy-pouch", "main") : el("span", { class: "now" }, t("gear.max"));
    if (next) (pouch as HTMLButtonElement).disabled = credits < next.price;
    const bag = hub.eco.bags[equipment.bag], shown = Math.min(hub.eco.bags.length, equipment.bag + 1), size = (n: number): number => hub.bagSize(this.base.bagSize, n);
    const bagBuy = bag ? button(`${hub.bagPrice}C`, () => { if (hub.buyBag()) this.bought(t(`bagpack.${equipment.bag}` as TextKey)); }, "buy-bag", "main") : el("span", { class: "now" }, t("gear.max"));
    if (bag) (bagBuy as HTMLButtonElement).disabled = credits < (hub.bagPrice ?? 0);
    const slot = hub.slotPrice;
    const slotBuy = slot === null ? el("span", { class: "now" }, t("gear.max")) : button(`${slot}C`, () => { if (hub.buySlot()) this.bought(t("slot.name")); }, "buy-slot", "main");
    if (slot !== null) (slotBuy as HTMLButtonElement).disabled = credits < slot;
    return el("div", { class: "hub-scroll wide" },
      el("div", { class: "line" }, picture(`BAG.${shown}`, "arms bagpack"), el("div", { class: "grow" },
        el("b", { id: "bagpack-name" }, t(`bagpack.${shown}` as TextKey)),
        el("div", { class: "dim" }, bag ? t("bagpack.effect", { a: size(equipment.bag), b: size(shown), n: shown, max: hub.eco.bags.length }) : t("bagpack.have", { n: size(equipment.bag) })), !!bag && hub.bagPrice !== bag.price && el("div", { class: "msg0" }, t("bagpack.half", { price: bag.price }))), bagBuy),
      el("div", { class: "line" }, el("div", { class: "grow" },
        el("b", {}, t(`pouch.${Math.min(3, equipment.pouch + (next ? 1 : 0))}` as TextKey)),
        el("div", { class: "dim" }, next ? hub.cals().map((cal) => t("pouch.effect", { name: ammoName(cal), a: hub.ammoMax(cal), b: hub.ammoMax(cal, equipment.pouch + 1) })).join("・") : ammoAll(hub))), pouch),
      el("div", { class: "line" }, el("div", { class: "grow" },
        el("b", {}, t("slot.name")),
        el("div", { class: "dim" }, slot === null ? t("slot.have", { n: hub.accSlots }) : t("slot.effect", { a: hub.accSlots, b: hub.accSlots + 1 }))), slotBuy),
      ...Object.entries(hub.melees).map(([id, m]) => {
        const owned = melees.includes(id), name = t(`melee.${id}` as TextKey);
        const act = equipment.melee === id ? el("span", { class: "now" }, t("gear.now"))
          : button(owned ? t("gear.equip") : `${m.price}C`, () => { if (hub.takeMelee(id)) { if (owned) this.commit(); else this.bought(name); } }, `gear-${id}`, owned ? "" : "main");
        if (!owned && act instanceof HTMLButtonElement) act.disabled = credits < m.price;
        return el("div", { class: "line" }, picture(m.art, "arms"), el("div", { class: "grow" }, el("b", {}, name), el("div", { class: "dim" }, t(`melee.${id}.note` as TextKey))), act);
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
      id ? el("div", {}, el("b", {}, itemName(id)), el("span", { class: "dim" }, `　${accText(id) ? accText(id) : heal ? t("bag.heal", { n: heal }) : t("bag.value", { value: hub.price(id) })}`), itemHint(id) && el("div", { class: "dim hint" }, itemHint(id))) : el("p", { class: "dim" }, t("store.hint")),
      actions,
      el("div", { class: "found0" }, t("store.packed", { n: pack.length, max })),
      pack.length ? packed : el("p", { class: "dim" }, t("store.noPack")))));
  }

  /** アクセサリーの付け替えと強化 */
  private wear(): HTMLElement {
    const { hub } = this, lines = accLines(hub, () => this.commit(), Infinity, true);
    return this.frame(t("wear.title", { n: hub.worn().length, max: hub.accSlots }),
      el("div", { class: "hub-scroll wide" }, armorLine(hub, () => this.commit()), ...lines, ...(lines.length ? [] : [el("p", {}, t("wear.empty"))]),
        el("p", { class: "dim" }, t("wear.note"), hub.slotPrice !== null && t("wear.more"))));
  }

  /** 闇ブローカーが買う、手持ちの品 */
  private brokerGoods(): string[] {
    return this.stored().filter((id) => this.hub.brokerPrice(id) > 0);
  }

  /** 3日ごとに訪ねてくる闇ブローカー。未鑑定品を高く買い、裏の依頼を持ってくる */
  private broker(tab: "broker" | "backjob"): HTMLElement {
    const { hub } = this, goods = this.brokerGoods(), id = this.picked;
    const talk = this.say ?? { face: (tab === "backjob" ? 2 : goods.length ? 3 : 0) as Face, text: t(tab === "backjob" ? "brk.jobs" : goods.length ? "brk.sell" : "brk.empty") };
    const sell = (want: number): void => {
      if (!id) return;
      const gain = hub.sellBroker(id, want);
      this.say = { face: 1, text: t("brk.sold", { gain }) };
      if (!hub.count(id)) this.picked = null;
      this.commit();
    };
    const need = id ? hub.needed(id) : 0;
    const main = tab === "backjob" ? el("div", { class: "hub-scroll wide" }, ...questLines(hub, (text) => { this.say = text ? { face: 1, text } : null; this.commit(); }, true))
      : el("div", { class: "cols" }, this.grid(goods), el("div", { class: "side" },
        id ? el("div", {},
          el("b", {}, itemName(id)),
          el("div", { id: "brk-price" }, t("shop.price", { value: hub.brokerPrice(id), n: hub.count(id) })),
          el("div", { class: "dim" }, t("brk.compare", { value: hub.price(id) })),
          need > 0 && el("div", { class: "dim" }, t("shop.needed", { n: need })),
          el("div", { class: "row" }, button(t("shop.one"), () => sell(1), "brk-sell-one", "main"),
            hub.count(id) > 1 ? button(t("shop.all"), () => sell(hub.count(id)), "brk-sell-all") : null))
          : el("p", { class: "dim" }, t("brk.hint"))));
    return el("div", { class: "panel hub-panel shop" },
      el("div", { class: "sis" }, picture(`NP-BRK.${talk.face}`, "face")),
      el("div", { class: "grow" },
        el("div", { class: "head" }, el("p", { id: "brk-say" }, talk.text), button(t("common.back"), () => this.open("room"), "btn-back")),
        el("div", { class: "row tabs" },
          button(t("shop.sell"), () => this.open("broker"), "tab-broker", tab === "broker" ? "on" : ""),
          button(t("brk.tab"), () => this.open("backjob"), "tab-backjob", tab === "backjob" ? "on" : "")), main));
  }

  /** 報告できる依頼があるか、まだ1度も依頼を受けていない */
  private questMark(): boolean {
    const { quests } = this.hub;
    return quests.active.some((q) => quests.ready(q.id, (id) => this.hub.count(id))) || (quests.trust === 0 && !quests.active.length);
  }

  private quest(): HTMLElement {
    const { quests } = this.hub;
    const note = this.done || (this.lapsed.length ? t("quest.lapsed", { name: this.lapsed.map(questName).join("・") }) : "");
    const ready = quests.active.some((q) => quests.ready(q.id, (id) => this.hub.count(id)));
    const face = this.done ? 1 : this.lapsed.length ? 2 : ready ? 3 : 0;
    return el("div", { class: "panel hub-panel shop" },
      el("div", { class: "sis op" }, picture(`NP-OPR.${face}`, "face")),
      el("div", { class: "grow" },
        el("div", { class: "head" }, el("h2", {}, t("quest.title", { n: quests.active.length, max: quests.data.max, trust: quests.trust })), button(t("common.back"), () => this.open("room"), "btn-back")),
        note !== "" ? el("div", { class: "msg0", id: "quest-note" }, note) : el("p", { id: "op-say" }, t(ready ? "op.ready" : "op.hello")),
        el("div", { class: "hub-scroll wide" }, ...questLines(this.hub, (text) => { this.done = text; this.lapsed = []; this.commit(); }))));
  }

  private facility(id: FacilityId): HTMLElement {
    const { hub } = this;
    const stage = hub.stage(id), text = (s: number): string => s === 0 && NONE.has(id) ? t(`fac.${id}.none` as TextKey) : t(`fac.${id}.effect` as TextKey, { n: hub.effect(id, s) });
    const parts: HTMLElement[] = [
      el("p", {}, stage < 3 ? `${text(stage)}　→　${text(stage + 1)}` : text(stage)),
      costLine(hub, hub.facilityCost(id), t(NONE.has(id) && stage === 0 ? "fac.build" : "fac.upgrade"), "btn-upgrade", () => { hub.upgrade(id); this.commit(); }, null),
    ];
    if (id === "fac_bench" && hub.gun) {
      const tune = hub.tune(this.base, null), grown = hub.nextGun, { growth } = hub;
      const power = gunPower(tune.power, tune.pellets), nextName = growth ? t(`gun.${growth.to}` as TextKey) : "";
      const line = costLine(hub, hub.weaponCost(), t(grown ? "gun.evolveTo" : "fac.weaponUp", grown ? { name: t(`gun.${grown}` as TextKey) } : {}), "btn-weapon", () => { hub.upgradeWeapon(); this.commit(); }, hub.weaponCapped ? t("fac.capped") : null);
      const forge = button(t(hub.gun.pending ? "forge.choose" : "forge.go"), () => this.open("forge"), "btn-forge", hub.gun.pending ? "main" : "");
      const growing = grown ? el("div", { class: "line", id: "evolve" }, picture(hub.guns[hub.gun.def]?.art ?? "", "arms"), el("span", { class: "dim" }, "→"), picture(hub.guns[grown]?.art ?? "", "arms"),
        el("div", { class: "grow" }, el("b", {}, nextName), el("div", { class: "dim" }, t("gun.evolveNote", { now: power, next: gunPower(hub.grownPower(this.base), hub.guns[grown]?.tune.pellets) }))))
        : growth && el("div", { class: "dim", id: "evolve-hint" }, t("gun.evolveHint", { n: growth.level, name: nextName }));
      parts.push(el("div", { class: "sub" },
        el("b", {}, t("fac.weapon", { name: this.gunName(), n: hub.weaponLevel, power }), "　", this.badge(hub.gun.rarity)), growing,
        el("div", { class: "buy" }, line, forge)));
      const plans = hub.plans().map((gun) => el("div", { class: "line gun-plan" }, picture(hub.guns[gun]?.art ?? "", "arms"), el("div", { class: "grow" },
        el("b", {}, t(`gun.${gun}` as TextKey)), el("div", { class: "dim" }, gunNote(hub, gun)),
        costLine(hub, hub.guns[gun]?.build ?? null, t("gun.assemble"), `btn-build-${gun}`, () => { hub.assemble(gun); this.commit(); }, null))));
      const more = hub.owned().length > 1;
      if (more || plans.length) parts.push(el("div", { class: "sub", id: "guns" }, ...plans, ...(more ? gunLines(hub, () => this.commit()) : [])));
      parts.push(...craftLines(hub, () => this.commit()), armorLine(hub, () => this.commit()));
      if (more) parts.push(el("p", { class: "dim" }, t("gun.two")));
      parts.push(el("p", { class: "dim" }, t("fac.weaponNote"), !more && !plans.length ? `。${t("gun.hint")}` : ""));
    }
    if (id === "fac_lab") parts.push(...this.lab());
    if (id === "fac_stove") parts.push(...this.stove());
    if (id === "fac_fridge" && stage > 0) parts.push(...this.fridge());
    if (id === "fac_shower" && stage > 0) {
      const off = hub.save.arrears.power;
      parts.push(el("div", { class: "sub" }, el("b", { id: "shower-now", class: off ? "warnText" : "" }, off ? t("shower.noPower") : t("shower.on", { n: hub.effect(id) })), el("p", { class: "dim" }, t("shower.note"))));
    }
    if (id === "fac_pc") {
      const hot = hub.hot();
      parts.push(el("div", { class: "line", id: "pc-map" }, el("div", { class: "grow" }, el("b", {}, t("map.wide")), el("div", { class: "dim" }, t("map.wideNote"))), button(t("map.look"), () => this.open("wide"), "btn-wide")));
      const notes = readNotes(hub.save);
      if (notes.length) parts.push(el("div", { class: "line", id: "pc-notes" }, el("div", { class: "grow" }, el("b", {}, `${t("note.btn")}　${t("note.count", { n: notes.length })}`), el("div", { class: "dim" }, t("note.sub"))),
        button(t("hud.note"), () => noteScreen(notes, 0, () => this.draw()), "btn-notes")));
      parts.push(el("div", { class: "sub" }, el("b", {}, t(hot.length ? "fac.hot" : "fac.noPower")),
        el("div", { class: "costs", id: "hot-list" }, ...hot.map((k) => el("span", {}, itemIcon(k), `${itemName(k)} ${hub.price(k)}C`)))));
    }
    return this.frame(t("fac.title", { name: t(`fac.${id}` as TextKey), n: stage + 1 }), el("div", { class: "hub-scroll wide" }, ...parts));
  }

  // ---- 解析と料理 ----

  private unknowns(): string[] {
    return this.stored().filter((id) => this.hub.isUnknown(id));
  }

  private lab(): HTMLElement[] {
    const { hub } = this, ids = this.unknowns(), left = hub.scansLeft, built = hub.stage("fac_lab") > 0;
    const state = !built ? t("lab.needLab") : hub.save.arrears.power ? t("lab.noPower") : t("lab.left", { n: left });
    const lines = ids.map((id) => {
      const go = button(t("lab.scan"), () => {
        const got: Finding | null = hub.scan(id);
        if (got) this.done = got.item;
        this.say = got && { face: 1, text: t("lab.got", { name: itemName(got.item), n: got.n }) };
        this.commit();
      }, `btn-scan-${id}`, "main");
      go.disabled = left <= 0;
      const odds = hub.scanOdds(id).map(([kind, n]) => t("lab.odds", { kind: t(`kind.${kind}` as TextKey), n: Math.round(n) })).join("・");
      return el("div", { class: "line" }, itemIcon(id), el("div", { class: "grow" }, el("b", {}, `${itemName(id)} ×${hub.count(id)}`), el("div", { class: "dim" }, odds)), go);
    });
    return [el("div", { class: "sub told" }, el("span", { id: "lab-left", class: built && hub.save.arrears.power ? "warnText" : "" }, state), this.result()),
      ...lines, ...(ids.length ? [] : [el("p", { class: "dim" }, t("lab.none"))])];
  }

  /** 調べた中身や、できた料理を目立たせる */
  private result(): HTMLElement | null {
    return this.say && this.done ? el("div", { class: "result", id: "fac-result" }, itemIcon(this.done), el("b", {}, this.say.text)) : null;
  }

  private boostText(b: Boost): string {
    return [b.hp && t("boost.hp", { n: b.hp }), b.stamina && t("boost.stamina", { n: b.stamina }), b.power && t("boost.power", { n: Math.round(b.power * 100) }), b.wade && t("boost.wade"), b.resist && t("boost.resist", { n: Math.round(b.resist * 100) })].filter(Boolean).join("・");
  }

  private stove(): HTMLElement[] {
    const { hub } = this, { known, next } = hub.recipes(), name = (r: { id: string }): string => t(`recipe.${r.id}` as TextKey);
    const { meal } = hub.save;
    const line = (r: Recipe): HTMLElement => {
      const go = button(t(r.boost ? "stove.eat" : "stove.make"), () => {
        if (!hub.cook(r)) return;
        this.done = r.icon;
        this.say = { face: 1, text: r.makes ? t("stove.made", { name: itemName(r.makes.item), n: r.makes.n }) : hub.leftovers().length ? t("fridge.kept", { name: name(r), n: hub.leftovers().length }) : t("stove.ate", { name: name(r) }) };
        this.commit();
      }, `btn-cook-${r.id}`, "main");
      go.disabled = !hub.canCook(r);
      const heal = ITEMS[r.makes?.item ?? ""]?.use?.amount;
      const what = r.makes ? (heal ? t("recipe.portable", { heal, n: r.makes.n }) : t("recipe.water", { name: itemName(r.makes.item), n: r.makes.n })) : this.boostText(r.boost ?? {});
      return el("div", { class: "line" }, itemIcon(r.icon), el("div", { class: "grow" }, el("b", {}, name(r)), el("span", { class: "dim" }, `　${what}`),
        el("div", { class: "costs small" }, ...Object.entries(r.needs).map(([id, n]) => el("span", { class: hub.larder(id) < n ? "short" : "" }, itemIcon(id), `${itemName(id)} ${hub.larder(id)}/${n}`)))), go);
    };
    return [el("div", { class: "sub told" }, this.result() ?? (meal ? el("b", { id: "meal-now", class: "msg0" }, t("stove.ate", { name: name({ id: meal }) })) : el("b", {}, t("stove.title")))),
      ...known.map(line),
      ...(next ? [el("p", { class: "dim" }, t("stove.next", { name: name(next) }))] : []),
      el("p", { class: "dim" }, t("stove.note"))];
  }

  private fridge(): HTMLElement[] {
    const { hub } = this, { meal, arrears } = hub.save, left = hub.leftovers();
    const lines = [...new Set(left)].map((id) => {
      const r = hub.eco.recipes.find((v) => v.id === id);
      const go = button(t("fridge.eat"), () => { hub.eatLeftover(id); this.commit(); }, `btn-eat-${id}`, "main");
      go.disabled = meal !== "";
      return el("div", { class: "line" }, itemIcon(r?.icon ?? ""), el("div", { class: "grow" }, el("b", {}, `${t(`recipe.${id}` as TextKey)} ×${left.filter((v) => v === id).length}`), el("span", { class: "dim" }, `　${this.boostText(r?.boost ?? {})}`)), go);
    });
    return [el("div", { class: "sub told" }, el("b", { id: "fridge-now", class: arrears.power ? "warnText" : "" }, arrears.power ? t("fridge.noPower") : t("fridge.have", { n: left.length, max: hub.fridgeRoom })),
      meal !== "" && el("span", { class: "msg0" }, t("stove.ate", { name: t(`recipe.${meal}` as TextKey) }))),
      ...lines, ...(left.length || arrears.power ? [] : [el("p", { class: "dim" }, t("fridge.empty"))]),
      el("p", { class: "dim" }, t("fridge.note"))];
  }

  // ---- 再構築 ----

  private gunName(): string {
    return t(`gun.${this.hub.gun?.def ?? "wpn_hg_1"}` as TextKey);
  }

  private badge(rarity: number): HTMLElement {
    return el("span", { class: `rar q${rarity}` }, t(`rar.${rarity}` as TextKey));
  }

  private traits(r: Roll): string[] {
    const { affixes } = this.hub.eco.craft;
    return r.affixes.flatMap(({ id, value }) => {
      const def = affixes[id];
      return def ? [t(`afx.${id}` as TextKey, { n: Math.round(value * (def.unit === "%" ? 100 : 1)) })] : [];
    });
  }

  private forge(): HTMLElement {
    const { hub, mats } = this;
    const { craft } = hub.eco, { gun } = hub;
    const left = (id: string): number => hub.count(id) - mats.filter((v) => v === id).length;
    const ids = this.stored().filter((id) => hub.isMaterial(id));
    const grid = el("div", { class: "slots" });
    for (const id of ids) {
      const cell = button("", () => { mats.push(id); this.draw(); }, `mat-${id}`, `slot r${ITEMS[id]?.rarity ?? 0}`);
      cell.disabled = left(id) <= 0 || mats.length >= craft.slots;
      cell.setAttribute("aria-label", `${itemName(id)} ${left(id)}`);
      cell.append(itemIcon(id), el("i", { class: "count" }, String(left(id))));
      if (hub.needed(id) > 0) cell.append(el("i", { class: "mark" }, "材"));
      const point = ITEMS[id]?.rarity ?? 0;
      if (point > 0) cell.append(el("i", { class: "point" }, `+${point}`));
      grid.append(cell);
    }
    const slots = el("div", { class: "slots small forge-slots" });
    for (let i = 0; i < craft.slots; i++) {
      const id = mats[i];
      const cell = button("", () => { mats.splice(i, 1); this.draw(); }, `put-${i}`, "slot");
      cell.disabled = !id;
      if (id) {
        cell.setAttribute("aria-label", t("store.back", { name: itemName(id) }));
        cell.append(itemIcon(id));
      }
      slots.append(cell);
    }
    const score = hub.score(mats), { rates, next } = oddsFor(craft, score), fixed = sure(craft, score, gun?.pity ?? 0);
    const good = rates.reduce((n, r, i) => n + (i >= 3 ? r : 0), 0);
    const odds = el("div", { class: "odds", id: "odds" }, ...RARITIES.map((r) => {
      const rate = fixed ? (r >= 3 ? ((rates[r] ?? 0) * 100) / good : 0) : rates[r] ?? 0;
      return el("div", { class: rate ? "" : "none" }, this.badge(r), el("b", {}, `${Math.round(rate)}%`));
    }));
    const go = button(mats.length < craft.slots ? t("forge.need", { n: craft.slots - mats.length }) : t("forge.go"), () => {
      if (hub.reforge(mats)) this.mats = [];
      this.commit();
    }, "btn-reforge", "main");
    go.disabled = mats.length < craft.slots;
    const filled = hub.fillCheap(mats);
    const fill = button(t("forge.fill"), () => { this.mats = filled; this.draw(); }, "btn-fill");
    fill.disabled = filled.length === mats.length;
    const now = gun && el("div", { class: "forge-now" }, this.badge(gun.rarity), el("span", { class: "dim" }, this.traits(gun).join("・") || t("forge.none")));
    return this.frame(t("forge.title", { name: this.gunName() }), el("div", { class: "cols" },
      el("div", { class: "hub-scroll" }, now ?? null, ids.length ? grid : el("p", { class: "dim" }, t("forge.empty"))),
      el("div", { class: "side" },
        slots, el("div", { class: "dim" }, mats.length ? `${t("forge.score", { n: score })}（${fixed ? t("forge.sure") : next === null ? t("forge.top") : t("forge.next", { n: next })}）` : t("forge.hint")), odds,
        el("div", { class: "row forge-go" }, fill, go))));
  }

  /** 今の性能と結果を並べ、どちらを残すか選んでもらう */
  private compare(now: Roll, got: Roll): HTMLElement {
    const card = (r: Roll, title: TextKey, label: TextKey, adopt: boolean): HTMLElement => {
      const lines = this.traits(r);
      return el("div", { class: `forge-card q${r.rarity}`, id: adopt ? "forge-new" : "forge-now" },
        el("div", {}, el("b", {}, t(title)), "　", this.badge(r.rarity)),
        el("div", { class: "grow" }, ...(lines.length ? lines.map((v) => el("div", {}, v)) : [el("div", { class: "dim" }, t("forge.none"))])),
        button(t(label), () => { this.hub.settleReforge(adopt); this.commit(); }, adopt ? "btn-adopt" : "btn-keep", adopt ? "main" : ""));
    };
    return this.frame(t("forge.title", { name: this.gunName() }), el("div", { class: "forge-cards" }, card(now, "forge.now", "forge.keep", false), card(got, "forge.new", "forge.adopt", true)), el("p", { class: "dim" }, t("forge.note")));
  }

  private go(): HTMLElement {
    const { hub } = this;
    const plan = hub.plan(this.want);
    const free = (need: Need): boolean => plan.lines.find((l) => l.need === need)?.pay === "free";
    const left = hub.leftovers()[0] ?? "";
    const tune = hub.tune(this.base, { hungry: free("food"), thirsty: free("water"), dark: free("power"), meal: plan.lines[0]?.pay === "fridge" ? left : hub.save.meal });
    const lines = plan.lines.map(({ need, pay, options }) => el("div", { class: "line" },
      el("b", { class: "need" }, t(`need.${need}` as TextKey)),
      el("div", { class: "row pays" }, ...options.map((o) => {
        const label = o === "meal" ? t("pay.meal", { name: t(`recipe.${hub.save.meal}` as TextKey) }) : o === "buy" ? t("pay.buy", { n: hub.eco.upkeep[need] })
          : o === "fridge" ? t("pay.fridge", { name: t(`recipe.${left}` as TextKey) }) : o === "stock" ? t("pay.stock", { n: hub.save.supplies[need as "food" | "water"] }) : t(`pay.free.${need}` as TextKey);
        const b = button(label, () => { this.want = { ...this.want, [need]: o }; this.draw(); }, `pay-${need}-${o}`, pay === o ? "on" : "");
        b.setAttribute("aria-pressed", String(pay === o));
        return b;
      }))));
    const gates = this.act.gates(), from = gates.find((g) => g.id === this.from) ?? gates[0];
    // 出撃地は、昇降機が2つ以上使えるときだけ見出しの横で選ぶ
    const pick = gates.length > 1 && el("div", { class: "row pays from" }, ...gates.map((g) => {
      const b = button(g.name, () => { this.from = g.id; this.draw(); }, `from-${g.id}`, g === from ? "on" : "");
      b.setAttribute("aria-pressed", String(g === from));
      return b;
    }));
    const panel = this.frame(t("go.title", { day: hub.save.day }),
      el("div", { class: "hub-scroll wide" }, ...lines),
      el("div", { class: "line go-foot" },
        el("div", { class: "grow" },
          plan.rent > 0 && el("div", { id: "go-rent", class: "warnText" }, `${t("need.rent")}　${plan.rentLent ? t(plan.lend === plan.rent ? "go.lent" : plan.lend ? "go.lentPart" : "go.lentNone", { n: plan.rent, lend: plan.lend }) : `${plan.rent}C`}`),
          el("div", { id: "go-total" }, t("go.total", { n: plan.total, left: hub.save.credits - plan.total })),
          el("div", { class: "dim" }, t("go.body", { hp: tune.hpMax, stamina: tune.staminaMax, n: hub.save.pack.length, max: tune.bagSize, ammo: ammoAll(hub) }), tune.defense > 0 && t("go.guard", { n: cutRate(tune.defense) }))),
        button(t("go.depart"), () => this.act.depart(plan, from?.id ?? ""), "btn-depart", "main")));
    if (pick) {
      pick.setAttribute("role", "group");
      pick.setAttribute("aria-label", t("go.from"));
      panel.querySelector(".head h2")?.after(pick);
    }
    return panel;
  }
}
