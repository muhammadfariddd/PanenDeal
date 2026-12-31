import { test, expect } from "@playwright/test";
import { rp, dateInput, type Market, day, time } from "../src/lib/domain";
import { observationAge, period, priceExpiry } from "../src/lib/market";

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
    await expect(card).toContainText(observationAge(m.observed));
    await expect(card).toContainText(m.region);
    if (m.source === "archive")
      await expect(card.locator(".priceExpiry")).toHaveCount(0);
    else {
      const ends = priceExpiry(m.observed, m.fetched!);
      await expect(card.locator(".priceExpiry")).toContainText(
        day(ends) + " · " + time(ends) + " WIB",
      );
    }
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
    const coverage = card.locator(".coverage");
    await coverage.locator("summary").click();
    const region = coverage.getByLabel("Lihat wilayah");
    await expect(region.locator("option")).toHaveCount(38);
    await expect(region).toHaveValue("Jawa Timur");
    await region.selectOption("DKI Jakarta");
    await expect(coverage.locator("li")).toHaveCount(7);
    await expect(
      coverage.locator("li").filter({ hasText: "Nasional ·" }),
    ).toHaveCount(7);
    await expect(coverage).toContainText("0 dari 7");
    await expect(card.locator(":scope > small").first()).toContainText(
      "Jawa Timur",
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await coverage.screenshot({ path: info.outputPath("coverage-360.png") });
    await coverage.locator("summary").click();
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
    const created = await page.request.post(api, {
      data: {
        action: "create",
        revision: 0,
        crop: "Cabai Merah Keriting",
        weight: 1200,
        date: dateInput(),
        grade: "",
        city: "Jakarta",
        province: "DKI Jakarta",
      },
    });
    expect(created.ok()).toBe(true);
    const { focus } = await created.json();
    const national = (
      await (await page.request.get(api + "?view=price&batch=" + focus)).json()
    ).market;
    console.log(
      "Panen DKI Jakarta",
      national.source,
      national.region,
      national.observed,
      national.price,
    );
    expect(national).toMatchObject({
      region: "Nasional",
      comparable: false,
      fallback: "region",
    });
    expect(national.price).toBeGreaterThan(0);
  } finally {
    await page.request.post(api, { data: { action: "logout" } });
    expect((await page.request.get(path)).status()).toBe(401);
  }
});

test("Kartu yang tetap terbuka menandai harga historis saat cache berakhir", async ({
  page,
}) => {
  test.skip(
    mode !== "local" ||
      !["localhost", "127.0.0.1"].includes(new URL(site).hostname),
  );
  const now = new Date("2026-12-31T11:00:00+07:00");
  await page.clock.install({ time: now });
  const price: Market = {
    price: 42411,
    region: "Jawa Timur",
    observed: "2026-12-31",
    provider: "panel",
    fetched: now.getTime() - 6 * 3600000 + 60000,
    source: "cache",
    comparable: false,
    reference: "https://panelharga.badanpangan.go.id/harga-produsen",
  };
  await page.route("**/api/panen?view=price&batch=cabai", (route) =>
    route.fulfill({ json: { market: price } }),
  );
  await page.goto("/");
  await page
    .getByRole("button", { name: "Coba Demo Gratis", exact: true })
    .first()
    .click();
  try {
    await expect(
      page.getByRole("heading", { name: "Halo, Slamet!" }),
    ).toBeVisible();
    await page.goto("/panen/cabai");
    const card = page.locator(".priceReference");
    await expect(card).toContainText("Tersimpan");
    await expect(card).toContainText("Sebelum potongan");
    await expect(card).toContainText("Periksa lagi mulai");
    await page.clock.fastForward(61000);
    await expect(card).toContainText("Historis");
    await expect(card).not.toContainText("Sebelum potongan");
    await expect(card.locator(".priceExpiry")).toHaveCount(0);
    await expect(page.getByText("Bu Sari unggul Rp930.000")).toBeVisible();
  } finally {
    await page.request.post("/api/panen", { data: { action: "logout" } });
  }
});
