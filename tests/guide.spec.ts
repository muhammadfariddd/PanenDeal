import { test, expect } from "@playwright/test";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

for (const width of [360, 820, 1366]) {
  test(
    "Panduan lokal tanpa permintaan eksternal pada lebar " + width,
    async ({ page }, testInfo) => {
      await page.setViewportSize({ width, height: width === 360 ? 800 : 900 });
      const hits: string[] = [];
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", (msg) => {
        if (msg.type() === "error") errors.push(msg.text());
      });
      await page.route(/^https?:/, (route) => {
        hits.push(route.request().url());
        return route.abort();
      });
      await page.goto(
        pathToFileURL(resolve("Panduan-Cloud-PanenDeal.html")).href,
      );
      await expect(page.locator("h1")).toHaveText("Dari demo lokal ke cloud");
      expect(
        await page.evaluate(() =>
          [...document.images].every((i) => i.complete && i.naturalWidth > 0),
        ),
      ).toBeTruthy();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      expect(
        await page
          .locator('a[href^="#"]')
          .evaluateAll((links) =>
            links.every((a) =>
              document.getElementById((a as HTMLAnchorElement).hash.slice(1)),
            ),
          ),
      ).toBeTruthy();
      await page.screenshot({
        path: testInfo.outputPath("guide-" + width + ".png"),
      });
      const first = page.getByRole("checkbox").first();
      await first.check();
      await expect(page.locator("#count")).toHaveText("1 dari 6");
      await page.reload();
      await expect(first).toBeChecked();
      await first.uncheck();
      await expect(page.locator("#count")).toHaveText("0 dari 6");
      const btn = page.locator(".codeTop button").first();
      await page.evaluate(() => {
        Object.defineProperty(navigator, "clipboard", {
          value: {
            writeText: async (value: string) => {
              document.body.dataset.copied = value;
            },
          },
        });
      });
      await btn.click();
      await expect(btn).toHaveText("Tersalin");
      await expect(page.locator("body")).toHaveAttribute(
        "data-copied",
        "npm.cmd run cloud:plan\nnpm.cmd run demo:check",
      );
      await page.getByRole("link", { name: /03.*Gemini/ }).click();
      await expect(page.locator("#gemini h2")).toBeInViewport();
      await page.locator('nav a[href="#bantuan"]').click();
      await page.locator("summary").first().click();
      await expect(page.locator("details").first().locator("p")).toBeVisible();
      await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
      expect(await page.locator("details:not([open])").count()).toBe(0);
      await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
      expect(await page.locator("details[open]").count()).toBe(1);
      expect(hits).toEqual([]);
      expect(errors).toEqual([]);
    },
  );
}
