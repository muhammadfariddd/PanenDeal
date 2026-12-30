import { test, expect, type Page } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
import { readFile, writeFile } from "node:fs/promises";

const site = "https://panen-deal.vercel.app";
const api = site + "/api/panen";
const enabled = process.env.PD_DEPLOY_TEST;
test.skip(
  !["public", "demo"].includes(enabled || ""),
  "Uji Vercel hanya dijalankan secara eksplisit.",
);
test.use({ baseURL: site });

async function checkWidth(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
}
for (const width of [1366, 390])
  test("Beranda Vercel " + width, async ({ page }, info) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.addInitScript(() => {
      new PerformanceObserver((list) => {
        const entry = list.getEntries().at(-1);
        if (entry)
          Object.assign(window, { pdLcp: Math.round(entry.startTime) });
      }).observe({ type: "largest-contentful-paint", buffered: true });
    });
    const response = await page.goto("/");
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "Lebih yakin",
    );
    const canonical = await page
      .locator("link[rel=canonical]")
      .getAttribute("href");
    expect(new URL(canonical ?? "").href).toBe(new URL(site).href);
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      "content",
      site + "/mascot/pande_teaching.webp",
    );
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(
        Array.from(document.images)
          .filter((i) => i.loading !== "lazy")
          .map((i) => i.decode()),
      );
    });
    await page.waitForLoadState("networkidle");
    await checkWidth(page);
    const timings = await page.evaluate(() => ({
      lcp: (window as Window & { pdLcp?: number }).pdLcp,
      ttfb: Math.round(
        performance
          .getEntriesByType("navigation")
          .map((e) => (e as PerformanceNavigationTiming).responseStart)[0],
      ),
    }));
    console.log(width, timings);
    await writeFile(
      info.outputPath("performance.json"),
      JSON.stringify({ width, ...timings }),
    );
    await page.screenshot({ path: info.outputPath("home.png") });
    const health = await page.request.get(site + "/api/health");
    expect(health.ok()).toBe(true);
    expect(await health.json()).toMatchObject({ ok: true });
    expect((await page.request.get(api)).status()).toBe(401);
    for (const path of ["/login", "/register"]) {
      const r = await page.goto(path);
      expect(r?.status()).toBe(200);
      await expect(page.getByLabel("Email", { exact: true })).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Coba Demo Gratis", exact: true }),
      ).toBeVisible();
      await checkWidth(page);
    }
  });
test("Demo Vercel dari tawar balik sampai riwayat", async ({ page }, info) => {
  test.skip(enabled !== "demo", "Uji demo dapat memakai kuota model");
  test.setTimeout(180000);
  await page.setViewportSize({ width: 390, height: 844 });
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  const data = async () => {
    const r = await page.request.get(api);
    expect(r.ok()).toBeTruthy();
    return r.json();
  };
  const checkPDF = async (label: string) => {
    const [dl] = await Promise.all([
      page.waitForEvent("download"),
      page
        .getByRole(label.includes("nota") ? "main" : "dialog")
        .getByRole("link", { name: label, exact: true })
        .click(),
    ]);
    const file = info.outputPath(
      label.includes("nota") ? "nota.pdf" : "tawar.pdf",
    );
    await dl.saveAs(file);
    const pdf = await PDFDocument.load(await readFile(file));
    expect(pdf.getPageCount()).toBeGreaterThan(0);
    console.log(label, "OK");
  };
  await page.goto("/");
  expect((await page.request.get(site + "/api/health")).ok()).toBe(true);
  expect((await page.request.get(api)).status()).toBe(401);
  await btn("Coba Demo Gratis").first().click();
  try {
    await expect(
      page.getByRole("heading", { name: "Halo, Slamet!" }),
    ).toBeVisible();
    const profile = await data();
    expect(profile.data.demo).toBe(true);
    expect(profile.webhook).toBeNull();
    console.log(
      "PostgreSQL",
      profile.postgres,
      "AI",
      profile.ai,
      "Market",
      profile.market,
    );
    expect(profile.postgres).toBe(true);
    const cookie = (await page.context().cookies()).find(
      (c) => c.name === "pd_cloud_token",
    );
    expect(cookie?.httpOnly).toBe(true);
    expect(cookie?.secure).toBe(true);
    expect(cookie?.sameSite).toBe("Lax");
    await page.getByText("Cabai Merah Keriting").first().click();
    await page.getByRole("button", { name: /Pak Hendra.*28.000/ }).click();
    await expect(page.getByText("Bu Sari unggul Rp930.000")).toBeVisible();
    await checkWidth(page);
    await btn("Siapkan tawar balik").click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible({ timeout: 50000 });
    const current = async () =>
      (await data()).data.batches.find((b: { id: string }) => b.id === "cabai");
    const batch = await current();
    const offer = batch.offers.find((o: { id: string }) => o.id === "hendra");
    console.log(
      "Draf",
      offer.trace.mode,
      offer.trace.modelCalls,
      offer.trace.fallbackReason,
      offer.trace.ms,
      "ms",
    );
    expect(offer.pending.price).toBe(29000);
    expect(batch.deal).toBeUndefined();
    expect(batch.logs.some((l: { delivery?: unknown }) => l.delivery)).toBe(
      false,
    );
    await expect(dialog).toContainText("sistem uji PanenDeal");
    await page.screenshot({ path: info.outputPath("draft.png") });
    await btn("Setujui & kirim uji").click();
    await expect(dialog).toContainText("HTTP 200");
    console.log("Penerima internal HTTP 200");
    await checkPDF("Unduh PDF tawar balik");
    await dialog.getByText("Catat balasan").click();
    await btn("Gunakan harga draf Rp29.000/kg").click();
    await dialog.getByRole("checkbox").check();
    await btn("Simpan & analisis").click();
    await expect(page.getByText("Pak Hendra unggul Rp210.000")).toBeVisible({
      timeout: 50000,
    });
    await btn("Konfirmasi kesepakatan").click();
    await dialog.getByRole("checkbox").check();
    await btn("Konfirmasi & kunci").click();
    await expect(page.getByText("Sepakat dengan Pak Hendra")).toBeVisible();
    await page.reload();
    await expect(page.getByText("Rp32.610.000", { exact: true })).toBeVisible();
    await checkPDF("Unduh nota PDF");
    await page.getByRole("navigation").getByText("Riwayat").click();
    await expect(page.getByText("Rp32.610.000").first()).toBeVisible();
    await checkWidth(page);
    await page.screenshot({
      path: info.outputPath("history.png"),
      fullPage: true,
    });
    console.log("Kesepakatan demo dan riwayat Rp32.610.000");
  } finally {
    const logout = await page.request.post(api, { data: { action: "logout" } });
    expect(logout.ok()).toBe(true);
    expect((await page.request.get(api)).status()).toBe(401);
    console.log("Sesi uji ditutup");
  }
});
