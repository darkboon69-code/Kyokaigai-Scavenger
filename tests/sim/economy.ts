import { withLevels } from "../../src/core/accessory";
import type { Cost, Economy, FacilityId, GunDef } from "../../src/core/hub";
import { FACILITIES, Hub } from "../../src/core/hub";
import type { QuestData } from "../../src/core/quests";
import type { Region } from "../../src/core/region";
import { foesOf } from "../../src/core/region";
import { Rng } from "../../src/core/rng";
import type { SaveData } from "../../src/core/save/schema";
import { newSave } from "../../src/core/save/schema";
import type { EnemyDef } from "../../src/core/sim/enemy";
import type { ItemDef, LootData } from "../../src/core/sim/loot";
import { rollTable } from "../../src/core/sim/loot";
import type { Hand, Duel } from "./duel";
import { duel } from "./duel";
import type { MeleeDef, PlayerTuning } from "../../src/core/sim/world";
import economy from "../../src/data/economy.json";
import enemies from "../../src/data/enemies.json";
import goods from "../../src/data/goods.json";
import guns from "../../src/data/guns.json";
import itemData from "../../src/data/items.json";
import lootData from "../../src/data/loot.json";
import melee from "../../src/data/melee.json";
import tuning from "../../src/data/player.json";
import quests from "../../src/data/quests.json";
import regionData from "../../src/data/region-r1.json";
import regionData2 from "../../src/data/region-r2.json";
import regionData3 from "../../src/data/region-r3.json";

// 暮らしの自動試算。店・設備・依頼・支払い・抽選は本番の処理とデータをそのまま使い、
// 「歩いて戦う」ところだけを、遊び手の型ごとの割合に置き換える。

export const eco = economy as unknown as Economy;
const ITEMS = withLevels(itemData as unknown as Record<string, ItemDef>, eco.accessories);
const LOOT = lootData as unknown as LootData;
const FOES = enemies as unknown as Record<string, EnemyDef>;
const R2 = regionData2 as unknown as Region, FOES2 = foesOf(R2, FOES);
const R3 = regionData3 as unknown as Region, STRONG = [FOES, FOES2, foesOf(R3, FOES)];
const ROOMS = new Map([...(regionData as unknown as Region).rooms, ...R2.rooms, ...R3.rooms].map((r) => [r.id, r]));
const BOSS = "BO-R1-A", NEST = "BO-R3";

/** 遊び手の型。数値は仮定で、実機の記録が取れたら置き換える */
export interface Style {
  name: string;
  /** 品の置き場所に気づいて拾う割合 */
  find: number;
  /** 戦いの腕前。1体ごとの傷・弾・時間は、本番の戦闘処理で測る（duel.ts） */
  hand: Hand;
  /** 続けて何回無事に帰れたら、次に遠い道のりへ行くか。倒れたら1つ手前に戻る */
  bold: number;
  /** いちばん遠くて、どこまで行くか。0は広場、1は高架下、2は昇降機B、3はその先とボス */
  limit: number;
  /** 体力がこの割合を切ったら引き返す */
  turn: number;
  /** 家賃を日割りで取り置く */
  saves: boolean;
  /** 銃と作業台を、ほかより先に育てる */
  gunFirst?: boolean;
  /** 回収車を倒したら、エリア2へ進むか */
  onward?: boolean;
  /** 放水路の扉を開けたら、エリア3へ進むか */
  deep?: boolean;
  /** エリア2に着いたら、小銃と軽装タクティカルを先にそろえる */
  gear?: boolean;
}
export const STYLES = {
  standard: { name: "標準", find: 0.75, hand: { react: 0.5, late: 1.5, aim: 0.7 }, bold: 2, limit: 3, turn: 0.4, saves: true },
  gunner: { name: "標準（銃を優先）", find: 0.75, hand: { react: 0.5, late: 1.5, aim: 0.7 }, bold: 2, limit: 3, turn: 0.4, saves: true, gunFirst: true },
  careful: { name: "慎重（近場だけ）", find: 0.85, hand: { react: 0.5, late: 1.2, aim: 0.7 }, bold: 3, limit: 1, turn: 0.5, saves: true },
  poor: { name: "苦手", find: 0.55, hand: { react: 0.2, late: 2.5, aim: 0.45 }, bold: 3, limit: 3, turn: 0.4, saves: false },
  expert: { name: "得意", find: 0.95, hand: { react: 0.8, late: 0.6, aim: 0.9 }, bold: 1, limit: 3, turn: 0.3, saves: true },
} satisfies Record<string, Style>;

const NEAR = ["r1_start", "r1_street", "r1_plaza"];
const MID = [...NEAR, "r1_under", "r1_office"];
const FAR = [...NEAR, "r1_under", "r1_apt1", "r1_roof", "r1_apt2", "r1_parking", "r1_north"];
/** 昇降機Bから。近道を抜けて隠れ家まで行き、戻る */
const BACK = ["r1_north", "r1_parking", "r1_apt2", "r1_tunnel", "r1_depot"];

export interface Day { day: number; credits: number; debt: number; found: number; spent: number; down: boolean; fled: boolean; far: boolean; /** この日に出たエリア */ area: number; free: number; dark: boolean; route: number }
export interface Result { days: Day[]; save: SaveData; /** 起きた日。なければ 0 */ when: Record<string, number>; /** 残っている強化の費用 */ left: number }

/** エリア2の道のり。取水口の昇降機から出て、帰りは来た道か、奥の昇降機 */
const WET = [
  ["r2_inlet", "r2_canal", "r2_sluice", "r2_pump"],
  ["r2_inlet", "r2_canal", "r2_sluice", "r2_reeds", "r2_settling", "r2_filter", "r2_office"],
  ["r2_inlet", "r2_canal", "r2_sluice", "r2_culvert", "r2_settling", "r2_filter", "r2_chlor"],
  ["r2_inlet", "r2_canal", "r2_sluice", "r2_reeds", "r2_settling", "r2_tower", "r2_spill"],
];

/** エリア3の道のり。1回目は放水路から歩いて入り、次からは荷捌き場の昇降機。最後はカエリビト */
const IVY = [
  ["r2_spill", "r3_ramp", "r3_via1", "r3_toll", "r3_via2", "r3_dock"],
  ["r3_dock", "r3_hollow", "r3_under", "r3_via1", "r3_toll", "r3_via2"],
  ["r3_dock", "r3_ctrl", "r3_rack2", "r3_rack1"],
  ["r3_dock", "r3_rack1", "r3_rack2", "r3_nest", "r3_crane", "r3_ship"],
];

/** ポアソン分布 */
function times(mean: number, rng: Rng): number {
  let n = 0;
  for (let p = rng.next(), q = Math.exp(-mean); p > q; p *= rng.next()) n++;
  return n;
}

const SAMPLES = 40;
const fights = new Map<string, Duel[]>();
/** その腕前と威力で、1体と戦った結果の1つ */
function fight(id: string, hand: Hand, k: PlayerTuning, rng: Rng, area = 0): Duel {
  const power = Math.round(k.power * 2) / 2, key = [id, area, power, hand.react, hand.late, hand.aim].join("|");
  let list = fights.get(key);
  if (!list) fights.set(key, list = Array.from({ length: SAMPLES }, (_, i) => duel(id, { ...(tuning as unknown as PlayerTuning), power }, hand, i, STRONG[area])));
  return list[rng.int(0, SAMPLES - 1)] as Duel;
}

export function live(style: Style, seed: number, length = 50): Result {
  const save = newSave(seed), rng = new Rng(seed * 7727 + 11), base = tuning as unknown as PlayerTuning;
  const hub = new Hub(save, eco, ITEMS, melee as unknown as Record<string, MeleeDef>, base.ammoMax, guns as unknown as Record<string, GunDef>, quests as unknown as QuestData);
  let reach = 0, safe = 0;
  const days: Day[] = [], when: Record<string, number> = { gate: 0, boss: 0, shotgun: 0, gun2: 0, allFacilities: 0, allGoods: 0, r2: 0, gas: 0, pass: 0, rifle: 0, light: 0, bag3: 0, r3: 0, sniper: 0, room: 0, toll: 0, nest: 0 };
  let wet = 0, ivy = 0;
  const mark = (key: string, on: boolean): void => { if (on && !when[key]) when[key] = save.day; };

  const list = (): [Cost | null, () => unknown][] => [
    ...FACILITIES.map((f): [Cost | null, () => unknown] => [hub.facilityCost(f), () => hub.upgrade(f)]),
    [hub.weaponCapped ? null : hub.weaponCost(), () => hub.upgradeWeapon()],
    [hub.armorCapped ? null : hub.armorCost(), () => hub.improveArmor()],
    ...(style.deep ? [[hub.nextRoom?.cost ?? null, () => hub.improveRoom()], ...hub.owned().filter(([, def]) => def.startsWith("wpn_sg")).map(([key]) => { // 散弾銃も、持ち替えて育てる
      const held = save.equipment.weapon; hub.takeGun(key);
      const cost = hub.weaponCapped ? null : hub.weaponCost(); hub.takeGun(held);
      return [cost, () => { hub.takeGun(key); hub.upgradeWeapon(); hub.takeGun(held); }];
    })] as [Cost | null, () => unknown][] : []),
    ...hub.plans().map((g): [Cost | null, () => unknown] => [hub.guns[g]?.build ?? null, () => { const keep = save.equipment.weapon; hub.assemble(g); hub.takeGun(keep); }]),
    ...hub.worn().map((a): [Cost | null, () => unknown] => [hub.enhanceCost(a), () => hub.enhance(a)]),
    ...([[eco.bags[save.equipment.bag]?.price, () => hub.buyBag()], [eco.pouches[save.equipment.pouch]?.price, () => hub.buyPouch()], [hub.slotPrice, () => hub.buySlot()]] as [number | null | undefined, () => unknown][])
      .map(([price, run]): [Cost | null, () => unknown] => [price ? { credits: price, items: {} } : null, run]),
  ];

  /** 売る、報告する、買う、強くする */
  const evening = (): void => {
    const { quests: log } = hub;
    log.lapse((id) => hub.count(id));
    for (const q of [...log.active]) hub.claim(q.id);
    for (const id of log.offers()) log.accept(id);
    if (style.onward && hub.brokerHere) for (const id of [...Object.keys(eco.lab), ...eco.broker.items]) hub.sellBroker(id, Math.max(0, hub.count(id) - Math.max(hub.needed(id), hub.isMaterial(id) ? 2 : 0)));
    for (const id of Object.keys(eco.lab)) {
      while (hub.scansLeft > 0 && hub.count(id) > 0) hub.scan(id);
      if (hub.stage("fac_lab") === 0) while (hub.count(id) > 3) hub.sell([[id, 1]]);
    }
    for (const id of Object.keys(eco.stock)) while (hub.toStock(id));
    for (const id of Object.keys(save.storage.stacks).filter((k) => hub.isAccessory(k))) {
      if (hub.worn().length < hub.accSlots && !hub.displaced(id)) hub.wear(id);
      if (hub.count(id)) hub.sell([[id, hub.count(id)]]);
    }
    hub.sell(hub.spare());
    const { food, water, power, rent, rentDays } = eco.upkeep;
    const keep = food + water + power + (style.saves ? Math.min(rent, Math.ceil((rent * (save.day % rentDays || rentDays)) / rentDays)) : 0);
    // 生活費が足りなければ、取っておいた材料も、たくさんある物から売る
    while (save.credits < keep) {
      const spare = Object.keys(save.storage.stacks).filter((id) => hub.isMaterial(id)).sort((a, b) => hub.count(b) - hub.count(a))[0];
      if (!spare) break;
      hub.sell([[spare, 1]]);
    }
    for (const cal of hub.cals()) hub.buyAmmo(cal, Math.min(hub.ammoRoom(cal), Math.floor(Math.max(0, save.credits - food - water) / hub.ammoPrice(cal, 1))));
    while (hub.count("use_bandage") + hub.count("use_medkit") < 2 && hub.buy("use_bandage"));
    if (save.debt > 0 && style.saves) hub.repay(save.credits - keep);
    for (;;) { // 払える物のうち、安い物から
      if (style.gunFirst) { // 銃と作業台の材料と金がそろうまで、ほかの物は安い物だけにする
        if (!hub.weaponCapped && hub.affordable(hub.weaponCost()) && save.credits - (hub.weaponCost()?.credits ?? 0) >= keep && hub.upgradeWeapon()) continue;
        if (hub.weaponCapped && hub.affordable(hub.facilityCost("fac_bench")) && save.credits - (hub.facilityCost("fac_bench")?.credits ?? 0) >= keep && hub.upgrade("fac_bench")) continue;
      }
      const goals: [Cost | null, () => unknown][] = style.gear && when.r2 && !(when.rifle && when.light)
        ? [...(when.light ? [] : [hub.armorCapped ? [hub.facilityCost("fac_bench"), () => hub.upgrade("fac_bench")] : [hub.armorCost(), () => hub.improveArmor()]] as [Cost | null, () => unknown][]),
          ...(when.rifle || !hub.plans().includes("wpn_ar_1") ? [] : [[hub.guns.wpn_ar_1?.build ?? null, () => { const held = save.equipment.weapon; hub.assemble("wpn_ar_1"); hub.takeGun(held); }]] as [Cost | null, () => unknown][])] : [];
      const goal = goals.find(([c]) => hub.affordable(c) && save.credits - (c?.credits ?? 0) >= keep);
      if (goal) { goal[1](); mark("light", hub.armor.id === "arm_2"); mark("rifle", hub.owned().some(([, def]) => def === "wpn_ar_1")); continue; }
      if (goals.length && !(style.deep && save.credits > 5000)) break; // 材料待ちのまま金が貯まったら、ほかの物も買う
      const next = list().filter((v): v is [Cost, () => unknown] => hub.affordable(v[0]) && save.credits - (v[0]?.credits ?? 0) >= keep && (!style.gunFirst || hub.gun?.def === "wpn_hg_2" || (v[0]?.credits ?? 0) <= 300)).sort((a, b) => a[0].credits - b[0].credits)[0];
      if (!next) break;
      next[1]();
    }
    const good = goods.list.filter((g) => !save.goods.includes(g.id)).sort((a, b) => a.price - b.price)[0];
    if (good && save.credits - good.price >= keep + 300) hub.buyGood(good.id, good.price);
    for (const id of ["use_medkit", "use_bandage"]) while (save.pack.length < 3 && hub.packItem(id, 3));
    if (style.onward) {
      const dish = hub.recipes().known.find((r) => r.area && r.boost && hub.canCook(r));
      if (dish) hub.cook(dish);
      for (const id of ["bio_fish", "bio_birdmeat", "bio_shoot", "bio_moss", "bio_clam"]) if (hub.count(id) > 1) hub.sell([[id, hub.count(id) - 1]]);
    }
    mark("rifle", hub.owned().some(([, def]) => def === "wpn_ar_1"));
    mark("light", hub.armor.id === "arm_2");
    mark("sniper", hub.owned().some(([, def]) => def === "wpn_sr_1"));
    mark("toll", hub.owned().some(([, def]) => def === "wpn_sg_2"));
    mark("room", hub.roomStage > 1);
    mark("bag3", save.equipment.bag >= 3);
    mark("gun2", hub.gun?.def === "wpn_hg_2");
    mark("shotgun", hub.owned().length > 1);
    mark("allFacilities", FACILITIES.every((f) => hub.stage(f) === 3));
    mark("allGoods", save.goods.length === goods.list.length);
  };

  for (let d = 0; d < length; d++) {
    evening();
    const plan = hub.plan(), free = plan.lines.filter((l) => l.pay === "free").length, state = hub.settle(plan), k = hub.tune(base, state);
    const beaten = save.world.bosses.includes(BOSS), opened = when.gate !== 0;
    const ready = opened && !beaten && hub.weaponLevel >= 3;
    // 金はあるのに、エリア1でしか拾えない材料が足りない日は、エリア1へ戻る
    const home = list().some(([c]) => c && c.credits <= save.credits + 500 && Object.entries(c.items).some(([i, n]) => hub.count(i) < n && !LOOT.tables.r2?.[i] && LOOT.tables.r1?.[i]));
    const far = !!style.onward && beaten && reach >= 3 && !(home && save.day % 2);
    // エリア3へ通い始めたら、エリア2の材料が足りない日だけエリア2へ戻る
    const lack = list().some(([c]) => c && c.credits <= save.credits + 500 && Object.entries(c.items).some(([i, n]) => hub.count(i) < n && !LOOT.tables.r3?.[i] && LOOT.tables.r2?.[i]));
    const deep = far && !!style.deep && !!when.pass && (!when.r3 || !(lack && save.day % 3 === 0)), area = deep ? 2 : far ? 1 : 0, met = save.world.bosses.includes(NEST);
    const strong = k.power >= 24 || !!when.rifle, fought = strong && hub.armorDefense() >= 30;
    const route = deep ? (ivy === 3 && !met && !fought ? IVY[2] : IVY[ivy]) ?? NEAR : far ? WET[wet] ?? NEAR : reach >= 3 && opened ? (ready || beaten ? ["r1_north", "r1_yard", ...BACK.slice(1)] : BACK) : [NEAR, MID, FAR, FAR][reach] ?? NEAR;
    const bag = save.pack.splice(0);
    let hp = k.hpMax, down = false, fled = false, steps = 0;
    const worth = (id: string): number => ITEMS[id]?.use ? 1000 : style.gear && hub.isMaterial(id) && hub.needed(id) > hub.count(id) + bag.filter((v) => v === id).length ? 400 : hub.price(id) * (hub.needed(id) > hub.count(id) + bag.filter((v) => v === id).length ? 2 : 1);
    const pick = (id: string): void => {
      const { cal, rounds } = ITEMS[id] ?? {};
      if (cal) { save.ammo[cal] = Math.min(hub.ammoMax(cal), hub.rounds(cal) + (rounds ?? 0)); return; }
      if (bag.length < k.bagSize) { bag.push(id); return; }
      const low = bag.reduce((best, v, i) => (worth(v) < worth(bag[best] ?? "") ? i : best), 0);
      if (worth(bag[low] ?? "") < worth(id)) bag[low] = id;
    };
    const roll = (table: string): string => rollTable(LOOT.tables[table] ?? {}, rng);
    for (const id of route) {
      const room = ROOMS.get(id);
      if (!room) throw new Error(id);
      steps++;
      if (!save.world.visitedRooms.includes(id)) save.world.visitedRooms.push(id);
      hub.quests.note("room", id);
      for (const e of room.enemies ?? []) {
        const foe = STRONG[area]?.[e.id];
        if (!foe || (foe.boss && save.world.bosses.includes(e.id))) continue;
        if (foe.ai === "bird" || foe.ai === "mud") { // 鳥は半分だけ狩る。ドロハミは、水に入ったときだけ飛びかかってくる
          if (rng.next() > (foe.ai === "bird" ? 0.5 : 0.4)) continue;
          const shots = Math.ceil(foe.hp / k.power / style.hand.aim);
          save.ammo.hg = Math.max(0, hub.rounds("hg") - shots);
          if (foe.ai === "mud" && rng.next() > style.hand.react) hp -= (foe.damage * 100) / (100 + k.defense);
          down = hp <= 0;
          if (down) break;
          hub.quests.note("foe", e.id);
          const drop = LOOT.foes[e.id];
          if (drop && rng.next() < drop.rate) pick(roll(drop.table));
          continue;
        }
        if (foe.ai === "lurk" || foe.ai === "sorter") { // 天井の敵と仕分け機は、半分はやり過ごす。平らな試し場では戦えないので、体力と硬さから見積もる
          if (rng.next() < 0.5) continue;
          save.ammo.hg = Math.max(0, hub.rounds("hg") - Math.ceil(foe.hp / k.power / style.hand.aim / (foe.armor ? 1 : 1.3)));
          for (let n = times((foe.ai === "lurk" ? 0.8 : 1.2) * (1 - style.hand.react), rng); n > 0; n--) hp -= (foe.damage * 100) / (100 + k.defense);
          const heal = bag.findIndex((v) => ITEMS[v]?.use?.effect === "heal");
          if (hp > 0 && hp < k.hpMax * 0.5 && heal >= 0) hp = Math.min(k.hpMax, hp + (ITEMS[bag.splice(heal, 1)[0] ?? ""]?.use?.amount ?? 0));
          down = hp <= 0;
          if (down) break;
          if (hp < k.hpMax * style.turn) { fled = true; break; }
          hub.quests.note("foe", e.id);
          const drop = LOOT.foes[e.id];
          if (drop && rng.next() < drop.rate) for (let i = 0; i < (drop.n ?? 1); i++) pick(roll(drop.table));
          continue;
        }
        // ボスは、単純な操作の試験（truck.test.ts、初期の銃で約10回受ける）を元に、威力と腕前で割り引く
        const might = Math.max(k.power, when.rifle ? 26 : 0); // カエリビトは、returner.test.ts の操作（威力31で46発、受ける傷は合わせて約80）を元にする
        const got = e.id === NEST ? { shots: Math.ceil((45 * 31) / might / style.hand.aim), hits: times((6 * (1 - style.hand.react) * 31) / might, rng) } : foe.boss ? { shots: Math.ceil((40 * 12) / k.power / style.hand.aim), hits: times((10 * (1 - style.hand.react) * 12) / k.power, rng) } : fight(e.id, style.hand, k, rng, area);
        const short = hub.rounds("hg") < got.shots; // 弾が切れたら殴る。近づくぶん危ない
        save.ammo.hg = Math.max(0, hub.rounds("hg") - got.shots);
        for (let n = got.hits + (short ? 1 : 0); n > 0 && !down; n--) {
          hp -= (foe.damage * 100) / (100 + k.defense);
          const heal = bag.findIndex((v) => ITEMS[v]?.use?.effect === "heal");
          if (hp > 0 && hp < k.hpMax * 0.5 && heal >= 0) hp = Math.min(k.hpMax, hp + (ITEMS[bag.splice(heal, 1)[0] ?? ""]?.use?.amount ?? 0));
          down = hp <= 0;
        }
        if (down) break;
        if (hp < k.hpMax * style.turn && !foe.boss) { fled = true; break; }
        hub.quests.note("foe", e.id);
        if (foe.boss) { save.world.bosses.push(e.id); mark(e.id === NEST ? "nest" : "boss", true); if (e.id === NEST) hub.quests.discover("relic_r3"); }
        const drop = LOOT.foes[e.id];
        if (drop && rng.next() < drop.rate * (1 + (k.dropRate ?? 0))) for (let i = 0; i < (drop.n ?? 1); i++) pick(roll(drop.table));
      }
      if (down || fled) break;
      const skill = room.crate?.skill, print = room.crate?.blueprint;
      if (skill && !save.skills.includes(skill) && (skill !== "double_jump" || save.world.bosses.includes(BOSS)) && (skill !== "grapple" || save.world.bosses.includes(NEST))) save.skills.push(skill);
      if (print && !save.blueprints.includes(print)) save.blueprints.push(print);
      for (const s of room.loot ?? []) {
        if (rng.next() >= (s.rate ?? LOOT.spots?.[s.table] ?? 1)) continue;
        const got = roll(s.table);
        if (!(s.needs && !save.skills.includes(s.needs)) && rng.next() < style.find) pick(got);
      }
      if (id === "r1_north") mark("gate", true);
    }
    safe = down ? 0 : safe + 1;
    mark("r2", far);
    mark("r3", deep);
    mark("gas", save.skills.includes("gas"));
    mark("pass", save.skills.includes("r2_pass"));
    if (deep) ivy = down || fled ? Math.max(1, ivy - 1) : safe >= style.bold || ivy === 0 ? (safe = 0, ivy === 3 ? 1 : ivy + 1) : ivy;
    else if (far) wet = down || fled ? Math.max(0, wet - 1) : safe >= style.bold ? (safe = 0, (wet + 1) % WET.length) : wet;
    else if (down) reach = Math.max(0, reach - 1);
    else if (safe >= style.bold && reach < style.limit && (reach < 2 || when.gate)) { reach++; safe = 0; }
    if (when.gate && !save.world.gates.includes("r1_gate_b")) save.world.gates.push("r1_gate_b");
    const found = down ? 0 : bag.reduce((n, id) => n + (ITEMS[id]?.value ?? 0), 0);
    if (!down) for (const id of bag) hub.add(id, 1);
    days.push({ day: save.day, credits: save.credits, debt: save.debt, found, spent: plan.total, down, fled, far, area, free, dark: save.arrears.power, route: steps });
    save.day++;
  }
  evening();
  return { days, save, when, left: remaining(hub) };
}

/** まだ買っていない強化（武器・防具・設備・リュック・弾帯・枠・小物）の合計 */
function remaining(hub: Hub): number {
  const { save } = hub, sum = (list: { credits: number }[]): number => list.reduce((n, c) => n + c.credits, 0);
  const prices = (list: { price: number }[]): number => list.reduce((n, c) => n + c.price, 0);
  const grown = hub.gun?.def === "wpn_hg_2", { armor } = hub;
  return FACILITIES.reduce((n, f: FacilityId) => n + sum(eco.facilities[f].next.slice(hub.stage(f))), 0)
    + sum((eco.weapon.next[grown ? 1 : 0] ?? []).slice(hub.weaponLevel)) + (grown ? 0 : 1800 + sum(eco.weapon.next[1] ?? []))
    + (armor.id === "arm_0" ? 400 + sum(eco.armor.arm_1?.up ?? []) : sum(armor.def.up.slice(armor.level)))
    + prices(eco.bags.slice(save.equipment.bag)) + prices(eco.pouches.slice(save.equipment.pouch))
    + eco.accessories.slots.slice(hub.accSlots - 1).reduce((a, b) => a + b, 0)
    + prices(goods.list.filter((g) => !save.goods.includes(g.id)));
}

const mean = (list: number[]): number => list.reduce((a, b) => a + b, 0) / Math.max(1, list.length);
const middle = (list: number[]): number => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? 0;

/** 何人分も暮らして、まとめる */
export function survey(style: Style, people: number, length = 50) {
  const runs = Array.from({ length: people }, (_, i) => live(style, i + 1, length));
  const week = (n: number): Day[] => runs.flatMap((r) => r.days.slice(n * 7, n * 7 + 7));
  const longest = (r: Result): number => { let now = 0, best = 0; for (const d of r.days) best = Math.max(best, now = d.debt > 0 ? now + 1 : 0); return best; };
  const event = (key: string): { rate: number; day: number } => { const hit = runs.map((r) => r.when[key] ?? 0).filter((v) => v > 0); return { rate: hit.length / people, day: middle(hit) }; };
  return {
    runs,
    /** 週ごとの、1日に持ち帰る品の値打ち */
    found: [0, 1, 2, 3, 4, 5, 6].map((n) => Math.round(mean(week(n).map((d) => d.found)))),
    downs: [0, 1, 2, 3, 4, 5, 6].map((n) => mean(week(n).map((d) => (d.down ? 1 : 0)))),
    /** 1度でも立て替えになった人、返すのに8日以上かかった人の割合 */
    lent: runs.filter((r) => longest(r) > 0).length / people,
    stuck: runs.filter((r) => longest(r) >= 8).length / people,
    maxDebt: Math.max(...runs.flatMap((r) => r.days.map((d) => d.debt))),
    /** 無料の食事・水・電気なしで出た日数の平均 */
    freeDays: mean(runs.map((r) => r.days.filter((d) => d.free > 0).length)),
    credits: middle(runs.map((r) => r.save.credits)),
    left: middle(runs.map((r) => r.left)),
    events: Object.fromEntries(["gate", "boss", "shotgun", "gun2", "allFacilities", "allGoods", "r2", "gas", "pass", "rifle", "light", "bag3", "r3", "sniper", "room", "toll", "nest"].map((k) => [k, event(k)])),
    gun: mean(runs.map((r) => (r.save.gear.g1?.def === "wpn_hg_2" ? 6 : 0) + (r.save.gear.g1?.level ?? 0))),
  };
}
