// assets-raw/ の原画から、ゲーム用のアトラスを作る。結果は assets/ に入れてコミットする。
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import sharp from "sharp";
import recipe from "./asset-recipe.json" with { type: "json" };
import { dye } from "../src/render/dye.ts";

const RAW = "assets-raw";
const Q = 5; // 縮小前に縦横5倍で標本を取る

async function load(id) {
  // 本番の絵がまだなければ、下書き（tools/draft_hub.py が作る）を使う
  const file = [`${id}.png`, `${id}.jpg`, `draft/${id}.png`].map((f) => `${RAW}/${f}`).find(existsSync);
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
}

/** 緑の背景を透明にし、縁に残った緑を取り除く */
function keyGreen(img, keepTeal = false) {
  const out = new Float32Array(img.w * img.h * 4);
  for (let i = 0, j = 0; i < img.data.length; i += 3, j += 4) {
    const r = img.data[i], g = img.data[i + 1], b = img.data[i + 2];
    const m = Math.max(r, b);
    out[j] = r;
    out[j + 1] = g > m ? (keepTeal ? m : (r + b) / 2) : g; // 緑がにじんだ所は茶色寄りに戻す
    out[j + 2] = b;
    out[j + 3] = Math.min(1, Math.max(0, (100 - (g - m)) / 70));
  }
  return { w: img.w, h: img.h, px: out };
}

/** 紅紫の背景を透明にし、縁に残った紅紫を取り除く */
function keyMagenta(img) {
  const px = new Float32Array(img.w * img.h * 4);
  for (let i = 0, j = 0; i < img.data.length; i += 3, j += 4) {
    const r = img.data[i], g = img.data[i + 1], b = img.data[i + 2], over = Math.max(0, Math.min(r, b) - g);
    // 背景とまざった細い縁は、赤みも落とす
    px.set([over > 25 ? Math.min(r - over, g + 12) : r - over, g, b - over, Math.min(1, Math.max(0, (100 - over) / 70))], j);
  }
  return { w: img.w, h: img.h, px };
}

function crop(src, x0, y0, w, h) {
  const px = new Float32Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const sx = x + x0, sy = y + y0;
    if (sx < 0 || sy < 0 || sx >= src.w || sy >= src.h) continue;
    for (let k = 0; k < 4; k++) px[(y * w + x) * 4 + k] = src.px[(sy * src.w + sx) * 4 + k];
  }
  return { w, h, px };
}

/** 黒の背景の光や煙を、明るさに応じた透明度に直す */
function keyBlack(cell, f) {
  const [fx, fy] = f.fade ?? [0, 0];
  for (let y = 0; y < cell.h; y++) for (let x = 0; x < cell.w; x++) {
    const i = (y * cell.w + x) * 4, c = cell.px.subarray(i, i + 3), v = Math.max(...c);
    const a = Math.min(1, Math.max(0, v - 14) / f.solid);
    const edge = Math.min(1, fx ? x / fx : 1, fy ? y / fy : 1); // コマの端で切れた尾は、薄く消す
    if (a > 0) for (let k = 0; k < 3; k++) c[k] = Math.min(255, c[k] / Math.min(1, v / f.solid));
    if (f.red) c.set([c[2], c[0] * 0.75, c[0] * 0.6]); // 敵の弾は、狙うときのレンズと同じ赤にする
    cell.px[i + 3] = a * edge;
  }
  return cell;
}

/** 絵のある範囲の中心 */
function middle(c) {
  let x0 = c.w, y0 = c.h, x1 = 0, y1 = 0;
  for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) if (c.px[(y * c.w + x) * 4 + 3] > 0.6) {
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }
  return [(x0 + x1 + 1) / 2, (y0 + y1 + 1) / 2];
}

/** anchor が出力の (ax, ay) に来るように、縮小と回転を1回で行う。soft なら縁の透明度を残す */
function render(src, anchor, scale, deg, size, ax, ay, soft = false) {
  const out = Buffer.alloc(size * size * 4);
  const t = (deg * Math.PI) / 180, co = Math.cos(t) / scale, si = Math.sin(t) / scale;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let v = 0; v < Q; v++) for (let u = 0; u < Q; u++) {
      const dx = x + (u + 0.5) / Q - ax, dy = y + (v + 0.5) / Q - ay;
      const sx = Math.floor(anchor[0] + dx * co - dy * si), sy = Math.floor(anchor[1] + dx * si + dy * co);
      if (sx < 0 || sy < 0 || sx >= src.w || sy >= src.h) continue;
      const i = (sy * src.w + sx) * 4, al = src.px[i + 3];
      r += src.px[i] * al; g += src.px[i + 1] * al; b += src.px[i + 2] * al; a += al;
    }
    if (soft ? a > 0.1 : a / (Q * Q) > 0.47) {
      const o = (y * size + x) * 4;
      out[o] = Math.round(r / a); out[o + 1] = Math.round(g / a); out[o + 2] = Math.round(b / a); out[o + 3] = soft ? Math.round((a / (Q * Q)) * 255) : 255;
    }
  }
  return { px: out, size, ax, ay };
}

/** 背景に溶けないよう、外側に濃い輪郭を1px足す */
function outline(img) {
  const { px, size } = img, out = Buffer.from(px);
  const solid = (x, y) => x >= 0 && y >= 0 && x < size && y < size && px[(y * size + x) * 4 + 3] > 0;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    if (!solid(x, y) && (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1))) out.set([38, 27, 24, 255], (y * size + x) * 4);
  }
  return { ...img, px: out };
}

function bottomOf(c) {
  for (let y = c.h - 1; y >= 0; y--) for (let x = 0; x < c.w; x++) if (c.px[(y * c.w + x) * 4 + 3] > 0.6) return y;
  return c.h - 1;
}

/** 見本（tools/run_guide.py）と同じ計算で、腰・膝・足首・つま先の位置を出す */
function legPoints(hx, hy, foot, r) {
  const k = r.unit, ax = hx + foot[0] * k, ay = r.ground - foot[1] * k;
  const dist = Math.min(Math.hypot(ax - hx, ay - hy), (r.thigh + r.shin) * k * 0.999);
  const base = Math.atan2(ay - hy, ax - hx) - Math.acos((dist ** 2 + (r.thigh * k) ** 2 - (r.shin * k) ** 2) / (2 * dist * r.thigh * k));
  const t = (-foot[2] * Math.PI) / 180;
  return [[hx, hy, 21], [hx + Math.cos(base) * r.thigh * k, hy + Math.sin(base) * r.thigh * k, 17], [ax, ay, 13], [ax + Math.cos(t) * 24 * k, ay + Math.sin(t) * 24 * k, 9]];
}

/** 脚の輪郭までの距離（内側は負）と、いちばん近い部位 */
function legDistance(pts, x, y, unit) {
  let best = Infinity, part = 0;
  for (let i = 0; i < 3; i++) {
    const [x0, y0, r0] = pts[i], [x1, y1, r1] = pts[i + 1];
    const f = Math.max(0, Math.min(1, ((x - x0) * (x1 - x0) + (y - y0) * (y1 - y0)) / ((x1 - x0) ** 2 + (y1 - y0) ** 2)));
    const d = Math.hypot(x - x0 - (x1 - x0) * f, y - y0 - (y1 - y0) * f) - (r0 + (r1 - r0) * f) * unit;
    if (d < best) { best = d; part = i; }
  }
  return [best, part];
}

/** 手前と奥の脚を見分け、奥になるほうを暗くする。swap なら左右の足を入れ替えた絵になる */
function runCell(cell, p, r, swap) {
  const c = { w: cell.w, h: cell.h, px: cell.px.slice() };
  const hy = r.ground - p.hip * r.unit;
  const legs = [legPoints(r.hipX - 6 * r.unit, hy, p.near, r), legPoints(r.hipX + 10 * r.unit, hy, p.far, r)];
  const owner = new Int8Array(c.w * c.h).fill(-1), sum = [0, 0], count = [0, 0];
  for (let y = Math.floor(hy - 20 * r.unit); y < c.h; y++) for (let x = 0; x < c.w; x++) {
    const n = y * c.w + x, i = n * 4;
    if (c.px[i + 3] < 0.05) continue;
    const [dn, pn] = legDistance(legs[0], x, y, r.unit), [df, pf] = legDistance(legs[1], x, y, r.unit);
    const o = dn <= Math.max(0, df) ? 0 : 1; // 重なった所は手前の脚
    const coat = c.px[i] - c.px[i + 2] > 48 && y < hy + 40 * r.unit && (o ? pf : pn) === 0;
    if (coat || Math.min(dn, df) > 12 * r.unit) continue;
    owner[n] = o; sum[o] += c.px[i] + c.px[i + 1] + c.px[i + 2]; count[o]++;
  }
  const light = [sum[0] / count[0], sum[1] / count[1]];
  const gain = swap ? [r.dark, Math.min(1.6, light[0] / light[1])] : [1, Math.min(1, (light[0] * r.dark) / light[1])];
  for (let n = 0; n < owner.length; n++) if (owner[n] >= 0) for (let k = 0; k < 3; k++) c.px[n * 4 + k] = Math.min(255, c.px[n * 4 + k] * gain[owner[n]]);
  return c;
}

/** 余白を切り詰めて棚詰めする */
function pack(frames, width) {
  const items = frames.map(({ name, img }) => {
    let x0 = img.size, y0 = img.size, x1 = -1, y1 = -1;
    for (let y = 0; y < img.size; y++) for (let x = 0; x < img.size; x++) if (img.px[(y * img.size + x) * 4 + 3]) {
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
    }
    if (x1 < 0) throw new Error(`${name}: 絵が空です`);
    if (x0 === 0 || y0 === 0 || x1 === img.size - 1 || y1 === img.size - 1) throw new Error(`${name}: コマの端で絵が切れています`);
    return { name, img, x0, y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }).sort((a, b) => b.h - a.h);
  let x = 1, y = 1, shelf = 0;
  for (const it of items) {
    if (x + it.w + 1 > width) { x = 1; y += shelf + 1; shelf = 0; }
    it.px = x; it.py = y; x += it.w + 1; shelf = Math.max(shelf, it.h);
  }
  const height = y + shelf + 1;
  const buf = Buffer.alloc(width * height * 4);
  const json = {};
  for (const it of items) {
    for (let r = 0; r < it.h; r++) {
      const s = ((it.y0 + r) * it.img.size + it.x0) * 4;
      it.img.px.copy(buf, ((it.py + r) * width + it.px) * 4, s, s + it.w * 4);
    }
    json[it.name] = [it.px, it.py, it.w, it.h, it.img.ax - it.x0, it.img.ay - it.y0];
  }
  return { buf, width, height, frames: Object.fromEntries(Object.entries(json).sort(([a], [b]) => (a < b ? -1 : 1))) };
}

// リュックは体の絵から切り離し、段階ごとの絵に差し替えられるようにする
const bagPoses = {};
/** 絵 img からリュックの画素だけを取り出した絵を返し、元からは消す */
function takeBag(img, name, arm) {
  const pose = recipe.bag.poses[name], { size: w, px } = img, out = Buffer.alloc(px.length);
  if (!pose) throw new Error(`${name}: リュックの位置がありません`);
  const [cx, cy] = [img.ax + pose[0], img.ay + pose[1]], t = (pose[2] * Math.PI) / 180, { edge } = recipe.bag;
  const at = (x, y) => (Math.max(0, Math.min(w - 1, y)) * w + Math.max(0, Math.min(w - 1, x))) * 4;
  const coat = (i) => px[i + 3] && px[i] - px[i + 1] >= 36 && px[i] > 84; // 上着・首巻き・頭巾
  const take = [];
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
    const i = at(x, y);
    if (!px[i + 3] || coat(i) || arm?.(x, y)) continue;
    const u = (x - cx) * Math.cos(t) - (y - cy) * Math.sin(t), v = (x - cx) * Math.sin(t) + (y - cy) * Math.cos(t);
    if (v < edge[0][0] || v > (pose[3] ?? edge.at(-1)[0] + 6) || u < -44) continue;
    const n = Math.max(1, edge.findIndex(([e]) => v <= e)), [v0, u0] = edge[n - 1], [v1, u1] = edge[n];
    if (u > u0 + (u1 - u0) * Math.min(1, (v - v0) / (v1 - v0))) continue;
    let near = 0; // 上着の縁取りは体に残す
    if (px[i] < 75) for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) near += coat(at(x + a, y + b)) ? 1 : 0;
    if (near < 4) take.push(i);
  }
  const move = (i) => { px.copy(out, i, i, i + 4); px.fill(0, i, i + 4); };
  take.forEach(move);
  // 切り離したあとに浮いた小さなかけらも、リュックの側へ移す
  const seen = new Uint8Array(w * w);
  for (let s = 0; s < w * w; s++) {
    if (seen[s] || !px[s * 4 + 3]) continue;
    const part = [s];
    seen[s] = 1;
    for (const n of part) for (const m of [n - 1, n + 1, n - w, n + w, n - w - 1, n - w + 1, n + w - 1, n + w + 1]) if (m >= 0 && m < w * w && !seen[m] && px[m * 4 + 3]) { seen[m] = 1; part.push(m); }
    const x = part.reduce((a, n) => a + (n % w), 0) / part.length, y = part.reduce((a, n) => a + Math.floor(n / w), 0) / part.length;
    if (part.length < 160 && Math.hypot(x - cx, y - cy) < 75) part.forEach((n) => move(n * 4));
  }
  bagPoses[name] = [pose[0] / D, pose[1] / D + (recipe.bag.sink[name] ?? 0), pose[2]]; // sink：大きな荷物が背中から浮く姿勢だけ下げる
  return { ...img, px: out };
}
/** 走る体に描かれた、腕を通す袖の穴を、コートの陰の色で埋める。腕を前へ伸ばすと見えてしまうため。x, y は肩 */
function closeSleeve(img, x, y) {
  for (let v = 1; v <= 21; v++) for (let u = -20; u <= 1; u++) {
    if (v < 3 + (u + 18) * 0.35 || v > 15 + (u + 18) * 0.3) continue; // 斜めに開いた口の範囲
    const i = ((y + v) * img.size + x + u) * 4;
    if (img.px[i + 3]) img.px.set([112 - v * 2, 66 - v * 1.3, 42 - v * 0.7], i);
  }
  return img;
}
/** arm は、荷物の手前にある腕の範囲 */
const pushBody = (suit, name, img, arm) => frames.push({ name: `${suit}-${name}.bag`, img: takeBag(img, name, arm) }, { name: `${suit}-${name}`, img });

const frames = [];
const D = recipe.density; // 画像はゲーム内の大きさの D 倍で持つ
const K = (recipe.playerHeight / recipe.sourceHeight) * D;
const size = recipe.cell.size * D, footX = recipe.cell.footX * D, footY = recipe.cell.footY * D;
const PIVOT = { waist: [28, 60], neck: [25, -32] }; // 肩から見た支点（原画の単位）
const joints = {};

const rigs = {};
for (const [suit, sheets] of Object.entries(recipe.suits)) {
  const cellOf = (img, i) => crop(img, (i % 4) * Math.floor(img.w / 4), Math.floor(i / 4) * Math.floor(img.h / 2), Math.floor(img.w / 4), Math.floor(img.h / 2));
  // 傾けるときの支点と、頭と首巻きの境目。足元を原点とするゲーム内の大きさで書き出す
  const addJoint = (name, joint, ay) => {
    const k = K / D, sy = (ay - footY) / D;
    const point = ([px, py]) => [px * k, sy + py * k].map((v) => Math.round(v * 10) / 10);
    joints[`${suit}-${name}`] = {
      shoulder: Math.round(sy * 10) / 10, waist: point([PIVOT.waist[0], Math.min(joint.cut, PIVOT.waist[1])]),
      neck: point(PIVOT.neck), line: joint.neck.map(point), back: Math.round(joint.back * k * 10) / 10, ...(joint.rigid ? { rigid: true } : {}),
    };
  };
  const body = (name, cell, at, deg = 0, joint = null) => {
    const drop = (bottomOf(cell) - at[1]) * K; // 肩から足元まで
    let ay = Math.round(footY - drop);
    let img = render(cell, at, K, deg, size, footX, ay);
    if (deg) { // 倒した絵は足元の位置が変わるので、いちばん下を地面に合わせ直す
      let low = size - 1;
      while (!img.px.subarray(low * size * 4, (low + 1) * size * 4).some((v) => v)) low--;
      ay += footY - 1 - low;
      img = render(cell, at, K, deg, size, footX, ay);
    }
    if (joint) addJoint(name, joint, ay);
    pushBody(suit, name, { ...img, ay: footY });
  };
  // 走り：片足ぶん6コマの絵から、足を入れ替えて12コマにする。高さは地面の線を基準に揃える
  const g = sheets.run, run = keyGreen(await load(`${suit}-RUN`));
  const cw = Math.floor(run.w / 3), ch = Math.floor(run.h / 2), scale = K / g.unit;
  for (let i = 0; i < g.poses.length * 2; i++) {
    const n = i % g.poses.length, p = g.poses[n];
    const cell = runCell(crop(run, (n % 3) * cw, Math.floor(n / 3) * ch, cw, ch), p, g, i >= g.poses.length);
    const at = [g.hipX - 20 * g.unit, g.ground - (p.hip + 75) * g.unit]; // 肩
    const ay = Math.round(footY - (g.ground - at[1]) * scale);
    const name = `RUN.${String(i).padStart(2, "0")}`;
    addJoint(name, g.joint, ay);
    pushBody(suit, name, { ...closeSleeve(render(cell, at, scale, 0, size, footX, ay), footX, ay), ay: footY });
  }
  for (const part of ["ACT", "ROL"]) {
    const img = keyGreen(await load(`${suit}-${part}`));
    sheets[part].forEach((p, i) => {
      const cell = cellOf(img, i);
      for (const [x, y, w, h] of p.erase ?? []) for (let r = y; r < y + h; r++) cell.px.fill(0, (r * cell.w + x) * 4, (r * cell.w + x + w) * 4);
      body(`${part}.${i}`, cell, p.at, p.deg, p.joint);
    });
  }
  // 装填：手前の腕だけの7コマと、弾倉。肩が原点
  const rl = sheets.reload, rld = keyGreen(await load(`${suit}-RLD`));
  const rcell = Array.from({ length: 8 }, (_, i) => cellOf(rld, i));
  for (const to of rl.patch.to) { // 描かれていない肩の当て布を、同じ位置から写す
    const { at: [cx, cy], r, from } = rl.patch, a = rcell[from], b = rcell[to];
    for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
      const i = (y * a.w + x) * 4, [p, q, s] = a.px.subarray(i, i + 3);
      if (Math.hypot(x - cx, y - cy) <= r && a.px[i + 3] > 0.9 && b.px[i + 3] > 0.9 && p - s < 62 && q > 60) b.px.set([p, q, s], i);
    }
  }
  for (let i = 0; i < 7; i++) frames.push({ name: `${suit}-RLD.${i}`, img: render(rcell[i], rl.at, rl.scale * D, 0, 140 * D, 70 * D, 70 * D) });
  frames.push({ name: `${suit}-MAG`, img: render(rcell[rl.mag.cell], rl.mag.at, rl.mag.scale * D, 0, 60 * D, 30 * D, 30 * D) });
  // 銃を両手で持つ腕：上腕、前腕、手に切り分ける。ゲームでは、ひじを曲げて両手を銃へ届かせる
  const { two } = sheets, both = keyGreen(await load(`${suit}-TWO`));
  const cutArm = (o, cell, [x, y], [hx, hy], angle, name, whole, palm) => {
    const d = Math.hypot(hx, hy), turn = Math.atan2(hy, hx) + Math.acos((d * d + o.upper ** 2 - o.fore ** 2) / (2 * d * o.upper));
    const elbow = [x + Math.cos(turn) * o.upper, y + Math.sin(turn) * o.upper], hand = [x + hx, y + hy];
    const u = [(hand[0] - elbow[0]) / o.fore, (hand[1] - elbow[1]) / o.fore], wrist = [0, 1].map((n) => elbow[n] + u[n] * o.fore * o.wrist);
    const along = (px, py) => ((px - elbow[0]) * u[0] + (py - elbow[1]) * u[1]) / o.fore;
    const bone = (p, q, r) => (px, py) => { // 2点を結ぶ太さ r の棒の中か
      const vx = q[0] - p[0], vy = q[1] - p[1], k = Math.max(0, Math.min(1, ((px - p[0]) * vx + (py - p[1]) * vy) / (vx * vx + vy * vy)));
      return Math.hypot(px - p[0] - vx * k, py - p[1] - vy * k) <= r;
    };
    const fore = bone(elbow, hand, o.r[1]), upper = bone([x, y], elbow, o.r[0]);
    const part = (id, at, keep) => {
      const c = { ...cell, px: cell.px.slice() };
      for (let py = 0; py < c.h; py++) for (let px = 0; px < c.w; px++) if (!keep(px, py)) c.px[(py * c.w + px) * 4 + 3] = 0;
      frames.push({ name: `${name}.${id}`, img: render(c, at, o.scale * D, 0, 140 * D, 70 * D, 70 * D) });
    };
    part("upper", [x, y], upper);
    part("fore", elbow, (px, py) => fore(px, py) && (whole || along(px, py) < o.cuff)); // 奥の手は銃の裏にも描く
    part("hand", hand, (px, py) => palm(along(px, py), Math.hypot(px - hand[0], py - hand[1])));
    const deg = (p, q) => (Math.atan2(p[1] - q[1], q[0] - p[0]) * 180) / Math.PI, t0 = (angle * Math.PI) / 180, [wx, wy] = [wrist[0] - hand[0], wrist[1] - hand[1]];
    const r1 = (v) => Math.round(v * 10) / 10;
    return {
      upper: r1(o.upper * o.scale), fore: r1(o.fore * o.wrist * o.scale), upperDeg: r1(deg([x, y], elbow)), foreDeg: r1(deg(elbow, hand)), handDeg: angle,
      wrist: [wx * Math.cos(t0) - wy * Math.sin(t0), wy * Math.cos(t0) + wx * Math.sin(t0)].map((v) => r1(v * o.scale)),
    };
  };
  const wrist = (o) => (f) => f > o.wrist - 0.06;
  const nearCell = cellOf(both, 0), farCell = cellOf(both, 4);
  for (let n = 0; n < farCell.px.length; n++) if (n % 4 < 3) farCell.px[n] *= two.dark;
  rigs[suit] = { TWO: {
    near: cutArm(two, nearCell, two.at, two.hands.near, two.angle, `${suit}-TWO.near`, false, wrist(two)),
    far: cutArm(two, farCell, two.at, two.hands.far, two.angle, `${suit}-TWO.far`, true, (f, r) => r < two.fist && f > two.palm), // 手前にはこぶしだけを重ねる
  } };
  // 拳銃を片手で下げて持つ腕と、空いている奥の腕
  const low = keyGreen(await load(`${suit}-LOW`));
  for (const i of Object.keys(sheets.low.arms)) {
    const cell = cellOf(low, +i);
    if (+i > 3) for (let n = 0; n < cell.px.length; n++) if (n % 4 < 3) cell.px[n] *= 0.84; // 奥の腕は、ほかの奥の腕と同じ暗さにする
    frames.push({ name: `${suit}-LOW.${i}`, img: render(cell, sheets.low.at, sheets.low.scale * D, 0, 140 * D, 70 * D, 70 * D) });
  }
  const arm = keyGreen(await load(`${suit}-ARM`));
  for (const [name, p] of Object.entries(sheets.ARM)) {
    const half = arm.w / 2, cell = crop(arm, (p.cell % 2) * half, Math.floor(p.cell / 2) * half, half, half);
    frames.push({ name: `${suit}-ARM.${name}`, img: render(cell, p.at, recipe.armScale * D, 0, 140 * D, 70 * D, 70 * D) });
    if (!p.palm) continue;
    const palm = { ...cell, px: cell.px.slice() }; // 銃の手前に重ねる手だけ
    for (let y = 0; y < palm.h; y++) for (let x = 0; x < Math.min(palm.w, p.palm); x++) palm.px[(y * palm.w + x) * 4 + 3] = 0;
    frames.push({ name: `${suit}-ARM.${name}.hand`, img: render(palm, p.at, recipe.armScale * D, 0, 140 * D, 70 * D, 70 * D) });
  }
}
// 両手の近接攻撃。腰から上（up）、脚（low）、武器の手前に重ねるこぶし（fist）に分ける
const motions = {};
function circle(c, points, r) { // points のまわりだけ残す
  const out = { ...c, px: c.px.slice() };
  for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) if (!points.some(([a, b]) => Math.hypot(x - a, y - b) <= r)) out.px[(y * c.w + x) * 4 + 3] = 0;
  return out;
}
function splitWaist(c, hip, hands, r) {
  const up = { ...c, px: c.px.slice() }, low = { ...c, px: c.px.slice() }, coat = new Uint8Array(c.w * c.h);
  for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) {
    const n = y * c.w + x, i = n * 4;
    if (y < hip[1] + 4 || hands.some(([a, b]) => Math.hypot(x - a, y - b) <= r)) coat[n] = 1;
    else if (c.px[i + 3] > 0.5 && c.px[i] - c.px[i + 2] > 50 && y < hip[1] + 42) coat[n] = 1;
  }
  for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) {
    let near = 0; // 裾の縁取りも上に含める。まわりに上着が少ない点は、ひざ当てなので脚に含める
    for (let v = -3; v <= 3; v++) for (let u = -3; u <= 3; u++) near += coat[Math.max(0, Math.min(c.h - 1, y + v)) * c.w + Math.max(0, Math.min(c.w - 1, x + u))];
    (near >= 12 ? low : up).px[(y * c.w + x) * 4 + 3] = 0;
  }
  // 上着と似た色の膝当てが、上の側に小さく残るので、脚へ戻す
  const seen = new Uint8Array(c.w * c.h), { w } = c;
  for (let s = (Math.round(hip[1]) + 25) * w; s < seen.length; s++) {
    if (seen[s] || up.px[s * 4 + 3] < 0.05) continue;
    const part = [s];
    seen[s] = 1;
    for (const n of part) for (const m of [n - 1, n + 1, n - w, n + w, n - w - 1, n - w + 1, n + w - 1, n + w + 1]) if (m >= 0 && m < seen.length && !seen[m] && up.px[m * 4 + 3] >= 0.05) { seen[m] = 1; part.push(m); }
    if (part.length < 1500) for (const n of part) { low.px[n * 4 + 3] = up.px[n * 4 + 3]; up.px[n * 4 + 3] = 0; }
  }
  return [up, low];
}
for (const suit of Object.keys(recipe.suits)) for (const [sheet, m] of Object.entries(recipe.motion)) {
  if (!m.cells) continue;
  const img = keyGreen(await load(`${suit}-${sheet}`)), w = Math.floor(img.w / 3), h = Math.floor(img.h / 2);
  const { unit, originX, fist } = recipe.motion, scale = K / unit;
  motions[sheet] = m.cells.map((p, i) => {
    const cell = crop(img, (i % 3) * w, Math.floor(i / 3) * h, w, h), at = [originX, bottomOf(cell) + 1], hands = [p.near, p.far];
    const [up, low] = splitWaist(cell, p.hip, hands, fist);
    pushBody(suit, `${sheet}.${i}.up`, render(up, at, scale, 0, size, footX, footY));
    for (const [part, c] of Object.entries({ low, fist: circle(cell, hands, fist) })) frames.push({ name: `${suit}-${sheet}.${i}.${part}`, img: render(c, at, scale, 0, size, footX, footY) });
    const point = (v) => v.map((n, k) => Math.round(((n - at[k]) * scale * 10) / D) / 10);
    return { hip: point(p.hip), grip: point(p[m.hold]), angle: p.angle };
  });
}
// 品を拾う動き。銃と品の手前に重ねる両手（fist）も切り出す
const picks = [];
for (const [suit, { pick: m }] of Object.entries(recipe.suits)) {
  const img = keyGreen(await load(`${suit}-PCK`)), w = Math.floor(img.w / 3), h = Math.floor(img.h / 2), scale = K / m.unit;
  m.cells.forEach((p, i) => {
    const cell = crop(img, (i % 3) * w, Math.floor(i / 3) * h, w, h), at = [m.originX, bottomOf(cell) + 1];
    const arm = p.elbow && ((x, y) => { // 手からひじまでは、体の側に残す
      const [a, b] = [p.item, p.elbow], u = (x - footX) / scale + at[0], v = (y - footY) / scale + at[1];
      const f = Math.max(0, Math.min(1, ((u - a[0]) * (b[0] - a[0]) + (v - a[1]) * (b[1] - a[1])) / ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2)));
      return Math.hypot(u - a[0] - (b[0] - a[0]) * f, v - a[1] - (b[1] - a[1]) * f) < 21;
    });
    pushBody(suit, `PCK.${i}`, render(cell, at, scale, 0, size, footX, footY), arm);
    frames.push({ name: `${suit}-PCK.${i}.fist`, img: render(circle(cell, [p.gun, p.item], m.fist), at, scale, 0, size, footX, footY) });
    const point = (v) => v.map((n, k) => Math.round(((n - at[k]) * scale * 10) / D) / 10);
    picks[i] = { gun: point(p.gun), item: point(p.item) };
  });
}
// 段階1〜5のリュック。背中側の端と底を基準に置く（段階0は体の絵から切り離したもの）
{
  const b = recipe.bag, img = keyGreen(await load(b.sheet)), w = Math.floor(img.w / b.cols), h = Math.floor(img.h / b.rows), box = 260;
  for (let n = 1; n <= b.levels; n++) {
    const cell = crop(img, (n % b.cols) * w, Math.floor(n / b.cols) * h, w, h);
    let right = 0, bottom = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (cell.px[(y * w + x) * 4 + 3] > 0.6) { right = Math.max(right, x); bottom = y; }
    const pic = render(cell, [right + 1, bottom + 1], (b.scale * 1536) / img.w * D, 0, box, 180, 220);
    frames.push({ name: `BAG.${n}`, img: outline({ ...pic, ax: 180 - b.back, ay: 220 - b.foot }) });
  }
}
{ // 補助スラスター。道具の絵を、噴射口が下を向くように回して小さくする
  const { sheet, cols, cell: n, scale, deg } = recipe.jet, img = keyGreen(await load(sheet)), w = Math.floor(img.w / cols);
  const cell = crop(img, (n % cols) * w, Math.floor(n / cols) * w, w, w);
  frames.push({ name: "JET", img: outline(render(cell, middle(cell), scale * D, deg, 60 * D, 30 * D, 30 * D)) });
}
for (const [id, w] of Object.entries(recipe.melee)) frames.push({ name: id, img: outline(render(keyGreen(await load(id)), w.grip, w.scale * D, 0, 200 * D, 100 * D, 100 * D)) });
for (const [id, w] of Object.entries(recipe.weapons)) {
  const img = keyGreen(await load(id));
  if (w.clip) { // 弾倉を切り離し、装填のときに外せるようにする
    const mag = { ...img, px: img.px.slice() }, open = { ...img, px: img.px.slice() }, inside = (x, y) => w.clip.reduce((odd, [ax, ay], i) => {
      const [bx, by] = w.clip.at(i - 1);
      return (ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !odd : odd;
    }, false);
    for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) (inside(x, y) ? open : mag).px[(y * img.w + x) * 4 + 3] = 0;
    frames.push({ name: `${id}.open`, img: render(open, w.grip, w.scale * D, 0, 200 * D, 100 * D, 100 * D) }, { name: `${id}.mag`, img: outline(render(mag, middle(mag), w.scale * D, 0, 60 * D, 30 * D, 30 * D)) });
  }
  frames.push({ name: id, img: render(img, w.grip, w.scale * D, 0, 200 * D, 100 * D, 100 * D) });
}

// 上の段階の防具：ボロ作業服のコマを染め直し、肩当てと膝当てを重ねる。コマの名前と基準点は変えない
/** 部品 part を、img の基準点から (x, y) の所へ、上へ deg 度傾けて重ねる */
function stick(img, part, x, y, deg, dark) {
  const add = render(part.cell, part.at, part.scale, deg, img.size, img.ax + x, img.ay + y), px = Buffer.from(img.px);
  const pic = outline(add);
  for (let i = 0; i < px.length; i += 4) if (pic.px[i + 3]) { px[i + 3] = 255; for (let n = 0; n < 3; n++) px[i + n] = Math.round(pic.px[i + n] * dark); }
  return { ...img, px };
}
/** 膝の当て布（明るい茶色）のまん中。手で測った位置のずれを直す */
function patch(img, x, y) {
  let sx = 0, sy = 0, n = 0;
  for (let v = -13; v <= 13; v++) for (let u = -13; u <= 13; u++) {
    const i = ((Math.round(img.ay + y) + v) * img.size + Math.round(img.ax + x) + u) * 4, [r, g, b, a] = img.px.subarray(i, i + 4);
    if (a && r > 118 && r - b > 35 && r - b < 75 && r - g < 48) { sx += u; sy += v; n++; }
  }
  return n > 30 ? [x + sx / n, y + sy / n] : [x, y];
}
const worn = {}, coats = {}, figures = [];
for (const [suit, own] of Object.entries(recipe.wear)) {
  const w = { ...recipe.wear[own.like], ...own }; // like の服と、部品を付ける位置をそろえる
  coats[suit] = { coat: w.coat, gray: w.gray };
  const img = keyGreen(await load(w.parts.sheet)), cw = Math.floor(img.w / w.parts.cols);
  const part = (p) => {
    const cell = crop(img, p.cell * cw, 0, cw, img.h);
    let x0 = cw, x1 = 0;
    for (let i = 0; i < cell.px.length; i += 4) if (cell.px[i + 3] > 0.6) { const x = (i / 4) % cw; x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
    return { cell, at: middle(cell), scale: p.width / (x1 - x0 + 1) };
  };
  const shoulder = part(w.parts.shoulder), knee = part(w.parts.knee);
  const runKnees = (name) => { // 走りの膝は、脚の計算から求める
    const i = Number(name.slice(4)), { run: g } = recipe.suits[w.base], p = g.poses[i % g.poses.length], hy = g.ground - p.hip * g.unit, scale = K / g.unit;
    return [legPoints(g.hipX - 6 * g.unit, hy, p.near, g), legPoints(g.hipX + 10 * g.unit, hy, p.far, g)].map(([a, b, c]) => {
      const t = Math.atan2(b[1] - a[1], b[0] - a[0]), s = Math.atan2(c[1] - b[1], c[0] - b[0]), deg = 90 - ((t + s) / 2) * (180 / Math.PI), n = (-deg * Math.PI) / 180;
      return [(b[0] - g.hipX + 20 * g.unit) * scale + Math.cos(n) * 8, (b[1] - g.ground) * scale + Math.sin(n) * 8, deg];
    });
  };
  worn[suit] = frames.filter(({ name }) => name.startsWith(`${w.base}-`) && !/\.bag$|-MAG$/.test(name)).map(({ name, img: old }) => {
    const id = name.slice(w.base.length + 1), at = w.shoulder[id], knees = id.startsWith("RUN") ? runKnees(id) : w.knee[id] ?? [];
    const base = { ...old, px: Buffer.from(old.px) };
    dye(base.px, w);
    let out = base;
    const spots = knees.map(([x, y, deg], n) => [...patch(old, x, y), deg, n]), swap = id.startsWith("RUN") && Number(id.slice(4)) >= recipe.suits[w.base].run.poses.length;
    for (const [x, y, deg, n] of spots.reverse()) out = stick(out, knee, x, y, deg, (n === 1) !== swap ? 0.78 : 1); // 奥の膝から
    if (at) out = stick(out, shoulder, ...at, 1);
    return { name, img: out, base };
  });
}

// 装備の画面に出す立ち姿：体、荷物、両腕を重ねる
for (const [suit, list] of Object.entries({ "PL-A0": frames, ...worn })) {
  const of = (id) => (list.find((f) => f.name === `PL-A0-${id}`) ?? frames.find((f) => f.name === `PL-A0-${id}`)).img, body = of("ACT.0");
  const px = Buffer.alloc(body.px.length), { size: w } = body, top = Math.round(joints["PL-A0-ACT.0"].shoulder * D), far = recipe.suits["PL-A0"].farOffset * D;
  for (const [id, dx, dy] of [["LOW.4", far, top], ["ACT.0.bag", 0, 0], ["ACT.0", 0, 0], ["LOW.0", 0, top]]) {
    const p = of(id);
    for (let y = 0; y < p.size; y++) for (let x = 0; x < p.size; x++) {
      const i = (y * p.size + x) * 4, u = x - p.ax + body.ax + dx, v = y - p.ay + body.ay + dy;
      if (p.px[i + 3] && u >= 0 && v >= 0 && u < w && v < w) p.px.copy(px, (v * w + u) * 4, i, i + 4);
    }
  }
  figures.push({ name: `SUIT.${suit}`, img: { ...body, px } });
}

await mkdir("assets", { recursive: true });
// 服の絵は、付けた部品の所だけを持つ。ゲームが、最初の服の絵を染めた上に重ねて作る（src/render/suit.ts）
for (const [suit, list] of Object.entries(worn)) {
  const a = pack(list, 2048), bits = [];
  for (const { name, img, base } of list) {
    const px = Buffer.alloc(img.px.length);
    let any = false;
    for (let i = 0; i < px.length; i += 4) if (img.px.readUInt32LE(i) !== base.px.readUInt32LE(i)) { img.px.copy(px, i, i, i + 4); any = true; }
    if (any) bits.push({ name, img: { ...img, px } });
  }
  const b = pack(bits, 1024);
  await sharp(b.buf, { raw: { width: b.width, height: b.height, channels: 4 } }).webp({ quality: 88, alphaQuality: 100, effort: 6 }).toFile(`assets/${suit}.webp`);
  await writeFile(`assets/${suit}.json`, JSON.stringify({ size: [a.width, a.height], ...coats[suit], frames: a.frames, parts: b.frames }) + "\n");
}
const atlas = pack(frames, 2048);
await sharp(atlas.buf, { raw: { width: atlas.width, height: atlas.height, channels: 4 } }).webp({ quality: 90, alphaQuality: 100, effort: 6 }).toFile("assets/player.webp");
await sharp(atlas.buf, { raw: { width: atlas.width, height: atlas.height, channels: 4 } }).png().toFile("out/atlas.png").catch(() => {});
const weapons = Object.fromEntries(Object.entries(recipe.weapons).map(([id, w]) => [id, {
  muzzle: [(w.muzzle[0] - w.grip[0]) * w.scale, (w.muzzle[1] - w.grip[1]) * w.scale].map((v) => Math.round(v * 10) / 10), hold: w.hold, aim: w.aim, low: w.low, lowAngle: w.lowAngle, support: w.support, sway: w.sway, mag: w.mag, inside: w.inside, split: w.clip ? true : undefined, kick: w.kick, cycle: w.cycle, flash: w.flash,
}]));
const suits = Object.fromEntries(Object.entries(recipe.suits).map(([id, s]) => [id, {
  hand: Object.fromEntries(Object.entries(s.ARM).filter(([, p]) => p.hand).map(([n, p]) => [n, p.hand.map((v, i) => Math.round((v - p.at[i]) * recipe.armScale * 10) / 10)])),
  low: Object.values(s.low.arms).filter((a) => a.hand).map((a) => ({ hand: a.hand.map((v) => Math.round(v * s.low.scale * 10) / 10), angle: a.angle })),
  arms: rigs[id], clasp: s.clasp,
  farOffset: s.farOffset, runMs: Array(s.run.poses.length * 2).fill(s.run.ms),
}]));
await writeFile("assets/player.json", JSON.stringify({ size: [atlas.width, atlas.height], density: D, bags: bagPoses, joints, motions, picks, suits, weapons, frames: atlas.frames }) + "\n");

// 敵：コマの同じ位置を足元の基準にして、並び順のまま切り出す
const foes = [], rotors = {};
for (const [id, f] of Object.entries(recipe.foes)) {
  const img = keyGreen(await load(id)), w = Math.floor(img.w / f.cols), h = Math.floor(img.h / f.rows);
  for (let i = 0; i < f.cols * f.rows; i++) {
    const cell = crop(img, (i % f.cols) * w, Math.floor(i / f.cols) * h, w, h);
    if (f.fill?.cell === i) { // 口の中に残った背景の緑を、口の色で埋める
      const [x0, y0, x1, y1] = f.fill.box;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const n = (y * w + x) * 4; if (cell.px[n + 3] < 0.98) cell.px.set([...f.fill.color, 1], n); }
    }
    const at = f.centers?.[i] ?? f.at, box = f.size * D, ax = f.foot[0] * D, ay = f.foot[1] * D;
    if (f.rotor) { // 羽根は機体から切り離し、ゲーム側で回す
      const [hx, hy, deg] = f.rotor.hubs[i], t = (-deg * Math.PI) / 180, { half, blade } = f.rotor;
      if (i === 0) {
        const wing = { ...cell, px: cell.px.slice() };
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (Math.abs(y - hy) > blade || Math.abs(x - hx) < half) wing.px[(y * w + x) * 4 + 3] = 0;
        foes.push({ name: `${id}.rotor`, img: render(wing, [hx, hy], f.scale * D, 0, box, ax, ay) });
      }
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const dx = x - hx, dy = y - hy, along = dx * Math.cos(t) + dy * Math.sin(t), off = dy * Math.cos(t) - dx * Math.sin(t);
        if (Math.abs(off) <= blade && Math.abs(along) >= half) cell.px[(y * w + x) * 4 + 3] = 0;
      }
      (rotors[id] ??= []).push([(hx - at[0]) * f.scale, (hy - at[1]) * f.scale, deg].map((v) => Math.round(v * 10) / 10));
    }
    if (f.split?.cells.includes(i)) for (const part of ["up", "low"]) { // 狙う角度に合わせて傾ける上半身と、動かさない脚
      const half = { ...cell, px: cell.px.slice() }, cut = f.split[part] * w * 4;
      if (part === "up") half.px.fill(0, cut);
      else half.px.fill(0, 0, cut);
      foes.push({ name: `${id}.${i}.${part}`, img: render(half, at, f.scale * D, 0, box, ax, ay) });
    }
    foes.push({ name: `${id}.${i}`, img: render(cell, at, f.scale * D, 0, box, ax, ay) });
  }
}
// 収集車：走る姿と、運転席が前へ倒れた姿。車輪は切り出して、ゲーム側で回す
const truck = recipe.truck, hubs = [];
for (const [i, id] of truck.sheets.entries()) {
  const img = keyGreen(await load(id)), box = truck.size * D, [fx, fy] = truck.foot;
  foes.push({ name: `${truck.id}.${i}`, img: render(img, truck.at, truck.scale * D, 0, box, fx * D, fy * D) });
  if (i) continue;
  const [hx, hy] = truck.wheels[0], r = truck.radius, wheel = crop(img, hx - r, hy - r, r * 2, r * 2), half = Math.ceil(r * truck.scale) + 2;
  for (let y = 0; y < r * 2; y++) for (let x = 0; x < r * 2; x++) if (Math.hypot(x + 0.5 - r, y + 0.5 - r) > r) wheel.px[(y * r * 2 + x) * 4 + 3] = 0;
  foes.push({ name: `${truck.id}.wheel`, img: render(wheel, [r, r], truck.scale * D, 0, half * 2 * D, half * D, half * D) });
  for (const [x, y] of truck.wheels) hubs.push([(x - truck.at[0]) * truck.scale, (y - truck.at[1]) * truck.scale]);
}
// 何枚かの絵に分かれた、動きの多いボス。コマの番号は、絵の順に続ける
for (const [id, b] of Object.entries(recipe.bosses)) for (const [n, sheet] of b.sheets.entries()) {
  const img = keyGreen(await load(sheet)), w = Math.floor(img.w / b.cols), h = Math.floor(img.h / b.rows), count = b.cols * b.rows;
  for (let i = 0; i < count; i++) foes.push({ name: `${id}.${n * count + i}`, img: render(crop(img, (i % b.cols) * w, Math.floor(i / b.cols) * h, w, h), b.at, b.scale * D, 0, b.size * D, b.foot[0] * D, b.foot[1] * D) });
}
const foeAtlas = pack(foes, 1024);
await sharp(foeAtlas.buf, { raw: { width: foeAtlas.width, height: foeAtlas.height, channels: 4 } }).webp({ quality: 90, alphaQuality: 100, effort: 6 }).toFile("assets/foes.webp");
await writeFile("assets/foes.json", JSON.stringify({ size: [foeAtlas.width, foeAtlas.height], density: D, rotors, wheels: { [truck.id]: hubs, radius: truck.radius * truck.scale }, lift: Object.fromEntries(Object.entries(recipe.foes).map(([id, f]) => [id, f.lift ?? 0])), frames: foeAtlas.frames }) + "\n");

// 光と煙
const fx = [];
for (const [name, f] of Object.entries(recipe.fx)) {
  const img = await load(f.sheet), w = Math.floor(img.w / 4), h = Math.floor(img.h / 2);
  const px = new Float32Array(img.w * img.h * 4);
  for (let i = 0, j = 0; i < img.data.length; i += 3, j += 4) px.set([img.data[i], img.data[i + 1], img.data[i + 2], 1], j);
  f.cells.forEach((c, i) => {
    const cell = keyBlack(crop({ w: img.w, h: img.h, px }, (c % 4) * w, Math.floor(c / 4) * h, w, h), f);
    fx.push({ name: `${name}.${i}`, img: render(cell, f.at, f.scale * D, 0, 520, 260, 260, true) });
  });
}
const fxAtlas = pack(fx, 1024);
await sharp(fxAtlas.buf, { raw: { width: fxAtlas.width, height: fxAtlas.height, channels: 4 } }).webp({ quality: 85, alphaQuality: 90, effort: 6 }).toFile("assets/fx.webp");
await writeFile("assets/fx.json", JSON.stringify({ density: D, frames: fxAtlas.frames }) + "\n");

// 品物と操作の絵記号。同じ大きさのマスに並べ、番号で引く
const ic = recipe.icons, iconRows = (ic.sheets.length * 16) / ic.cols + 1;
const iconBuf = Buffer.alloc(ic.cell * ic.cols * ic.cell * iconRows * 4);
for (const [s, id] of ic.sheets.entries()) {
  const img = keyGreen(await load(id), true), w = Math.floor(img.w / 4), h = Math.floor(img.h / 4);
  for (let i = 0; i < 16; i++) {
    const cell = crop(img, (i % 4) * w, Math.floor(i / 4) * h, w, h);
    const icon = render(cell, middle(cell), ic.scale, 0, ic.cell, ic.cell / 2, ic.cell / 2, id.startsWith("UI-"));
    const n = s * 16 + i, x = (n % ic.cols) * ic.cell, y = Math.floor(n / ic.cols) * ic.cell;
    for (let r = 0; r < ic.cell; r++) icon.px.copy(iconBuf, ((y + r) * ic.cell * ic.cols + x) * 4, r * ic.cell * 4, (r + 1) * ic.cell * 4);
  }
}
for (const [i, x] of ic.extra.entries()) { // 専用の絵がない品は、ほかの素材から1マスずつ足す
  const img = keyGreen(await load(x.sheet)), w = Math.floor(img.w / x.cols), h = Math.floor(img.h / x.rows);
  const cell = crop(img, (x.cell % x.cols) * w, Math.floor(x.cell / x.cols) * h, w, h);
  const icon = render(cell, middle(cell), x.scale, x.turn ?? 0, ic.cell, ic.cell / 2, ic.cell / 2);
  for (let r = 0; r < ic.cell; r++) icon.px.copy(iconBuf, (((iconRows - 1) * ic.cell + r) * ic.cell * ic.cols + i * ic.cell) * 4, r * ic.cell * 4, (r + 1) * ic.cell * 4);
}
await sharp(iconBuf, { raw: { width: ic.cell * ic.cols, height: ic.cell * iconRows, channels: 4 } }).webp({ quality: 88, alphaQuality: 100, effort: 6 }).toFile("assets/icons.webp");
await writeFile("assets/icons.json", JSON.stringify({ cell: ic.cell, cols: ic.cols, sheets: { ...Object.fromEntries(ic.sheets.map((id, i) => [id, i * 16])), EXTRA: ic.sheets.length * 16 } }) + "\n");

// 背景：遠い層ほど、もやの色へ寄せて主人公を目立たせる
const HAZE = [176, 172, 156];
for (const [id, b] of Object.entries(recipe.back)) {
  const img = await load(id);
  if (b.blend) for (let y = 0; y < img.h; y++) for (let x = 0; x < b.blend; x++) for (let k = 0; k < 3; k++) { // 横へ繰り返すときの継ぎ目を、両端の絵を少しずつ混ぜてなじませる
    const l = (y * img.w + x) * 3 + k, r = (y * img.w + img.w - 1 - x) * 3 + k, t = 0.5 - x / b.blend / 2, [a, z] = [img.data[l], img.data[r]];
    img.data[l] = a + (z - a) * t;
    img.data[r] = z + (a - z) * t;
  }
  const src = b.key ? keyGreen(img, true) : null;
  const out = Buffer.alloc(img.w * img.h * 4);
  for (let i = 0; i < img.w * img.h; i++) {
    const c = src ? src.px.subarray(i * 4, i * 4 + 3) : img.data.subarray(i * 3, i * 3 + 3);
    const gray = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
    for (let k = 0; k < 3; k++) out[i * 4 + k] = Math.round((gray + (c[k] - gray) * b.saturation) * (1 - b.haze) + HAZE[k] * b.haze);
    out[i * 4 + 3] = src ? Math.round(src.px[i * 4 + 3] * 255 * Math.min(1, Math.floor(i / img.w) / (b.fade ?? 1))) : 255; // fade は、上端をもやに溶かす高さ
  }
  await sharp(out, { raw: { width: img.w, height: img.h, channels: 4 } }).webp({ quality: 78, alphaQuality: 90, effort: 6 }).toFile(`assets/${id}.webp`);
}
for (const r of ["R1", "R2", "R3"]) {
  await sharp(`${RAW}/TL-${r}-GND.jpg`).resize(512, 512).webp({ quality: 80, effort: 6 }).toFile(`assets/TL-${r}-GND.webp`);
  await sharp(`${RAW}/TL-${r}-WAL.jpg`).resize(512, 512).webp({ quality: 72, effort: 6 }).toFile(`assets/TL-${r}-WAL.webp`);
}

// 物語の場面の一枚絵
await sharp(`${RAW}/EV-R3.png`).webp({ quality: 82, effort: 6 }).toFile("assets/EV-R3.webp");

// 地面の端、足場、小物、昇降機
const tiles = [], keyed = {};
for (const [name, t] of Object.entries(recipe.tiles)) {
  const img = keyed[t.sheet] ??= (t.key === "green" ? keyGreen(await load(t.sheet), true) : keyMagenta(await load(t.sheet)));
  const w = Math.floor(img.w / t.cols), h = Math.floor(img.h / t.rows), more = (t.extend ?? 0) * 5;
  t.cells.forEach(([c, ax, ay, scale = t.scale], i) => {
    const x0 = (c % t.cols) * w, y0 = Math.floor(c / t.cols) * h;
    let cell = crop(img, x0, y0, w, h);
    if (t.calm) for (let n = 0; n < cell.px.length; n += 4) { // さびの赤みを、ほかの地形の色に近づける
      const d = (cell.px[n] - cell.px[n + 1]) * t.calm;
      if (d > 0) { cell.px[n] -= d * 0.4; cell.px[n + 1] += d; cell.px[n + 2] = Math.min(cell.px[n + 2], cell.px[n + 1]); }
    }
    if (t.clip) { cell.px.fill(0, 0, t.clip[0] * w * 4); cell.px.fill(0, t.clip[1] * w * 4); }
    if (more) { // 昇降機の柱と綱を、画面の上の外まで伸ばす
      const tall = { w, h: h + more, px: new Float32Array(w * (h + more) * 4) };
      for (let y = 0; y < h + more; y++) {
        const from = y < more ? y % t.extend : y - more;
        tall.px.set(cell.px.subarray(from * w * 4, (from + 1) * w * 4), y * w * 4);
      }
      cell = tall;
    }
    tiles.push({ name: `${name}.${i}`, img: render(cell, [ax, ay + more], scale * D, 0, 960, 480, 880) });
  });
}
const tileAtlas = pack(tiles, 2048);
await sharp(tileAtlas.buf, { raw: { width: tileAtlas.width, height: tileAtlas.height, channels: 4 } }).webp({ quality: 88, alphaQuality: 100, effort: 6 }).toFile("assets/tiles.webp");
await writeFile("assets/tiles.json", JSON.stringify({ density: D, frames: tileAtlas.frames }) + "\n");

// 拠点：部屋の絵、4段階の設備、姉御の表情
for (const n of [1, 2]) await sharp(`${RAW}/HB-ROOM-${n}.jpg`).webp({ quality: 82, effort: 6 }).toFile(`assets/HB-ROOM-${n}.webp`);
await sharp(`${RAW}/HB-OUT.jpg`).webp({ quality: 76, effort: 6 }).toFile("assets/HB-OUT.webp");
const hub = [];
for (const id of [...recipe.hub.facilities, ...recipe.hub.people]) {
  const img = keyGreen(await load(id), id === "HB-ANL"), half = img.w / 2; // 解析機だけは青緑の光を残す
  for (let i = 0; i < 4; i++) {
    const cell = crop(img, (i % 2) * half, Math.floor(i / 2) * half, half, half);
    hub.push({ name: `${id}.${i}`, img: render(cell, [middle(cell)[0], bottomOf(cell) + 1], recipe.hub.scale, 0, 420, 210, 400, true) });
  }
}
for (const id of [...Object.keys(recipe.melee), ...Object.keys(recipe.weapons)]) { // 店の一覧に出す絵
  const cell = keyGreen(await load(id));
  hub.push({ name: id, img: render(cell, middle(cell), 0.17, 0, 260, 130, 130, true) });
}
{
  const b = recipe.bag, img = keyGreen(await load(b.sheet)), w = Math.floor(img.w / b.cols), h = Math.floor(img.h / b.rows);
  for (let n = 1; n <= b.levels; n++) {
    const cell = crop(img, (n % b.cols) * w, Math.floor(n / b.cols) * h, w, h);
    hub.push({ name: `BAG.${n}`, img: render(cell, middle(cell), (0.24 * 1536) / img.w, 0, 200, 100, 100, true) });
  }
}
{ // 生活小物。足元をそろえて切り出す
  const img = keyMagenta(await load("HB-GDS")), w = Math.floor(img.w / 4), h = Math.floor(img.h / 3);
  for (let i = 0; i < 12; i++) {
    const cell = crop(img, (i % 4) * w, Math.floor(i / 4) * h, w, h), { px } = cell;
    for (let j = 0; j < px.length; j += 4) { // 透けたテープに残った紅紫を、紙の色に戻す
      const g = px[j + 1];
      if (g > 140 && px[j] > g + 5 && px[j + 2] > g - 6) px.set([g * 1.04, g, g * 0.86], j);
    }
    hub.push({ name: `HB-GDS.${i}`, img: render(cell, [middle(cell)[0], bottomOf(cell) + 1], 1, 0, 300, 150, 290, true) });
  }
}
hub.push(...figures);
const hubAtlas = pack(hub, 2048);
await sharp(hubAtlas.buf, { raw: { width: hubAtlas.width, height: hubAtlas.height, channels: 4 } }).webp({ quality: 86, alphaQuality: 95, effort: 6 }).toFile("assets/hub.webp");
await writeFile("assets/hub.json", JSON.stringify({ scale: recipe.hub.scale, frames: hubAtlas.frames }) + "\n");

// ホーム画面のアイコン
const head = keyGreen(await load("PL-A0-REF"));
for (const n of [180, 512]) {
  const px = Buffer.alloc(n * n * 4);
  const img = render(head, [430, 330], n / 620, 0, n, n / 2, n * 0.52);
  for (let i = 0; i < px.length; i += 4) {
    const on = img.px[i + 3] > 0;
    [58, 68, 72].forEach((v, k) => { px[i + k] = on ? img.px[i + k] : v; });
    px[i + 3] = 255;
  }
  await sharp(px, { raw: { width: n, height: n, channels: 4 } }).png({ palette: true }).toFile(`public/icon-${n}.png`);
}
console.log(`コマ ${frames.length}、アトラス ${atlas.width}×${atlas.height}、${(await readFile("assets/player.webp")).length} バイト`);
