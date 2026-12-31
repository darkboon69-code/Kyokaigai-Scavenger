import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { encode } from "../../src/core/save/codec";
import { newSave } from "../../src/core/save/schema";

const URL_ = pathToFileURL("dist/index.html").href;
interface State { mode: string; x: number; y: number; grounded: boolean; crouching: boolean; shots: number; boots: number; credits: number; bootMs: number; hp: number; ammo: number; kills: number; enemies: number; bag: string[]; drops: number; near: string | null; day: number; stored: Record<string, number> }
const state = (page: Page): Promise<State> => page.evaluate(() => (window as unknown as { kyokaigai: { state: State } }).kyokaigai.state);
const open = async (page: Page): Promise<void> => {
  await page.goto(URL_);
  await expect(page.locator("#btn-start")).toBeVisible({ timeout: 30_000 });
};
const start = async (page: Page): Promise<void> => {
  await page.locator("#btn-start").click();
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
  await expect.poll(async () => (await state(page)).x).toBeGreaterThan(300);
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
  data.run = { room: "test_p0", x: 1700, y: 384, hp: 8, ammo: 12, bag: ["itm_can", "itm_copper"], drops: [] };
  const text = encode(data, { appVersion: "test", savedAt: "2026-12-31T00:00:00Z", seq: 1 });
  await page.addInitScript((v) => localStorage.setItem("kyokaigai:auto:a", v), text);
  await open(page);
  const all = (await state(page)).enemies;
  await start(page);
  await expect(page.locator("#btn-retry")).toBeVisible({ timeout: 20_000 }); // 野犬の前に立ち続ける
  expect((await state(page)).day).toBe(2);
  await expect(page.locator("#screen")).toContainText("荷物2個（60C分）");
  await page.locator("#btn-retry").click();
  const s = await state(page);
  expect([s.mode, s.hp, s.enemies, s.bag]).toEqual(["play", 100, all, []]);
  await page.waitForTimeout(500);
  expect((await state(page)).mode).toBe("play");
});

test("昇降機から帰還すると、荷物が倉庫に入り、次の日になる", async ({ page }) => {
  const data = newSave(1);
  data.run = { room: "test_p0", x: 2410, y: 384, hp: 70, ammo: 12, bag: ["itm_can", "itm_can", "rel_plush"], drops: [] };
  const text = encode(data, { appVersion: "test", savedAt: "2026-12-31T00:00:00Z", seq: 1 });
  await open(page);
  // 開くたびに仕込むと帰還後の保存を上書きするので、最初に1度だけ置き換えて開き直す
  await page.evaluate((v) => { localStorage.clear(); localStorage.setItem("kyokaigai:auto:a", v); }, text);
  await page.reload();
  await expect(page.locator("#btn-start")).toBeVisible({ timeout: 30_000 });
  await start(page);
  const [x, y] = await centerOf(page, "#pad-use");
  await touch(page, "pointerdown", 1, x, y);
  await touch(page, "pointerup", 1, x, y);
  await expect(page.locator("#btn-next")).toBeVisible();
  await expect(page.locator("#screen")).toContainText("3個を倉庫に入れました");
  const kept = { day: 2, stored: { itm_can: 2, rel_plush: 1 }, bag: [] };
  expect(await state(page)).toMatchObject(kept);
  await page.reload(); // 途中で閉じても、品は二重にも失われもしない
  await start(page);
  expect(await state(page)).toMatchObject({ ...kept, hp: 100 });
});

test("品を拾い、荷物の画面で見て、置ける。開き直しても残る", async ({ page }) => {
  await open(page);
  await start(page);
  await expect(page.locator("#pad-use")).toBeHidden();
  await page.keyboard.down("d");
  await expect.poll(async () => (await state(page)).near).not.toBeNull();
  await page.keyboard.up("d");
  await expect(page.locator("#hud-near")).toBeVisible();
  const [x, y] = await centerOf(page, "#pad-use");
  await touch(page, "pointerdown", 1, x, y);
  await touch(page, "pointerup", 1, x, y);
  await expect.poll(async () => (await state(page)).bag.length).toBe(1);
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
    data.run = { room: "test_p0", x: 200, y: 384, hp: 60, ammo: 12, bag: Array.from({ length: 12 }, () => "itm_can"), drops: [{ item: "rel_camera", x: 200, y: 384 }] };
    const text = encode(data, { appVersion: "test", savedAt: "2026-12-31T00:00:00Z", seq: 1 });
    await page.addInitScript((v) => localStorage.setItem("kyokaigai:auto:a", v), text);
    await open(page);
    await start(page);
    await page.keyboard.press("e");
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
    for (const id of ["jump", "fire", "dodge", "reload", "heal"]) {
      const b = await page.locator(`#pad-${id}`).boundingBox();
      expect(b && b.x + b.width <= width && b.y + b.height <= height && b.y >= 0).toBe(true);
    }
  });
}
