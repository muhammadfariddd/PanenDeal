import { test, expect } from "@playwright/test";
import type { Batch } from "../src/lib/domain";
const local = process.env.PD_ACCOUNT_TEST === "local";
const production = process.env.PD_AGENT_TEST === "vercel";
const site = production
  ? "https://panen-deal.vercel.app"
  : process.env.TEST_URL || "http://127.0.0.1:3140";
test.use({ baseURL: site });
test("Progres asli, revisi, dan jejak Pande tanpa Gemini", async ({
  page,
}, info) => {
  test.skip(
    !production &&
      (!local || !["127.0.0.1", "localhost"].includes(new URL(site).hostname)),
    "Uji hanya pada lingkungan yang dipilih",
  );
  await page.setViewportSize({ width: 360, height: 800 });
  const api = "/api/panen";
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  await page.goto("/");
  await btn("Coba Demo Gratis").first().click();
  await expect(
    page.getByRole("heading", { name: "Halo, Slamet!" }),
  ).toBeVisible();
  try {
    await page.goto("/pengaturan");
    const choice = page.getByLabel(
      "Gunakan mode lokal tanpa Gemini di tab ini",
    );
    await choice.check();
    await expect(choice).toBeChecked();
    if (!production) {
      // Hold an actual event at the browser boundary long enough to inspect the compact layout.
      await page.addInitScript(() => {
        const original = window.fetch.bind(window);
        window.fetch = async (input, init) => {
          const r = await original(input, init);
          if (
            !r.body ||
            !r.headers.get("content-type")?.includes("application/x-ndjson")
          )
            return r;
          let pending = "";
          const chunks = r.body
            .pipeThrough(new TextDecoderStream())
            .pipeThrough(
              new TransformStream<string, string>({
                async transform(chunk, controller) {
                  const lines = (pending + chunk).split("\n");
                  pending = lines.pop()!;
                  for (const line of lines) {
                    if (!line) continue;
                    controller.enqueue(line + "\n");
                    if (
                      line.includes('"running":["get_bapanas_producer_price"]')
                    ) {
                      await new Promise((resolve) =>
                        window.addEventListener("resume-progress", resolve, {
                          once: true,
                        }),
                      );
                    }
                  }
                },
              }),
            )
            .pipeThrough(new TextEncoderStream());
          return new Response(chunks, { headers: r.headers, status: r.status });
        };
      });
    }
    await page.route("**/api/panen", (route) => {
      const req = route.request();
      if (
        req.method() === "POST" &&
        ["analyze", "offer", "extract"].includes(req.postDataJSON().action) &&
        req.postDataJSON().localOnly !== true
      )
        return route.abort();
      return route.continue();
    });
    await page.goto("/panen/cabai");
    await page.getByRole("button", { name: /Pak Hendra.*28.000/ }).click();
    const event = page.waitForResponse(
      (r) => r.request().method() === "POST" && r.url() === site + api,
    );
    await btn("Siapkan tawar balik").click();
    const response = await event;
    expect(response.headers()["content-type"]).toContain(
      "application/x-ndjson",
    );
    expect(response.headers()["cache-control"]).toContain("no-store");
    if (!production) {
      const dialog = page.getByRole("dialog", {
        name: "Pande memeriksa tawaran",
      });
      await expect(dialog.locator("li.complete")).toHaveCount(2);
      await expect(dialog.locator("li.working")).toContainText(
        "Periksa acuan Bapanas",
      );
      expect(
        await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
      ).toBe(true);
      await dialog.screenshot({ path: info.outputPath("progress-360.png") });
      await page.evaluate(() =>
        window.dispatchEvent(new Event("resume-progress")),
      );
    }
    await expect(
      page.getByRole("heading", { name: "Tinjau tawar balik" }),
    ).toBeVisible();
    const lines = (await response.text())
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));
    const last = lines.at(-1);
    expect(last.type).toBe("result");
    expect(lines.at(-2).progress.saving).toBe(true);
    expect(
      lines.slice(0, -1).every((line) => line.type === "progress"),
    ).toBeTruthy();
    expect(JSON.stringify(lines.slice(0, -1))).not.toMatch(
      /Hendra|Slamet|token|phone|price":|intro"/,
    );
    const batch: Batch = last.result.data.batches[0];
    const offer = batch.offers.find((o) => o.id === "hendra")!;
    expect(offer.trace).toMatchObject({
      fallbackReason: "LOCAL_CHOICE",
      modelCalls: 0,
    });
    expect(offer.pending?.analysisId).toBe(offer.trace?.id);
    expect(offer.trace?.id).toBeTruthy();
    console.log(
      "Progres",
      lines.length - 1,
      "langkah",
      offer.trace?.steps.length,
      "panggilan model",
      offer.trace?.modelCalls,
    );
    await page.getByLabel("Pesan pembuka").fill("Hai");
    await expect(btn("Setujui & kirim uji")).toBeDisabled();
    await page.getByLabel("Pesan pembuka").fill("a".repeat(1500));
    await expect(btn("Tinjau nanti")).toBeDisabled();
    await page
      .getByLabel("Pesan pembuka")
      .fill("Terima kasih, boleh kita sepakati harga ini?");
    await page.getByLabel("Harga tawar balik (Rp/kg)").fill("29100");
    await btn("Tinjau nanti").click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.reload();
    await btn("Tinjau Pak Hendra").click();
    await expect(page.getByLabel("Harga tawar balik (Rp/kg)")).toHaveValue(
      "29100",
    );
    if (production) await btn("Tolak draf").click();
    else {
      await btn("Setujui & kirim uji").click();
      await expect(page.getByRole("dialog")).toContainText("HTTP 200");
      await btn("Kembali ke panen").click();
    }
    await page.getByRole("button", { name: /Pak Hendra.*28.000/ }).click();
    const audit = page.locator(".audit:visible").first();
    await expect(audit).toContainText("Draf diperbarui");
    await expect(audit).toContainText(production ? "Draf ditolak" : "HTTP 200");
    await audit.getByText("Detail teknis agen").click();
    const proof = JSON.parse(await audit.locator("pre").innerText());
    expect(proof.id_analisis).toBe(offer.trace!.id);
    expect(proof.keputusan_petani).toHaveLength(2);
    expect(proof.keputusan_petani[0].persetujuan).not.toBe(offer.pending!.id);
    expect(proof.keputusan_petani[0].persetujuan).toBe(
      proof.keputusan_petani[1].persetujuan,
    );
    if (production)
      expect(proof.keputusan_petani[1].pengiriman).toBeUndefined();
    else expect(proof.keputusan_petani[1].pengiriman.http).toBe(200);
    await audit.getByText("Detail teknis agen").click();
    await page.setViewportSize({ width: 1366, height: 940 });
    await audit.screenshot({ path: info.outputPath("audit.png") });
  } finally {
    await page.request.post(api, { data: { action: "logout" } });
    expect((await page.request.get(api)).status()).toBe(401);
  }
});
