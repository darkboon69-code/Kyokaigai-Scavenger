// assets-raw/ の原画から、ゲーム用のアトラスを作る。結果は assets/ に入れてコミットする。
import { mkdir, readFile, writeFile } from "node:fs/promises";
import sharp from "sharp";
import recipe from "./asset-recipe.json" with { type: "json" };

const RAW = "assets-raw";
const Q = 5; // 縮小前に縦横5倍で標本を取る

async function load(id) {
  const { data, info } = await sharp(`${RAW}/${id}.png`).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
}

/** 緑の背景を透明にし、縁に残った緑を取り除く */
function keyGreen(img) {
  const out = new Float32Array(img.w * img.h * 4);
  for (let i = 0, j = 0; i < img.data.length; i += 3, j += 4) {
    const r = img.data[i], g = img.data[i + 1], b = img.data[i + 2];
    const m = Math.max(r, b);
    out[j] = r;
    out[j + 1] = Math.min(g, m + 4);
    out[j + 2] = b;
    out[j + 3] = Math.min(1, Math.max(0, (100 - (g - m)) / 70));
  }
  return { w: img.w, h: img.h, px: out };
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

/** anchor が出力の (ax, ay) に来るように、縮小と回転を1回で行う */
function render(src, anchor, scale, deg, size, ax, ay) {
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
    if (a / (Q * Q) > 0.47) {
      const o = (y * size + x) * 4;
      out[o] = Math.round(r / a); out[o + 1] = Math.round(g / a); out[o + 2] = Math.round(b / a); out[o + 3] = 255;
    }
  }
  return { px: out, size, ax, ay };
}

function bottomOf(c) {
  for (let y = c.h - 1; y >= 0; y--) for (let x = 0; x < c.w; x++) if (c.px[(y * c.w + x) * 4 + 3] > 0.6) return y;
  return c.h - 1;
}

/** 走りの加工：奥の足を暗くし、沈むコマの脚だけを伸ばす */
function runCell(cell, p, darkSide) {
  const c = { w: cell.w, h: cell.h, px: cell.px.slice() };
  for (let y = p.hip - 12; y < c.h; y++) for (let x = 0; x < c.w; x++) {
    const i = (y * c.w + x) * 4;
    const coat = c.px[i] - c.px[i + 2] > 62 && y < p.hip + 38;
    if (coat || (darkSide === "L") !== x < p.split) continue;
    c.px[i] *= 0.62; c.px[i + 1] *= 0.62; c.px[i + 2] *= 0.7;
  }
  if (!p.lift) return c;
  const out = { w: c.w, h: c.h, px: new Float32Array(c.px.length) };
  const foot = p.foot + 2, from = foot - p.hip, to = from + p.lift;
  for (let y = 0; y < c.h; y++) {
    const sy = y < p.hip - p.lift ? y + p.lift : y < foot ? p.hip + ((y - p.hip + p.lift) * from) / to : c.h;
    const row = Math.floor(sy);
    if (row >= c.h) continue;
    out.px.set(c.px.subarray(row * c.w * 4, (row + 1) * c.w * 4), y * c.w * 4);
  }
  return out;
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

const frames = [];
const K = recipe.playerHeight / recipe.sourceHeight;
const { size, footX, footY } = recipe.cell;
const shoulder = {};

for (const [suit, sheets] of Object.entries(recipe.suits)) {
  const cellOf = (img, i) => crop(img, (i % 4) * Math.floor(img.w / 4), Math.floor(i / 4) * Math.floor(img.h / 2), Math.floor(img.w / 4), Math.floor(img.h / 2));
  const body = (name, cell, at, deg = 0) => {
    const drop = (bottomOf(cell) - at[1]) * K; // 肩から足元まで
    let ay = Math.round(footY - drop);
    let img = render(cell, at, K, deg, size, footX, ay);
    if (deg) { // 倒した絵は足元の位置が変わるので、いちばん下を地面に合わせ直す
      let low = size - 1;
      while (!img.px.subarray(low * size * 4, (low + 1) * size * 4).some((v) => v)) low--;
      ay += footY - 1 - low;
      img = render(cell, at, K, deg, size, footX, ay);
    }
    frames.push({ name: `${suit}-${name}`, img: { ...img, ay: footY } });
    shoulder[`${suit}-${name}`] = footY - ay;
  };
  const run = keyGreen(await load(`${suit}-RUN`));
  sheets.run.forEach((p, i) => {
    const cell = runCell(cellOf(run, p.cell), p, p.dark);
    body(`RUN.${i}`, cell, [p.at[0], p.at[1] - (p.lift ?? 0)]);
  });
  for (const part of ["ACT", "ROL"]) {
    const img = keyGreen(await load(`${suit}-${part}`));
    sheets[part].forEach((p, i) => {
      const cell = cellOf(img, i);
      for (const [x, y, w, h] of p.erase ?? []) for (let r = y; r < y + h; r++) cell.px.fill(0, (r * cell.w + x) * 4, (r * cell.w + x + w) * 4);
      body(`${part}.${i}`, cell, p.at, p.deg);
    });
  }
  const arm = keyGreen(await load(`${suit}-ARM`));
  for (const [name, p] of Object.entries(sheets.ARM)) {
    const half = arm.w / 2, cell = crop(arm, (p.cell % 2) * half, Math.floor(p.cell / 2) * half, half, half);
    for (let a = 0; a < 17; a++) frames.push({ name: `${suit}-ARM.${name}@${a}`, img: render(cell, p.at, recipe.armScale, (a - 8) * 11.25, 112, 56, 56) });
  }
}
for (const [id, w] of Object.entries(recipe.weapons)) {
  const img = keyGreen(await load(id));
  for (let a = 0; a < 17; a++) frames.push({ name: `${id}@${a}`, img: render(img, w.grip, w.scale, (a - 8) * 11.25, 112, 56, 56) });
}

await mkdir("assets", { recursive: true });
const atlas = pack(frames, 1024);
await sharp(atlas.buf, { raw: { width: atlas.width, height: atlas.height, channels: 4 } }).webp({ lossless: true, effort: 6 }).toFile("assets/player.webp");
await sharp(atlas.buf, { raw: { width: atlas.width, height: atlas.height, channels: 4 } }).png().toFile("out/atlas.png").catch(() => {});
const weapons = Object.fromEntries(Object.entries(recipe.weapons).map(([id, w]) => [id, {
  muzzle: [(w.muzzle[0] - w.grip[0]) * w.scale, (w.muzzle[1] - w.grip[1]) * w.scale].map((v) => Math.round(v * 10) / 10), near: w.near, far: w.far,
}]));
const suits = Object.fromEntries(Object.entries(recipe.suits).map(([id, s]) => [id, {
  hand: Object.fromEntries(Object.entries(s.ARM).filter(([, p]) => p.hand).map(([n, p]) => [n, p.hand.map((v, i) => Math.round((v - p.at[i]) * recipe.armScale * 10) / 10)])),
  farOffset: s.farOffset, runMs: s.run.map((p) => p.ms), runAir: s.run.map((p) => p.air ?? 0),
}]));
await writeFile("assets/player.json", JSON.stringify({ size: [atlas.width, atlas.height], shoulder, suits, weapons, frames: atlas.frames }) + "\n");

// 操作テスト用の仮背景。ST-00 から人物のいない範囲を取り、淡くする
const bg = await sharp(`${RAW}/ST-00.png`).extract({ left: 560, top: 315, width: 784, height: 441 }).resize(768, 432).modulate({ saturation: 0.55 }).removeAlpha().raw().toBuffer();
const haze = [168, 166, 152];
for (let i = 0; i < bg.length; i++) bg[i] = Math.round(bg[i] * 0.62 + haze[i % 3] * 0.38);
await sharp(bg, { raw: { width: 768, height: 432, channels: 3 } }).webp({ quality: 80 }).toFile("assets/bg-test.webp");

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
