import { test, expect } from "@playwright/test";
import { writeFile } from "node:fs/promises";
import type { Batch, Trace } from "../src/lib/domain";
import { calc } from "../src/lib/domain";

test("Gemini membandingkan lalu menyiapkan draf tanpa melakukan pengiriman", async ({
  page,
}, info) => {
  test.skip(
    process.env.PD_GEMINI_TEST !== "free-confirmed",
    "Pengujian ini menggunakan kuota Gemini dan harus diaktifkan secara eksplisit.",
  );
  test.setTimeout(150000);
  const root = "http://127.0.0.1:3145";
  const api = root + "/api/panen";
  await page.setViewportSize({ width: 1366, height: 900 });
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const evidence: {
    scenario: string;
    execution_mode: string;
    model: string;
    calls: number;
    ms: number;
    tools: Trace["steps"];
    source?: string;
    price: number | null;
    net: number;
    delivery: boolean;
    locked: boolean;
  }[] = [];
  await page.goto(root);
  await button("Coba Demo Gratis").first().click();
  await expect(
    page.getByRole("heading", { name: "Halo, Slamet!" }),
  ).toBeVisible();
  try {
    const profile = await (await page.request.get(api)).json();
    expect(profile.data.demo).toBe(true);
    expect(profile.ai).toBe(true);
    expect(profile.postgres).toBe(true);
    expect(profile.market).toBe(false);
    await page.getByText("Cabai Merah Keriting").first().click();
    await page.getByRole("button", { name: /Pak Hendra.*28.000/ }).click();
    const required = [
      "calculate_net_income",
      "compare_offers",
      "get_bapanas_producer_price",
      "simulate_counter",
    ];
    for (const draft of [false, true]) {
      const [res] = await Promise.all([
        page.waitForResponse(
          (r) =>
            r.url() === api &&
            r.request().method() === "POST" &&
            r.request().postDataJSON().action === "analyze",
          { timeout: 55000 },
        ),
        button(draft ? "Siapkan tawar balik" : "Analisis Pak Hendra").click(),
      ]);
      expect(res.ok()).toBe(true);
      const state = await res.json();
      const batch: Batch = state.data.batches.find(
        (item: Batch) => item.id === "cabai",
      );
      const offer = batch.offers.find((o) => o.id === "hendra")!;
      const trace = offer.trace!;
      const tools = trace.steps.map((s) => s.tool);
      console.log(
        draft ? "Tawar balik" : "Bandingkan",
        trace.mode,
        trace.fallbackReason || "",
        trace.ms,
        "ms",
        trace.modelCalls || 0,
        "panggilan model",
        tools.join(" → "),
      );
      expect(trace.mode, trace.note).toBe("gemini-3.5-flash-lite");
      expect(trace.fallbackReason).toBeUndefined();
      expect(trace.modelCalls).toBeGreaterThanOrEqual(1);
      expect(trace.modelCalls).toBeLessThanOrEqual(5);
      expect(tools).toEqual(expect.arrayContaining(required));
      expect(tools.includes("create_negotiation_proposal")).toBe(draft);
      expect(batch.logs.some((l) => l.delivery)).toBe(false);
      expect(batch.deal).toBeUndefined();
      expect(offer.pending?.price).toBe(draft ? 29000 : undefined);
      const net = calc(batch.weight, {
        ...offer,
        price: offer.pending?.price ?? offer.price,
      }).net;
      expect(net).toBe(draft ? 32610000 : 31470000);
      evidence.push({
        scenario: draft ? "Tawar balik" : "Perbandingan",
        execution_mode: "AI_AGENT",
        model: trace.mode,
        calls: trace.modelCalls!,
        ms: trace.ms,
        tools: trace.steps,
        source: trace.market?.source,
        price: offer.pending?.price ?? null,
        net,
        delivery: false,
        locked: false,
      });
      if (draft) {
        const dialog = page.getByRole("dialog");
        await expect(dialog).toBeVisible();
        await expect(page.getByLabel("Harga tawar balik (Rp/kg)")).toHaveValue(
          "29000",
        );
        await dialog.screenshot({ path: info.outputPath("persetujuan.png") });
        await dialog.getByText("Tinjau nanti").click();
        await expect(dialog).toHaveCount(0);
      } else {
        await expect(page.getByRole("dialog")).toHaveCount(0);
      }
      const panel = page
        .locator("section.panel")
        .filter({
          has: page.getByRole("heading", { name: "Proses Pande", exact: true }),
        })
        .last();
      await expect(
        panel.getByText("Dianalisis Gemini", { exact: true }),
      ).toBeVisible();
      const details = panel.locator(".audit details").first();
      if (!(await details.evaluate((el) => (el as HTMLDetailsElement).open)))
        await details.locator("summary").click();
      await expect(details.locator("pre")).toContainText("AI_AGENT");
      await expect(details.locator("pre")).toContainText(trace.mode);
      await panel.screenshot({
        path: info.outputPath(draft ? "tawar.png" : "banding.png"),
      });
      await details.locator("summary").click();
    }
    const after = await (await page.request.get(api)).json();
    const saved: Batch = after.data.batches.find(
      (b: Batch) => b.id === "cabai",
    );
    expect(saved.logs.filter((l) => l.trace?.modelCalls)).toHaveLength(2);
    expect(saved.logs.some((l) => l.delivery)).toBe(false);
    expect(saved.deal).toBeUndefined();
    await writeFile(
      info.outputPath("jejak-gemini.json"),
      JSON.stringify(
        {
          checkedAt: new Date().toISOString(),
          synthetic: true,
          scenarios: evidence,
        },
        null,
        2,
      ),
    );
  } finally {
    const logout = await page.request.post(api, { data: { action: "logout" } });
    expect(logout.ok()).toBe(true);
  }
});
