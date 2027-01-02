import { expect, test, type Page } from "@playwright/test";

const transparent = [0, 0, 0, 0];
const white = [255, 255, 255, 255];

async function pixel(page: Page, x: number, y: number) {
  return page.locator("#art").evaluate(
    (canvas: HTMLCanvasElement, [x, y]) => {
      return Array.from(canvas.getContext("2d")!.getImageData(x, y, 1, 1).data);
    },
    [x, y],
  );
}

async function newImage(page: Page) {
  await page.getByRole("button", { name: "ファイル" }).click();
  await page.getByRole("button", { name: "新規作成" }).click();
  await page.getByLabel("幅").fill("64");
  await page.getByLabel("高さ").fill("48");
  await page.getByRole("button", { name: "適用" }).click();
}

test.beforeEach(async ({ page }) => {
  await page.goto("./");
  await newImage(page);
  await page.getByRole("button", { name: "#ffffff" }).click();
});

test("鉛筆は1画素だけ描き、元に戻した後に別の編集をするとやり直せない", async ({ page }) => {
  await page.keyboard.press("p");
  await page.locator("#paper").click({ position: { x: 10, y: 10 }, force: true });
  expect(await pixel(page, 10, 10)).toEqual(white);
  expect(await pixel(page, 11, 10)).toEqual(transparent);
  await page.keyboard.press("Control+z");
  expect(await pixel(page, 10, 10)).toEqual(transparent);
  await page.keyboard.press("Control+y");
  expect(await pixel(page, 10, 10)).toEqual(white);
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Backspace");
  await expect(page.getByRole("button", { name: "やり直し" })).toBeDisabled();
  expect(await pixel(page, 11, 10)).toEqual(white);
});

test("余白からの選択は画像内に収まり、切り抜きを元に戻せる", async ({ page }) => {
  const box = await page.locator("#art").boundingBox();
  if (!box) throw new Error("Canvas is not visible");
  await page.keyboard.press("s");
  await page.mouse.move(box.x - 5, box.y - 10);
  await page.mouse.down();
  await page.mouse.move(box.x + 20, box.y + 15);
  await page.mouse.up();
  await page.keyboard.press("Backspace");
  expect(await pixel(page, 19, 14)).toEqual(white);
  expect(await pixel(page, 20, 14)).toEqual(transparent);
  expect(await pixel(page, 19, 15)).toEqual(transparent);
  await page.keyboard.press("Control+Shift+x");
  await expect(page.locator("#dims")).toHaveText("20 × 15 px");
  await page.keyboard.press("Control+z");
  await expect(page.locator("#dims")).toHaveText("64 × 48 px");
  expect(await pixel(page, 19, 14)).toEqual(white);
});

test("レイヤーの表示と順序を変えると合成結果が変わる", async ({ page }) => {
  await page.keyboard.press("Backspace");
  await page.getByRole("button", { name: "新規レイヤー" }).click();
  await page.getByRole("button", { name: "#101019" }).click();
  await page.keyboard.press("Backspace");
  const dark = [16, 16, 25, 255];
  expect(await pixel(page, 0, 0)).toEqual(dark);
  const toggle = page.getByRole("button", { name: "表示切替" }).first();
  await toggle.click();
  expect(await pixel(page, 0, 0)).toEqual(white);
  await toggle.click();
  await page.getByRole("button", { name: "下へ", exact: true }).click();
  expect(await pixel(page, 0, 0)).toEqual(white);
  await page.keyboard.press("Control+z");
  expect(await pixel(page, 0, 0)).toEqual(dark);
});

test("プロジェクトを開き直しても非表示レイヤーの画素と不透明度が残る", async ({
  page,
}, testInfo) => {
  await page.getByRole("button", { name: "新規レイヤー" }).click();
  await page.keyboard.press("Backspace");
  await page.getByLabel("レイヤーの不透明度").press("ArrowLeft");
  const toggle = page.getByRole("button", { name: "表示切替" }).first();
  await toggle.click();
  await page.getByRole("button", { name: "ファイル" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "プロジェクトを保存" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/\.pwaint$/);
  const path = testInfo.outputPath(file.suggestedFilename());
  await file.saveAs(path);
  await newImage(page);
  await page.locator("#file").setInputFiles(path);
  await expect(page.locator("#layers")).toContainText("レイヤー 2");
  expect(await pixel(page, 0, 0)).toEqual(transparent);
  await expect(page.getByLabel("レイヤーの不透明度")).toHaveValue("99");
  await toggle.click();
  expect(await pixel(page, 0, 0)).toEqual([255, 255, 255, 252]);
});

test("破損したプロジェクトを開いても編集中の画像を失わない", async ({ page }) => {
  await page.keyboard.press("Backspace");
  await page.locator("#file").setInputFiles({
    name: "broken.pwaint",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ W: 1, H: 1, idx: 0, layers: [{ c: "invalid" }] })),
  });
  await expect(page.locator("#toast")).toHaveText("画像を読み込めませんでした");
  await expect(page.locator("#dims")).toHaveText("64 × 48 px");
  expect(await pixel(page, 63, 47)).toEqual(white);
});
