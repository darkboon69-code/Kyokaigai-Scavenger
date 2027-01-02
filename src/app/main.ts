import "../ui/style.css";
import "../ui/paper.css";
import { ATLASES, atlasOf, HOME } from "../data/regions";
import tables from "../data/loot.json";
import enemies from "../data/enemies.json";
import tuning from "../data/player.json";
import economy from "../data/economy.json";
import quests from "../data/quests.json";
import guns from "../data/guns.json";
import melees from "../data/melee.json";
import type { Volumes } from "../audio/engine";
import { AudioEngine } from "../audio/engine";
import { Soundscape } from "../audio/soundscape";
import { buildCamp, Camp, CAMP_KIT } from "../core/camp";
import type { Economy, GunDef, Plan } from "../core/hub";
import { Hub } from "../core/hub";
import { Rng } from "../core/rng";
import { FixedLoop, STEP } from "../core/loop";
import { decode } from "../core/save/codec";
import type { QuestData } from "../core/quests";
import { QuestLog } from "../core/quests";
import type { SaveData } from "../core/save/schema";
import { newSave } from "../core/save/schema";
import { drain, flood, flooded, foesOf, keepNote, openBarrier, openedBarriers, readNotes } from "../core/region";
import { SaveStore } from "../core/save/store";
import type { EnemyDef } from "../core/sim/enemy";
import type { Drop, LootData } from "../core/sim/loot";
import type { MeleeDef, WorldStart } from "../core/sim/world";
import type { RoomData } from "../core/sim/tilemap";
import { TILE, TileMap } from "../core/sim/tilemap";
import { BREATH_SEC, World } from "../core/sim/world";
import { computeView } from "../core/view";
import { FrameStats, openedBy } from "../platform/diagnostics";
import { Keyboard } from "../platform/keyboard";
import type { ButtonId } from "../platform/pad-model";
import { openStorage } from "../platform/storage";
import { GameView } from "../render/game-view";
import { BagScreen, itemName, totalValue } from "../ui/bag-screen";
import { CampScreen, learned, safeZone } from "../ui/camp-screen";
import { byId, el } from "../ui/dom";
import { ITEMS, loadIcons } from "../ui/icons";
import { Hud } from "../ui/hud";
import { HubScreen, loadHubArt } from "../ui/hub-screen";
import { mapScreen } from "../ui/map-screen";
import { relicScreen } from "../ui/relic-screen";
import { noteScreen } from "../ui/note-screen";
import { questName, questNotes, questRooms } from "../ui/quest-parts";
import { Screens } from "../ui/screens";
import type { TextKey } from "../ui/text";
import { t } from "../ui/text";

const SLOT = "auto";
const storage = openStorage();
const store = new SaveStore(storage.kv, __APP_VERSION__, () => new Date().toISOString());
const view = new GameView();
/** 音量。セーブとは別に残し、読み込みや書き出しに影響しない */
const VOLUME_KEY = "kyokaigai:volume";
function readVolumes(): Volumes {
  try {
    const v = JSON.parse(storage.kv.getItem(VOLUME_KEY) ?? "null") as Partial<Volumes> | null;
    const ok = (n: unknown): number => (typeof n === "number" && n >= 0 && n <= 1 ? n : 0.8);
    return { sfx: ok(v?.sfx), amb: ok(v?.amb), bgm: ok(v?.bgm) };
  } catch {
    return { sfx: 0.8, amb: 0.8, bgm: 0.8 };
  }
}
let volumes = readVolumes();
const audio = new AudioEngine(volumes);
const sound = new Soundscape(audio);
view.life.onRun = (at) => sound.flee(at, world);
const loop = new FixedLoop();
const stats = new FrameStats();
/** 拠点を出てすぐの部屋 */
const START = HOME.region.start ?? "";
/** 今いる部屋 */
let map: TileMap;
/** この出撃の、前の部屋までに倒した数 */
let killed = 0;

let save: SaveData;
let loaded = store.load(SLOT);
let world: World;
let rng: Rng;
let mode: "title" | "play" | "pause" | "bag" | "camp" | "down" | "home" | "hub" | "map" = "title";
let hubScreen: HubScreen | null = null;
let bootMs = 0;
let last = 0;
let sinceSave = 0;
let downSec = 0;

const freshSave = (): SaveData => newSave(crypto.getRandomValues(new Uint32Array(1))[0] ?? 1);
const boots = (): number => Number(save.world.flags.boots) || 0;

const GUNS = guns as unknown as Record<string, GunDef>;
const MELEES = melees as unknown as Record<string, MeleeDef>;
const hubOf = (): Hub => new Hub(save, economy as unknown as Economy, ITEMS, MELEES, tuning.ammoMax, GUNS, QUESTS);
const QUESTS = quests as unknown as QuestData;
const questLog = (): QuestLog => new QuestLog(save, QUESTS);
/** 出撃中に持っている数。倉庫にある分と荷物の分を足す */
const owned = (id: string): number => (save.storage.stacks[id] ?? 0) + world.bag.filter((v) => v === id).length;
/** 受けている依頼で足りない品なら、集めた数を添える */
function questItem(id: string, more = 0): string {
  const n = questLog().needed(id), have = owned(id) + more;
  return n > 0 && have <= n ? t("quest.item", { have, n }) : "";
}
/** 敵を倒したとき、部屋に入ったときに、依頼を進めて知らせる */
function advance(kind: "foe" | "room", id: string): void {
  for (const q of questLog().note(kind, id)) hud.toast(t(q.have >= q.n ? "quest.done" : "quest.step", { name: questName(q.id), have: q.have, n: q.n }), q.have >= q.n ? 3200 : undefined);
}
/** この部屋で簡易拠点を設営できる場所の名前 */
const campId = (): string => map.room.safe?.id ?? "";
const campBuilt = (): boolean => campId() in save.world.camps;

/** 放水の途中で出た部屋と、そのときの秒数。戻ると続きから落ちる */
let surging: { room: string; at: number } | null = null;

/** 今の部屋を組み立てる。carry は、前の部屋から歩いて入ったときの動き */
function newWorld(carry?: WorldStart["carry"]): void {
  if (save.run && !atlasOf(save.run.room).has(save.run.room)) save.run = { ...save.run, ...entrance(START), rooms: {} };
  const at = save.run ?? undefined, room = at?.room ?? START, { region } = atlasOf(room);
  map = new TileMap(HOME.room(room), openedBarriers(save), flooded(save, region.id));
  if (!carry) killed = 0;
  rng = new Rng(save.rng.loot ?? 1);
  const second = hubOf().tuneSecond(tuning, save.run);
  world = new World(map, hubOf().tune(tuning, save.run), foesOf(region, enemies as unknown as Record<string, EnemyDef>), at && { ...at, rounds: save.ammo, ...save.run?.rooms[at.room], ...(carry ? { carry } : {}), surge: surging?.room === room ? surging.at : null, ...(second ? { second: { tune: second, ammo: at.ammo2 } } : {}), skills: save.skills, blueprints: save.blueprints, notes: readNotes(save), bosses: save.world.bosses }, { ...tables, items: ITEMS, rng } as unknown as LootData & { rng: Rng });
  view.setWorld(world);
  downSec = 0;
}

function persist(): TextKey {
  // 新しい版や壊れたセーブは、利用者が選ぶまで上書きしない
  if (loaded.status === "future") return "data.locked";
  save.rng.loot = rng.state;
  if (mode === "down" || mode === "home" || mode === "hub") save.run = null;
  else if (mode !== "title") {
    save.ammo = world.ammo;
    save.world.bestDepth = Math.max(save.world.bestDepth, atlasOf(map.room.id).depth(map.room.id, world.player.x));
    save.run = {
      room: map.room.id, x: world.player.x, y: world.player.y, hp: world.player.hp, ammo: world.player.ammo, ammo2: world.other?.ammo ?? 0,
      bag: [...world.bag], rooms: { ...save.run?.rooms, [map.room.id]: { drops: world.drops.map(({ item, x, y }) => ({ item, x, y })), dead: [...world.dead] } },
      hungry: save.run?.hungry ?? false, thirsty: save.run?.thirsty ?? false, meal: save.run?.meal ?? "", rested: save.run?.rested ?? false, sent: save.run?.sent ?? false,
    };
  }
  const result = store.write(SLOT, save);
  if (result === "ok" && storage.ok) return "data.saved";
  return result === "locked" ? "data.locked" : "data.saveFailed";
}

function showTitle(): void {
  mode = "title";
  sound.setScene("menu");
  loaded = store.load(SLOT);
  setPlaying(false);
  const install = location.protocol === "https:" && window.self === window.top && openedBy().startsWith("ブラウザ");
  screens.title(loaded, { storage: storage.ok, install, boots: boots() });
}

function setPlaying(on: boolean): void {
  hud.pad.releaseAll();
  keyboard.releaseAll();
  keyboard.enabled = on;
  byId("hud").hidden = !on;
  loop.reset();
  if (on) hud.layout();
}

function play(): void {
  mode = "play";
  sound.setScene("field");
  screens.hide();
  setPlaying(true);
}

/** 探索の途中ならその続き、そうでなければ拠点から始める */
function enter(): void {
  if (save.run) play();
  else goHub();
}

function goHub(): void {
  mode = "hub";
  sound.setScene("room", !save.arrears.power);
  setPlaying(false);
  const hub = hubOf(), lapsed = hub.quests.lapse((id) => hub.count(id));
  if (lapsed.length) persist();
  hubScreen = new HubScreen(hub, tuning, { changed: persist, depart, toTitle: showTitle, atlases: ATLASES, gates: () => gates().map(({ id, room }) => ({ id, name: t(room.name as TextKey) })) }, lapsed);
  hubScreen.draw();
}

const gates = (): { id: string; room: RoomData }[] => ATLASES.flatMap((a) => a.gates(save));

/** 部屋の出現位置 */
function entrance(id: string): { room: string; x: number; y: number } {
  const spawn = HOME.room(id).spawn ?? [0, 0];
  return { room: id, x: (spawn[0] + 0.5) * TILE, y: spawn[1] * TILE };
}

/** 歩いた部屋と、たどり着いた昇降機を記録する。倒れても残る */
function discover(): void {
  const { visitedRooms } = save.world;
  if (!visitedRooms.includes(map.room.id)) visitedRooms.push(map.room.id);
  advance("room", map.room.id);
}

/** 出口を抜けて、隣の部屋へ */
function enterRoom(exit: string): void {
  persist();
  const p = world.player;
  const from = atlasOf(map.room.id), to = from.beyond(map.room, exit, p.w), area = atlasOf(to.room.id);
  if (!save.run) return;
  const first = !save.world.visitedRooms.includes(to.room.id);
  save.run = { ...save.run, room: to.room.id, x: to.x, y: to.y };
  const kills = killed + world.kills;
  if (map.room.surge) surging = world.surge === null ? null : { room: map.room.id, at: world.surge };
  newWorld({ facing: p.facing, vx: p.vx, stamina: p.stamina, mode: p.mode, runTime: p.runTime, aim: p.aim, hold: world.holding });
  killed = kills;
  discover();
  persist();
  const name = `${t(map.room.name as TextKey)}　${t("map.km", { n: area.depth(map.room.id, to.x).toFixed(1) })}`;
  hud.toast(area === from ? name : `${t(area.region.name as TextKey)}\n${name}`, area === from ? undefined : 3000);
  const { tip, id } = map.room;
  if (first && tip) window.setTimeout(() => { if (mode === "play" && map.room.id === id) hud.toast(t(tip as TextKey), 5200); }, 2400);
}

/** 1日分の支払いを済ませて、選んだ昇降機から出撃する */
function depart(plan: Plan, gate: string): void {
  const hub = hubOf();
  const state = hub.settle(plan);
  surging = null;
  drain(save);
  const tune = hub.tune(tuning, state), second = hub.tuneSecond(tuning, state);
  save.run = {
    ...entrance(gates().find((g) => g.id === gate)?.room.id ?? START),
    hp: tune.hpMax, ammo: tune.magazine, ammo2: second?.magazine ?? 0, // 弾が足りなければ、手に持つ銃から順に、ある分だけ込める
    bag: save.pack.splice(0), rooms: {}, rested: false, sent: false, ...state,
  };
  newWorld();
  discover();
  if (map.room.gateId && !save.world.gates.includes(map.room.gateId)) save.world.gates.push(map.room.gateId);
  play();
  persist(); // 支払いと出撃を一緒に残す。ここで閉じても、二重に払わない
}

/** 倒れてから少し間を置いて、やり直しの画面を出す */
function down(): void {
  const lost = { n: world.bag.length, value: totalValue(world.bag) };
  mode = "down";
  save.ammo = world.ammo;
  save.day++;
  persist();
  newWorld();
  setPlaying(false);
  screens.down(goHub, lost);
}

/** 荷物を倉庫へ移し、1日進める */
function goHome(): void {
  const bag = [...world.bag];
  mode = "home";
  save.ammo = world.ammo;
  const { stacks } = save.storage;
  for (const id of bag) stacks[id] = (stacks[id] ?? 0) + 1;
  save.day++;
  persist();
  newWorld();
  setPlaying(false);
  const hub = hubOf();
  screens.home(bag, totalValue(bag), goHub, hub.quests.active.filter((q) => hub.quests.ready(q.id, (id) => hub.count(id))).length);
}

/** 荷物を開いている間は時間を止める。found があれば入れ替え */
function openBag(found: Drop | null = null): void {
  if (mode !== "play" || !world.alive) return;
  mode = "bag";
  persist();
  setPlaying(false);
  new BagScreen(world, found, () => { play(); persist(); }).draw();
}

/** セーフゾーンに触れたとき。設営してあれば簡易拠点を、まだなら設営の画面を開く */
function openCamp(note = ""): void {
  mode = "camp";
  persist(); // 弾の総数を、今の残りに合わせておく
  setPlaying(false);
  const close = (): void => { play(); persist(); };
  if (!campBuilt()) {
    return safeZone(world.bag.includes(CAMP_KIT), () => {
      if (buildCamp(save, campId(), world.bag, economy.camp.slots)) openCamp(t("camp.built"));
    }, close);
  }
  const camp = new Camp(save, campId(), world.bag, economy as unknown as Economy, ITEMS, MELEES, tuning.ammoMax, GUNS);
  new CampScreen(camp, {
    changed() {
      world.setRounds(save.ammo);
      world.regun(hubOf().tune(tuning, save.run), hubOf().tuneSecond(tuning, save.run));
      persist();
    },
    close,
    rested: () => save.run?.rested ?? false,
    rest() {
      world.player.hp = world.tune.hpMax;
      if (save.run) save.run.rested = true;
    },
    bagSize: () => world.tune.bagSize,
  }, note).draw();
}

/** 箱から探索スキルの装備や設計図を取る。荷物に入れず、その場で覚える */
function openCrate(): void {
  const { crate } = map.room;
  if (!crate || world.crateDone) return;
  const { skill, blueprint } = crate, id = skill ?? blueprint ?? "";
  audio.play("crate", { v: 0.6, echo: 0.15 });
  (skill ? world.skills : world.blueprints).add(id);
  const known = skill ? save.skills : save.blueprints;
  const back = id === economy.bagPart.item ? hubOf().foundBagPart() : 0; // もう買ってあるリュックの差額
  if (!known.includes(id)) known.push(id);
  if (back > 0) hud.toast(t("hud.refund", { n: back }), 4200);
  mode = "camp";
  persist();
  setPlaying(false);
  learned(skill ? `key_${skill}` : id, () => { play(); });
}

/** 書き置きを読む。1度読めば、倒れても残る */
function openNote(): void {
  const id = map.room.note?.id;
  if (!id) return;
  audio.play("cloth", { v: 0.4 });
  world.notes.add(id);
  keepNote(save, id);
  mode = "camp";
  persist();
  setPlaying(false);
  noteScreen([id], 0, play, true);
}

/** 遺物を見つけた。記録と、拠点での報告だけが残る */
function openRelic(): void {
  const { relic } = map.room;
  if (!relic) return;
  if (world.notes.has(relic.id)) {
    hud.toast(t("hud.relicKeep"), 2600);
    return;
  }
  audio.play("relic.hum", { v: 0.8, echo: 0.6 });
  world.notes.add(relic.id);
  keepNote(save, relic.id);
  questLog().discover(relic.id);
  mode = "camp";
  persist();
  setPlaying(false);
  relicScreen(atlasOf(map.room.id).region.id, play);
}

function drainEvents(): void {
  for (const id of world.slain.splice(0)) advance("foe", id);
  const { gunKey } = world.tune;
  if (gunKey && gunKey !== save.equipment.weapon) hubOf().takeGun(gunKey); // 出撃中の持ち替えを、セーブの装備に合わせる
  for (const e of world.events.splice(0)) {
    if (e.type === "gate") {
      audio.play("gate", { v: 0.75, echo: 0.2 });
      return goHome();
    }
    if (e.type === "camp") return openCamp();
    if (e.type === "crate") return openCrate();
    if (e.type === "note") return openNote();
    if (e.type === "relic") {
      openRelic();
      if (mode !== "play") return;
      continue;
    }
    if (e.type === "exit") return enterRoom(e.item);
    if (e.type === "valve") { // 水門。同じエリアの、つながった水がまとめて変わる
      const { region } = atlasOf(map.room.id);
      map.high = !map.high;
      flood(save, region.id, map.high);
      audio.play("valve", { v: 0.7, echo: 0.3 });
      hud.toast(t(map.high ? "hud.flood" : "hud.drain"), 3200);
      persist();
      continue;
    }
    if (e.type === "surge" && map.room.surge) { // 一度きり。途中で閉じても、次は水槽が空のまま
      openBarrier(save, map.room.surge.id);
      audio.play("valve", { v: 0.8, echo: 0.35, rate: 0.85 });
      hud.toast(t("hud.surged"), 4200);
      persist();
      continue;
    }
    if (e.type === "gas") {
      hud.toast(t(save.skills.includes("gas") ? "hud.gasSafe" : "hud.gas", { n: BREATH_SEC }), 2600);
      continue;
    }
    if (e.type === "barrier" && map.room.barrier) {
      openBarrier(save, map.room.barrier.id);
      map.open(map.room.barrier.id);
      audio.play("gate", { v: 0.6, echo: 0.3, rate: 1.15 });
      hud.toast(t(map.room.barrier.needs ? "hud.unlocked" : "hud.opened"));
      persist();
      continue;
    }
    if (e.type === "fallen") {
      view.collapse(world);
      continue;
    }
    if (e.type === "boss") { // 倒した記録と、奥の戸が開いたことを一緒に残す
      if (!save.world.bosses.includes(e.item)) save.world.bosses.push(e.item);
      const { barrier } = map.room;
      if (barrier?.from === "boss") {
        openBarrier(save, barrier.id);
        map.open(barrier.id);
        audio.play("gate", { v: 0.6, echo: 0.3, delay: 1.2 });
      }
      hud.toast(t(barrier ? "hud.bossDown" : "hud.returnerDown", { name: t((enemies as unknown as Record<string, EnemyDef>)[e.item]?.name as TextKey) }), 3200);
      persist();
      continue;
    }
    if (e.type === "pick" || e.type === "heal") sound.cue({ id: e.type, x: world.player.x, y: world.player.y, v: 1 }, world);
    if (e.type === "gun") hud.toast(t("hud.gun", { name: gunLabel(e.item) }));
    else if (e.type === "empty") hud.toast(t("hud.noAmmo"));
    else if (e.type === "noRoom") hud.toast(t("hud.noRoom"));
    else if (e.type === "ammoMax") hud.toast(t("hud.ammoMax", { name: t(`ammo.${ITEMS[e.item]?.cal ?? "hg"}` as TextKey) }));
    else if (e.type === "full") openBag(world.near);
    else hud.toast(t(e.type === "pick" ? "hud.got" : "hud.healed", { name: itemName(e.item) + (e.type === "pick" ? questItem(e.item) : "") }));
  }
}

const gunLabel = (key = ""): string => t(`gun.${save.gear[key]?.def ?? "wpn_hg_1"}` as TextKey);

/** 地図を開いている間は時間を止める */
function openMap(): void {
  if (mode !== "play" || !world.alive) return;
  mode = "map";
  persist();
  setPlaying(false);
  mapScreen(ATLASES, atlasOf(map.room.id), save, { room: map.room.id, x: world.player.x, y: world.player.y }, play, questRooms(questLog()));
}

function pause(): void {
  if (mode === "bag" || mode === "camp") persist();
  if (mode !== "play") return;
  mode = "pause";
  persist();
  setPlaying(false);
  screens.pause(questNotes(questLog(), owned));
}

const keyboard = new Keyboard(window, () => (mode === "play" ? pause() : (mode === "pause" || mode === "bag" || mode === "camp" || mode === "map") && !rotated() && play()),
  () => (mode === "bag" || mode === "camp" ? play() : openBag()), () => (mode === "map" ? play() : openMap()));
const hud = new Hud(byId("hud"), pause, openMap, openBag);
const screens = new Screens({
  start: enter,
  resume: enter,
  toTitle: showTitle,
  save: persist,
  exportText: () => store.export(save),
  async exportFile() {
    const name = `kyokaigai-day${save.day}.json`;
    const file = new File([store.export(save)], name, { type: "application/json" });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        return null;
      } catch (e) {
        if ((e as Error).name === "AbortError") return null; // 利用者が取り消した
      }
    }
    if (window.self !== window.top) return "data.exportBlocked";
    const url = URL.createObjectURL(file);
    const a = el("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return null;
  },
  inspect(text) {
    const r = decode(text);
    if (r.ok) return { data: r.data };
    return { error: r.reason === "future" ? "data.future" : r.reason === "format" ? "data.format" : "data.broken" };
  },
  adopt(data) {
    return replaceSave(data, "data.imported");
  },
  reset() {
    return replaceSave(freshSave(), "data.reseted");
  },
  volumes: () => volumes,
  setVolumes(v) {
    volumes = v;
    audio.setVolumes(v);
    storage.kv.setItem(VOLUME_KEY, JSON.stringify(v));
  },
  diagnostics: () => [
    ["版", __APP_VERSION__],
    ["開き方", openedBy()],
    ["起動", `${bootMs}ms`],
    ["描画", `${view.rendererName}、${stats.summary()}`],
    ["画面", `${innerWidth}×${innerHeight}、倍率 ${devicePixelRatio}、ゲーム内 ${computeView(innerWidth, innerHeight, devicePixelRatio).width}×360`],
    ["同時に触れた指", `最大 ${hud.pad.maxFingers} 本`],
    ["保存", storage.ok ? `使える（起動 ${boots()} 回目）` : "使えない"],
    ["音", `${audio.state}、録音 ${audio.loaded} 個${audio.failed ? `、失敗 ${audio.failed}` : ""}`],
    ["仮図形の素材", [...view.missing].join(", ") || "なし"],
  ],
});

function replaceSave(data: SaveData, done: TextKey): TextKey {
  const before = save;
  save = data;
  const result = store.write(SLOT, save);
  if (result !== "ok") {
    save = before;
    return result === "locked" ? "data.locked" : "data.saveFailed";
  }
  loaded = store.load(SLOT);
  mode = "title"; // 読み込んだ中断データを、今の世界で上書きしない
  newWorld();
  return storage.ok ? done : "data.saveFailed";
}

/** 戦っているボスの名前と、残りHPの割合 */
const bossOf = (): { name: string; hp: number } | null => {
  const e = world.enemies.find((o) => o.def.boss && o.state !== "idle");
  return e ? { name: t(e.def.name as TextKey), hp: Math.max(0, e.hp / e.def.hp) } : null;
};
const rotated = (): boolean => innerHeight > innerWidth;

function layout(): void {
  byId("rotate").hidden = !rotated();
  if (rotated()) pause();
  else view.resize(computeView(innerWidth, innerHeight, devicePixelRatio));
  hud.layout();
  if (mode === "hub") hubScreen?.layout();
}

function frame(now: number): void {
  requestAnimationFrame(frame);
  const ms = Math.min(1000, now - last);
  last = now;
  let alpha = 1;
  if (mode === "play") {
    stats.add(ms);
    alpha = loop.advance(ms / 1000, () => {
      const stick = hud.pad.stick();
      const axis = keyboard.axis();
      const held = (id: ButtonId): boolean => hud.pad.isHeld(id) || keyboard.isHeld(id);
      const take = (id: ButtonId): boolean => [hud.pad.take(id), keyboard.take(id)].includes(true);
      const flat = hud.pad.holdFlat(STEP), key = keyboard.take("gun");
      const tapped = take("fire"); // 1計算より短い連打も1発として扱う
      world.step({
        x: axis.x || stick.x, y: axis.y || stick.y,
        fire: held("fire") || tapped, jumpHeld: held("jump"), jump: take("jump"), dodge: take("dodge"), reload: take("reload"), use: take("use"), useHeld: held("use"), heal: take("heal"), swap: take("swap"), swapGun: flat || key,
      }, STEP);
      sound.step(world);
      downSec = world.alive ? 0 : downSec + STEP;
    });
    sinceSave += ms;
    if (sinceSave > 10_000) {
      sinceSave = 0;
      persist();
    }
    const p = world.player;
    hud.update({ hp: p.hp, hpMax: world.tune.hpMax, stamina: p.stamina, ammo: p.ammo, reserve: world.reserve, magazine: world.tune.magazine, melee: p.mode === "melee", reloading: p.reloadTime > 0, kills: killed + world.kills, boss: bossOf(), breath: map.room.gas && !world.skills.has("gas") ? world.breath / BREATH_SEC : null,
      guns: world.other && { now: gunLabel(world.tune.gunKey), next: gunLabel(world.other.tune.gunKey), ammo: world.other.ammo, rounds: world.ammo[world.other.tune.cal] ?? 0 }, hold: p.pickHold / world.tune.pickSec,
      bag: world.bag.length, bagSize: world.tune.bagSize, heals: world.bag.filter((id) => world.healOf(id) > 0).length, near: world.near, holding: world.holding === null ? null : { item: world.holding, n: world.bag.filter((id) => id === world.holding).length }, quest: world.near ? questItem(world.near.item, 1) : "",
      spot: world.spot && { gate: world.spot === "gate", text: t(world.spot === "relic" && world.notes.has(map.room.relic?.id ?? "") ? "map.sealed" : world.spot === "camp" && !campBuilt() ? "hud.safe" : world.spot === "locked" && map.room.barrier?.rubble ? "hud.rubble" : world.spot === "locked" && map.room.barrier?.needs ? "hud.noPass" : world.spot === "locked" && map.room.barrier?.from === "boss" ? "hud.sealed" : world.spot === "valve" ? (map.high ? "hud.valveLow" : "hud.valveHigh") : `hud.${world.spot}`) } });
    const { gateId } = map.room;
    if (world.spot === "gate" && gateId && !save.world.gates.includes(gateId)) {
      save.world.gates.push(gateId);
      hud.toast(t("hud.gateOpen"));
      persist();
    }
    drainEvents();
    if (downSec > 1.2) down();
  }
  sound.frame(ms / 1000, world, mode === "play", campBuilt());
  if (!rotated() && mode !== "hub") view.render(world, alpha, ms / 1000, campBuilt());
}

async function boot(): Promise<void> {
  byId("rotate").append(el("h2", {}, t("rotate.title")), el("div", {}, t("rotate.body")));
  byId("screen").replaceChildren(el("p", {}, t("app.loading")));
  save = loaded.status === "ok" ? loaded.data : freshSave();
  save.world.flags.boots = boots() + 1;
  // 初回と正常なセーブだけ書く。壊れたセーブは消さずに残す
  if (loaded.status === "ok" || loaded.status === "empty") store.write(SLOT, save);

  await Promise.all([loadIcons().then((icons) => view.init(byId("game") as HTMLCanvasElement, icons)), loadHubArt(), screens.loadArt()]);
  newWorld();
  layout();
  addEventListener("resize", layout);
  addEventListener("blur", () => { hud.pad.releaseAll(); keyboard.releaseAll(); });
  addEventListener("pagehide", pause);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) return audio.wake();
    pause();
    audio.sleep();
  });
  for (const type of ["pointerdown", "pointerup", "touchend", "click", "keydown"]) document.addEventListener(type, () => audio.wake(), { capture: true, passive: true });
  document.addEventListener("click", (e) => {
    const b = (e.target as Element).closest("button");
    if (b && !b.disabled) sound.tap(b.id);
  }, { capture: true });
  for (const type of ["contextmenu", "gesturestart", "dblclick"]) document.addEventListener(type, (e) => e.preventDefault());
  showTitle();
  bootMs = Math.round(performance.now());
  last = performance.now();
  requestAnimationFrame(frame);
  audio.load().catch(() => undefined); // 音は後から読み込み、始まりを待たせない
  // 実行中の状態を通し試験から読むための窓口（読み取り専用）
  Object.defineProperty(window, "kyokaigai", { value: { get state() {
    const p = world.player;
    return { mode, room: map.room.id, visited: [...save.world.visitedRooms], gates: [...save.world.gates], opened: [...openedBarriers(save)], missing: [...view.missing], x: p.x, y: p.y, grounded: p.grounded, crouching: p.crouching, sliding: p.sliding, sound: { state: audio.state, loaded: audio.loaded, failed: audio.failed, music: sound.music, played: Object.fromEntries(audio.played) }, spot: world.spot, high: map.high, depth: world.depth, breath: world.breath, skills: [...save.skills], blueprints: [...save.blueprints], gunArt: world.tune.gunArt, gun2: world.other?.tune.gunArt ?? null, ammo2: world.other?.ammo ?? 0, hold: p.pickHold, camps: structuredClone(save.world.camps), shots: world.shots, hp: p.hp, ammo: p.ammo, reserve: world.reserve, weapon: p.mode, rounds: { ...save.ammo }, melee: save.equipment.melee, accessories: [...save.equipment.accessories], accessorySlots: save.accessorySlots, pickSec: world.tune.pickSec, kills: killed + world.kills, enemies: world.enemies.length, boss: bossOf()?.hp ?? null, bossDoes: world.enemies.find((e) => e.def.boss)?.state ?? null, bosses: [...save.world.bosses], bag: [...world.bag], drops: world.drops.length, near: world.near?.item ?? null, holding: world.holding, lure: world.lure && { ...world.lure }, day: save.day, stored: { ...save.storage.stacks }, pack: [...save.pack], supplies: { ...save.supplies }, meal: save.meal, fridge: [...save.fridge], ate: save.run?.meal ?? "", lab: { ...save.lab }, quests: structuredClone(save.quests), trust: questLog().trust, staminaMax: world.tune.staminaMax, debt: save.debt, hpMax: world.tune.hpMax, power: world.tune.power, magazine: world.tune.magazine, suit: world.tune.suitArt ?? "", defense: world.tune.defense, gun: structuredClone(save.gear[save.equipment.weapon]), boots: boots(), credits: save.credits, bootMs };
  } } });
  registerWorker();
}

function registerWorker(): void {
  if (location.protocol !== "https:" || window.self !== window.top || !("serviceWorker" in navigator)) return;
  const link = el("link");
  link.rel = "manifest";
  link.href = "manifest.webmanifest";
  const icon = el("link");
  icon.rel = "apple-touch-icon";
  icon.href = "icon-180.png";
  document.head.append(link, icon);
  navigator.serviceWorker.register("sw.js").catch(() => {
    // sw.js を置いていない配布でも、ゲーム自体は動く
  });
}

boot().catch((e: unknown) => {
  byId("screen").replaceChildren(el("div", { class: "panel" }, el("h2", {}, t("app.error")), el("p", {}, String(e))));
});
