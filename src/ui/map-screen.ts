import type { Atlas } from "../core/region";
import { openedBarriers } from "../core/region";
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

/** 歩いた部屋だけを描き、その先は「？」で示す */
function draw(atlas: Atlas, save: SaveData, at: { room: string; x: number; y: number }, goals: string[]): SVGElement {
  const { rooms } = atlas.region;
  const seen = new Set(save.world.visitedRooms), opened = openedBarriers(save);
  const next = new Set(rooms.filter((r) => seen.has(r.id)).flatMap((r) => (r.exits ?? []).map((e) => e.to.split(":")[0] ?? "")));
  // 描く部屋だけが収まる範囲に広げて見せる
  const boxes = rooms.flatMap((r) => (r.map && (seen.has(r.id) || next.has(r.id)) ? [r.map] : []));
  const left = Math.min(...boxes.map((m) => m[0])), top = Math.min(...boxes.map((m) => m[1]));
  const width = Math.max(24, ...boxes.map((m) => m[0] + m[2] - left)), height = Math.max(...boxes.map((m) => m[1] + m[3])) - top;
  const svg = node("svg", { viewBox: `${left * U - 2} ${top * U - 2} ${width * U + 4} ${height * U + 4}`, class: "map", role: "img", "aria-label": t("map.title") });
  for (const [i, r] of rooms.entries()) {
    if (!r.map || (!seen.has(r.id) && !next.has(r.id))) continue;
    const [x, y, w, h] = r.map;
    const known = seen.has(r.id), here = r.id === at.room;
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
    if (r.safe) mark(r, r.safe.at, "休", r.safe.id in save.world.camps ? "camp" : "camp off");
  }
  for (const r of rooms) if (goals.includes(r.id) && (seen.has(r.id) || next.has(r.id))) mark(r, [(r.solid[0]?.length ?? 1) / 2, r.solid.length * 0.72], "依", "goal");
  const [px, py] = place(atlas.room(at.room), at.x, at.y);
  svg.append(node("circle", { cx: px, cy: py - 4, r: 3, class: "me" }));
  return svg;
}

export function mapScreen(atlas: Atlas, save: SaveData, at: { room: string; x: number; y: number }, close: () => void, goals: string[] = []): void {
  const known = atlas.region.rooms.filter((r) => save.world.visitedRooms.includes(r.id)).length;
  const legend = (kind: string, sign: string, key: TextKey): HTMLElement => el("span", {}, el("i", { class: `dot ${kind}` }, sign), t(key));
  const box = el("div", { class: "map-box" });
  box.append(draw(atlas, save, at, goals));
  byId("screen").replaceChildren(el("div", { class: "panel map-panel" },
    el("div", { class: "head" }, el("div", {}, el("h2", {}, t("map.title")), el("span", { class: "dim", id: "map-here" }, `${t(atlas.room(at.room).name as TextKey)}　${t("map.known", { n: known, max: atlas.region.rooms.length })}`)), button(t("common.close"), close, "btn-map-close")),
    box,
    el("div", { class: "legend dim" }, legend("me", "", "map.me"), legend("gate", "昇", "map.gate"), legend("camp", "休", "map.camp"), legend("shut", "", "map.shut"), legend("unknown", "？", "map.unknown"), ...(goals.length ? [legend("goal", "依", "quest.mapTo")] : []))));
}
