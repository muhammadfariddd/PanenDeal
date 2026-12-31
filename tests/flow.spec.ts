import { test, expect, type Page } from "@playwright/test";
const btn = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const api = "/api/panen";
async function demo(page: Page) {
  await page.goto("/");
  await btn(page, "Coba Demo Gratis").first().click();
  await expect(
    page.getByRole("heading", { name: "Halo, Slamet!" }),
  ).toBeVisible();
}
for (const width of [1366, 390]) {
  test("Transaksi " + width, async ({ page }, testInfo) => {
    page.on("pageerror", (e) => console.log("ERROR", e.message));
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    const capture = async (name: string) => {
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({
        path: testInfo.outputPath(name + ".png"),
        fullPage: true,
      });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBeTruthy();
    };
    await demo(page);
    await capture("dashboard");
    if (width > 980)
      expect(
        await page.locator(".side .brand").evaluate((el) => el.clientHeight),
      ).toBeLessThan(52);
    await page.getByText("Cabai Merah Keriting").first().click();
    await expect(page.getByText("Bu Sari unggul Rp930.000")).toBeVisible();
    await page.getByRole("button", { name: /Pak Hendra.*28.000/ }).click();
    await expect(page.getByText("Rp29.000/kg", { exact: true })).toBeVisible();
    await capture("panen");
    await btn(page, "Bandingkan rincian (2)").click();
    const table = page.getByRole("table");
    await expect(table.getByText("Rp1.680.000")).toBeVisible();
    await expect(table.getByText("−Rp930.000")).toBeVisible();
    await capture("matrix");
    expect(
      await page
        .locator(".matrixWrap")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    ).toBeTruthy();
    await btn(page, "Bandingkan rincian (2)").click();
    const waive = page.getByLabel(/Pengepul menanggung ongkir/);
    await waive.check();
    await expect(page.getByText(/Minimal Rp28.509/)).toBeVisible();
    await waive.uncheck();
    await expect(page.getByText(/Minimal Rp28.816/)).toBeVisible();
    await btn(page, "Siapkan tawar balik").click();
    await expect(
      page.getByRole("heading", { name: "Tinjau tawar balik" }),
    ).toBeVisible();
    await capture("draft");
    const gap = page.getByRole("dialog").locator(".targetGap");
    await expect(gap).toContainText("Lebih Rp210.000 dari target");
    await page.getByLabel("Harga tawar balik (Rp/kg)").fill("28000");
    await expect(gap).toContainText("Kurang Rp930.000 dari target");
    await page.getByLabel("Harga tawar balik (Rp/kg)").fill("29100");
    await page
      .getByLabel("Pesan pembuka")
      .fill("Terima kasih, bagaimana jika sesuai penawaran saya?");
    await page.getByRole("dialog").getByText("Tinjau nanti").click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.reload();
    await btn(page, "Tinjau Pak Hendra").click();
    await expect(page.getByLabel("Harga tawar balik (Rp/kg)")).toHaveValue(
      "29100",
    );
    await expect(page.getByLabel("Pesan pembuka")).toHaveValue(
      "Terima kasih, bagaimana jika sesuai penawaran saya?",
    );
    await btn(page, "Tolak draf").click();
    await expect(page.getByText("Draf ditolak · Pak Hendra")).toBeVisible();
    await expect(page.getByText(/HTTP 200/)).toHaveCount(0);
    await btn(page, "Siapkan tawar balik").click();
    await page.getByLabel("Harga tawar balik (Rp/kg)").fill("29500");
    await expect(page.getByRole("dialog").locator(".notice")).toContainText(
      "Rp29.500",
    );
    await page.getByLabel("Harga tawar balik (Rp/kg)").fill("29000");
    await btn(page, "Setujui & kirim uji").click();
    await expect(page.getByRole("dialog")).toContainText("HTTP 200");
    const [quote] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("dialog").getByText("Unduh PDF tawar balik").click(),
    ]);
    await quote.saveAs(testInfo.outputPath("tawar.pdf"));
    await page.getByRole("dialog").getByText("Catat balasan").click();
    await btn(page, "Gunakan harga draf Rp29.000/kg").click();
    await page.getByRole("dialog").getByRole("checkbox").check();
    await btn(page, "Simpan & analisis").click();
    await expect(page.getByText("Pak Hendra unggul Rp210.000")).toBeVisible();
    await btn(page, "Konfirmasi kesepakatan").click();
    await page.getByRole("dialog").getByRole("checkbox").check();
    await btn(page, "Konfirmasi & kunci").click();
    await expect(page.getByText("Sepakat dengan Pak Hendra")).toBeVisible();
    const pricePath = api + "?view=price&batch=cabai";
    const locked = (await (await page.request.get(pricePath)).json()).market;
    expect(locked.price).toBeGreaterThan(0);
    await page.reload();
    await expect(page.locator(".priceReference")).toContainText("Saat sepakat");
    await expect(page.locator(".priceReference")).not.toContainText(
      "Cek ulang",
    );
    expect((await (await page.request.get(pricePath)).json()).market).toEqual(
      locked,
    );
    await expect(page.getByText("Rp32.610.000", { exact: true })).toBeVisible();
    await capture("final");
    const [dl] = await Promise.all([
      page.waitForEvent("download"),
      page.getByText("Unduh nota PDF").click(),
    ]);
    expect(dl.suggestedFilename()).toMatch(/PD-.*pdf/);
    await dl.saveAs(testInfo.outputPath("nota.pdf"));
    await page.getByRole("navigation").getByText("Riwayat").click();
    await expect(page.getByText("Rp32.610.000").first()).toBeVisible();
    await page.getByLabel("Hasil negosiasi").selectOption("naik");
    await expect(page).toHaveURL(/result=naik/);
    await expect(page.getByText("Total bersih · 2 transaksi")).toBeVisible();
    await expect(page.getByText("Rp48.875.000")).toBeVisible();
    await page.getByLabel("Komoditas").selectOption("Cabai Merah Keriting");
    await expect(page.getByText("Total bersih · 1 transaksi")).toBeVisible();
    await expect(page.getByText("Selisih Rp1.140.000")).toBeVisible();
    await capture("riwayat");
  });
}
test("Sesi demo dan konflik transaksi", async ({
  request,
  playwright,
  baseURL,
}) => {
  const other = await playwright.request.newContext({ baseURL });
  const sessions = await Promise.all(
    [other, request].map((r) => r.post(api, { data: { action: "demo" } })),
  );
  expect(sessions.map((s) => s.status())).toEqual([200, 200]);
  const r0 = await request.post(api, {
    data: {
      action: "close",
      batch: "cabai",
      offer: "hendra",
      price: 28000,
      revision: 0,
    },
  });
  expect(r0.ok()).toBe(false);
  let state;
  for (const [idx, oid] of ["hendra", "sari"].entries()) {
    const prep = await request.post(api, {
      data: {
        action: "prepareLock",
        offer: oid,
        revision: idx,
        batch: "cabai",
      },
    });
    expect(prep.ok()).toBeTruthy();
    state = (await prep.json()).data;
  }
  const pending = state.batches[0].offers;
  const r = await Promise.all(
    ["hendra", "sari"].map((offer, i) =>
      request.post(api, {
        data: {
          action: "close",
          approved: true,
          proposalId: pending[i].pending.id,
          revision: 2,
          batch: "cabai",
          offer,
          price: i ? 27000 : 28000,
        },
      }),
    ),
  );
  expect(r.map((x) => x.status()).sort()).toEqual([200, 409]);
  expect(
    (await (await other.get(api)).json()).data.batches[0].deal,
  ).toBeUndefined();
  expect((await other.get("/api/nota/cabai")).status()).toBe(404);
  await other.dispose();
});
test("Panen baru, isian dari pesan dan reset demo di ponsel", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 820 });
  await demo(page);
  await btn(page, "Catat Panen").click();
  await page.getByLabel("Komoditas").selectOption("Jagung Pipilan Kering");
  await page.getByLabel("Bobot awal (kg)").fill("1000");
  await btn(page, "Simpan panen").click();
  await page.getByText("Catat tawaran pertama").click();
  await btn(page, "Dari pesan").click();
  await page
    .getByRole("textbox")
    .fill(
      "Pak Dedi nawar Rp6.000/kg, susut 2%, ongkir Rp150.000, karung Rp50.000, buruh Rp60.000.",
    );
  await btn(page, "Baca tawaran").click();
  await expect(page.getByLabel("Nama pengepul")).toHaveValue("Pak Dedi");
  await expect(page.getByLabel("Harga (Rp/kg)")).toHaveValue("6000");
  await page.getByLabel("Komisi").fill("0");
  await page.getByLabel("Biaya lain").fill("0");
  await expect(page.getByRole("dialog")).toContainText("Rp5.620.000");
  await page.getByRole("dialog").getByRole("checkbox").check();
  await btn(page, "Simpan & analisis").click();
  await expect(page.getByText("Tawaran pertama tercatat")).toBeVisible();
  await page.getByRole("navigation").getByText("Pengaturan").click();
  await btn(page, "Atur ulang demo").click();
  await btn(page, "Atur ulang").click();
  await expect(page.getByText("Cabai Merah Keriting")).toBeVisible();
  await expect(page.getByText("Jagung Pipilan Kering")).toHaveCount(0);
});

test("Akun uji lokal, ubah profil, keluar, masuk lagi", async ({ page }) => {
  test.skip(
    process.env.PD_ACCOUNT_TEST !== "local",
    "Hanya untuk server lokal dengan basis data uji terpisah.",
  );
  await page.goto("/register");
  const email = "uji-" + Date.now() + "@example.invalid";
  const password = crypto.randomUUID();
  await page.getByLabel("Nama lengkap").fill("Ayu");
  await page.getByLabel("Provinsi").selectOption("Jawa Timur");
  await page.getByLabel("WhatsApp petani").fill("081234567890");
  await page.getByLabel("Kota / kabupaten").fill("Malang");
  await page.getByLabel("Email").fill(email);
  await page.locator('input[name="password"]').fill(password);
  await btn(page, "Daftar").click();
  await expect(page.getByText("Halo, Ayu!")).toBeVisible();
  await page.getByRole("navigation").getByText("Pengaturan").click();
  await expect(page.getByLabel("Provinsi")).toHaveValue("Jawa Timur");
  await expect(page.getByLabel("WhatsApp petani")).toHaveValue("081234567890");
  await page.getByLabel("Nama lengkap").fill("Siti");
  await btn(page, "Simpan perubahan").click();
  await expect(page.getByText("Profil disimpan")).toBeVisible();
  await btn(page, "Keluar").first().click();
  await btn(page, "Ya, keluar").click();
  await page.locator(".loginLink").click();
  await page.getByLabel("Email").fill(email);
  await page.locator('input[name="password"]').fill(password);
  await btn(page, "Masuk").click();
  await expect(page.getByText("Halo, Siti!")).toBeVisible();
});
test("Persetujuan menjadi usang saat biaya berubah dan pengiriman ganda ditolak", async ({
  request,
}) => {
  await request.post(api, { data: { action: "demo" } });
  const run = (action: string, revision: number, extra = {}) =>
    request.post(api, {
      data: { action, revision, batch: "cabai", offer: "hendra", ...extra },
    });
  const d = await (await run("analyze", 0, { target: 32400000 })).json();
  const first = d.data.batches[0].offers[0];
  expect(first.pending.market).toEqual(first.trace.market);
  expect(first.trace.decision.withBuyerTransport).toBe(28509);
  const terms = { ...first, transport: 0 };
  const msg = {
    price: 29000,
    waive: false,
    intro: "Mohon dipertimbangkan",
    destination: "internal",
    approved: true,
    proposalId: first.pending.id,
  };
  expect(
    (await run("saveDraft", 1, { ...msg, intro: "Terlalu" })).status(),
  ).toBe(400);
  expect(
    (await run("sandbox", 1, { ...msg, intro: "A".repeat(1500) })).status(),
  ).toBe(400);
  expect((await run("offer", 1, { terms })).ok()).toBe(true);
  expect((await run("sandbox", 2, msg)).status()).toBe(409);
  const next = await (await run("analyze", 2, { target: 32400000 })).json();
  const proposalId = next.data.batches[0].offers[0].pending.id;
  const r = await Promise.all(
    [1, 2].map(() => run("sandbox", 3, { ...msg, proposalId })),
  );
  expect(r.map((v) => v.status()).sort()).toEqual([200, 409]);
  const result = (await (await request.get(api)).json()).data.batches[0];
  const events = result.logs.filter((l: { delivery?: unknown }) => l.delivery);
  expect(events.length).toBe(1);
  expect(events[0].status).toBe(200);
  expect((await run("cancel", 5, { confirm: "cabai" })).ok()).toBe(true);
  expect((await run("prepareLock", 6)).status()).toBe(409);
  expect((await run("delete", 6, { confirm: "cabai" })).ok()).toBe(true);
  expect(
    (await request.get("/api/nota/cabai?quote=" + events[0].id)).status(),
  ).toBe(404);
});
test("Riwayat dibatasi per akun, halaman dan hasil negosiasi", async ({
  request,
}) => {
  expect((await request.get(api + "?view=history")).status()).toBe(401);
  expect(
    (await request.post(api, { data: { action: "demo" } })).ok(),
  ).toBeTruthy();
  const url = api + "?view=history";
  for (const invalid of ["page=0", "page=1.5", "crop=tomat", "result=hapus"])
    expect((await request.get(url + "&" + invalid)).status()).toBe(400);
  const res = await (await request.get(url)).json();
  expect(res.data.batches).toEqual([]);
  expect(res.view.total).toBe(1);
  expect(res.view.net).toBe(16265000);
  expect(res.view.gain).toBe(490000);
  expect(res.view.entries[0].id).toBe("gabah");
  expect(
    (await (await request.get(url + "&page=2")).json()).view.entries,
  ).toHaveLength(0);
  expect(
    (await (await request.get(url + "&crop=Cabai%20Rawit%20Merah")).json()).view
      .total,
  ).toBe(0);
});
test("Analisis cepat memberi klarifikasi dan membuka pengepul yang baru dicatat", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await demo(page);
  await btn(page, "Analisis cepat").click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByLabel("Ceritakan tawaran pengepul")
    .fill("Pak Rudi nawar 800 kg cabai 26rb/kg, susut 1%, komisi 2%");
  await btn(page, "Baca tawaran").click();
  await expect(dialog.getByText(/Bobot pesan 800 kg/)).toBeVisible();
  await expect(dialog.getByText(/Komisi berupa persentase/)).toBeVisible();
  await expect(dialog.getByLabel("Susut (%)")).toHaveValue("1");
  await expect(dialog.getByLabel("Komisi", { exact: true })).toHaveValue("");
  await expect(btn(page, "Simpan & analisis")).toBeDisabled();
  await btn(page, "Perbaiki bobot pada pesan").click();
  await dialog
    .getByLabel("Ceritakan tawaran pengepul")
    .fill(
      "Pak Rudi nawar 1,2 ton cabai 26rb/kg tanpa susut, ongkir 100rb, tanpa biaya tambahan",
    );
  await btn(page, "Baca tawaran").click();
  await expect(dialog.getByLabel("Ongkir", { exact: true })).toHaveValue(
    "100000",
  );
  await expect(dialog.getByLabel("Harga (Rp/kg)")).toHaveValue("26000");
  await expect(
    dialog.getByText("Semua isian wajib sudah terisi."),
  ).toBeVisible();
  await dialog.getByRole("checkbox").check();
  await btn(page, "Simpan & analisis").click();
  await expect(
    page.getByRole("heading", { name: "Rincian Pak Rudi" }),
  ).toBeVisible();
  await expect(
    page.locator("#detail-offer").getByText("Rp31.100.000"),
  ).toBeVisible();
  await expect(page.getByText("Diterima sistem uji")).toHaveCount(0);
  await page.screenshot({
    path: info.outputPath("analisis.png"),
    fullPage: true,
  });
});
test("Tawaran ditolak keluar dari peringkat, bisa dipulihkan, dan membatalkan draf", async ({
  page,
}) => {
  await demo(page);
  await page.getByText("Cabai Merah Keriting").first().click();
  await page.getByRole("button", { name: /Pak Hendra.*28.000/ }).click();
  await btn(page, "Siapkan tawar balik").click();
  await btn(page, "Tinjau nanti").click();
  await page.getByRole("button", { name: /Bu Sari.*27.000/ }).click();
  await btn(page, "Tolak tawaran").click();
  await btn(page, "Ya, tolak tawaran").click();
  await expect(page.getByText("Tawaran ditolak (1)")).toBeVisible();
  await expect(page.getByText("Satu tawaran aktif")).toBeVisible();
  await expect(btn(page, "Tinjau Pak Hendra")).toHaveCount(0);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Rincian Pak Hendra" }),
  ).toBeVisible();
  await btn(page, "Aktifkan kembali").click();
  await expect(page.getByText("Bu Sari unggul Rp930.000")).toBeVisible();
  await expect(
    page.getByText("Tawaran diaktifkan kembali · Bu Sari"),
  ).toBeVisible();
});
test("Server melarang negosiasi dan penguncian tawaran yang ditolak", async ({
  request,
}) => {
  await request.post(api, { data: { action: "demo" } });
  const act = (action: string, revision: number, opts = {}) =>
    request.post(api, {
      data: { action, revision, batch: "cabai", offer: "hendra", ...opts },
    });
  expect((await act("declineOffer", 0)).status()).toBe(409);
  expect((await act("declineOffer", 0, { confirm: "hendra" })).status()).toBe(
    200,
  );
  for (const action of ["prepareLock", "offer", "analyze", "sandbox", "close"])
    expect((await act(action, 1)).status()).toBe(409);
  expect((await act("restoreOffer", 1, { confirm: "hendra" })).status()).toBe(
    200,
  );
  expect((await act("prepareLock", 2)).status()).toBe(200);
});

test("Halaman publik, FAQ, status sesi dan pintasan panen baru", async ({
  page,
}, info) => {
  for (const width of [1440, 360]) {
    await page.setViewportSize({ width, height: width === 360 ? 800 : 960 });
    await page.goto("/");
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("section#masalah article")).toHaveCount(3);
    await expect(page.locator("section#solusi .benefit")).toHaveCount(4);
    await expect(page.locator("section#faq details")).toHaveCount(8);
    await expect(page.locator(".hero a[href='/register']")).toBeVisible();
    await expect(page.locator(".scene img")).toBeVisible();
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(
        Array.from(document.images).map((i) => {
          i.loading = "eager";
          return i.decode();
        }),
      );
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
    await page.screenshot({
      path: info.outputPath("public-" + width + ".png"),
      fullPage: true,
    });
    const first = page.locator("#faq summary").first();
    await first.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#faq details[open]")).toHaveCount(1);
    if (width === 360) {
      await page.getByRole("button", { name: "Menu utama" }).click();
      await page.getByRole("link", { name: "Solusi" }).click();
      await expect(page).toHaveURL(/#solusi/);
    }
  }
  await demo(page);
  await page.goto("/");
  await page.getByRole("link", { name: "Buka Beranda" }).click();
  await btn(page, "Analisis cepat").click();
  await btn(page, "Gunakan panen baru").click();
  await page.getByLabel("Bobot awal (kg)").fill("300");
  await btn(page, "Lanjut ke tawaran").click();
  await expect(page.getByLabel("Ceritakan tawaran pengepul")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("Batas Pande melindungi ekstraksi dan analisis tanpa menghalangi akses panen", async ({
  request,
  baseURL,
}) => {
  test.skip(
    process.env.PD_ACCOUNT_TEST !== "local" ||
      !baseURL ||
      !["127.0.0.1", "localhost"].includes(new URL(baseURL).hostname),
    "Khusus server lokal terisolasi",
  );
  expect((await request.post(api, { data: { action: "demo" } })).ok()).toBe(
    true,
  );
  try {
    expect((await (await request.get(api)).json()).ai).toBe(false);
    const detail = { revision: 0, batch: "cabai", offer: "hendra" };
    const read = () =>
      request.post(api, {
        data: {
          ...detail,
          action: "extract",
          text: "Pak Hendra menawarkan Rp28.000/kg",
        },
      });
    for (let i = 0; i < 10; i++) expect((await read()).ok()).toBe(true);
    for (const r of [
      await read(),
      await request.post(api, { data: { ...detail, action: "analyze" } }),
    ]) {
      expect(r.status()).toBe(429);
      expect(r.headers()["retry-after"]).toBe("60");
      expect((await r.json()).error).toContain("10 permintaan Pande");
    }
    expect((await (await request.get(api)).json()).data.revision).toBe(0);
    expect((await request.get(api + "?view=price&batch=cabai")).ok()).toBe(
      true,
    );
    expect((await request.get("/api/health")).ok()).toBe(true);
  } finally {
    await request.post(api, { data: { action: "logout" } });
  }
});
