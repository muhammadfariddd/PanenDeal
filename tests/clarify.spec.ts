import { test, expect } from "@playwright/test";
const production = process.env.PD_CLARIFY_TEST === "vercel";
const site = production
  ? "https://panen-deal.vercel.app"
  : process.env.TEST_URL || "http://127.0.0.1:3140";
test.use({ baseURL: site });

test("Pande menunda estimasi jika bobot rancu dan meminta harga serta biaya yang belum jelas", async ({
  page,
}, info) => {
  test.skip(
    !production &&
      (process.env.PD_ACCOUNT_TEST !== "local" ||
        !["127.0.0.1", "localhost"].includes(new URL(site).hostname)),
  );
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");
  await btn("Coba Demo Gratis").first().click();
  await expect(
    page.getByRole("heading", { name: "Halo, Slamet!" }),
  ).toBeVisible();
  try {
    await page.goto("/pengaturan");
    const local = page.getByLabel("Gunakan mode lokal tanpa Gemini di tab ini");
    await local.check();
    await expect(local).toBeChecked();
    await page.goto("/panen/cabai");
    const calls: string[] = [];
    await page.route("**/api/panen", (route) => {
      const req = route.request();
      if (req.method() === "POST") {
        const payload = req.postDataJSON();
        calls.push(payload.action);
        if (payload.action !== "extract" || payload.localOnly !== true)
          return route.abort();
      }
      return route.continue();
    });
    await btn("Tambah Tawaran").click();
    await btn("Dari pesan").click();
    const dialog = page.getByRole("dialog");
    const input = dialog.getByLabel("Ceritakan tawaran pengepul");
    const save = btn("Simpan & analisis");
    const review = dialog.getByRole("checkbox");
    const card = dialog.getByRole("region", { name: "Klarifikasi Pande" });
    await input.fill(
      "Pak Dedi nawar 1.200 kg atau 800 kg cabai 28rb/kg tanpa susut, semua biaya ditanggung pengepul",
    );
    await btn("Baca tawaran").click();
    await expect(card).toContainText("Bobot tawaran belum jelas");
    await expect(dialog.getByText(/Estimasi bersih/)).toHaveCount(0);
    await expect(review).toBeDisabled();
    await expect(save).toBeDisabled();
    await card.screenshot({ path: info.outputPath("bobot.png") });
    await btn("Perbaiki bobot pada pesan").click();
    await input.fill(
      "Pak Dedi nawar 1,2 ton cabai 28rb/kg atau 29rb/kg, ongkir 350 ribu, tanpa biaya tambahan",
    );
    await btn("Baca tawaran").click();
    await expect(card).toContainText(
      "Berapa harga yang ditawarkan untuk satu kilogram?",
    );
    await expect(card).toContainText("2 isian");
    await expect(dialog.getByLabel("Ongkir", { exact: true })).toHaveValue(
      "350000",
    );
    expect(
      await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
    await card.screenshot({ path: info.outputPath("harga.png") });
    await btn("Isi harga per kg").click();
    const price = dialog.getByLabel("Harga (Rp/kg)");
    await expect(price).toBeFocused();
    await price.fill("29000");
    await expect(card).toContainText("Berapa persen susut");
    await btn("Tanpa susut").click();
    await expect(card).toContainText("Semua isian wajib sudah terisi");
    await expect(dialog).toContainText("Rp34.450.000");
    await expect(save).toBeDisabled();
    await review.check();
    await expect(save).toBeEnabled();
    await price.fill("28000");
    await expect(review).not.toBeChecked();
    await expect(save).toBeDisabled();
    await expect(dialog).toContainText("Rp33.250.000");
    await btn("Dari pesan").click();
    await input.fill(
      "Pak Dedi 1.200 kg cabai, ongkir 300–400 ribu, harga 28rb/kg, susut 5%, komisi 2%, tanpa biaya lain",
    );
    await btn("Baca tawaran").click();
    await expect(price).toHaveValue("28000");
    await expect(card).toContainText("Ongkir belum jelas");
    await expect(card).toContainText("Komisi berupa persentase");
    await expect(card.getByText(/Rp0/)).toHaveCount(0);
    await expect(review).toBeDisabled();
    await expect(dialog.getByText(/Estimasi bersih/)).toHaveCount(0);
    expect(
      await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
    await card.screenshot({ path: info.outputPath("klarifikasi-biaya.png") });
    await btn("Isi ongkir").click();
    await dialog.getByLabel("Ongkir", { exact: true }).fill("350000");
    await expect(card).not.toContainText("Ongkir belum jelas");
    await expect(card).toContainText("Berapa total komisi dalam rupiah?");
    await expect(card.getByText(/Rp0/)).toHaveCount(0);
    await btn("Isi komisi").click();
    await dialog.getByLabel("Komisi", { exact: true }).fill("100000");
    await expect(card).toContainText("Semua isian wajib sudah terisi");
    await expect(dialog).toContainText("Rp31.470.000");
    await expect(save).toBeDisabled();
    await review.check();
    await expect(save).toBeEnabled();
    await expect(dialog.getByLabel("WhatsApp pengepul (opsional)")).toHaveValue(
      "",
    );
    expect(calls).toEqual(["extract", "extract", "extract"]);
    console.log(
      "Klarifikasi lokal, tiga ekstraksi, tanpa pengiriman dan tanpa simpan.",
    );
  } finally {
    await page.request.post("/api/panen", { data: { action: "logout" } });
    expect((await page.request.get("/api/panen")).status()).toBe(401);
  }
});
