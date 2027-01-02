import { expect, test, type Page } from "@playwright/test";

// Only the OS handoff is simulated. Reads and writes use Chromium's private filesystem.
async function launch(page: Page, name: string, type: string, picker = false) {
  await page.addInitScript(
    ({ name, type, picker }) => {
      async function prepare() {
        const root = await navigator.storage.getDirectory();
        const handle = await root.getFileHandle(name, { create: true });
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 8;
        const image = canvas.toDataURL(type);
        const stream = await handle.createWritable();
        await stream.write(
          name.endsWith(".paintproj")
            ? JSON.stringify({
                W: 8,
                H: 8,
                idx: 0,
                layers: [{ name: "原画", visible: true, opacity: 80, c: image }],
              })
            : await (await fetch(image)).blob(),
        );
        await stream.close();
        return handle;
      }
      if (picker) {
        Object.defineProperty(window, "showOpenFilePicker", {
          value: async () => [await prepare()],
        });
        return;
      }
      Object.defineProperty(window, "launchQueue", {
        value: {
          setConsumer(consume: (params: { files: FileSystemFileHandle[] }) => void) {
            void prepare().then((handle) => consume({ files: [handle] }));
          },
        },
      });
    },
    { name, type, picker },
  );
  await page.goto("./");
  if (picker) await page.keyboard.press("Control+o");
  await expect(page.locator("#title")).toHaveText(name);
  await expect(page.locator("#dims")).toHaveText("8 × 8 px");
}

for (const [name, type] of [
  ["sample.png", "image/png"],
  ["sample.JPG", "image/jpeg"],
  ["sample.webp", "image/webp"],
]) {
  test(`${name}を起動時に開いて同じ形式で上書きする`, async ({ page }) => {
    await launch(page, name, type);
    await page.getByRole("button", { name: "#ffffff" }).click();
    await page.keyboard.press("Backspace");
    page.once("dialog", (dialog) => dialog.accept());
    await page.keyboard.press("Control+s");
    await expect(page.locator("#toast")).toHaveText(`${name} を保存しました`);
    const saved = await page.evaluate(async (name) => {
      const root = await navigator.storage.getDirectory();
      const file = await (await root.getFileHandle(name)).getFile();
      const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
      const image = await createImageBitmap(file);
      const ctx = new OffscreenCanvas(8, 8).getContext("2d")!;
      ctx.drawImage(image, 0, 0);
      return {
        signature: Array.from(bytes.slice(0, 3)),
        pixel: Array.from(ctx.getImageData(0, 0, 1, 1).data),
      };
    }, name);
    expect(saved.signature).toEqual(
      type === "image/png" ? [137, 80, 78] : type === "image/jpeg" ? [255, 216, 255] : [82, 73, 70],
    );
    expect(saved.pixel).toEqual([255, 255, 255, 255]);
  });
}

test("プロジェクトの上書きはレイヤー情報を保持し、外部変更を上書きしない", async ({ page }) => {
  const name = "layers.paintproj";
  await launch(page, name, "image/png");
  await page.getByRole("button", { name: "新規レイヤー" }).click();
  page.on("dialog", (dialog) => dialog.accept());
  await page.keyboard.press("Control+s");
  await expect(page.locator("#toast")).toHaveText(`${name} を保存しました`);
  const read = () =>
    page.evaluate(async (name) => {
      const root = await navigator.storage.getDirectory();
      return (await (await root.getFileHandle(name)).getFile()).text();
    }, name);
  expect(JSON.parse(await read())).toMatchObject({
    idx: 1,
    layers: [{ name: "原画", opacity: 80 }, { name: "レイヤー 2" }],
  });
  await page.evaluate(async (name) => {
    const root = await navigator.storage.getDirectory();
    const writer = await (await root.getFileHandle(name)).createWritable();
    await writer.write("external");
    await writer.close();
  }, name);
  await page.keyboard.press("Control+s");
  await expect(page.locator("#toast")).toContainText("元ファイルが変更");
  expect(await read()).toBe("external");
});

test("Ctrl+Oで開いたファイルの上書きをキャンセルし、別のPNGに書き出せる", async ({ page }) => {
  await launch(page, "photo.jpg", "image/jpeg", true);
  await page.keyboard.press("Backspace");
  const confirmation = page.waitForEvent("dialog");
  const save = page.keyboard.press("Control+s");
  const dialog = await confirmation;
  expect(dialog.message()).toContain("photo.jpg");
  await dialog.dismiss();
  await save;
  const download = page.waitForEvent("download");
  await page.keyboard.press("Control+Shift+s");
  expect((await download).suggestedFilename()).toBe("photo.png");
  const file = await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const handle = await root.getFileHandle("photo.jpg");
    const ctx = new OffscreenCanvas(8, 8).getContext("2d")!;
    ctx.drawImage(await createImageBitmap(await handle.getFile()), 0, 0);
    return Array.from(ctx.getImageData(0, 0, 1, 1).data);
  });
  expect(file).toEqual([0, 0, 0, 255]);
});

test("非対応環境ではファイル入力で開いてPNGをダウンロードする", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "showOpenFilePicker", { value: undefined });
  });
  await page.goto("./");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "開く" }).click();
  await (await chooser).setFiles("public/icon-192.png");
  await expect(page.locator("#dims")).toHaveText("192 × 192 px");
  const download = page.waitForEvent("download");
  await page.keyboard.press("Control+s");
  expect((await download).suggestedFilename()).toBe("icon-192.png");
});
