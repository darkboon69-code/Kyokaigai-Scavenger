// ゲームデータの整合を調べる。1件でも誤りがあればビルドを止める。
import { existsSync, readdirSync, readFileSync } from "node:fs";
const json = (p) => JSON.parse(readFileSync(p, "utf8"));
const errors = [];
const need = (ok, msg) => ok || errors.push(msg);

const assets = json("src/data/assets.json");
const ids = new Set(assets.map((a) => a.id));
need(ids.size === assets.length, "assets.json: IDが重複しています");
const order = readFileSync("docs/04_GEMINI_ASSET_ORDER.md", "utf8");
const total = Number(/\*\*(\d+)枚\*\*/.exec(order)?.[1]);
need(total === assets.length, `assets.json は ${assets.length} 件、注文書は ${total} 枚です`);
for (const a of assets) {
  const known = order.includes(`\`${a.id}\``) || order.includes(`\`${a.id.replace(/^PL-A\d/, "PL-A{0-5}")}\``);
  need(known, `assets.json: ${a.id} が注文書にありません`);
}
for (const f of readdirSync("assets-raw").filter((n) => /\.(png|jpg)$/.test(n))) need(ids.has(f.replace(/\.(png|jpg)$/, "")), `assets-raw/${f}: 一覧にないIDです`);

const tileFrames = json("assets/tiles.json").frames;
const texts = json("src/data/text.ja.json");
const foes = json("src/data/enemies.json");
for (const [id, d] of Object.entries(foes)) {
  need(ids.has(id) || ids.has(`${id}-MOV`), `enemies.json: ${id} が素材の一覧にありません`);
  need(d.name in texts, `enemies.json: 文言 ${d.name} がありません`);
  need(d.windup >= 0.35, `enemies.json: ${id} の予備動作が0.35秒より短い`);
}
const items = json("src/data/items.json");
const icons = json("assets/icons.json");
for (const [id, d] of Object.entries(items)) {
  need(`item.${id}` in texts, `items.json: 文言 item.${id} がありません`);
  need(`kind.${d.kind}` in texts, `items.json: 文言 kind.${d.kind} がありません`);
  need(d.icon.sheet in icons.sheets && d.icon.index >= 0 && d.icon.index < 16, `items.json: ${id} の絵がありません`);
  need(d.kind === "key" || d.value > 0, `items.json: ${id} の売値がありません`);
}
const loot = json("src/data/loot.json");
for (const [name, t] of Object.entries(loot.tables)) for (const [id, w] of Object.entries(t)) need(id in items && w > 0, `loot.json: ${name} の ${id} が正しくありません`);
for (const [id, f] of Object.entries(loot.foes)) need(id in foes && f.table in loot.tables, `loot.json: 敵 ${id} が正しくありません`);
const regionFiles = ["region-r1.json", "region-r2.json", "region-r3.json"], regions = regionFiles.map((f) => json(`src/data/${f}`)), everyRoom = regions.flatMap((r) => r.rooms);
regions.forEach((r, i) => {
  need(r.name in texts, `${regionFiles[i]}: 文言 ${r.name} がありません`);
  need(r.depthKm[0] === (regions[i - 1]?.depthKm[1] ?? 0) && r.depthKm[0] < r.depthKm[1], `${regionFiles[i]}: 第1隔離壁からの距離が正しくありません`);
});
need(new Set(everyRoom.map((r) => r.id)).size === everyRoom.length, "部屋のIDが重なっています");
/** まだ作っていないエリアで得る力 */
const LATER = ["blast"];
const roomFiles = [...readdirSync("src/data").filter((n) => n.startsWith("room-")).map((f) => [f, json(`src/data/${f}`)]), ...regions.flatMap((g, i) => g.rooms.map((r) => [`${regionFiles[i]} ${r.id}`, r]))];
for (const [f, r] of roomFiles) {
  const w = r.solid[0].length;
  need(r.solid.every((l) => l.length === w), `${f}: 行の長さが揃っていません`);
  need(r.solid.every((l) => /^[#=.]+$/.test(l)), `${f}: 知らない記号があります`);
  need(r.name in texts, `${f}: 文言 ${r.name} がありません`);
  for (const l of r.life ?? []) need(json("assets/foes.json").frames[`${l.id}.0`] && l.n > 0 && l.n <= 6 && l.at[0] < l.at[1] && (l.hole !== undefined || r.water?.some((p) => l.at[0] >= p.at[0] && l.at[1] <= p.at[1])), `${f}: 生き物 ${l.id} が水の上にいません`);
  for (const l of r.life ?? []) if (l.hole !== undefined) {
    const [a, b] = [Math.min(l.at[0], l.hole), Math.max(l.at[1], l.hole)];
    for (let c = a; c <= b; c++) need(r.solid[l.row]?.[c] === "#" && r.solid[l.row - 1]?.[c] === ".", `${f}: ${l.id} の通り道 ${c} に床がありません`);
  }
  need(!r.tip || r.tip in texts, `${f}: 文言 ${r.tip} がありません`);
  need(!r.husk || r.solid[r.husk[1] - 1]?.[r.husk[0]] === "#", `${f}: 掛かったドローンの上に天井がありません`);
  for (const e of r.enemies ?? []) {
    need(foes[e.id]?.ai !== "mud" || r.water?.some((p) => e.at[0] >= p.at[0] + 1 && e.at[0] <= p.at[1] - 1), `${f}: ${e.id} は水の中に置いてください`);
    need(e.id in foes, `${f}: 敵 ${e.id} の定義がありません`);
    if (foes[e.id]?.ai === "lurk") { // at は天井の下の行。真下12マスのうちに床がある
      for (const c of [-1, 0, 1]) need(r.solid[e.at[1] - 1]?.[e.at[0] + c] === "#" && r.solid[e.at[1]]?.[e.at[0] + c] === ".", `${f}: ${e.id} ${e.at} の上に天井がありません`);
      need(Array.from({ length: 12 }, (_, i) => r.solid[e.at[1] + 3 + i]?.[e.at[0]]).some((t) => t === "#" || t === "="), `${f}: ${e.id} ${e.at} の下に床がありません`);
    }
    if (foes[e.id]?.ai === "sorter") {
      need(e.path && e.path[0] < e.at[0] && e.at[0] < e.path[1], `${f}: ${e.id} に往復する道がありません`);
      for (let c = (e.path?.[0] ?? 0) - 1; c <= (e.path?.[1] ?? 0) + 1; c++) need(r.solid[e.at[1]]?.[c] === "#" && [1, 2, 3].every((n) => r.solid[e.at[1] - n]?.[c] !== "#"), `${f}: ${e.id} の道 ${c} がふさがっています`);
    }
    need(foes[e.id]?.ai === "lurk" || r.solid[e.at[1] - 1]?.[e.at[0]] === ".", `${f}: 敵 ${e.id} の位置が壁の中です`);
  }
  for (const s of r.loot ?? []) {
    need(s.table in loot.tables, `${f}: 抽選表 ${s.table} がありません`);
    need("#=".includes(r.solid[s.at[1]]?.[s.at[0]]) && r.solid[s.at[1] - 1]?.[s.at[0]] === ".", `${f}: 品の位置 ${s.at} に床がありません`);
  }
  const standing = (at, what) => need("#=".includes(r.solid[at[1]]?.[at[0]]) && r.solid[at[1] - 1]?.[at[0]] === ".", `${f}: ${what} ${at} に床がありません`);
  for (const p of r.props ?? []) { standing(p.at, "小物"); need(tileFrames[`${/^r[2-9]_/.test(r.id) ? `${r.id.slice(0, 2)}.` : ""}prop.${p.prop}`], `${f}: 小物 ${p.prop} の絵がありません`); }
  if (r.gate) standing(r.gate, "昇降機");
  if (r.safe) standing(r.safe.at, "セーフゾーン");
  if (r.crate) { standing(r.crate.at, "箱"); const got = r.crate.blueprint ?? r.crate.skill; need((r.crate.blueprint ?? `key_${got}`) in items && `skill.${got}` in texts, `${f}: 箱の ${got} の品か文言がありません`); }
  if (r.valve) standing(r.valve.at, "水門");
  for (const [c, y] of r.hooks ?? []) need(r.solid[y]?.[c] === "." && r.solid.slice(0, y).some((l) => l[c] !== "."), `${f}: フック ${[c, y]} の上に、つるす所がありません`);
  for (const l of r.lifts ?? []) for (const k of [0, 1]) for (let c = l.at[0]; c <= l.at[1]; c++) for (let i = 1; i <= 4; i++) need(r.solid[l.row + l.by[1] * k - i]?.[c + l.by[0] * k] === ".", `${f}: 動く棚 ${l.at} の上に、立てる空間がありません`);
  if (r.surge) {
    const { at, sec, cycle, falls } = r.surge;
    standing(at, "排水弁");
    need(r.water?.some((p) => p.swell) && cycle[0] >= (cycle[1] + cycle[2]) && cycle[1] >= 1 && sec >= cycle[0] * 2, `${f}: 放水の水か時間が正しくありません`);
    for (const v of falls) need(r.water?.some((p) => p.swell && v.at[0] >= p.at[0] && v.at[1] <= p.at[1]) && v.phase < cycle[0], `${f}: 放水の柱 ${v.at} の下に、増える水がありません`);
  }
  need(r.surge || !(r.enemies ?? []).some((e) => e.late), `${f}: late の敵は、放水のある部屋にだけ置けます`);
  if (r.note) { standing(r.note.at, "書き置き"); need(`note.${r.note.id}` in texts && `note.${r.note.id}.body` in texts, `${f}: 書き置き ${r.note.id} の文言がありません`); }
  for (const s of r.loot ?? []) need(s.table !== "bio_glow" || r.life?.some((l) => s.at[0] >= l.at[0] - 1 && s.at[0] <= l.at[1] + 1), `${f}: 飲める水 ${s.at} は、ミズアカリのいる所に置いてください`);
  for (const v of r.water ?? []) for (const y of [v.low, v.high ?? v.low]) for (let c = v.at[0]; c <= v.at[1]; c++) need(r.solid.slice(Math.ceil(y)).some((l) => l[c] === "#"), `${f}: 水 ${v.at} の下に底がありません`);
  if (r.gas) need(r.gas[0] > 0 && r.gas[0] < r.gas[1], `${f}: 毒の範囲が正しくありません`);
  if (r.barrier?.needs) need(LATER.includes(r.barrier.needs) || everyRoom.some((o) => o.crate?.skill === r.barrier.needs), `${f}: 鍵 ${r.barrier.needs} がどの箱にもありません`);
  for (const e of r.exits ?? []) {
    const [to, id] = e.to.split(":"), back = everyRoom.find((o) => o.id === to)?.exits.find((o) => o.id === id);
    need(back?.to === `${r.id}:${e.id}` && back.side !== e.side, `${f}: 出口 ${e.id} の行き先 ${e.to} とつながっていません`);
    const c = e.side === "l" ? 0 : w - 1;
    need(r.solid[e.at]?.[c] === "#" && [1, 2, 3, 4].every((i) => r.solid[e.at - i]?.[c] === "."), `${f}: 出口 ${e.id} が開いていません`);
  }
  if (f.startsWith("region")) {
    need(w >= 32 && r.solid.length >= 12, `${f}: 画面より小さい部屋です`);
    need(r.map?.length === 4 && r.exits?.length, `${f}: 地図の位置か出口がありません`);
    if (r.gate) need(r.gateId && r.spawn, `${f}: 昇降機のIDか出現位置がありません`);
    if (r.barrier) { standing(r.barrier.at, "格子戸"); need(r.barrier.from !== "boss" || r.enemies?.some((e) => foes[e.id]?.boss), `${f}: 格子戸を開けるボスがいません`); }
  }
  if (!r.spawn) continue;
  const [c, y] = r.spawn;
  need("#=".includes(r.solid[y]?.[c] ?? "."), `${f}: 出現位置の足元に床がありません`);
  for (let i = 1; i <= 3; i++) need(r.solid[y - i]?.[c] === ".", `${f}: 出現位置に立てる空間がありません`);
}

const eco = json("src/data/economy.json");
need(eco.debtMax >= eco.upkeep.rent, "economy.json: 立て替えの上限が家賃より少なくなっています");
const hubFrames = json("assets/hub.json").frames;
const goods = json("src/data/goods.json");
need(new Set(goods.list.map((g) => g.id)).size === 12, "goods.json: 生活小物は12種が必要です");
goods.list.forEach((g, i) => {
  need(`goods.${g.id}` in texts && `goods.${g.id}.note` in texts, `goods.json: 文言 goods.${g.id} がありません`);
  need(hubFrames[`${goods.sheet}.${i}`], `goods.json: ${g.id} の絵がありません`);
  need(g.price > 0 && ["wall", "floor"].includes(g.on) && g.x > 96 && g.x < 1397, `goods.json: ${g.id} の値段か位置が正しくありません`);
});
const costs = [...eco.accessories.next, ...Object.values(eco.facilities).flatMap((f) => f.next), ...eco.weapon.next.flat(), ...Object.values(json("src/data/guns.json")).flatMap((g) => [g.build ?? [], g.evolve?.cost ?? []].flat())];
for (const c of costs) for (const [id, n] of Object.entries(c.items)) {
  need(items[id] && Object.values(loot.tables).some((t) => id in t), `economy.json: 材料 ${id} が手に入りません`);
  need(n > 0 && c.credits > 0, `economy.json: ${id} の費用が正しくありません`);
}
for (const [id, f] of Object.entries(eco.facilities)) {
  need(`fac.${id}` in texts && `fac.${id}.effect` in texts, `economy.json: 文言 fac.${id} がありません`);
  need(f.effect.length === 4 && f.next.length === 3, `economy.json: ${id} は4段階が必要です`);
}
for (const [id, m] of Object.entries(json("src/data/melee.json"))) {
  need(json("assets/player.json").motions[m.pose]?.length === 6, `melee.json: ${m.art} の動き ${m.pose} がありません`);
  need(json("assets/player.json").frames[m.art] && json("assets/hub.json").frames[m.art], `melee.json: ${m.art} の絵がありません`);
  need(ids.has(m.art), `melee.json: ${m.art} が素材の一覧にありません`);
  need(`melee.${id}` in texts && `melee.${id}.note` in texts, `melee.json: 文言 melee.${id} がありません`);
  need(m.from < m.to && m.to < 1 && m.reach > 40, `melee.json: ${id} の当たる時間か距離が正しくありません`);
}
const guns = json("src/data/guns.json");
for (const [id, g] of Object.entries(guns)) {
  const up = guns[g.evolve?.to], stage = g.stage ?? 1;
  need(eco.weapon.next[stage - 1]?.length === 5 && eco.weapon.stages[stage - 1] > 0, `guns.json: ${id} の段階 ${stage} の強化費用がありません`);
  need(!g.evolve || (up && up.stage === stage + 1 && up.tune.cal === g.tune.cal && up.tune.power === (g.tune.power * eco.weapon.stages[stage]) / eco.weapon.stages[stage - 1]), `guns.json: ${id} の作り替えの先が正しくありません`);
  need(json("assets/player.json").weapons[g.art] && hubFrames[g.art] && ids.has(g.art), `guns.json: ${g.art} の絵か注文がありません`);
  need(g.tune.cal in eco.ammo, `guns.json: ${id} の弾の種類がありません`);
  need(`gun.${id}` in texts && `gun.${id}.note` in texts, `guns.json: 文言 gun.${id} がありません`);
  need(!g.blueprint || roomFiles.some(([, r]) => r.crate?.blueprint === g.blueprint), `guns.json: 設計図 ${g.blueprint} がどの箱にもありません`);
}
const { craft } = eco;
craft.odds.forEach((o, i) => need(o.rates.length === 5 && o.rates.reduce((a, b) => a + b, 0) === 100 && o.from > (craft.odds[i - 1]?.from ?? -1), `economy.json: 再構築の確率 ${o.from}点〜 の合計が100%ではありません`));
for (const [id, a] of Object.entries(craft.affixes)) {
  need(`afx.${id}` in texts, `economy.json: 文言 afx.${id} がありません`);
  need(a.ranges.length === 4 && a.ranges.every((r) => r === null || (r[0] > 0 && r[0] <= r[1])), `economy.json: 特性 ${id} の幅が正しくありません`);
}
for (let q = 1; q <= 4; q++) need(Object.values(craft.affixes).filter((a) => a.ranges[q - 1]).length >= q, `economy.json: 等級 ${q} の特性が足りません`);
for (const [i] of eco.bags.entries()) need(`BAG.${i + 1}` in JSON.parse(readFileSync('assets/hub.json', 'utf8')).frames && `BAG.${i + 1}` in JSON.parse(readFileSync('assets/player.json', 'utf8')).frames, `リュック ${i + 1} の絵がありません`);
eco.bags.forEach((b, i) => need(`bagpack.${i + 1}` in texts && b.price > (eco.bags[i - 1]?.price ?? 0) && b.add > (eco.bags[i - 1]?.add ?? 0), `economy.json: リュック ${i + 1} が正しくありません`));
eco.pouches.forEach((p, i) => need(`pouch.${i + 1}` in texts && Object.keys(eco.ammo).every((cal) => p.add[cal] > (eco.pouches[i - 1]?.add[cal] ?? 0)), `economy.json: 弾帯 ${i + 1} が正しくありません`));
for (const [cal, a] of Object.entries(eco.ammo)) {
  need(`ammo.${cal}` in texts && json("src/data/player.json").ammoMax[cal] >= a.yield && a.pack > 0 && a.price > 0, `economy.json: 弾 ${cal} の文言か上限が正しくありません`);
  need(items[a.item]?.kind === "ammo" && items[a.item].cal === cal && Object.values(loot.tables).some((t) => a.item in t), `economy.json: 弾 ${cal} の拾う品か、手に入る場所がありません`);
  for (const id of Object.keys(a.items)) need(id in items, `economy.json: 弾の材料 ${id} がありません`);
}
for (const [id, d] of Object.entries(items)) need(d.kind !== "ammo" || (d.cal in eco.ammo && d.rounds > 0), `items.json: ${id} の弾の種類か数が正しくありません`);
for (const [id, list] of Object.entries(eco.lab)) {
  need(items[id]?.kind === "unknown" && Object.values(loot.tables).some((t) => id in t), `economy.json: 未鑑定品 ${id} の定義か、手に入る場所がありません`);
  need(list.every((f) => items[f.item] && f.n > 0 && f.w > 0), `economy.json: ${id} の中身が正しくありません`);
}
for (const [id, d] of Object.entries(items)) need(d.kind !== "unknown" || id in eco.lab, `economy.json: ${id} の中身がありません`);
for (const [id, d] of Object.entries(eco.accessories.defs)) {
  need(items[id]?.kind === "accessory" && `acc.${d.stat}` in texts && d.values.length === 3, `economy.json: アクセサリー ${id} の品か文言がありません`);
  need(Object.values(loot.tables).some((t) => id in t) && Object.values(eco.lab).some((l) => l.some((f) => f.item === id)), `economy.json: アクセサリー ${id} の手に入る場所がありません`);
}
for (const [id, d] of Object.entries(items)) need(d.kind !== "accessory" || id in eco.accessories.defs, `economy.json: アクセサリー ${id} の効き目がありません`);
need(eco.recipes.length >= eco.facilities.fac_stove.effect.at(-1), "economy.json: コンロの段階より料理が少ないです");
for (const r of eco.recipes) {
  need(`recipe.${r.id}` in texts && items[r.icon], `economy.json: 料理 ${r.id} の文言か絵がありません`);
  need(Object.keys(r.needs).every((id) => items[id] && (id in eco.stock || eco.shop.some((s) => s.item === id) || Object.values(loot.tables).some((t) => id in t))), `economy.json: 料理 ${r.id} の材料が手に入りません`);
  need(r.makes ? (items[r.makes.item]?.use || r.makes.item in eco.stock) && !r.boost : r.boost, `economy.json: 料理 ${r.id} の効き目がありません`);
}
const quests = json("src/data/quests.json");
// 奥のエリアの品がいる依頼と料理には、area を付ける。付け忘れると、行けないうちに並ぶ
for (const [who, d, uses] of [...Object.entries(quests.list).map(([id, q]) => [id, q, Object.keys(q.items ?? {})]), ...eco.recipes.map((r) => [r.id, r, Object.keys(r.needs)])]) for (const id of uses) need(!items[id]?.area || d.area >= items[id].area, `${who}: ${id} は ${items[id]?.area} の品です。area を付けてください`);
for (const r of regions) for (const room of r.rooms) for (const l of room.loot ?? []) for (const id of Object.keys(loot.tables[l.table] ?? {})) need(!items[id]?.area || items[id].area <= r.id, `${room.id}: 奥のエリアの品 ${id} が出ます`);
for (const [id, q] of Object.entries(quests.list)) {
  need(`quest.${id}` in texts && `quest.${id}.note` in texts && `quest.from.${q.from}` in texts, `quests.json: 文言 quest.${id} がありません`);
  need([q.items, q.foe, q.room, q.found].filter(Boolean).length === 1 && (q.once || q.days > 0) && q.reward.credits > 0, `quests.json: ${id} の目標か期限が正しくありません`);
  need(Object.entries(q.items ?? {}).every(([k, n]) => items[k] && n > 0 && Object.values(loot.tables).some((t) => k in t)), `quests.json: ${id} の品が手に入りません`);
  need(Object.keys(q.reward.items ?? {}).every((k) => items[k]), `quests.json: ${id} の報酬の品がありません`);
  need(!q.foe || (foes[q.foe] && q.n > 0 && everyRoom.some((r) => r.enemies?.some((e) => e.id === q.foe))), `quests.json: ${id} の敵がいません`);
  need(!q.found || everyRoom.some((r) => r.relic?.id === q.found), `quests.json: ${id} の遺物がありません`);
  need(!q.room || everyRoom.some((r) => r.id === q.room), `quests.json: ${id} の部屋がありません`);
}
for (const s of eco.shop) need(items[s.item] && s.price > items[s.item].value, `economy.json: ${s.item} は買値が売値より高い必要があります`);
for (const id of ["HB-BNC", "HB-BED", "HB-PCR", "HB-LCK", "HB-STV", "HB-ANL", "HB-FRG", "HB-SHW", "NP-SIS", "NP-OPR", "NP-BRK"]) for (let i = 0; i < 4; i++) need(hubFrames[`${id}.${i}`], `hub.json: ${id}.${i} がありません`);

// 音：出来事に割り当てた音がすべてあるか。世界が出す出来事に、割り当て漏れがないか
const sounds = Object.keys(json("assets/sounds.json"));
const sound = json("src/data/sound.json");
const sounded = (s, who) => need(sounds.includes(s) || sounds.includes(`${s}.0`), `sound.json: ${who} の音 ${s} がありません`);
for (const [id, list] of Object.entries(sound.cues)) for (const l of list) sounded(l.s, id);
for (const id of ["bgm.boss", "bgm.returner"]) sounded(id, "ボス戦の曲");
for (const a of sound.ambient) sounded(a.s, "環境音");
for (const [head, s] of sound.ui) sounded(s, `ボタン ${head}`);
for (const m of Object.values(json("src/data/melee.json"))) for (const id of [`swing.${m.swish}`, `flesh.${m.blow}`]) need(id in sound.cues, `sound.json: ${id} がありません`);
for (const [, id] of readFileSync("src/core/sim/world.ts", "utf8").matchAll(/this\.cue\("([a-z.]+)"/g)) need(id in sound.cues, `sound.json: ${id} がありません`);

const atlas = json("assets/player.json");
for (const suit of Object.keys(atlas.suits)) {
  const has = (n) => need(atlas.frames[n], `${n} がありません`);
  for (let i = 0; i < 8; i++) { has(`${suit}-ROL.${i}`); if (i === 6) has(`${suit}-ACT.${i}`); }
  const split = Object.keys(atlas.joints).filter((n) => n.startsWith(suit));
  for (const n of split) has(n);
  need(split.filter((n) => n.includes("-RUN.")).length === 12 && atlas.suits[suit].runMs.length === 12, `${suit}: 走りは12コマと12個の時間が必要です`);
  need(split.filter((n) => n.includes("-ACT.")).length === 7, `${suit}: ACT.0〜5 と 7 の支点が必要です`);
  for (let i = 0; i < 7; i++) has(`${suit}-RLD.${i}`);
  has(`${suit}-MAG`);
  for (const set of Object.keys(atlas.suits[suit].arms)) for (const side of Object.keys(atlas.suits[suit].arms[set])) for (const part of ["upper", "fore", "hand"]) has(`${suit}-${set}.${side}.${part}`);
  for (const n of ["LOW.0", "LOW.1", "LOW.2", "LOW.4", "LOW.5", "LOW.6", "ARM.near1", "ARM.far2", "ARM.far2.hand"]) has(`${suit}-${n}`);
  for (const [id, w] of Object.entries(atlas.weapons)) { has(id); need([w.aim, w.support, ...(w.hold === "grip" ? [] : [w.low])].every((v) => v?.length === 2), `${id}: 両手で持つ位置が必要です`); }
}
const foeFrames = json("assets/foes.json").frames;
for (const id of new Set(Object.keys(foeFrames).map((n) => n.split(".")[0]))) {
  need(id in foes || everyRoom.some((r) => r.life?.some((l) => l.id === id)), `foes.json: ${id} の定義がありません`);
  const parts = foes[id]?.ai === "truck" ? [0, 1, "wheel"] : foes[id]?.ai === "returner" ? Array.from({ length: 16 }, (_, i) => i) : [0, 1, 2, 3, 4, 5, 6, 7];
  for (const i of parts) need(foeFrames[`${id}.${i}`], `foes.json: ${id}.${i} がありません`);
}
for (const [id, a] of Object.entries(eco.armor)) need(`arm.${id}` in texts && `arm.${id}.note` in texts && hubFrames[`SUIT.${a.art}`] && (a.art === "PL-A0" || existsSync(`assets/${a.art}.webp`)) && (!a.next || eco.armor[a.next.def]), `economy.json: 防具 ${id} の文言か絵がありません`);
const glyphs = new Set(json("assets/fonts.json").chars);
const lost = new Set([...Object.values(texts).join("")].filter((c) => c.codePointAt(0) > 0x2000 && !glyphs.has(c) && c !== "⇄"));
need(!lost.size, `手書きの書体にない字があります: ${[...lost].join("")}。tools/build-fonts.py で作り直してください`);
for (const f of ["font-hand.woff2", "player.webp", "foes.webp", "fx.webp", "icons.webp", "BG-R1-FAR.webp", "BG-R1-MID.webp", "BG-R1-NEAR.webp", "BG-R1-IN.webp", "TL-R1-GND.webp", "TL-R1-WAL.webp", "BG-R2-FAR2.webp", "BG-R2-MID.webp", "BG-R2-NEAR2.webp", "BG-R2-IN.webp", "TL-R2-GND.webp", "TL-R2-WAL.webp", "BG-R3-FAR2.webp", "BG-R3-MID2.webp", "BG-R3-NEAR2.webp", "BG-R3-IN2.webp", "TL-R3-GND.webp", "TL-R3-WAL.webp", "tiles.webp", "HB-ROOM-1.webp", "HB-ROOM-2.webp", "HB-OUT.webp", "EV-R3.webp", "hub.webp", "sounds.bin"]) need(existsSync(`assets/${f}`), `assets/${f} がありません。npm run assets を実行してください`);

if (errors.length) { console.error(errors.join("\n")); process.exit(1); }
console.log(`データ検査 OK（素材 ${assets.length} 件、文言 ${Object.keys(texts).length} 件）`);
