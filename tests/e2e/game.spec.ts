import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { encode } from "../../src/core/save/codec";
import type { SaveData } from "../../src/core/save/schema";
import { newSave } from "../../src/core/save/schema";

interface Rooms { rooms: { id: string; solid: string[]; exits: { side: string; at: number }[] }[] }
const REGIONS = ["r1", "r2", "r3"].map((id) => JSON.parse(readFileSync(`src/data/region-${id}.json`, "utf8")) as Rooms);
const URL_ = pathToFileURL("dist/index.html").href;
interface State { boss: number | null; bosses: string[]; room: string; visited: string[]; gates: string[]; opened: string[]; missing: string[]; mode: string; x: number; y: number; grounded: boolean; crouching: boolean; shots: number; boots: number; credits: number; bootMs: number; hp: number; ammo: number; kills: number; enemies: number; bag: string[]; drops: number; near: string | null; holding: string | null; lure: { item: string } | null; day: number; stored: Record<string, number>; pack: string[]; debt: number; hpMax: number; power: number; magazine: number; gun: { def: string; rarity: number; affixes: { id: string; value: number }[]; pending: object | null; level: number }; reserve: number; trust: number; quests: SaveData["quests"]; suit: string; defense: number; fridge: string[]; rounds: Record<string, number>; weapon: string; melee: string; sliding: boolean; sound: { state: string; loaded: number; failed: number; music: boolean; played: Record<string, number> }; spot: string | null; high: boolean; breath: number; skills: string[]; blueprints: string[]; gunArt: string; gun2: string | null; ammo2: number; camps: Record<string, { slots: number; items: string[] }> }
const state = (page: Page): Promise<State> => page.evaluate(() => (window as unknown as { kyokaigai: { state: State } }).kyokaigai.state);
const open = async (page: Page): Promise<void> => {
  await page.goto(URL_);
  await expect(page.locator("#btn-start")).toBeVisible({ timeout: 30_000 });
};
/** 拠点から、選ばれている払い方のまま出撃する */
const depart = async (page: Page): Promise<void> => {
  await page.locator("#btn-go").click();
  await page.locator("#btn-depart").click();
};
/** セーブを1度だけ置き換えて開き直す。開くたびに仕込むと、途中の保存を上書きしてしまう */
const seed = async (page: Page, edit: (d: SaveData) => void): Promise<void> => {
  const data = newSave(1);
  edit(data);
  const text = encode(data, { appVersion: "test", savedAt: "2026-12-31T00:00:00Z", seq: 1 });
  await open(page);
  await page.evaluate((v) => { localStorage.clear(); localStorage.setItem("kyokaigai:auto:a", v); }, text);
  await page.reload();
  await expect(page.locator("#btn-start")).toBeVisible({ timeout: 30_000 });
};
const start = async (page: Page): Promise<void> => {
  await page.locator("#btn-start").click();
  if ((await state(page)).mode === "hub") await depart(page);
  await expect.poll(async () => (await state(page)).grounded).toBe(true);
};
/** 指の動きを直接送る */
const touch = (page: Page, type: string, id: number, x: number, y: number): Promise<void> =>
  page.evaluate(([kind, pointerId, clientX, clientY]) => {
    document.getElementById("hud")?.dispatchEvent(new PointerEvent(kind as string, { pointerId: pointerId as number, clientX: clientX as number, clientY: clientY as number, pointerType: "touch", bubbles: true, cancelable: true }));
  }, [type, id, x, y] as const);
const centerOf = async (page: Page, sel: string): Promise<[number, number]> => {
  const b = await page.locator(sel).boundingBox();
  if (!b) throw new Error(sel);
  return [b.x + b.width / 2, b.y + b.height / 2];
};

test("1ファイルだけで起動し、外部と通信せず、エラーも出ない", async ({ page }) => {
  const outside: string[] = [];
  const errors: string[] = [];
  page.on("request", (r) => { if (!/^(file|data|blob):/.test(r.url())) outside.push(r.url()); });
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await open(page);
  await start(page);
  expect(outside).toEqual([]);
  expect(errors).toEqual([]);
  const shot = await page.locator("#game").screenshot();
  expect(shot.length).toBeGreaterThan(20_000); // 真っ黒ではない
});

test("キーボードで走り、跳び、撃てる", async ({ page }) => {
  await open(page);
  await start(page);
  const a = await state(page);
  await page.keyboard.down("d");
  await expect.poll(async () => (await state(page)).x).toBeGreaterThan(a.x + 60);
  await page.keyboard.down("Space");
  await expect.poll(async () => (await state(page)).y).toBeLessThan(a.y - 40);
  await page.keyboard.up("Space");
  await page.keyboard.up("d");
  await page.keyboard.down("j");
  await expect.poll(async () => (await state(page)).shots).toBeGreaterThan(1);
  await page.keyboard.up("j");
});

test("3本の指で、移動・射撃・ジャンプが同時に効く", async ({ page }) => {
  await open(page);
  await start(page);
  const a = await state(page);
  const [fx, fy] = await centerOf(page, "#pad-fire");
  const [jx, jy] = await centerOf(page, "#pad-jump");
  await touch(page, "pointerdown", 1, 150, 250);
  await touch(page, "pointermove", 1, 220, 250);
  await touch(page, "pointerdown", 2, fx, fy);
  await expect.poll(async () => (await state(page)).shots).toBeGreaterThan(0);
  await touch(page, "pointerdown", 3, jx, jy);
  await expect.poll(async () => (await state(page)).y).toBeLessThan(a.y - 40);
  const b = await state(page);
  expect(b.x).toBeGreaterThan(a.x + 10);
  await expect(page.locator("#pad-fire")).toHaveClass(/on/);
  await touch(page, "pointerup", 1, 220, 250);
  await touch(page, "pointerup", 2, fx, fy);
  await touch(page, "pointerup", 3, jx, jy);
  await expect(page.locator("#pad-fire")).not.toHaveClass(/on/);
});

test("閉じて開き直しても、場所と起動回数が残る", async ({ page }) => {
  await open(page);
  await start(page);
  await page.keyboard.down("d");
  await expect.poll(async () => (await state(page)).x).toBeGreaterThan(500);
  await page.keyboard.up("d");
  await page.keyboard.press("Escape");
  await expect(page.locator("#btn-resume")).toBeVisible();
  const before = await state(page);
  await page.reload();
  await expect(page.locator("#btn-start")).toHaveText("つづきから", { timeout: 30_000 });
  const after = await state(page);
  expect(after.x).toBeCloseTo(before.x, 1);
  expect(after.boots).toBe(before.boots + 1);
});

test("書き出したデータを別の端末で読み込める。壊れたデータは断る", async ({ page, browser }) => {
  await open(page);
  await page.locator("#btn-data").click();
  const [file] = await Promise.all([page.waitForEvent("download"), page.locator("#btn-export-file").click()]);
  const text = readFileSync(await file.path(), "utf8");
  await page.locator("#btn-export-text").click();
  const typed = await page.locator("#data-text").inputValue();
  expect(JSON.parse(typed).data).toEqual(JSON.parse(text).data);

  const other = await browser.newContext({ viewport: { width: 640, height: 360 } });
  const p2 = await other.newPage();
  await open(p2);
  await p2.locator("#btn-data").click();
  await p2.locator("#data-text").fill(text.slice(0, 200));
  await p2.locator("#btn-import-text").click();
  await expect(p2.locator("#data-msg")).toContainText("読み込めません");
  await p2.locator("#data-file").setInputFiles({ name: "s.json", mimeType: "application/json", buffer: Buffer.from(text) });
  await expect(p2.locator("#data-msg")).toContainText("1日目・所持金 500C");
  await p2.locator("#btn-yes").click();
  await expect(p2.locator("#data-msg")).toContainText("読み込みました");
  await other.close();
});

test("段差を越えて進み、敵を倒せる", async ({ page }) => {
  await open(page);
  await start(page);
  await page.keyboard.down("d");
  await page.keyboard.down("j");
  await expect.poll(async () => {
    await page.keyboard.press("Space", { delay: 250 });
    return (await state(page)).kills;
  }, { timeout: 20_000 }).toBeGreaterThan(0);
});

test("倒れると荷物を失い、やり直せる", async ({ page }) => {
  const data = newSave(1);
  data.run = { room: "r1_street", x: 1000, y: 384, hp: 8, ammo: 12, ammo2: 0, bag: ["itm_can", "itm_copper"], rooms: {}, hungry: false, thirsty: false, meal: "", rested: false };
  const text = encode(data, { appVersion: "test", savedAt: "2026-12-31T00:00:00Z", seq: 1 });
  await page.addInitScript((v) => localStorage.setItem("kyokaigai:auto:a", v), text);
  await open(page);
  await start(page);
  await expect(page.locator("#btn-retry")).toBeVisible({ timeout: 20_000 }); // 野犬の前に立ち続ける
  expect((await state(page)).day).toBe(2);
  await expect(page.locator("#screen")).toContainText("荷物2個（60C分）");
  await page.locator("#btn-retry").click();
  expect((await state(page)).mode).toBe("hub");
  await depart(page);
  const s = await state(page);
  expect([s.mode, s.hp, s.room, s.bag]).toEqual(["play", 100, "r1_start", []]);
  await page.waitForTimeout(500);
  expect((await state(page)).mode).toBe("play");
});

test("帰還して売り、設備を強化し、荷造りして次の日に出る", async ({ page }) => {
  await seed(page, (d) => {
    d.run = { room: "r1_start", x: 304, y: 384, hp: 70, ammo: 12, ammo2: 0, bag: ["itm_can", "itm_can", "rel_plush", "itm_cloth", "itm_cloth", "itm_cloth", "use_bandage"], rooms: {}, hungry: false, thirsty: false, meal: "", rested: false };
  });
  await start(page);
  await page.keyboard.press("e");
  await expect(page.locator("#screen")).toContainText("7個を倉庫に入れました");
  const kept = { day: 2, stored: { itm_can: 2, rel_plush: 1, itm_cloth: 3, use_bandage: 1 }, bag: [], credits: 500 };
  expect(await state(page)).toMatchObject(kept);
  await page.reload(); // 途中で閉じても、品は二重にも失われもしない
  await page.locator("#btn-start").click();
  expect(await state(page)).toMatchObject({ ...kept, mode: "hub" });

  await page.locator("#btn-shop").click();
  await page.locator("#btn-sell-spare").click(); // 強化に使う布と、包帯は残る
  let s = await state(page);
  expect(s.stored).toEqual({ itm_cloth: 3, use_bandage: 1 });
  expect(s.credits).toBeGreaterThanOrEqual(644);
  await page.locator("#btn-back").click();
  await page.locator("#hub-fac_bed").click();
  await page.locator("#btn-upgrade").click();
  await page.locator("#btn-back").click();
  await page.locator("#btn-store").click();
  await page.locator("#st-use_bandage").click();
  await page.locator("#btn-pack").click();
  await page.locator("#btn-back").click();
  const before = (await state(page)).credits;
  expect(before).toBe(s.credits - 200);
  await depart(page);
  s = await state(page);
  expect(s).toMatchObject({ mode: "play", hp: 105, hpMax: 105, bag: ["use_bandage"], pack: [], stored: {}, credits: before - 50 });
  await page.reload(); // 出撃した直後に閉じても、二重に払わない
  await start(page);
  expect(await state(page)).toMatchObject({ mode: "play", hpMax: 105, bag: ["use_bandage"], credits: before - 50, day: 2 });
});

test("未鑑定品を調べ、料理を食べて出撃する。開き直しても同じ", async ({ page }) => {
  await seed(page, (d) => { d.credits = 2000; d.supplies = { food: 2, water: 1 }; d.storage.stacks = { art_unknown_0: 5, itm_copper: 2, itm_battery: 2, itm_board: 1 }; });
  await page.locator("#btn-start").click();
  await page.locator("#hub-fac_lab").click();
  await expect(page.locator("#btn-scan-art_unknown_0")).toBeDisabled(); // 組み立てる前
  await page.locator("#btn-upgrade").click();
  for (let i = 0; i < 3; i++) await page.locator("#btn-scan-art_unknown_0").click();
  await expect(page.locator("#fac-result")).toBeVisible();
  await expect(page.locator("#btn-scan-art_unknown_0")).toBeDisabled();
  const s = await state(page);
  expect(s.stored.art_unknown_0).toBe(2);
  await page.reload();
  await page.locator("#btn-start").click();
  expect(await state(page)).toMatchObject({ stored: s.stored, lab: { day: 1, used: 3 } });

  await page.locator("#hub-fac_stove").click();
  await page.locator("#btn-cook-meal_soup").click();
  expect(await state(page)).toMatchObject({ supplies: { food: 1, water: 0 }, stored: { use_soup: 2 } });
  await page.locator("#btn-cook-meal_fry").click();
  await expect(page.locator("#btn-cook-meal_fry")).toBeDisabled();
  await page.locator("#btn-back").click();
  await depart(page);
  expect(await state(page)).toMatchObject({ mode: "play", hp: 110, hpMax: 110, meal: "", ate: "meal_fry", supplies: { food: 0, water: 0 } });
  await page.reload(); // 出撃中に閉じても、料理は効いたまま
  await start(page);
  expect(await state(page)).toMatchObject({ mode: "play", hpMax: 110, ate: "meal_fry" });
});

test("所持金ゼロの家賃の日でも、無料の食事で出撃できる", async ({ page }) => {
  await seed(page, (d) => { d.day = 7; d.credits = 0; d.supplies = { food: 0, water: 0 }; });
  await page.locator("#btn-start").click();
  await page.locator("#btn-go").click();
  await expect(page.locator("#go-rent")).toContainText("姉御が立て替える");
  await page.locator("#btn-depart").click();
  expect(await state(page)).toMatchObject({ mode: "play", hp: 92, hpMax: 92, credits: 0, debt: 700 });
});

test("弾は減ったまま残り、店と作業台で補充できる。弾帯で上限が増える", async ({ page }) => {
  await seed(page, (d) => { d.ammo = { hg: 14, sg: 0 }; d.credits = 1000; d.storage.stacks = { itm_can: 1, itm_lighter: 1 }; });
  await start(page);
  expect(await state(page)).toMatchObject({ ammo: 12, reserve: 2 });
  await page.keyboard.down("j");
  await expect.poll(async () => (await state(page)).weapon, { timeout: 15_000 }).toBe("melee"); // 撃ち尽くすと持ち替わる
  await page.keyboard.up("j");
  expect(await state(page)).toMatchObject({ ammo: 0, reserve: 0, shots: 14 });
  await page.keyboard.press("Escape");
  await expect(page.locator("#btn-resume")).toBeVisible();
  await page.reload(); // 開き直しても、弾は戻らない
  await start(page);
  expect(await state(page)).toMatchObject({ ammo: 0, reserve: 0, rounds: { hg: 0 } });

  await seed(page, (d) => { d.ammo = { hg: 0, sg: 0 }; d.credits = 1000; d.storage.stacks = { itm_can: 1, itm_lighter: 1 }; });
  await page.locator("#btn-start").click();
  await page.locator("#hub-fac_bench").click();
  await page.locator("#btn-craft-ammo-hg").click();
  expect(await state(page)).toMatchObject({ rounds: { hg: 20 }, stored: {} });
  await page.locator("#btn-back").click();
  await page.locator("#btn-shop").click();
  await page.locator("#tab-gear").click();
  await page.locator("#buy-pouch").click();
  await page.locator("#gear-mel_knife").click();
  await page.locator("#tab-buy").click();
  await page.locator("#buy-ammo-hg").click();
  await expect(page.locator("#ammo-have-hg")).toHaveText("30/75発");
  await page.locator("#buy-ammo-max-hg").click();
  expect(await state(page)).toMatchObject({ rounds: { hg: 75 }, credits: 1000 - 250 - 180 - 20 - 90, melee: "mel_knife" });
  await page.locator("#btn-back").click();
  await depart(page);
  expect(await state(page)).toMatchObject({ ammo: 12, reserve: 63 });
});

test("近接に切り替えて、弾を使わずに敵を倒せる", async ({ page }) => {
  await seed(page, (d) => { d.run = { room: "r1_street", x: 1000, y: 384, hp: 100, ammo: 12, ammo2: 0, bag: [], rooms: {}, hungry: false, thirsty: false, meal: "", rested: false }; });
  await start(page);
  const [x, y] = await centerOf(page, "#pad-swap");
  await touch(page, "pointerdown", 1, x, y);
  await touch(page, "pointerup", 1, x, y);
  await expect(page.locator("#pad-fire")).toHaveClass(/melee/);
  await page.keyboard.down("j");
  await expect.poll(async () => (await state(page)).kills, { timeout: 25_000 }).toBeGreaterThan(0);
  expect(await state(page)).toMatchObject({ rounds: { hg: 50 }, shots: 0, weapon: "melee" });
});

const atCamp = (x: number, bag: string[], hp = 40): SaveData["run"] => ({ room: "r1_office", x, y: 384, hp, ammo: 5, ammo2: 0, bag, rooms: {}, hungry: false, thirsty: false, meal: "", rested: false });

for (const [width, height] of [[844, 390], [568, 320]] as const) {
  test(`簡易拠点を設営し、休み、預け、弾をそろえる（${width}×${height}）`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await seed(page, (d) => {
      d.ammo = { hg: 10, sg: 0 }; d.credits = 500; d.melees = ["mel_pipe", "mel_knife"];
      d.run = atCamp(688, ["itm_can", "itm_lighter", "rel_camera", "use_campkit", ...Array.from({ length: 8 }, () => "itm_cloth")]);
    });
    const seen = async (...ids: string[]): Promise<void> => { for (const id of ids) await expect(page.locator(`#${id}`)).toBeInViewport({ ratio: 0.99 }); };
    await start(page);
    await expect(page.locator("#hud-near")).toContainText("セーフゾーン");
    await page.keyboard.press("e");
    await seen("btn-build", "btn-camp-close");
    await page.locator("#btn-build").click();
    await seen("btn-rest", "btn-camp-close", "camp-box", "camp-ammo", "camp-gear", "cbag-0", "cbox-7");
    await page.locator("#btn-rest").click();
    expect((await state(page)).hp).toBe(100);
    await expect(page.locator("#btn-rest")).toBeDisabled();
    await page.locator("#cbag-2").click();
    await expect(page.locator("#camp-note")).toHaveText("フィルムカメラを預けた");
    await page.locator("#camp-ammo").click();
    await seen("buy-ammo-hg", "buy-ammo-max-hg", "btn-craft-ammo-hg");
    await page.locator("#btn-craft-ammo-hg").click();
    await page.locator("#buy-ammo-hg").click();
    await page.locator("#camp-gear").click();
    await page.locator("#gear-mel_knife").click();
    await page.locator("#btn-camp-close").click();
    const after = { mode: "play", hp: 100, ammo: 5, reserve: 35, rounds: { hg: 40 }, credits: 480, melee: "mel_knife", bag: Array.from({ length: 8 }, () => "itm_cloth"), camps: { r1_safe_a: { slots: 8, items: ["rel_camera"] } } };
    expect(await state(page)).toMatchObject(after);
    await page.reload(); // 閉じて開き直しても、二重に休めず、品も弾も変わらない
    await start(page);
    expect(await state(page)).toMatchObject(after);
    await expect(page.locator("#hud-near")).toContainText("簡易拠点");
    await page.keyboard.press("e");
    await expect(page.locator("#btn-rest")).toBeDisabled();
    await page.locator("#cbox-0").click();
    expect((await state(page)).bag).toContain("rel_camera");
  });

  test(`預けた品を、売値の2割で本拠地へ送る。開き直しても2度は送れず、倒れても残る（${width}×${height}）`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await seed(page, (d) => { d.credits = 500; d.world.camps.r1_safe_a = { slots: 8, items: ["rel_camera", "itm_can"] }; d.run = atCamp(688, ["itm_cloth"], 100); });
    await start(page);
    await page.keyboard.press("e");
    for (const id of ["btn-send", "cbox-7", "cbag-0"]) await expect(page.locator(`#${id}`)).toBeInViewport({ ratio: 0.99 });
    await expect(page.locator("#btn-send")).toContainText("2個を本拠地へ送る");
    const fee = Number(/(\d+)C/.exec(await page.locator("#btn-send").innerText())?.[1]);
    expect(fee).toBeGreaterThan(0);
    await page.locator("#btn-send").click();
    await expect(page.locator("#camp-note")).toHaveText("2個を本拠地の倉庫へ送った");
    const after = { credits: 500 - fee, stored: { rel_camera: 1, itm_can: 1 }, camps: { r1_safe_a: { items: [] } } };
    expect(await state(page)).toMatchObject(after);
    await page.reload();
    await start(page);
    expect(await state(page)).toMatchObject(after);
    await page.keyboard.press("e");
    await page.locator("#cbag-0").click();
    await expect(page.locator("#btn-send")).toBeDisabled();
    await expect(page.locator("#btn-send")).toHaveText("輸送ずみ");
  });
}

test("キットがなければ設営できない。倒れても、預けた品と覚えた技は残る", async ({ page }) => {
  await seed(page, (d) => { d.run = atCamp(688, []); });
  await start(page);
  await page.keyboard.press("e");
  await expect(page.locator("#btn-build")).toBeDisabled();
  await expect(page.locator("#camp-nokit")).toBeVisible();

  await seed(page, (d) => {
    d.skills = ["slide"]; d.world.camps.r1_safe_a = { slots: 8, items: ["rel_watch"] };
    d.run = { ...atCamp(1000, ["itm_can"], 8)!, room: "r1_street" };
  });
  await start(page);
  await page.locator("#btn-retry").click({ timeout: 20_000 });
  expect(await state(page)).toMatchObject({ mode: "hub", stored: {}, skills: ["slide"], camps: { r1_safe_a: { items: ["rel_watch"] } } });
});

for (const [width, height] of [[844, 390], [568, 320]] as const) {
  test(`手袋を買って着け、強化すると早く拾える。簡易拠点でも替えられる（${width}×${height}）`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await seed(page, (d) => { d.credits = 1700; d.storage.stacks = { itm_cloth: 2, itm_screws: 2, acc_ring: 1 }; });
    await page.locator("#btn-start").click();
    await expect(page.locator("#btn-wear .new")).toBeVisible(); // 印が付いても、下のボタンは重ならず収まる
    const [title, go] = [await page.locator("#btn-title").boundingBox(), await page.locator("#btn-go").boundingBox()];
    expect((title?.x ?? 0) + (title?.width ?? 0)).toBeLessThan(go?.x ?? 0);
    await expect(page.locator("#btn-go")).toBeInViewport({ ratio: 0.99 });
    await page.locator("#btn-shop").click();
    await page.locator("#tab-buy").click();
    await page.locator("#buy-acc_gloves").click();
    await page.locator("#tab-gear").click();
    await page.locator("#buy-slot").click();
    await page.locator("#btn-back").click();
    await page.locator("#btn-wear").click();
    await expect(page.locator("#btn-wear-acc_gloves")).toBeInViewport({ ratio: 0.99 });
    await page.locator("#btn-wear-acc_gloves").click();
    await page.locator("#btn-enhance-on-acc_gloves").click();
    await page.locator("#btn-wear-acc_ring").click();
    await page.locator("#btn-back").click();
    await depart(page);
    const kept = { credits: 150, accessories: ["acc_gloves_1", "acc_ring", null], accessorySlots: 2, pickSec: 1.2, stored: {} };
    expect(await state(page)).toMatchObject(kept);
    await page.reload(); // 出撃中に閉じても、着けたまま
    await start(page);
    expect(await state(page)).toMatchObject(kept);

    await seed(page, (d) => {
      d.equipment.accessories = ["acc_gloves_2", null, null]; d.world.camps.r1_safe_a = { slots: 8, items: [] };
      d.run = { ...atCamp(688, ["acc_plate"])!, rooms: { r1_office: { dead: [], drops: [{ item: "rel_camera", x: 900, y: 384 }] } } };
    });
    await start(page);
    await page.keyboard.press("e");
    await page.locator("#camp-gear").click();
    await page.locator("#btn-wear-acc_plate").click();
    await page.locator("#btn-wear-acc_gloves_2").click();
    await page.locator("#btn-camp-close").click();
    expect(await state(page)).toMatchObject({ accessories: ["acc_gloves_2", null, null], bag: ["acc_plate"], pickSec: 0.8 });
    await page.keyboard.down("d");
    await expect.poll(async () => (await state(page)).near, { timeout: 10_000, intervals: [30] }).toBe("rel_camera");
    await page.keyboard.up("d");
    await page.keyboard.down("e");
    await expect.poll(async () => (await state(page)).bag.length, { timeout: 10_000 }).toBe(2);
    await page.keyboard.up("e");
  });
}

const run = (room: string, x: number, y = 384, more: Partial<NonNullable<SaveData["run"]>> = {}): SaveData["run"] => ({ ...atCamp(x, [], 100)!, room, y, ...more });

test("隣の部屋へ歩いて移り、倒した敵と置いた品は、戻っても開き直しても変わらない", async ({ page }) => {
  await seed(page, (d) => { d.run = run("r1_start", 1300, 384, { rooms: { r1_start: { drops: [{ item: "rel_camera", x: 800, y: 384 }], dead: [] }, r1_street: { drops: [], dead: [0, 2] } } }); });
  await start(page);
  await page.keyboard.down("d");
  await expect.poll(async () => (await state(page)).room).toBe("r1_street");
  await page.keyboard.up("d");
  await expect(page.locator("#hud-toast")).toHaveText("シャッター通り　0.2km");
  let s = await state(page);
  expect(s).toMatchObject({ enemies: 1, drops: 0, visited: ["r1_street"], missing: [] });
  expect(s.x).toBeLessThan(200);
  await page.reload();
  await start(page);
  expect(await state(page)).toMatchObject({ room: "r1_street", enemies: 1 });
  await page.keyboard.down("a");
  await expect.poll(async () => (await state(page)).room).toBe("r1_start");
  await page.keyboard.up("a");
  s = await state(page);
  expect(s.drops).toBe(1);
  expect(s.x).toBeGreaterThan(1200);
});

test("奥の昇降機に着くと開通し、次の出撃地に選べる", async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 });
  await seed(page, (d) => { d.run = run("r1_north", 650); });
  await start(page);
  await expect.poll(async () => (await state(page)).gates).toEqual(["r1_gate_b"]);
  await expect(page.locator("#hud-toast")).toContainText("昇降機が開通した");
  await page.keyboard.press("e");
  await page.locator("#btn-next").click();
  await page.locator("#btn-go").click();
  await expect(page.locator("#from-r1_gate_a")).toHaveAttribute("aria-pressed", "true");
  for (const id of ["from-r1_gate_b", "btn-back", "pay-power-free", "btn-depart"]) await expect(page.locator(`#${id}`)).toBeInViewport({ ratio: 0.99 });
  await page.locator("#from-r1_gate_b").click();
  await page.locator("#btn-depart").click();
  expect(await state(page)).toMatchObject({ mode: "play", room: "r1_north", day: 2 });
});

test("格子戸は決まった側からだけ開き、開いた近道は残る", async ({ page }) => {
  await seed(page, (d) => { d.run = run("r1_office", 230); });
  await start(page);
  await expect(page.locator("#hud-near")).toContainText("こちら側からは開かない");
  await page.keyboard.press("e");
  expect((await state(page)).opened).toEqual([]);
  await seed(page, (d) => { d.run = run("r1_office", 314); });
  await start(page);
  await page.keyboard.press("e");
  await expect.poll(async () => (await state(page)).opened).toEqual(["r1_short_a"]);
  await page.keyboard.down("a");
  await expect.poll(async () => (await state(page)).room).toBe("r1_plaza");
  await page.keyboard.up("a");
  expect((await state(page)).y).toBe(160);
});

for (const [width, height] of [[844, 390], [568, 320]] as const) {
  test(`地図に、歩いた部屋とその先だけが出る（${width}×${height}）`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await seed(page, (d) => { d.world.visitedRooms = ["r1_start", "r1_street", "r1_plaza"]; d.run = run("r1_plaza", 800); });
    await start(page);
    await page.locator("#btn-map").click();
    await expect(page.locator("#map-here")).toContainText("自販機の広場　第1隔離壁から 0.6km　歩いた部屋 3/13");
    await expect(page.locator(".map .known, .map .here")).toHaveCount(3);
    await expect(page.locator(".map .unknown")).toHaveCount(3);
    for (const sel of ["#btn-map-close", ".map", ".legend"]) await expect(page.locator(sel)).toBeInViewport({ ratio: 0.99 });
    await page.locator("#btn-map-close").click();
    expect((await state(page)).mode).toBe("play");
  });
}

for (const [width, height] of [[844, 390], [568, 320]] as const) {
  test(`広域地図から、歩いたエリアの地図を開ける（${width}×${height}）`, async ({ page }) => {
    const whole = async (...list: string[]): Promise<void> => { for (const sel of list) await expect(page.locator(sel)).toBeInViewport({ ratio: 0.99 }); };
    await page.setViewportSize({ width, height });
    await seed(page, (d) => { d.world.visitedRooms = ["r1_start", "r1_street", "r1_plaza"]; d.quests = { active: [{ id: "qst_office", progress: 0, dueDay: 0 }], done: [] }; d.run = run("r1_plaza", 800); });
    await start(page);
    await page.locator("#btn-map").click();
    await page.locator("#btn-map-wide").click();
    await expect(page.locator("#wide-depth")).toContainText("第1隔離壁から 0.6km");
    await whole("#btn-wide-back", "#btn-map-close", ".wide-strip", "#area-r1", ".beyond");
    await page.locator("#area-r1").click();
    await expect(page.locator("#map-here")).toContainText("自販機の広場");
    await page.locator("#btn-map-close").click();
    expect((await state(page)).mode).toBe("play");
    // 拠点の無線からも開ける。今いる所は出ない
    await seed(page, (d) => { d.world.visitedRooms = ["r1_start", "r1_street", "r1_plaza"]; d.world.bestDepth = 0.7; });
    await page.locator("#btn-start").click();
    await page.locator("#hub-fac_pc").click();
    await page.locator("#btn-wide").click();
    await expect(page.locator("#wide-depth")).toContainText("いちばん奥　第1隔離壁から 0.7km");
    await whole("#btn-back", ".wide-strip", "#area-r1", ".beyond");
    await page.locator("#area-r1").click();
    await expect(page.locator("#map-here")).toHaveText("歩いた部屋 3/13");
    await expect(page.locator(".map .me")).toHaveCount(0);
    await whole("#btn-back", ".map", ".legend");
    await page.locator("#btn-back").click();
    await page.locator("#btn-back").click();
    await expect(page.locator("#btn-wide")).toBeVisible();
  });
}

for (const [width, height] of [[844, 390], [568, 320]] as const) {
  test(`生活小物を買うと部屋の絵に飾られ、札をよけて眺められる（${width}×${height}）`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await seed(page, (d) => { d.credits = 130; });
    await page.locator("#btn-start").click();
    const look = (): Promise<string> => page.locator(".hub-room").evaluate((c) => (c as HTMLCanvasElement).toDataURL());
    const bare = await look();
    await page.locator("#btn-shop").click();
    await page.locator("#tab-room").click();
    await expect(page.locator("#good-gds_coffee")).toBeDisabled();
    await page.locator("#good-gds_kettle").click();
    await expect(page.locator("#hub-credits")).toHaveText("40C");
    await expect(page.locator("#good-gds_kettle")).toHaveText("しまう");
    await page.locator("#btn-back").click();
    expect(await look()).not.toBe(bare);
    // 何もない所を押すと札が消え、もう一度押すと戻る
    await page.mouse.click(width * 0.7, height * 0.2);
    await expect(page.locator("#btn-go")).toBeHidden();
    await page.mouse.click(width * 0.7, height * 0.2);
    await expect(page.locator("#btn-go")).toBeVisible();
    await page.locator("#btn-shop").click();
    await page.locator("#tab-room").click();
    await page.locator("#good-gds_kettle").click();
    await expect(page.locator("#good-gds_kettle")).toHaveText("飾る");
    await page.reload();
    await page.locator("#btn-start").click({ timeout: 30_000 });
    expect(await look()).toBe(bare);
  });
}

for (const [i, region] of REGIONS.entries()) test(`エリア${i + 1}の${region.rooms.length}部屋は、どれも仮の図形なしで描ける`, async ({ page }) => {
  await open(page);
  for (const { id, exits, solid } of region.rooms) {
    const floor = exits[0]?.at ?? 12, x = exits[0]?.side === "r" ? (solid[0]?.length ?? 0) * 32 - 64 : 64;
    await seed(page, (d) => { d.world.bosses = []; d.run = run(id, x, floor * 32); });
    await page.locator("#btn-start").click();
    await expect.poll(async () => (await state(page)).room).toBe(id);
    expect((await state(page)).missing, id).toEqual([]);
  }
});

for (const [debt, text] of [[1000, "400Cだけ立て替え"], [1400, "今回は姉御が持つ"]] as const) {
  test(`家賃が払えないとき、借金${debt}Cなら「${text}」と出て、上限を超えない`, async ({ page }) => {
    await page.setViewportSize({ width: 568, height: 320 });
    await seed(page, (d) => { d.day = 7; d.credits = 0; d.debt = debt; });
    await page.locator("#btn-start").click();
    await page.locator("#btn-go").click();
    await expect(page.locator("#go-rent")).toContainText(text);
    await expect(page.locator("#btn-depart")).toBeInViewport({ ratio: 0.99 });
    await page.locator("#btn-depart").click();
    expect((await state(page)).debt).toBe(1400);
  });
}

test("ごみ集積場の奥から、エリア2へ歩いて入れる。着いた昇降機から、次は直接出撃できる", async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 });
  await open(page);
  await seed(page, (d) => { d.skills = ["slide", "double_jump"]; d.world.bosses = ["BO-R1-A"]; d.world.flags["open:r1_yard"] = true; d.world.gates = ["r1_gate_b"]; d.run = run("r1_yard", 52 * 32); });
  await page.locator("#btn-start").click();
  await page.keyboard.down("KeyD");
  await expect.poll(async () => (await state(page)).room).toBe("r2_inlet");
  await expect(page.locator("#hud-toast")).toContainText("枯れた運河・旧給水区");
  await expect.poll(async () => (await state(page)).gates).toContain("r2_gate_a");
  await page.keyboard.up("KeyD");
  await page.locator("#btn-map").click();
  await expect(page.locator("#map-here")).toContainText("取水口");
  await seed(page, (d) => { d.run = null; d.world.gates = ["r1_gate_b", "r2_gate_a", "r2_gate_b"]; });
  await page.locator("#btn-start").click();
  await page.locator("#btn-go").click();
  for (const id of ["r1_gate_a", "r1_gate_b", "r2_gate_a", "r2_gate_b"]) await expect(page.locator(`#from-${id}`)).toBeInViewport({ ratio: 0.99 });
  await page.locator("#from-r2_gate_b").click();
  await page.locator("#btn-depart").click();
  expect((await state(page)).room).toBe("r2_spill");
});

test("放水路の先から、エリア3へ歩いて入れる。昇降機を見つけると、次は直接出撃できる", async ({ page }) => {
  await open(page);
  await seed(page, (d) => { d.skills = ["slide", "double_jump", "gas", "r2_pass"]; d.world.flags["open:r2_wall"] = true; d.run = run("r2_spill", 79 * 32); });
  await page.locator("#btn-start").click();
  await page.keyboard.down("KeyD");
  await expect.poll(async () => (await state(page)).room).toBe("r3_ramp");
  await expect(page.locator("#hud-toast")).toContainText("ツタの高架・物流倉庫跡");
  await page.keyboard.up("KeyD");
  await seed(page, (d) => { d.run = run("r3_dock", 31 * 32); });
  await page.locator("#btn-start").click();
  await expect.poll(async () => (await state(page)).gates).toContain("r3_gate_a");
});

test("カエリビトは近づくと襲ってくる。棚から空き缶を取って投げられる", async ({ page }) => {
  await open(page);
  await seed(page, (d) => { d.skills = ["slide", "double_jump"]; d.run = run("r3_nest", 8.5 * 32, 18 * 32); });
  await page.locator("#btn-start").click();
  await expect.poll(async () => (await state(page)).spot).toBe("shelf");
  expect((await state(page)).boss).toBe(null);
  await page.keyboard.press("KeyE");
  await expect.poll(async () => (await state(page)).holding).toBe("itm_can");
  await page.keyboard.down("KeyD");
  await expect.poll(async () => (await state(page)).boss, { timeout: 15000 }).toBe(1);
  await page.keyboard.up("KeyD");
  await expect.poll(async () => (await state(page)).sound.music).toBe(true);
  await page.keyboard.press("KeyE");
  await expect.poll(async () => (await state(page)).lure?.item).toBe("itm_can");
  const { missing, sound } = await state(page);
  expect([missing, sound.failed]).toEqual([[], 0]);
});

test("カエリビトとの戦いの途中で閉じても、床の抜けた下の階から続く。倒した後は箱が開けられる", async ({ page }) => {
  await open(page);
  await seed(page, (d) => { d.skills = ["slide", "double_jump"]; d.run = run("r3_nest", 41 * 32 + 16, 32 * 32); });
  await page.locator("#btn-start").click();
  await expect.poll(async () => (await state(page)).boss, { timeout: 15000 }).toBeLessThan(0.5);
  expect([(await state(page)).spot, (await state(page)).skills.includes("grapple")]).toEqual([null, false]);
  await seed(page, (d) => { d.skills = ["slide", "double_jump"]; d.world.bosses = ["BO-R3"]; d.run = run("r3_nest", 46 * 32 + 16, 32 * 32); });
  await page.locator("#btn-start").click();
  await expect.poll(async () => (await state(page)).spot).toBe("crate");
  expect((await state(page)).boss).toBe(null);
});

test("カエリビトを倒した後に遺物を見つけ、持ち帰らずに拠点で報告すると、地図で封鎖になる", async ({ page }) => {
  await open(page);
  await seed(page, (d) => { d.skills = ["slide", "double_jump"]; d.world.bosses = ["BO-R3"]; d.world.visitedRooms = ["r1_start", "r3_rack2", "r3_nest"]; d.run = run("r3_nest", 30 * 32 + 16, 32 * 32); });
  await page.locator("#btn-start").click();
  await expect.poll(async () => (await state(page)).spot).toBe("relic");
  await page.keyboard.press("KeyE");
  await expect(page.locator("#relic")).toContainText("触るな");
  await expect(page.locator("#btn-relic")).toBeInViewport({ ratio: 0.99 });
  await page.locator("#btn-relic").click();
  const after = await state(page);
  expect([after.bag, after.quests.active.map((q: { id: string; progress: number }) => [q.id, q.progress])]).toEqual([[], [["qst_relic", 1]]]);
  await page.keyboard.press("KeyE"); // 2度目は警告だけ
  await expect(page.locator("#hud-toast")).toContainText("立入禁止");
  await expect(page.locator("#relic")).toHaveCount(0);
  await page.locator("#btn-map").click();
  await expect(page.locator(".map-panel .legend")).toContainText("封鎖");
  await expect(page.locator(".map .sealed").first()).toBeAttached();
  // 拠点で報告する
  await seed(page, (d) => { d.quests = after.quests; });
  await page.locator("#btn-start").click();
  const before = (await state(page)).credits;
  await page.locator("#btn-quest").click();
  await expect(page.locator("#quest-qst_relic")).toContainText("遺物の報告");
  await page.locator("#btn-claim-qst_relic").click();
  await expect(page.locator("#quest-note")).toContainText("封鎖");
  const done = await state(page);
  expect([done.credits - before, done.trust, done.quests.done]).toEqual([1800, 1, ["qst_relic"]]);
});

test("ねぐらの箱でワイヤーを得て、折れた高架の向こうへ、フックを伝って渡れる", async ({ page }) => {
  await open(page);
  await seed(page, (d) => { d.skills = ["slide", "double_jump"]; d.world.bosses = ["BO-R3"]; d.run = run("r3_nest", 46 * 32 + 16, 32 * 32); });
  await page.locator("#btn-start").click();
  await expect.poll(async () => (await state(page)).spot).toBe("crate");
  await page.keyboard.press("KeyE");
  await expect(page.locator(".learned")).toContainText("巻き取りワイヤー");
  expect((await state(page)).skills).toContain("grapple");
  await seed(page, (d) => { d.skills = ["slide", "double_jump", "grapple"]; d.run = run("r3_via2", 36 * 32, 10 * 32); });
  await page.locator("#btn-start").click();
  await page.keyboard.down("KeyD");
  await page.evaluate(() => { // 画面の中から、一定の間隔でジャンプを押す
    let down = false;
    setInterval(() => { down = !down; window.dispatchEvent(new KeyboardEvent(down ? "keydown" : "keyup", { code: "Space", key: " ", bubbles: true })); }, 70);
  });
  // 折れた道の先は、高架の上からしかクレーンへ出られない
  await expect.poll(async () => (await state(page)).room, { timeout: 15000 }).toBe("r3_crane");
  await page.keyboard.up("KeyD");
});

test("荷物の画面で光り物を手に持ち、投げて、天井のカゲバリを引きつけられる", async ({ page }) => {
  await open(page);
  await seed(page, (d) => { d.skills = ["slide", "double_jump"]; d.run = run("r3_via1", 76 * 32 + 16, 18 * 32, { bag: ["itm_can", "use_bandage"] }); });
  await page.locator("#btn-start").click();
  await page.locator("#hud-bag").click();
  await page.locator("#slot-1").click();
  await expect(page.locator("#btn-hold")).toHaveCount(0); // 包帯は投げられない
  await page.locator("#slot-0").click();
  await page.locator("#btn-hold").click();
  expect((await state(page)).holding).toBe("itm_can");
  await expect(page.locator("#hud-near")).toContainText("投げる　空き缶（あと1）");
  await page.keyboard.press("KeyE");
  await expect.poll(async () => (await state(page)).lure?.item).toBe("itm_can");
  await expect.poll(async () => (await state(page)).sound.played["lurk.hiss"] ?? 0).toBeGreaterThan(0);
  const s = await state(page);
  expect([s.bag, s.holding, s.hp, s.missing]).toEqual([["use_bandage"], null, 100, []]);
  await expect(page.locator("#hud-near")).toBeHidden();
});

test("水門で水位が変わり、中断しても残る。次の出撃では元に戻る", async ({ page }) => {
  await open(page);
  await seed(page, (d) => { d.skills = ["slide", "double_jump"]; d.run = run("r2_sluice", 18 * 32 + 16); });
  await page.locator("#btn-start").click();
  await expect.poll(async () => (await state(page)).spot).toBe("valve");
  await expect(page.locator("#hud-near")).toContainText("水位を上げる");
  await page.keyboard.press("KeyE");
  await expect.poll(async () => (await state(page)).high).toBe(true);
  await expect(page.locator("#hud-near")).toContainText("水位を下げる");
  await page.reload();
  await page.locator("#btn-start").click();
  expect((await state(page)).high).toBe(true);
  await seed(page, (d) => { d.run = null; d.world.gates = ["r2_gate_a"]; });
  await page.locator("#btn-start").click();
  await page.locator("#btn-go").click();
  await page.locator("#from-r2_gate_a").click();
  await page.locator("#btn-depart").click();
  expect(await state(page)).toMatchObject({ room: "r2_inlet", high: false });
});

for (const [width, height] of [[844, 390], [568, 320]] as const) test(`高架水槽の弁を開けると水が落ち、底の箱から通行証が取れる。開けた記録は残る（${width}×${height}）`, async ({ page }) => {
  await page.setViewportSize({ width, height });
  await seed(page, (d) => { d.skills = ["slide", "double_jump"]; d.run = run("r2_tower", 18 * 32 + 16, 4 * 32); });
  await page.locator("#btn-start").click();
  await expect(page.locator("#hud-near")).toContainText("排水弁");
  await page.keyboard.press("KeyE");
  await expect.poll(async () => (await state(page)).opened).toContain("r2_tank");
  await page.keyboard.down("KeyD"); // 水槽へ。水が抜けるまでは浮いている
  await expect.poll(async () => (await state(page)).x, { timeout: 8000 }).toBeGreaterThan(26 * 32);
  await page.keyboard.up("KeyD");
  for (let i = 0; i < 60 && (await state(page)).spot !== "crate"; i++) { // 少しずつ寄せながら、水が抜けるのを待つ
    const { x } = await state(page);
    await page.keyboard.press(x < 31.5 * 32 ? "KeyD" : "KeyA", { delay: 60 });
    await page.waitForTimeout(150);
  }
  await expect.poll(async () => (await state(page)).spot, { timeout: 10_000 }).toBe("crate");
  await page.keyboard.press("KeyE");
  await expect.poll(async () => (await state(page)).skills).toContain("r2_pass");
  expect((await state(page)).sound.played["fall.on"]).toBeGreaterThan(0);
  await page.reload();
  await page.locator("#btn-start").click();
  expect(await state(page)).toMatchObject({ room: "r2_tower", missing: [] });
  expect((await state(page)).opened).toContain("r2_tank");
});

test("薬品庫では息の残りが出る。防毒フィルタを取ると出なくなる", async ({ page }) => {
  await open(page);
  await seed(page, (d) => { d.run = run("r2_chlor", 12 * 32); });
  await page.locator("#btn-start").click();
  await expect(page.locator("#hud-air")).toBeVisible();
  await expect.poll(async () => (await state(page)).breath).toBeLessThan(5);
  await seed(page, (d) => { d.run = run("r2_office", 20 * 32 + 16); });
  await page.locator("#btn-start").click();
  await expect.poll(async () => (await state(page)).spot).toBe("crate");
  await page.keyboard.press("KeyE");
  await expect(page.locator(".learned")).toContainText("防毒フィルタ");
  expect((await state(page)).skills).toContain("gas");
});

test("膝当てを手に入れると、指の操作で狭い通路を滑り抜けられる", async ({ page }) => {
  await seed(page, (d) => { d.run = { ...atCamp(144, [], 100)!, room: "r1_apt2", y: 736 }; });
  await start(page);
  await page.keyboard.press("e");
  await expect(page.locator("#screen")).toContainText("補強した膝当てを手に入れた");
  await page.locator("#btn-learned").click();
  expect((await state(page)).skills).toEqual(["slide"]);
  await expect(page.locator("#pad-use")).toBeHidden();
  await seed(page, (d) => { d.skills = ["slide"]; d.run = { ...atCamp(58 * 32, [], 100)!, room: "r1_tunnel", y: 18 * 32 }; });
  await start(page);
  const [x, y] = await centerOf(page, "#pad-dodge");
  await touch(page, "pointerdown", 1, 150, 250);
  await touch(page, "pointermove", 1, 200, 300);
  await expect.poll(async () => {
    await touch(page, "pointerdown", 2, x, y);
    await touch(page, "pointerup", 2, x, y);
    return (await state(page)).x / 32;
  }, { timeout: 10_000 }).toBeGreaterThan(72);
});

test("補助スラスターを手に入れると、画面のボタンだけで高い足場へ上がれる", async ({ page }) => {
  await seed(page, (d) => { d.skills = ["slide"]; d.run = { ...atCamp(50.5 * 32, [], 100)!, room: "r1_yard", y: 12 * 32 }; d.world.bosses = ["BO-R1-A"]; d.world.flags["open:r1_yard"] = true; });
  await start(page);
  await page.keyboard.press("e");
  await expect(page.locator("#screen")).toContainText("補助スラスターを手に入れた");
  await page.locator("#btn-learned").click();
  expect((await state(page)).skills).toEqual(["slide", "double_jump"]);
  await seed(page, (d) => { d.skills = ["slide", "double_jump"]; d.run = { ...atCamp(50.3 * 32, [], 100)!, room: "r1_under", y: 9 * 32, rooms: { r1_under: { dead: [0, 1, 2, 3, 4], drops: [] } } }; });
  await start(page);
  const [x, y] = await centerOf(page, "#pad-jump");
  const tap = async (): Promise<void> => { await touch(page, "pointerdown", 2, x, y); await page.waitForTimeout(300); await touch(page, "pointerup", 2, x, y); };
  await tap();
  await tap();
  await expect.poll(async () => (await state(page)).y).toBe(4 * 32);
  expect((await state(page)).sound.played.boost).toBeGreaterThan(0);
});

test("回収車を倒すと、奥の格子戸が開き、次の出撃でも残骸のまま", async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 });
  await seed(page, (d) => { d.run = { ...atCamp(18 * 32, [], 100)!, room: "r1_yard", y: 12 * 32, rooms: {} }; });
  await start(page);
  await expect(page.locator("#hud-boss")).toContainText("暴走した回収車");
  await expect(page.locator("#hud-boss")).toBeInViewport({ ratio: 1 });
  const gap = await page.evaluate(() => document.querySelector(".top.r")!.getBoundingClientRect().left - document.querySelector("#hud-boss")!.getBoundingClientRect().right);
  expect(gap).toBeGreaterThan(0);
  await page.keyboard.down("j");
  await expect.poll(async () => (await state(page)).sound.music, { timeout: 20_000 }).toBe(true); // ボス戦の曲
  await expect.poll(async () => (await state(page)).boss).toBeLessThan(1);
  await page.keyboard.up("j");
  await expect.poll(async () => (await state(page)).sound.played["truck.crash"] ?? 0, { timeout: 15_000 }).toBeGreaterThan(0);
  await seed(page, (d) => { d.run = { ...atCamp(41.5 * 32, [], 100)!, room: "r1_yard", y: 12 * 32, rooms: {} }; d.world.bosses = ["BO-R1-A"]; d.world.flags["open:r1_yard"] = true; });
  await start(page);
  expect(await state(page)).toMatchObject({ enemies: 0, boss: null, bosses: ["BO-R1-A"], opened: ["r1_yard"] });
  await expect(page.locator("#hud-boss")).toBeHidden();
  await page.keyboard.down("d");
  await expect.poll(async () => (await state(page)).x).toBeGreaterThan(45 * 32); // 開いた格子戸の奥へ入れる
  await page.keyboard.up("d");
});

for (const [width, height] of [[844, 390], [568, 320]] as const) {
  test(`スティックを倒さずに長押しすると、もう1丁に持ち替わり、開き直しても残る（${width}×${height}）`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await seed(page, (d) => {
      d.gear.g3 = { def: "wpn_sg_1", level: 0, rarity: 0, affixes: [], pity: 0, pending: null };
      d.equipment.weapon2 = "g3"; d.ammo = { hg: 50, sg: 15 }; d.run = { ...run("r1_start", 500)!, ammo: 12, ammo2: 3 };
    });
    await start(page);
    expect(await state(page)).toMatchObject({ gunArt: "W-HG-1", gun2: "W-SG-1", ammo: 12, ammo2: 3, reserve: 38 });
    await expect(page.locator("#hud-guns")).toHaveText("廃材拳銃 ⇄ 水道管散弾銃 3/12");
    await touch(page, "pointerdown", 1, 150, 200); // 倒した指では替わらない
    await touch(page, "pointermove", 1, 190, 200);
    await touch(page, "pointermove", 1, 150, 200);
    await page.waitForTimeout(900);
    await touch(page, "pointerup", 1, 150, 200);
    expect((await state(page)).gunArt).toBe("W-HG-1");
    await touch(page, "pointerdown", 1, 150, 200);
    await expect.poll(async () => (await state(page)).gunArt).toBe("W-SG-1");
    await expect(page.locator("#hud-toast")).toHaveText("水道管散弾銃に持ち替えた");
    await page.waitForTimeout(900); // 押し続けても、行ったり来たりしない
    await touch(page, "pointerup", 1, 150, 200);
    const now = { gunArt: "W-SG-1", gun2: "W-HG-1", ammo: 3, ammo2: 12, reserve: 12, rounds: { hg: 50, sg: 15 }, gun: { def: "wpn_sg_1" } };
    expect(await state(page)).toMatchObject(now);
    await page.keyboard.press("Escape");
    await expect(page.locator("#btn-resume")).toBeVisible();
    await page.reload();
    await start(page);
    expect(await state(page)).toMatchObject(now);
    await page.keyboard.press("f");
    await expect.poll(async () => (await state(page)).gunArt).toBe("W-HG-1");
  });
}

for (const [width, height] of [[844, 390], [568, 320]] as const) {
  test(`依頼を受け、探索で進め、拠点で報告して報酬を受け取る（${width}×${height}）`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const inside = async (id: string): Promise<void> => expect(page.locator(`#${id}`)).toBeInViewport({ ratio: 0.99 });
    await seed(page, (d) => { d.storage.stacks = { itm_copper: 3 }; d.quests.active = [{ id: "qst_wire", progress: 0, dueDay: 5 }, { id: "qst_cell", progress: 0, dueDay: 0 }, { id: "qst_dog", progress: 2, dueDay: 4 }]; });
    await page.locator("#btn-start").click();
    await inside("btn-go");
    await page.locator("#btn-quest").click();
    await expect(page.locator("#op-say")).toContainText("報告してくれ");
    await inside("btn-claim-qst_wire");
    await expect(page.locator("#btn-accept-qst_first")).toBeDisabled(); // 3件まで
    await page.locator("#btn-claim-qst_wire").click();
    await expect(page.locator("#quest-note")).toContainText("230Cを受け取った");
    await page.locator("#btn-accept-qst_first").click();
    expect(await state(page)).toMatchObject({ credits: 730, trust: 1, stored: {}, quests: { active: [{ id: "qst_cell" }, { id: "qst_dog" }, { id: "qst_first", progress: 0 }], done: [] } });
    await page.locator("#btn-abandon-qst_cell").click();
    expect((await state(page)).quests.active).toHaveLength(2);

    // 犬を倒して進み、広場に入って達成する。開き直しても進みは残る
    await seed(page, (d) => {
      d.quests.active = [{ id: "qst_first", progress: 0, dueDay: 0 }, { id: "qst_dog", progress: 3, dueDay: 4 }];
      d.run = { ...run("r1_street", 1000)!, rooms: { r1_street: { drops: [], dead: [1, 2] } } };
    });
    await start(page);
    await page.keyboard.down("j");
    await expect.poll(async () => (await state(page)).quests.active[1]?.progress, { timeout: 25_000 }).toBe(4);
    await page.keyboard.up("j");
    await expect(page.locator("#hud-toast")).toContainText("依頼「野犬の群れ」を達成");
    await seed(page, (d) => {
      d.quests.active = [{ id: "qst_first", progress: 0, dueDay: 0 }, { id: "qst_dog", progress: 4, dueDay: 4 }];
      d.run = { ...run("r1_street", 89 * 32)!, rooms: { r1_street: { drops: [], dead: [0, 1, 2] } } };
    });
    await start(page);
    await page.keyboard.down("d");
    await expect.poll(async () => (await state(page)).room, { timeout: 25_000 }).toBe("r1_plaza");
    await page.keyboard.up("d");
    await page.keyboard.press("Escape");
    await expect(page.locator("#pause-quests")).toContainText("試しの通信：達成");
    await inside("pause-quests");
    await page.reload();
    await start(page);
    expect((await state(page)).quests.active.map((q) => q.progress)).toEqual([1, 4]);
  });
}

test("屋上の道具箱から、ショットガンの設計図を取る", async ({ page }) => {
  await seed(page, (d) => { d.run = { ...atCamp(62.6 * 32, [], 100)!, room: "r1_roof", y: 9 * 32, rooms: { r1_roof: { dead: [0, 1, 2, 3], drops: [] } } }; });
  await start(page);
  await page.keyboard.press("e");
  await expect(page.locator("#screen")).toContainText("設計図：ショットガンを手に入れた");
  await page.locator("#btn-learned").click();
  expect((await state(page)).blueprints).toEqual(["key_bp_sg"]);
  expect((await state(page)).spot).toBeNull();
});

for (const [width, height] of [[844, 390], [568, 320]] as const) {
  test(`作業台でショットガンを組み立て、出撃して撃ち、簡易拠点で拳銃に戻せる（${width}×${height}）`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const edit = (d: SaveData): void => {
      d.credits = 900; d.blueprints = ["key_bp_sg"]; d.storage.stacks = { itm_faucet: 2, itm_screws: 2, itm_cord: 1 };
    };
    await seed(page, edit);
    await page.locator("#btn-start").click();
    await page.locator("#hub-fac_bench").click();
    await page.locator("#btn-build-wpn_sg_1").click();
    await expect(page.locator("#guns")).toContainText("手に持つ");
    await expect(page.locator("#guns")).toContainText("廃材拳銃（2丁目）");
    await expect(page.locator("#btn-build-wpn_sg_1")).toHaveCount(0);
    expect((await state(page)).gun?.def).toBe("wpn_sg_1");
    await expect(page.locator("#btn-craft-ammo-sg")).toHaveCount(1);
    await page.locator("#btn-back").click();
    await page.locator("#btn-shop").click();
    await page.locator("#tab-buy").click();
    await page.locator("#buy-ammo-sg").click();
    await expect(page.locator("#ammo-have-sg")).toHaveText("10/15発");
    for (const id of ["buy-ammo-hg", "buy-ammo-sg", "buy-ammo-max-sg"]) await expect(page.locator(`#${id}`)).toBeInViewport({ ratio: 0.99 });
    await page.locator("#btn-back").click();
    await depart(page);
    await page.keyboard.press("j");
    await expect.poll(async () => (await state(page)).shots).toBe(1);
    const now = await state(page);
    expect([now.ammo, now.reserve, now.gunArt]).toEqual([4, 5, "W-SG-1"]); // 組み立てで5発もらい、5発買った
    await expect(page.locator("#pad-reload")).toHaveText("4/5");
    await page.keyboard.press("r");
    await expect.poll(async () => (await state(page)).ammo, { timeout: 8000 }).toBe(5);
    expect((await state(page)).sound.played["shell.in"]).toBeGreaterThan(0);
    await seed(page, (d) => {
      edit(d); d.gear.g3 = { def: "wpn_sg_1", level: 0, rarity: 0, affixes: [], pity: 0, pending: null }; d.equipment.weapon = "g3"; d.ammo = { hg: 50, sg: 15 };
      d.world.camps = { r1_safe_a: { slots: 12, items: [] } }; d.run = atCamp(688, [], 100);
    });
    await start(page);
    await page.keyboard.press("e");
    await page.locator("#camp-gear").click();
    await page.locator("#gear-wpn_hg_1").click();
    await page.locator("#btn-camp-close").click();
    const back = await state(page);
    expect([back.gunArt, back.ammo, back.reserve]).toEqual(["W-HG-1", 12, 38]);
    expect([back.gun2, back.ammo2]).toEqual(["W-SG-1", 5]);
  });
}

for (const [width, height] of [[844, 390], [568, 320]] as const) {
  test(`+5の拳銃を作業台で改修拳銃に作り替え、持って出撃できる（${width}×${height}）`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const edit = (d: SaveData): void => {
      d.credits = 2000; d.facilities.fac_bench = 3; d.storage.stacks = { itm_board: 3, itm_wrench: 2, itm_chain: 2 };
      if (d.gear.g1) Object.assign(d.gear.g1, { level: 5, rarity: 1, affixes: [{ id: "afx_mag", value: 2 }] });
    };
    await seed(page, edit);
    await page.locator("#btn-start").click();
    await expect(page.locator("#hub-fac_bench")).toBeVisible();
    await expect(page.locator("#hub-fac_bench .new")).toHaveCount(1);
    await page.locator("#hub-fac_bench").click();
    await expect(page.locator("#evolve")).toContainText("威力 17 → 24");
    await page.locator("#btn-weapon").scrollIntoViewIfNeeded();
    await expect(page.locator("#btn-weapon")).toHaveText("改修拳銃に作り替える");
    await expect(page.locator("#btn-weapon")).toBeInViewport({ ratio: 0.99 });
    await page.locator("#btn-weapon").click();
    await expect(page.locator("#evolve")).toHaveCount(0);
    await expect(page.locator("#screen")).toContainText("改修拳銃 +0（威力 24）");
    expect((await state(page)).gun).toMatchObject({ def: "wpn_hg_2", level: 0, rarity: 1 });
    await page.locator("#btn-back").click();
    await depart(page);
    await page.keyboard.press("j");
    await expect.poll(async () => (await state(page)).shots).toBe(1);
    const now = await state(page);
    expect([now.gunArt, now.ammo, now.missing]).toEqual(["W-HG-2", 13, []]);
  });
}

for (const [width, height] of [[844, 390], [568, 320]] as const) {
  test(`補強作業服を仕立てると、姿が変わり、受ける傷が減る（${width}×${height}）`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await seed(page, (d) => { d.credits = 2000; d.storage.stacks = { itm_cloth: 6, itm_screws: 3, itm_chain: 1 }; });
    await page.locator("#btn-start").click();
    await page.locator("#btn-wear").click();
    await expect(page.locator("#armor-name")).toHaveText("ボロ作業服");
    await expect(page.locator("#btn-armor")).toBeInViewport({ ratio: 0.99 });
    await page.locator("#btn-armor").click();
    await expect(page.locator("#armor-name")).toHaveText("補強作業服 +0");
    await page.locator("#btn-armor").click();
    await expect(page.locator("#armor-name")).toHaveText("補強作業服 +1");
    await page.locator("#btn-back").click();
    await page.locator("#hub-fac_bench").click();
    await page.locator("#armor").scrollIntoViewIfNeeded();
    await expect(page.locator("#armor")).toContainText("受けるダメージ −17%");
    await page.locator("#btn-back").click();
    await page.locator("#btn-go").click();
    await page.locator("#btn-depart").click();
    await expect.poll(async () => (await state(page)).mode).toBe("play");
    expect(await state(page)).toMatchObject({ suit: "PL-A1", defense: 20, missing: [] });
  });
}

for (const [width, height] of [[844, 390], [568, 320]] as const) {
  test(`薬品庫の設計図で小銃を組み立て、撃って装填できる（${width}×${height}）`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await seed(page, (d) => {
      d.skills = ["slide", "double_jump", "gas"]; d.world.visitedRooms = ["r1_start", "r2_inlet"]; d.credits = 1500;
      d.storage.stacks = { itm_pump: 1, itm_hose: 2, itm_rotor: 1 }; d.run = run("r2_chlor", 34 * 32 + 16)!;
    });
    await start(page);
    await expect.poll(async () => (await state(page)).spot).toBe("crate");
    await page.keyboard.down("e");
    await expect.poll(async () => (await state(page)).blueprints, { timeout: 8000 }).toEqual(["key_bp_ar"]);
    await page.keyboard.up("e");
    await seed(page, (d) => { d.blueprints = ["key_bp_ar"]; d.credits = 1500; d.storage.stacks = { itm_pump: 1, itm_hose: 2, itm_rotor: 1 }; });
    await page.locator("#btn-start").click();
    await page.locator("#hub-fac_bench").click();
    await page.locator("#btn-build-wpn_ar_1").click();
    await expect(page.locator("#btn-craft-ammo-ar")).toHaveCount(1);
    await page.locator("#btn-back").click();
    await depart(page);
    await page.keyboard.down("j");
    await expect.poll(async () => (await state(page)).shots).toBeGreaterThan(4); // 押し続けるだけで続けて出る
    await page.keyboard.up("j");
    const now = await state(page);
    expect([now.gunArt, now.gun2, now.ammo + now.shots, now.missing]).toEqual(["W-AR-1", "W-HG-1", 30, []]);
    expect(now.sound.played["shot.auto"]).toBeGreaterThan(0);
  });

  test(`エリア3の装備：望遠猟銃を組み立てて遠くを撃ち、部屋の雨漏りを直し、リュックが半額になる（${width}×${height}）`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await seed(page, (d) => { d.skills = ["slide", "double_jump"]; d.world.visitedRooms = ["r1_start", "r2_inlet", "r3_ramp"]; d.credits = 100; d.equipment.bag = 4; d.run = run("r3_rack2", 22 * 32 + 16, 14 * 32)!; });
    await start(page);
    await expect.poll(async () => (await state(page)).spot).toBe("crate");
    await page.keyboard.down("e");
    await expect.poll(async () => (await state(page)).blueprints, { timeout: 8000 }).toEqual(["key_bagpart"]);
    await page.keyboard.up("e");
    await seed(page, (d) => {
      d.world.visitedRooms = ["r1_start", "r2_inlet", "r3_ramp"]; d.blueprints = ["key_bp_sr", "key_bagpart"]; d.credits = 9100; d.equipment.bag = 3;
      d.storage.stacks = { itm_frame: 2, itm_scanner: 1, itm_bearing: 1, itm_servo: 2, itm_liftcell: 2, itm_cable: 3 };
    });
    await page.locator("#btn-start").click();
    await page.locator("#btn-shop").click();
    await page.locator("#tab-gear").click();
    await expect(page.locator("#buy-bag")).toHaveText("1300C");
    await page.locator("#buy-bag").click();
    await page.locator("#tab-room").click();
    await page.locator("#btn-repair").click();
    await expect(page.locator("#room-now")).toContainText("済み");
    await page.locator("#btn-back").click();
    await page.locator("#hub-fac_bench").click();
    await page.locator("#btn-build-wpn_sr_1").click();
    await expect(page.locator("#hub-credits")).toHaveText("0C");
    await expect(page.locator("#btn-craft-ammo-sr")).toHaveCount(1);
    await page.locator("#btn-back").click();
    await depart(page);
    await page.keyboard.press("j");
    await expect.poll(async () => (await state(page)).shots).toBe(1);
    const now = await state(page);
    expect([now.gunArt, now.ammo, now.hpMax, now.missing]).toEqual(["W-SR-1", 3, 110, []]);
    expect(now.sound.played["shot.heavy"]).toBe(1);
  });

  test(`闇ブローカーが来た日に、未鑑定品を高く売り、裏の依頼を受ける（${width}×${height}）`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const edit = (d: SaveData): void => { d.day = 3; d.world.visitedRooms = ["r1_start", "r2_inlet"]; d.storage.stacks = { art_unknown_0: 2, itm_can: 1 }; d.credits = 100; };
    await seed(page, (d) => { edit(d); d.day = 2; });
    await page.locator("#btn-start").click();
    await expect(page.locator("#btn-go")).toBeVisible();
    await expect(page.locator("#hub-broker")).toHaveCount(0);
    await page.locator("#btn-quest").click();
    await expect(page.locator("#quest-visit")).toHaveText("闇ブローカーは、1日後に来ます");
    await seed(page, edit);
    await page.locator("#btn-start").click();
    await page.locator("#hub-broker").click();
    await expect(page.locator(".slots .slot")).toHaveCount(1); // 買わない品は並ばない
    await page.locator("#st-art_unknown_0").click();
    await expect(page.locator("#brk-price")).toContainText("75C");
    for (const id of ["brk-sell-one", "brk-sell-all", "btn-back"]) await expect(page.locator(`#${id}`)).toBeInViewport({ ratio: 0.99 });
    await page.locator("#brk-sell-all").click();
    expect((await state(page)).credits).toBe(250);
    await page.locator("#tab-backjob").click();
    await page.locator("#btn-accept-brk_chlor").click();
    await expect(page.locator("#btn-abandon-brk_chlor")).toBeVisible();
    await page.locator("#btn-back").click();
    await page.locator("#btn-quest").click();
    await expect(page.locator("#quest-brk_chlor")).toContainText("闇ブローカー");
  });

  test(`補強作業服を、軽装タクティカルに仕立て直す（${width}×${height}）`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await seed(page, (d) => {
      d.credits = 2500; d.world.visitedRooms = ["r1_start", "r2_inlet"]; d.storage.stacks = { bio_hide: 2, itm_cloth: 4, itm_hose: 1 };
      d.gear.g2 = { def: "arm_1", level: 5, rarity: 0, affixes: [], pity: 0, pending: null };
    });
    await page.locator("#btn-start").click();
    await page.locator("#btn-wear").click();
    await expect(page.locator("#btn-armor")).toBeInViewport({ ratio: 0.99 });
    await page.locator("#btn-armor").click();
    await expect(page.locator("#armor-name")).toHaveText("軽装タクティカル +0");
    await page.locator("#btn-back").click();
    await depart(page);
    expect(await state(page)).toMatchObject({ suit: "PL-A2", defense: 45, missing: [] });
  });
}

test("設備の段階が上がっても、札が上の帯に隠れず、どうしも重ならない", async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 });
  for (const stage of [0, 1, 2, 3]) {
    await seed(page, (d) => { // 強化できる印が付いた、いちばん幅の広い札で確かめる
      d.credits = 99999; d.day = 3; d.world.visitedRooms = ["r1_start", "r2_inlet"]; // 来客の札もある日
      for (const id of Object.keys(d.facilities)) d.facilities[id] = stage;
      for (const id of ["itm_screws", "itm_wrench", "itm_copper", "itm_chain", "itm_battery", "itm_board", "itm_cloth", "itm_faucet", "itm_umbrella", "itm_clock", "itm_lcd", "itm_cord", "itm_bulb"]) d.storage.stacks[id] = 20;
    });
    await page.locator("#btn-start").click();
    const found = await page.evaluate(() => {
      const box = (e: Element): DOMRect => e.getBoundingClientRect(), tags = [...document.querySelectorAll(".hub-tag")].map(box);
      const top = Math.max(...[...document.querySelectorAll(".hub-top")].map((e) => box(e).bottom));
      const hit = tags.some((a, i) => tags.slice(i + 1).some((b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom));
      return { n: tags.length, hit, clear: Math.min(...tags.map((r) => r.top)) >= top, inside: tags.every((r) => r.left >= 0 && r.right <= innerWidth) };
    });
    expect(found, `段階${stage}`).toEqual({ n: 9, hit: false, clear: true, inside: true });
  }
});

for (const [width, height] of [[844, 390], [568, 320]] as const) {
  test(`冷蔵庫の作り置きとシャワーが、次の出撃に効く（${width}×${height}）`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await seed(page, (d) => { d.credits = 2000; d.supplies = { food: 1, water: 1 }; d.storage.stacks = { itm_battery: 2, itm_copper: 1, itm_cord: 1 }; d.facilities.fac_shower = 1; });
    await page.locator("#btn-start").click();
    await page.locator("#hub-fac_fridge").click();
    await page.locator("#btn-upgrade").click();
    await expect(page.locator("#fridge-now")).toContainText("0/1食");
    await page.locator("#btn-back").click();
    await page.locator("#hub-fac_stove").click();
    await page.locator("#btn-cook-meal_fry").click();
    await expect(page.locator("#fac-result")).toContainText("作り置き1食");
    await page.locator("#btn-back").click();
    await page.locator("#btn-go").click();
    await page.locator("#btn-depart").click();
    await expect.poll(async () => (await state(page)).mode).toBe("play");
    expect(await state(page)).toMatchObject({ ate: "meal_fry", fridge: ["meal_fry"], staminaMax: 110, hpMax: 110 });

    // 次の日は、作り置きが食事になる。電気を止めるとシャワーは効かない
    await seed(page, (d) => { d.day = 2; d.facilities.fac_fridge = 1; d.facilities.fac_shower = 1; d.fridge = ["meal_fry"]; });
    await page.locator("#btn-start").click();
    await page.locator("#hub-fac_shower").click();
    await expect(page.locator("#shower-now")).toContainText("スタミナ +10");
    await page.locator("#btn-back").click();
    await page.locator("#btn-go").click();
    await expect(page.locator("#pay-food-fridge")).toHaveAttribute("aria-pressed", "true");
    for (const id of ["pay-food-free", "pay-power-free", "btn-back", "btn-depart"]) await expect(page.locator(`#${id}`)).toBeInViewport({ ratio: 0.99 });
    await page.locator("#pay-power-free").click();
    await page.locator("#btn-depart").click();
    await expect.poll(async () => (await state(page)).mode).toBe("play");
    expect(await state(page)).toMatchObject({ ate: "meal_fry", fridge: [], staminaMax: 100, hpMax: 110 });
  });
}

for (const [width, height] of [[956, 353], [844, 390], [640, 360], [568, 320]] as const) {
  test(`拠点のボタンがすべて画面に収まり、押せる（${width}×${height}）`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await seed(page, (d) => {
      d.day = 7; d.debt = 3000; d.arrears.power = true;
      d.pack = Array.from({ length: 12 }, () => "use_bandage");
      for (const id of ["itm_can", "itm_copper", "itm_battery", "itm_wrench", "itm_board", "itm_lcd", "itm_screws", "itm_umbrella", "itm_bulb", "itm_faucet", "itm_chain", "itm_clock", "itm_cord", "itm_purse", "itm_cloth", "rel_watch", "use_canfood"]) d.storage.stacks[id] = 12;
    });
    await page.locator("#btn-start").click();
    const seen = async (...ids: string[]): Promise<void> => { for (const id of ids) await expect(page.locator(`#${id}`)).toBeInViewport({ ratio: 0.99 }); };
    await seen("hub-fac_bed", "hub-fac_bench", "hub-fac_pc", "hub-fac_locker", "hub-fac_stove", "hub-fac_lab", "hub-fac_fridge", "hub-fac_shower", "btn-shop", "btn-quest", "btn-wear", "btn-store", "btn-go", "btn-title");
    for (const id of ["fac_bed", "fac_bench", "fac_pc", "fac_locker", "fac_stove", "fac_lab", "fac_fridge", "fac_shower"]) {
      await page.locator(`#hub-${id}`).click(); // 札どうしが重なっていると、別の画面が開く
      await seen("btn-upgrade", "btn-back");
      if (id === "fac_bench") {
        await seen("btn-weapon");
        if (height > 340) await seen("btn-craft-ammo-hg");
      }
      await page.locator("#btn-back").click();
    }
    await page.locator("#btn-shop").click();
    await seen("btn-sell-spare", "btn-back");
    await page.locator("#st-itm_can").click();
    await page.locator("#btn-sell-one").click();
    expect((await state(page)).stored.itm_can).toBe(11);
    await page.locator("#st-use_canfood").click();
    await seen("btn-sell-one", "sell-supply");
    await expect(page.locator("#btn-sell-all")).toHaveCount(0); // 拠点で使う食料は、まとめて売れない
    await page.locator("#btn-sell-spare").click();
    expect((await state(page)).stored.use_canfood).toBe(12);
    await page.locator("#tab-buy").click();
    await seen("buy-ammo-hg", "buy-ammo-max-hg", "btn-back");
    await page.locator("#tab-gear").click();
    await seen("buy-bag", "btn-back");
    await page.locator("#buy-pouch").scrollIntoViewIfNeeded();
    await seen("buy-pouch");
    await page.locator("#gear-mel_hammer").scrollIntoViewIfNeeded();
    await seen("gear-mel_hammer");
    await page.locator("#tab-repay").click();
    await seen("repay-100", "repay-all", "btn-back");
    await page.locator("#btn-back").click();
    await page.locator("#btn-store").click();
    await page.locator("#st-use_canfood").click();
    await seen("btn-pack", "btn-stock");
    await page.locator("#btn-back").click();
    await page.locator("#btn-go").click();
    await seen("btn-depart", "btn-back", "pay-food-free", "pay-power-free", "go-rent");
  });
}

for (const [width, height] of [[844, 390], [568, 320]] as const) {
  test(`姉御の立て替えを、一部でも全額でも返せる（${width}×${height}）`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await seed(page, (d) => { d.credits = 800; d.debt = 700; });
    await page.locator("#btn-start").click();
    await page.locator("#btn-shop").click();
    await page.locator("#tab-repay").click();
    for (const id of ["repay-100", "repay-all", "btn-back"]) await expect(page.locator(`#${id}`)).toBeInViewport({ ratio: 0.99 });
    await page.locator("#repay-100").click();
    expect(await state(page)).toMatchObject({ credits: 700, debt: 600 });
    await page.locator("#repay-all").click();
    expect(await state(page)).toMatchObject({ credits: 100, debt: 0 });
    await expect(page.locator("#hub-debt")).toHaveCount(0);
    await page.locator("#tab-sell").click();
    await expect(page.locator("#tab-repay")).toHaveCount(0);
    await page.reload();
    await page.waitForSelector("#btn-start");
    expect(await state(page)).toMatchObject({ credits: 100, debt: 0 });
  });
}

test("リュックを買うと枠が増え、出撃と再読み込みのあとも残る", async ({ page }) => {
  await open(page);
  await seed(page, (d) => { d.credits = 1000; });
  await page.locator("#btn-start").click();
  await page.locator("#btn-shop").click();
  await page.locator("#tab-gear").click();
  await page.locator("#buy-bag").click();
  await page.locator("#buy-bag").click();
  await expect(page.locator("#buy-bag")).toBeDisabled();
  expect((await state(page)).credits).toBe(0);
  await page.locator("#btn-back").click();
  await depart(page);
  await expect(page.locator("#hud-bag")).toHaveText("0/20");
  await page.reload();
  await expect(page.locator("#btn-start")).toBeVisible({ timeout: 30_000 });
  await start(page);
  await expect(page.locator("#hud-bag")).toHaveText("0/20");
});

test("品を拾い、荷物の画面で見て、置ける。開き直しても残る", async ({ page }) => {
  await open(page);
  await start(page);
  await expect(page.locator("#pad-use")).toBeHidden();
  await page.keyboard.down("d");
  await page.waitForFunction(() => (window as unknown as { kyokaigai: { state: { near: string | null } } }).kyokaigai.state.near !== null); // 通り過ぎないよう、毎フレーム見る
  await page.keyboard.up("d");
  await expect(page.locator("#hud-near")).toBeVisible();
  const [ux, uy] = await centerOf(page, "#pad-use"); // 手のボタンを2秒押し続けて拾う
  await touch(page, "pointerdown", 1, ux, uy);
  await page.waitForTimeout(700);
  await touch(page, "pointerup", 1, ux, uy);
  expect((await state(page)).bag).toHaveLength(0); // 軽く押しただけでは拾えない
  await touch(page, "pointerdown", 1, ux, uy);
  await expect(page.locator("#pad-use")).toHaveClass(/holding/);
  await expect.poll(async () => (await state(page)).bag.length, { intervals: [50], timeout: 15_000 }).toBe(1);
  await touch(page, "pointerup", 1, ux, uy);
  await expect(page.locator("#hud-bag")).toHaveText("1/12");
  const drops = (await state(page)).drops;
  await page.locator("#btn-bag").click();
  expect((await state(page)).mode).toBe("bag");
  await page.locator("#slot-0").click();
  await expect(page.locator("#bag-name")).not.toBeEmpty();
  await page.locator("#btn-bag-close").click();
  await page.reload();
  await expect(page.locator("#btn-start")).toBeVisible({ timeout: 30_000 });
  await start(page);
  expect([(await state(page)).bag.length, (await state(page)).drops]).toEqual([1, drops]);
  await page.keyboard.press("i");
  await page.locator("#slot-0").click();
  await page.locator("#btn-drop").click();
  await page.locator("#btn-bag-close").click();
  expect([(await state(page)).bag.length, (await state(page)).drops]).toEqual([0, drops + 1]);
});

for (const [width, height] of [[844, 390], [568, 320]] as const) {
  test(`満杯で拾うと入れ替えになり、品の数は変わらない（${width}×${height}）`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const data = newSave(1);
    data.run = { room: "r1_start", x: 200, y: 384, hp: 60, ammo: 12, ammo2: 0, bag: Array.from({ length: 12 }, () => "itm_can"), rooms: { r1_start: { drops: [{ item: "rel_camera", x: 200, y: 384 }], dead: [] } }, hungry: false, thirsty: false, meal: "", rested: false };
    const text = encode(data, { appVersion: "test", savedAt: "2026-12-31T00:00:00Z", seq: 1 });
    await page.addInitScript((v) => localStorage.setItem("kyokaigai:auto:a", v), text);
    await open(page);
    await start(page);
    await page.keyboard.down("e");
    await expect(page.locator("#slot-11")).toBeVisible({ timeout: 15_000 });
    await page.keyboard.up("e");
    await page.locator("#slot-11").click();
    await expect(page.locator("#btn-swap")).toBeInViewport({ ratio: 1 });
    await expect(page.locator("#btn-bag-close")).toBeInViewport({ ratio: 1 });
    await page.locator("#btn-swap").click();
    const s = await state(page);
    expect([s.mode, s.bag.length, s.bag[11], s.drops]).toEqual(["play", 12, "rel_camera", 1]);
  });
}

test("縦向きでは止まり、横に戻すと再開できる。押しっぱなしも残らない", async ({ page }) => {
  await open(page);
  await start(page);
  await page.keyboard.down("d");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator("#rotate")).toBeVisible();
  expect((await state(page)).mode).toBe("pause");
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.locator("#rotate")).toBeHidden();
  await page.locator("#btn-resume").click();
  const a = await state(page);
  await page.waitForTimeout(300);
  expect(Math.abs((await state(page)).x - a.x)).toBeLessThan(5);
  await page.keyboard.up("d");
});

for (const [width, height] of [[844, 390], [956, 353], [640, 360], [568, 320]] as const) {
  test(`${width}×${height}で画面がはみ出さない`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page);
    const size = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight]);
    expect(size).toEqual([width, height]);
    await start(page);
    for (const id of ["jump", "fire", "dodge", "reload", "heal", "swap"]) {
      const b = await page.locator(`#pad-${id}`).boundingBox();
      expect(b && b.x + b.width <= width && b.y + b.height <= height && b.y >= 0).toBe(true);
    }
  });
}

test("触れると音が出る。歩く、撃つで録音が鳴り、音量は開き直しても残る", async ({ page }) => {
  await open(page);
  await expect.poll(async () => (await state(page)).sound.loaded, { timeout: 20_000 }).toBeGreaterThan(120);
  expect((await state(page)).sound.failed).toBe(0);
  await page.locator("#btn-sound").click();
  await expect.poll(async () => (await state(page)).sound.state).toBe("running");
  await page.locator("#vol-amb").fill("30");
  await page.locator("#btn-sound-close").click();
  await start(page);
  await page.keyboard.down("d");
  await expect.poll(async () => (await state(page)).sound.played["step.stone"] ?? 0).toBeGreaterThan(1);
  await page.keyboard.up("d");
  await page.keyboard.down("j");
  await expect.poll(async () => (await state(page)).sound.played["shot"] ?? 0).toBeGreaterThan(1);
  await page.keyboard.up("j");
  expect((await state(page)).sound.played["casing"]).toBeGreaterThan(1);
  expect((await state(page)).sound).toMatchObject({ music: false }); // ボス戦のほかでは、曲を鳴らさない
  await page.reload();
  await page.locator("#btn-sound").click();
  await expect(page.locator("#vol-amb")).toHaveValue("30");
  await expect(page.locator("#vol-sfx")).toHaveValue("80");
  await page.setViewportSize({ width: 568, height: 320 });
  for (const id of ["vol-sfx", "vol-bgm", "btn-sound-close"]) await expect(page.locator(`#${id}`)).toBeInViewport({ ratio: 0.99 });
});

for (const [width, height] of [[844, 390], [568, 320]] as const) {
  test(`拳銃を再構築し、見比べて選べる。開き直しても結果は変わらない（${width}×${height}）`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await seed(page, (d) => {
      d.gear.g1 = { def: "wpn_hg_1", level: 2, rarity: 1, affixes: [{ id: "afx_mag", value: 2 }], pity: 0, pending: null };
      d.storage.stacks = { itm_can: 4, itm_umbrella: 3, rel_camera: 3, rel_watch: 2 };
    });
    const seen = async (...ids: string[]): Promise<void> => { for (const id of ids) await expect(page.locator(`#${id}`)).toBeInViewport({ ratio: 0.99 }); };
    await page.locator("#btn-start").click();
    await page.locator("#hub-fac_bench").click();
    await page.locator("#btn-forge").scrollIntoViewIfNeeded();
    await page.locator("#btn-forge").click();
    await seen("btn-reforge", "btn-fill", "put-4", "odds", "btn-back");
    await expect(page.locator("#btn-reforge")).toBeDisabled();
    await page.locator("#mat-rel_camera").click();
    await page.locator("#mat-rel_camera").click();
    await page.locator("#put-1").click(); // 入れすぎた分は戻せる
    await page.locator("#btn-fill").click();
    await expect(page.locator("#odds")).toContainText("70%");
    await page.locator("#btn-reforge").click();
    await seen("btn-keep", "btn-adopt", "btn-back");
    const s = await state(page);
    expect(Object.values(s.stored).reduce((a, b) => a + b, 0)).toBe(7);
    expect(s.gun).toMatchObject({ rarity: 1, affixes: [{ id: "afx_mag", value: 2 }] });
    expect(s.gun.pending).not.toBeNull();
    await page.reload();
    await page.locator("#btn-start").click();
    expect((await state(page)).gun).toEqual(s.gun);
    await page.locator("#hub-fac_bench").click();
    await page.locator("#btn-forge").scrollIntoViewIfNeeded();
    await page.locator("#btn-forge").click();
    await page.locator("#btn-keep").click();
    expect((await state(page)).gun).toEqual({ ...s.gun, pending: null });
    for (let i = 0; i < 3; i++) await page.locator("#mat-rel_camera, #mat-rel_watch").locator("visible=true").last().click({ timeout: 2000 }).catch(() => undefined);
    await page.locator("#btn-fill").click();
    await page.locator("#btn-reforge").click();
    const got = (await state(page)).gun.pending;
    await page.locator("#btn-adopt").click();
    expect((await state(page)).gun).toMatchObject({ ...got, pending: null, level: 2 });
    await page.locator("#btn-back").click();
    await page.locator("#btn-back").click();
    await depart(page);
    expect((await state(page)).ammo).toBe((await state(page)).magazine);
  });
}

test("エリア2：書き置きを読む。読んだ紙は、開き直しても出てこない", async ({ page }) => {
  await seed(page, (d) => { d.skills = ["slide", "double_jump"]; d.world.visitedRooms = ["r1_start", "r2_inlet"]; d.run = run("r2_office", 31 * 32 + 16, 384, { rooms: { r2_office: { drops: [], dead: [] } } }); });
  await start(page);
  await page.keyboard.press("KeyE");
  await expect(page.locator("#memo")).toContainText("澄んだ");
  await page.locator("#btn-memo-close").click();
  await expect(page.locator("#memo")).toHaveCount(0);
  await expect.poll(async () => (await state(page)).spot).toBe(null); // 2度は出ない
  await page.reload();
  await start(page);
  expect((await state(page)).spot).toBe(null);
});

test("入れ替えの画面：説明の長い品どうしでも、ボタンが画面に収まる", async ({ page }) => {
  await open(page);
  await seed(page, (d) => { d.world.visitedRooms = ["r1_start", "r2_inlet", "r3_ramp"]; d.run = run("r3_ramp", 656, 384, { bag: Array(12).fill("bio_moss"), rooms: { r3_ramp: { drops: [{ item: "bio_moss", x: 656, y: 384 }], dead: [] } } }); });
  await page.locator("#btn-start").click();
  await page.keyboard.down("KeyE");
  await expect(page.locator("#btn-bag-close")).toBeVisible();
  await page.keyboard.up("KeyE");
  await page.locator("#slot-9").click();
  for (const id of ["#btn-swap", "#btn-bag-close"]) await expect(page.locator(id)).toBeInViewport({ ratio: 1 });
});

test("エリア3：管制室の書き置きを読み、小包を解析機で開け、根を煮込みにできる", async ({ page }) => {
  await open(page);
  await seed(page, (d) => { d.skills = ["slide", "double_jump"]; d.world.visitedRooms = ["r1_start", "r2_inlet", "r3_ramp"]; d.run = run("r3_ctrl", 24 * 32 + 16, 12 * 32, { rooms: { r3_ctrl: { drops: [], dead: [] } } }); });
  await page.locator("#btn-start").click();
  await page.keyboard.press("KeyE");
  await expect(page.locator("#memo")).toContainText("仕分け機は文句を言わない");
  await page.locator("#btn-memo-close").click();
  await seed(page, (d) => { d.world.visitedRooms = ["r1_start", "r2_inlet", "r3_ramp"]; d.facilities.fac_lab = 1; d.storage.stacks = { itm_parcel: 1, bio_root: 1, bio_clam: 1, bio_water: 1, itm_frame: 5 }; });
  await page.locator("#btn-start").click();
  await page.locator("#hub-fac_lab").click();
  await page.locator("#btn-scan-itm_parcel").click();
  await expect(page.locator("#fac-result")).toBeVisible();
  expect((await state(page)).stored.itm_parcel ?? 0).toBe(0);
  await page.locator("#btn-back").click();
  await page.locator("#hub-fac_stove").click();
  await page.locator("#btn-cook-meal_root").click();
  await expect(page.locator("#fac-result")).toContainText("根と貝の煮込み");
  await page.locator("#btn-back").click();
  await depart(page);
  expect(await state(page)).toMatchObject({ mode: "play", ate: "meal_root", hpMax: 130, missing: [] });
});

test("エリア2：採れた物を料理に使い、作る予定の部品は「まとめて売る」で残る", async ({ page }) => {
  await seed(page, (d) => { d.world.visitedRooms = ["r1_start", "r2_inlet"]; d.world.flags["note:water_1"] = true; d.storage.stacks = { bio_birdmeat: 1, itm_tablet: 1, itm_pump: 2 }; });
  await page.locator("#btn-start").click();
  await page.locator("#btn-shop").click();
  await page.locator("#btn-sell-spare").click();
  expect((await state(page)).stored).toMatchObject({ itm_pump: 1, bio_birdmeat: 1 });
  await page.locator("#btn-back").click();
  await page.locator("#hub-fac_pc").click();
  await page.locator("#btn-notes").click();
  await expect(page.locator("#memo")).toContainText("検針");
  await page.locator("#btn-memo-close").click();
  await page.locator("#btn-back").click();
  await page.locator("#hub-fac_stove").click();
  await page.locator("#btn-cook-meal_skewer").click();
  await page.locator("#btn-back").click();
  await depart(page);
  expect(await state(page)).toMatchObject({ mode: "play", ate: "meal_skewer", hpMax: 120 });
});
