import { test, expect } from "@playwright/test";
import { rp, type Market } from "../src/lib/domain";
import { period } from "../src/lib/market";

const mode = process.env.PD_PRICE_TEST;
const production = mode === "vercel";
const site = production
  ? "https://panen-deal.vercel.app"
  : process.env.TEST_URL || "http://127.0.0.1:3140";
test.use({ baseURL: site });
test("Acuan Bapanas hanya untuk panen milik sesi, tanpa Gemini", async ({
  page,
}, info) => {
  test.skip(
    !production &&
      (mode !== "local" ||
        !["localhost", "127.0.0.1"].includes(new URL(site).hostname)),
    "Aktifkan pengujian harga secara eksplisit.",
  );
  test.setTimeout(100000);
  const api = "/api/panen",
    path = api + "?view=price&batch=cabai";
  await page.setViewportSize({ width: 360, height: 800 });
  expect((await page.request.get(path)).status()).toBe(401);
  await page.goto("/");
  await page
    .getByRole("button", { name: "Coba Demo Gratis", exact: true })
    .first()
    .click();
  try {
    await expect(
      page.getByRole("heading", { name: "Halo, Slamet!" }),
    ).toBeVisible();
    expect((await page.request.get(path + "-tak-ada")).status()).toBe(404);
    const [response] = await Promise.all([
      page.waitForResponse((r) => r.url() === site + path),
      page.getByText("Cabai Merah Keriting").first().click(),
    ]);
    expect(response.ok()).toBe(true);
    expect(response.headers()["cache-control"]).toContain("no-store");
    const { market: m }: { market: Market } = await response.json();
    console.log(
      "Acuan",
      m.source,
      m.region,
      m.observed,
      m.price,
      m.fallback ?? "",
    );
    expect(m.region).toBe("Jawa Timur");
    expect(m.provider).toBe("panel");
    expect(m.comparable).toBe(false);
    expect(m.price).toBeGreaterThan(0);
    const card = page.locator(".priceReference");
    await expect(card).toContainText(rp(m.price) + "/kg");
    await expect(card).toContainText(period(m));
    await expect(card).toContainText(m.region);
    await expect(card).toContainText(
      m.source === "archive" ? "Historis" : "Sebelum potongan",
    );
    await card.scrollIntoViewIfNeeded();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await card.screenshot({ path: info.outputPath("price-360.png") });
    const [again] = await Promise.all([
      page.waitForResponse((r) => r.url() === site + path),
      card.getByRole("button", { name: "Cek ulang" }).click(),
    ]);
    const repeat = (await again.json()).market;
    console.log("Cek ulang", repeat.source, repeat.observed, repeat.price);
    expect(repeat.price).toBe(m.price);
    if (m.source !== "archive") {
      expect(repeat.source).toBe("cache");
      expect(repeat.fetched).toBe(m.fetched);
      await expect(card).toContainText("Tersimpan");
    }
    await page.setViewportSize({ width: 1366, height: 900 });
    await card.screenshot({ path: info.outputPath("price-1366.png") });
    await expect(page.getByText("Bu Sari unggul Rp930.000")).toBeVisible();
  } finally {
    await page.request.post(api, { data: { action: "logout" } });
    expect((await page.request.get(path)).status()).toBe(401);
  }
});
