import { test, expect, type Page } from "@playwright/test";
import { writeFile } from "node:fs/promises";
import type { Workspace } from "../src/lib/domain";
import { readAnalysis } from "../src/lib/progress";

const draftOnly = process.env.PD_TIMING_TEST === "vercel-draft-confirmed";
const live =
  draftOnly || process.env.PD_TIMING_TEST === "vercel-free-confirmed";
const site = live
  ? "https://panen-deal.vercel.app"
  : process.env.TEST_URL || "http://127.0.0.1:3140";
const local =
  process.env.PD_ACCOUNT_TEST === "local" &&
  ["localhost", "127.0.0.1"].includes(new URL(site).hostname);
const api = site + "/api/panen";
test.use({ baseURL: site, viewport: { width: 360, height: 800 } });
test.describe.configure({ retries: 0 });

async function measure(page: Page, action: "analyze" | "sandbox") {
  const analyze = action === "analyze";
  const control = page.getByRole("button", {
    name: analyze ? "Siapkan tawar balik" : "Setujui & kirim uji",
    exact: true,
  });
  const title = analyze ? "Tinjau tawar balik" : "Pengiriman uji berhasil";
  // Browser timestamps exclude Playwright's scrolling and locator polling.
  await control.evaluate((el, title) => {
    el.addEventListener(
      "click",
      () => {
        performance.mark("pd-click");
        const watch = new MutationObserver(() => {
          const heading = document.querySelector("dialog[open] h2");
          if (heading?.textContent?.trim() !== title) return;
          watch.disconnect();
          requestAnimationFrame(() =>
            requestAnimationFrame(() =>
              performance.measure("pd-dialog", "pd-click"),
            ),
          );
        });
        watch.observe(document.body, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ["open"],
        });
      },
      { once: true, capture: true },
    );
  }, title);
  const [r] = await Promise.all([
    page.waitForResponse(
      (r) =>
        r.url() === api &&
        r.request().method() === "POST" &&
        r.request().postDataJSON().action === action,
    ),
    control.click(),
  ]);
  expect(r.ok()).toBe(true);
  const payload = r.request().postDataJSON();
  expect(payload.batch).toBe("cabai");
  expect(payload.offer).toBe("hendra");
  if (!analyze) expect(payload.destination).toBe("internal");
  await r.finished();
  const result: { data: Workspace } = analyze
    ? await readAnalysis(new Response(new Uint8Array(await r.body())), () => {})
    : await r.json();
  const batch = result.data.batches.find((b) => b.id === "cabai")!;
  const offer = batch.offers.find((o) => o.id === "hendra")!;
  expect(batch.deal).toBeUndefined();
  expect(result.data.demo).toBe(true);
  const trace = offer.trace!;
  if (analyze) {
    expect(offer.pending?.price).toBe(29000);
    expect(trace.decision?.net).toBe(32610000);
    expect(trace.modelCalls).toBeLessThanOrEqual(5);
    if (!live) expect(trace.modelCalls).toBe(0);
  } else {
    expect(batch.logs[0]).toMatchObject({
      status: 200,
      delivery: { state: "done", destination: "Sistem uji PanenDeal" },
    });
    expect(offer.pending).toBeUndefined();
  }
  await expect(
    page.getByRole("heading", { name: title, exact: true }),
  ).toBeVisible();
  await page.waitForFunction(
    () => performance.getEntriesByName("pd-dialog").length > 0,
  );
  const uiMs = await page.evaluate(() => {
    const ms = performance.getEntriesByName("pd-dialog").at(-1)!.duration;
    performance.clearMarks("pd-click");
    performance.clearMeasures("pd-dialog");
    return Math.round(ms);
  });
  const { responseEnd } = r.request().timing();
  expect(responseEnd).toBeGreaterThan(0);
  const limit = analyze ? 8000 : 5000;
  return {
    action,
    requestMs: Math.ceil(responseEnd),
    uiMs,
    limit,
    withinTarget: responseEnd < limit,
    ...(analyze
      ? {
          engine: trace.mode,
          engineMs: trace.ms,
          calls: trace.modelCalls,
          price: trace.market?.source,
          fallback: trace.fallbackReason,
        }
      : { internalStatus: batch.logs[0].status }),
  };
}

test(
  draftOnly
    ? "Durasi satu analisis demo tanpa persetujuan"
    : "Durasi dua analisis dan persetujuan demo ke penerima internal",
  async ({ page }, info) => {
    test.skip(
      !local && !live,
      "Pengujian Vercel memerlukan izin eksplisit untuk dua analisis dan dua pengiriman internal.",
    );
    test.setTimeout(125000);
    await page.goto("/");
    await page
      .getByRole("button", { name: "Coba Demo Gratis", exact: true })
      .first()
      .click();
    await expect(
      page.getByRole("heading", { name: "Halo, Slamet!" }),
    ).toBeVisible();
    const rows = [];
    try {
      const profile = await (await page.request.get(api)).json();
      expect(profile.data.demo).toBe(true);
      expect(profile.data.hook).toBeFalsy();
      expect(profile.webhook).toBeNull();
      expect(profile.ai).toBe(live);
      await page.getByText("Cabai Merah Keriting").first().click();
      await page.getByRole("button", { name: /Pak Hendra.*28.000/ }).click();
      if (draftOnly) {
        const row = { run: 1, ...(await measure(page, "analyze")) };
        rows.push(row);
        console.log("TIMING", JSON.stringify(row));
        await expect(
          page.getByRole("button", {
            name: "Setujui & kirim uji",
            exact: true,
          }),
        ).toBeVisible();
        await page
          .getByRole("dialog")
          .screenshot({ path: info.outputPath("tinjau.png") });
        expect(row.withinTarget).toBe(true);
        expect("engine" in row && row.engine !== "Kalkulator lokal").toBe(true);
        return;
      }
      for (const run of [1, 2]) {
        for (const action of ["analyze", "sandbox"] as const) {
          const row = { run, ...(await measure(page, action)) };
          rows.push(row);
          console.log("TIMING", JSON.stringify(row));
        }
        await page
          .getByRole("button", { name: "Kembali ke panen", exact: true })
          .click();
      }
    } finally {
      await page.request.post(api, { data: { action: "logout" } });
      await writeFile(
        info.outputPath("timing.json"),
        JSON.stringify(
          { site, checkedAt: new Date().toISOString(), rows },
          null,
          2,
        ),
      );
    }
    expect(rows.filter((row) => !row.withinTarget)).toEqual([]);
  },
);
