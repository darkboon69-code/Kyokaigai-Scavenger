import "../ui/style.css";
import room from "../data/room-test.json";
import items from "../data/items.json";
import tables from "../data/loot.json";
import enemies from "../data/enemies.json";
import tuning from "../data/player.json";
import economy from "../data/economy.json";
import melees from "../data/melee.json";
import type { Volumes } from "../audio/engine";
import { AudioEngine } from "../audio/engine";
import { Soundscape } from "../audio/soundscape";
import { buildCamp, Camp, CAMP_KIT } from "../core/camp";
import type { Economy, Plan } from "../core/hub";
import { Hub } from "../core/hub";
import { Rng } from "../core/rng";
import { FixedLoop, STEP } from "../core/loop";
import { decode } from "../core/save/codec";
import type { SaveData } from "../core/save/schema";
import { newSave } from "../core/save/schema";
import { SaveStore } from "../core/save/store";
import type { EnemyDef } from "../core/sim/enemy";
import type { Drop, LootData } from "../core/sim/loot";
import type { RoomData } from "../core/sim/tilemap";
import type { MeleeDef } from "../core/sim/world";
import { TILE, TileMap } from "../core/sim/tilemap";
import { World } from "../core/sim/world";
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
    return { sfx: ok(v?.sfx), amb: ok(v?.amb) };
  } catch {
    return { sfx: 0.8, amb: 0.8 };
  }
}
let volumes = readVolumes();
const audio = new AudioEngine(volumes);
const sound = new Soundscape(audio);
const loop = new FixedLoop();
const stats = new FrameStats();
const map = new TileMap(room as unknown as RoomData);

let save: SaveData;
let loaded = store.load(SLOT);
let world: World;
let rng: Rng;
let mode: "title" | "play" | "pause" | "bag" | "camp" | "down" | "home" | "hub" = "title";
let hubScreen: HubScreen | null = null;
let bootMs = 0;
let last = 0;
let sinceSave = 0;
let downSec = 0;

const freshSave = (): SaveData => newSave(crypto.getRandomValues(new Uint32Array(1))[0] ?? 1);
const boots = (): number => Number(save.world.flags.boots) || 0;

const MELEES = melees as unknown as Record<string, MeleeDef>;
const hubOf = (): Hub => new Hub(save, economy as unknown as Economy, ITEMS, MELEES, tuning.ammoMax);
/** この部屋で簡易拠点を設営できる場所の名前 */
const campId = map.room.safe?.id ?? "";
const campBuilt = (): boolean => campId in save.world.camps;

function newWorld(): void {
  const at = save.run?.room === map.room.id ? save.run : undefined;
  rng = new Rng(save.rng.loot ?? 1);
  world = new World(map, hubOf().tune(tuning, save.run), enemies as unknown as Record<string, EnemyDef>, at && { ...at, reserve: Math.max(0, save.ammo - at.ammo), skills: save.skills }, { ...tables, items, rng } as unknown as LootData & { rng: Rng });
  view.setWorld(world);
  downSec = 0;
}

function persist(): TextKey {
  // 新しい版や壊れたセーブは、利用者が選ぶまで上書きしない
  if (loaded.status === "future") return "data.locked";
  save.rng.loot = rng.state;
  if (mode === "down" || mode === "home" || mode === "hub") save.run = null;
  else if (mode !== "title") {
    save.ammo = world.rounds;
    save.run = {
      room: map.room.id, x: world.player.x, y: world.player.y, hp: world.player.hp, ammo: world.player.ammo,
      bag: [...world.bag], drops: world.drops.map(({ item, x, y }) => ({ item, x, y })),
      hungry: save.run?.hungry ?? false, thirsty: save.run?.thirsty ?? false, rested: save.run?.rested ?? false,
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
  hubScreen = new HubScreen(hubOf(), tuning, { changed: persist, depart, toTitle: showTitle });
  hubScreen.draw();
}

/** 1日分の支払いを済ませて出撃する */
function depart(plan: Plan): void {
  const hub = hubOf();
  const state = hub.settle(plan);
  const tune = hub.tune(tuning, state);
  save.run = {
    room: map.room.id, x: (map.room.spawn[0] + 0.5) * TILE, y: map.room.spawn[1] * TILE,
    hp: tune.hpMax, ammo: Math.min(tune.magazine, save.ammo), bag: save.pack.splice(0), drops: null, rested: false, ...state,
  };
  newWorld();
  play();
  persist(); // 支払いと出撃を一緒に残す。ここで閉じても、二重に払わない
}

/** 倒れてから少し間を置いて、やり直しの画面を出す */
function down(): void {
  const lost = { n: world.bag.length, value: totalValue(world.bag) };
  mode = "down";
  save.ammo = world.rounds;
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
  save.ammo = world.rounds;
  const { stacks } = save.storage;
  for (const id of bag) stacks[id] = (stacks[id] ?? 0) + 1;
  save.day++;
  persist();
  newWorld();
  setPlaying(false);
  screens.home(bag, totalValue(bag), goHub);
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
      if (buildCamp(save, campId, world.bag, economy.camp.slots)) openCamp(t("camp.built"));
    }, close);
  }
  const camp = new Camp(save, campId, world.bag, economy as unknown as Economy, ITEMS, MELEES, tuning.ammoMax);
  new CampScreen(camp, {
    changed() {
      world.setRounds(save.ammo);
      const melee = MELEES[save.equipment.melee];
      if (melee) world.tune.melee = melee;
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

/** 箱から探索スキルの装備を取る。荷物に入れず、その場で覚える */
function openCrate(): void {
  const skill = map.room.crate?.skill;
  if (!skill || world.skills.has(skill)) return;
  audio.play("crate", { v: 0.6, echo: 0.15 });
  world.skills.add(skill);
  if (!save.skills.includes(skill)) save.skills.push(skill);
  mode = "camp";
  persist();
  setPlaying(false);
  learned(skill, () => { play(); });
}

function drainEvents(): void {
  for (const e of world.events.splice(0)) {
    if (e.type === "gate") {
      audio.play("gate", { v: 0.75, echo: 0.2 });
      return goHome();
    }
    if (e.type === "camp") return openCamp();
    if (e.type === "crate") return openCrate();
    if (e.type === "pick" || e.type === "heal") sound.cue({ id: e.type, x: world.player.x, y: world.player.y, v: 1 }, world);
    if (e.type === "empty") hud.toast(t("hud.noAmmo"));
    else if (e.type === "noRoom") hud.toast(t("hud.noRoom"));
    else if (e.type === "full") openBag(world.near);
    else hud.toast(t(e.type === "pick" ? "hud.got" : "hud.healed", { name: itemName(e.item) }));
  }
}

function pause(): void {
  if (mode === "bag" || mode === "camp") persist();
  if (mode !== "play") return;
  mode = "pause";
  persist();
  setPlaying(false);
  screens.pause();
}

const keyboard = new Keyboard(window, () => (mode === "play" ? pause() : (mode === "pause" || mode === "bag" || mode === "camp") && !rotated() && play()),
  () => (mode === "bag" || mode === "camp" ? play() : openBag()));
const hud = new Hud(byId("hud"), pause, openBag);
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
      const tapped = take("fire"); // 1計算より短い連打も1発として扱う
      world.step({
        x: axis.x || stick.x, y: axis.y || stick.y,
        fire: held("fire") || tapped, jumpHeld: held("jump"), jump: take("jump"), dodge: take("dodge"), reload: take("reload"), use: take("use"), heal: take("heal"), swap: take("swap"),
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
    hud.update({ hp: p.hp, hpMax: world.tune.hpMax, stamina: p.stamina, ammo: p.ammo, reserve: p.reserve, melee: p.mode === "melee", reloading: p.reloadTime > 0, kills: world.kills,
      bag: world.bag.length, bagSize: world.tune.bagSize, heals: world.bag.filter((id) => world.healOf(id) > 0).length, near: world.near,
      spot: world.spot && { gate: world.spot === "gate", text: t(world.spot === "camp" && !campBuilt() ? "hud.safe" : `hud.${world.spot}`) } });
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

  await Promise.all([loadIcons().then((icons) => view.init(byId("game") as HTMLCanvasElement, icons)), loadHubArt()]);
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
    return { mode, x: p.x, y: p.y, grounded: p.grounded, crouching: p.crouching, sliding: p.sliding, sound: { state: audio.state, loaded: audio.loaded, failed: audio.failed, played: Object.fromEntries(audio.played) }, spot: world.spot, skills: [...save.skills], camps: structuredClone(save.world.camps), shots: world.shots, hp: p.hp, ammo: p.ammo, reserve: p.reserve, weapon: p.mode, rounds: save.ammo, melee: save.equipment.melee, kills: world.kills, enemies: world.enemies.length, bag: [...world.bag], drops: world.drops.length, near: world.near?.item ?? null, day: save.day, stored: { ...save.storage.stacks }, pack: [...save.pack], debt: save.debt, hpMax: world.tune.hpMax, power: world.tune.power, magazine: world.tune.magazine, gun: structuredClone(save.gear[save.equipment.weapon]), boots: boots(), credits: save.credits, bootMs };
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
