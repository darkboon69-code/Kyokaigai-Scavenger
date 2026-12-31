import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

const URL_ = pathToFileURL("dist/index.html").href;
interface State { mode: string; x: number; y: number; grounded: boolean; crouching: boolean; shots: number; boots: number; credits: number; bootMs: number; hp: number; ammo: number; kills: number; enemies: number }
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

test("敵を倒せて、倒れたらやり直せる", async ({ page }) => {
  test.setTimeout(90_000);
  await open(page);
  await start(page);
  const all = (await state(page)).enemies;
  await page.keyboard.down("d");
  await page.keyboard.down("j");
  await expect.poll(async () => {
    await page.keyboard.press("Space", { delay: 250 }); // 段差を越えながら進む
    return (await state(page)).kills;
  }, { timeout: 20_000 }).toBeGreaterThan(0);
  await page.keyboard.up("j");
  // 撃たずに敵のいる先へ進み続けると、やがて倒れる
  await expect.poll(async () => {
    await page.keyboard.press("Space", { delay: 250 });
    return page.locator("#btn-retry").isVisible();
  }, { timeout: 45_000 }).toBe(true);
  await page.keyboard.up("d");
  await page.locator("#btn-retry").click();
  const s = await state(page);
  expect([s.mode, s.hp, s.enemies]).toEqual(["play", 100, all]);
  await page.waitForTimeout(500);
  expect((await state(page)).mode).toBe("play");
});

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

for (const [width, height] of [[844, 390], [640, 360], [568, 320]] as const) {
  test(`${width}×${height}で画面がはみ出さない`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page);
    const size = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight]);
    expect(size).toEqual([width, height]);
    await start(page);
    for (const id of ["jump", "fire", "dodge", "reload"]) {
      const b = await page.locator(`#pad-${id}`).boundingBox();
      expect(b && b.x + b.width <= width && b.y + b.height <= height && b.y >= 0).toBe(true);
    }
  });
}
