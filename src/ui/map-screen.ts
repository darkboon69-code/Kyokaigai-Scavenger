import type { Atlas } from "../core/region";
import { deepest, openedBarriers, sealedOff } from "../core/region";
import type { SaveData } from "../core/save/schema";
import type { RoomData } from "../core/sim/tilemap";
import { TILE } from "../core/sim/tilemap";
import { button, byId, el } from "./dom";
import type { TextKey } from "./text";
import { t } from "./text";

const U = 10;
const NS = "http://www.w3.org/2000/svg";

function node(tag: string, attrs: Record<string, string | number>, text = ""): SVGElement {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  if (text) n.textContent = text;
  return n;
}

/** 部屋の中の位置を、地図の上の位置に直す */
function place(room: RoomData, x: number, y: number): [number, number] {
  const [mx, my, mw, mh] = room.map ?? [0, 0, 1, 1];
  const w = (room.solid[0]?.length ?? 1) * TILE, h = room.solid.length * TILE;
  return [(mx + (mw * x) / w) * U, (my + (mh * y) / h) * U];
}

/** 手で引いた四角。角は少し行き過ぎ、辺はわずかに曲がる。同じ部屋はいつも同じ形になる */
function sketch(x: number, y: number, w: number, h: number, seed: number): string {
  let n = seed * 7919 + 17;
  const j = (k: number): number => ((n = (n * 1103515245 + 12345) % 2147483648) / 1073741824 - 1) * k;
  const at = (px: number, py: number): string => `${(px + j(0.7)).toFixed(1)} ${(py + j(0.7)).toFixed(1)}`;
  const mid = (px: number, py: number): string => `${(px + j(1.1)).toFixed(1)} ${(py + j(1.1)).toFixed(1)}`;
  return `M${at(x, y)}Q${mid(x + w / 2, y)} ${at(x + w, y)}Q${mid(x + w, y + h / 2)} ${at(x + w, y + h)}Q${mid(x + w / 2, y + h)} ${at(x, y + h)}Q${mid(x, y + h / 2)} ${at(x, y - 0.8)}`;
}

export interface Spot { room: string; x: number; y: number }

/** 歩いた部屋だけを描き、その先は「？」で示す */
function draw(atlas: Atlas, save: SaveData, at: Spot | null, goals: string[]): SVGElement {
  const { rooms } = atlas.region;
  const seen = new Set(save.world.visitedRooms), opened = openedBarriers(save);
  const next = new Set(rooms.filter((r) => seen.has(r.id)).flatMap((r) => (r.exits ?? []).map((e) => e.to.split(":")[0] ?? "")));
  if (!atlas.walked(save) && atlas.region.start) next.add(atlas.region.start);
  // 描く部屋だけが収まる範囲に広げて見せる
  const boxes = rooms.flatMap((r) => (r.map && (seen.has(r.id) || next.has(r.id)) ? [r.map] : []));
  const left = Math.min(...boxes.map((m) => m[0])), top = Math.min(...boxes.map((m) => m[1]));
  const width = Math.max(24, ...boxes.map((m) => m[0] + m[2] - left)), height = Math.max(...boxes.map((m) => m[1] + m[3])) - top;
  const svg = node("svg", { viewBox: `${left * U - 2} ${top * U - 2} ${width * U + 4} ${height * U + 4}`, class: "map", role: "img", "aria-label": t(atlas.region.name as TextKey) });
  for (const [i, r] of rooms.entries()) {
    if (!r.map || (!seen.has(r.id) && !next.has(r.id))) continue;
    const [x, y, w, h] = r.map;
    const known = seen.has(r.id), here = r.id === at?.room;
    const box = [x * U + 1, y * U + 1, w * U - 2, h * U - 2] as const;
    svg.append(node("path", { d: sketch(...box, i + 1), class: known ? (here ? "here" : "known") : "unknown", "data-room": r.id }));
    if (known) svg.append(node("path", { d: sketch(...box, i + 40), class: "line2" })); // なぞり直した線
    if (!known) svg.append(node("text", { x: (x + w / 2) * U, y: (y + h / 2) * U + 4, class: "q" }, "？"));
  }
  const mark = (room: RoomData, [c, row]: [number, number], label: string, kind: string): void => {
    const [x, y] = place(room, (c + 0.5) * TILE, row * TILE);
    svg.append(node("circle", { cx: x, cy: y - 5, r: 5.2, class: kind }), node("text", { x, y: y - 2.2, class: "sign" }, label));
  };
  for (const r of rooms) {
    if (!seen.has(r.id)) continue;
    // 部屋どうしの出入り口
    for (const e of r.exits ?? []) {
      const [x, y] = place(r, e.side === "l" ? 0 : (r.solid[0]?.length ?? 0) * TILE, e.at * TILE);
      svg.append(node("rect", { x: x - 2.5, y: y - 6, width: 5, height: 5, class: "door" }));
    }
    if (r.barrier) {
      const [x, y] = place(r, (r.barrier.at[0] + 0.5) * TILE, r.barrier.at[1] * TILE);
      svg.append(node("rect", { x: x - 1, y: y - 9, width: 2, height: 9, class: opened.has(r.barrier.id) ? "open" : "shut" }));
    }
    if (r.gate) mark(r, r.gate, "昇", save.world.gates.includes(r.gateId ?? "") || r.id === atlas.region.start ? "gate" : "gate off");
    if (r.relic && sealedOff(save, r.relic)) { // 遺物を見つけた部屋は、地図の上で封鎖になる
      const [x, y, w, h] = r.map ?? [0, 0, 1, 1], box = [x * U + 2, y * U + 2, w * U - 4, h * U - 4] as const;
      for (let d = 6; d < box[2] + box[3]; d += 7) svg.append(node("path", { d: `M${box[0] + Math.min(d, box[2])} ${box[1] + Math.max(0, d - box[2])}L${box[0] + Math.max(0, d - box[3])} ${box[1] + Math.min(d, box[3])}`, class: "sealed" }));
      mark(r, r.relic.at, "封", "relic");
    }
    if (r.valve) mark(r, r.valve.at, "水", "valve");
    if (r.surge && !opened.has(r.surge.id)) mark(r, r.surge.at, "弁", "valve");
    if (r.safe) mark(r, r.safe.at, "休", r.safe.id in save.world.camps ? "camp" : "camp off");
  }
  for (const r of rooms) if (goals.includes(r.id) && (seen.has(r.id) || next.has(r.id))) mark(r, [(r.solid[0]?.length ?? 1) / 2, r.solid.length * 0.72], "依", "goal");
  if (at && atlas.has(at.room)) {
    const [px, py] = place(atlas.room(at.room), at.x, at.y);
    svg.append(node("circle", { cx: px, cy: py - 4, r: 3, class: "me" }));
  }
  return svg;
}

/** 途中で折り返さない語句を、空白でつなぐ */
const phrases = (...list: string[]): HTMLElement[] => list.map((v, i) => el("span", { class: "phrase" }, i < list.length - 1 ? `${v}　` : v));

/** 枠いっぱいに引いた、手書きの囲み */
function outline(seed: number): HTMLElement {
  const svg = node("svg", { viewBox: "0 0 100 100", preserveAspectRatio: "none", class: "outline", "aria-hidden": "true" });
  for (const n of [seed, seed + 30]) svg.append(node("path", { d: sketch(1.2, 2.2, 97.6, 95.6, n) }));
  return svg as unknown as HTMLElement;
}

const km = (n: number): string => t("map.depth", { n: n.toFixed(1) });

/** エリアの中の地図。at がなければ（拠点から見るとき）、今いる所は出さない */
export function areaPanel(atlas: Atlas, save: SaveData, at: Spot | null, goals: string[], ...buttons: HTMLElement[]): HTMLElement {
  const legend = (kind: string, sign: string, key: TextKey): HTMLElement => el("span", {}, el("i", { class: `dot ${kind}` }, sign), t(key));
  const box = el("div", { class: "map-box" });
  box.append(draw(atlas, save, at, goals));
  const known = t("map.known", { n: atlas.walked(save), max: atlas.region.rooms.length });
  return el("div", { class: "panel map-panel" },
    el("div", { class: "head" },
      el("div", {}, el("h2", {}, t(atlas.region.name as TextKey)), el("span", { class: "dim", id: "map-here" }, ...phrases(...(at ? [t(atlas.room(at.room).name as TextKey), km(atlas.depth(at.room, at.x))] : []), known))),
      el("div", { class: "map-btns" }, ...buttons)),
    box,
    el("div", { class: "legend dim" }, at && legend("me", "", "map.me"), legend("gate", "昇", "map.gate"), legend("camp", "休", "map.camp"), legend("shut", "", "map.shut"), save.world.visitedRooms.includes(atlas.region.rooms.find((r) => r.valve)?.id ?? "") && legend("valve", "水", "map.valve"), atlas.region.rooms.some((r) => sealedOff(save, r.relic)) && legend("relic", "封", "map.sealed"), legend("unknown", "？", "map.unknown"), goals.length > 0 && legend("goal", "依", "quest.mapTo")));
}

// 広域地図の帯。1kmの幅は変えない。エリアが増えるほど、塗った所だけが右へ伸びる
const WIDE = { w: 680, h: 92, left: 18, top: 16, bottom: 66, perKm: 3 };

/** 大きな白紙の左端に、歩いた所だけを塗る。下のはしは、拡大した絵へ線でつなぐ */
function strip(end: number, far: number, split: number, here: number | null): SVGElement {
  const { w, h, left, top, bottom, perKm } = WIDE, right = left + end * perKm;
  const svg = node("svg", { viewBox: `0 0 ${w} ${h}`, class: "wide-strip", role: "img", "aria-label": t("map.noData") });
  const fade = node("linearGradient", { id: "wide-fade", gradientUnits: "userSpaceOnUse", x1: left, y1: 0, x2: w, y2: 0 });
  fade.append(node("stop", { offset: 0.55, "stop-color": "#37332b" }), node("stop", { offset: 1, "stop-color": "#37332b", "stop-opacity": 0 }));
  svg.append(fade);
  for (const [y, sway] of [[top, 2.5], [bottom, -2]] as const) svg.append(node("path", { d: `M${left} ${y}C${w * 0.3} ${y + sway} ${w * 0.6} ${y - sway} ${w} ${y + sway}`, class: "edge" }));
  // 第1隔離壁
  svg.append(node("path", { d: `M${left - 6} ${top - 5}L${left - 5.4} ${bottom + 4}M${left} ${top - 6}L${left - 0.5} ${bottom + 5}`, class: "wall" }));
  for (let y = top - 2; y < bottom + 2; y += 6) svg.append(node("path", { d: `M${left - 6} ${y + 5}L${left} ${y}`, class: "hatch" }));
  // 拡大した絵へつなぐ線
  svg.append(node("path", { d: `M${left} ${bottom + 3}L3 ${h}M${right} ${bottom + 1}Q${right + 10} ${bottom + 12} ${split * w} ${h}`, class: "lens" }));
  const reach = left + Math.max(2, far * perKm), mid = (left + reach) / 2, r = (reach - left) / 2 + 7;
  if (far > 0) {
    svg.append(node("rect", { x: left + 0.5, y: top + 1, width: reach - left, height: bottom - top - 1, class: "walked" }));
    for (let y = top + 4; y < bottom - 2; y += 5) svg.append(node("path", { d: `M${left + 1} ${y + 3}L${reach} ${y}`, class: "hatch" }));
    svg.append(node("path", { d: `M${mid - r} 42C${mid - r} ${top - 12} ${mid + r} ${top - 9} ${mid + r + 1} 40C${mid + r} ${bottom + 9} ${mid - r + 2} ${bottom + 8} ${mid - r + 1} 36`, class: "ring" }), node("text", { x: mid + r + 7, y: 34, class: "red" }, t("map.walked")));
  }
  svg.append(node("text", { x: w * 0.55, y: 47, class: "blank" }, t("map.noData")), node("text", { x: left + 6, y: 9, class: "wallname" }, t("map.wall")));
  if (here !== null) svg.append(node("path", { d: `M${left + here * perKm - 4} ${top + 15}l4 7l4 -7z`, class: "me" }));
  return svg;
}

/** 広域地図。歩いたエリアを押すと、その中の地図を開く */
export function widePanel(atlases: Atlas[], save: SaveData, at: Spot | null, open: (atlas: Atlas) => void, ...buttons: HTMLElement[]): HTMLElement {
  const known = atlases.filter((a, i) => i === 0 || a.walked(save) > 0), end = known.at(-1)?.region.depthKm[1] ?? 0;
  const share = known.map((a) => Math.sqrt(a.region.depthKm[1] - a.region.depthKm[0])), sum = share.reduce((a, b) => a + b, 1);
  const far = deepest(atlases, save);
  const now = at && known.find((a) => a.has(at.room))?.depth(at.room, at.x);
  const cells = known.map((a, i) => {
    const gates = a.region.rooms.filter((r) => r.gateId).length;
    const cell = button("", () => open(a), `area-${a.region.id}`, "area");
    cell.style.flex = `${share[i]} 1 0`;
    cell.append(outline(i + 3), el("b", {}, t(a.region.name as TextKey)), draw(a, save, at, []),
      el("span", { class: "dim" }, t("map.known", { n: a.walked(save), max: a.region.rooms.length }), "　", t("map.gates", { n: a.gates(save).length, max: gates })));
    return cell;
  });
  return el("div", { class: "panel map-panel wide-panel" },
    el("div", { class: "head" },
      el("div", {}, el("h2", {}, t("map.wide")), el("span", { class: "dim", id: "wide-depth" }, ...phrases(t(typeof now === "number" ? "map.me" : "map.best"), typeof now === "number" ? km(now) : far > 0 ? km(far) : t("map.unknown")))),
      el("div", { class: "map-btns" }, ...buttons)),
    el("div", { class: "wide-box" }, strip(end, Math.max(far, now ?? 0), (sum - 1) / sum, now ?? null) as unknown as HTMLElement,
      el("div", { class: "areas" }, ...cells, el("div", { class: "area beyond" }, outline(21), el("b", {}, "？"), el("span", { class: "dim" }, t("map.beyond"))))));
}

/** 探索中の地図。エリアと広域を行き来できる */
export function mapScreen(atlases: Atlas[], atlas: Atlas, save: SaveData, at: Spot, close: () => void, goals: string[] = []): void {
  const show = (panel: HTMLElement): void => byId("screen").replaceChildren(panel);
  const area = (a: Atlas): void => show(areaPanel(a, save, a === atlas ? at : null, goals, button(t("map.toWide"), wide, "btn-map-wide"), button(t("common.close"), close, "btn-map-close")));
  const wide = (): void => show(widePanel(atlases, save, at, area, button(t("common.back"), () => area(atlas), "btn-wide-back"), button(t("common.close"), close, "btn-map-close")));
  area(atlas);
}
