import { expect, test } from "@playwright/test";

test("インストール先からオフラインで起動して描画できる", async ({ page, context }) => {
  await page.goto("./");
  const session = await context.newCDPSession(page);
  const { installabilityErrors } = await session.send("Page.getInstallabilityErrors");
  expect(installabilityErrors).toEqual([]);
  const { manifest } = await session.send("Page.getAppManifest");
  expect(manifest.fileHandlers).toMatchObject([{ action: page.url() }]);
  const launch = await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    const url = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')!.href;
    const manifest: { start_url: string } = await (await fetch(url)).json();
    return { scope: registration.scope, start: new URL(manifest.start_url, url).href };
  });
  expect(launch.scope).toBe(page.url());
  expect(launch.start).toBe(page.url());
  await page.close();
  await context.setOffline(true);
  const offline = await context.newPage();
  const response = await offline.goto(launch.start);
  expect(response?.fromServiceWorker()).toBe(true);
  await offline.getByRole("button", { name: "#ffffff" }).click();
  await offline.keyboard.press("Backspace");
  const pixel = await offline
    .locator("#art")
    .evaluate((canvas: HTMLCanvasElement) =>
      Array.from(canvas.getContext("2d")!.getImageData(0, 0, 1, 1).data),
    );
  expect(pixel).toEqual([255, 255, 255, 255]);
});
