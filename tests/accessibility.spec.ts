import { test, expect, type Page } from "@playwright/test";
import type { AxeResults } from "axe-core";
import { writeFile } from "node:fs/promises";
const origin = process.env.TEST_URL || "http://127.0.0.1:3140";
const local =
  process.env.PD_ACCOUNT_TEST === "local" &&
  ["localhost", "127.0.0.1"].includes(new URL(origin).hostname);
test.use({ viewport: { width: 360, height: 800 }, reducedMotion: "reduce" });
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

test("Aksesibilitas dan target sentuh 44 px di layar 360 px", async ({
  page,
}, info) => {
  test.skip(!local, "Hanya dijalankan pada server uji lokal");
  test.setTimeout(160000);
  await page.addInitScript({ path: require.resolve("axe-core/axe.min.js") });
  const report: unknown[] = [];
  const errors: string[] = [];
  async function audit(view: string) {
    await page.evaluate(() => document.fonts.ready);
    const scan = await page.evaluate(async () => {
      const root = document.querySelector("dialog[open]") || document;
      const targets = [
        ...root.querySelectorAll<HTMLElement>(
          "button, a[href], input:not([type=hidden]), select, textarea, summary",
        ),
      ]
        .map((el) => {
          const hit =
            (el instanceof HTMLInputElement &&
              ["checkbox", "radio"].includes(el.type) &&
              el.labels?.[0]) ||
            el;
          if (!hit.checkVisibility({ visibilityProperty: true })) return;
          const { width, height } = hit.getBoundingClientRect();
          return {
            name: (
              el.getAttribute("aria-label") ||
              hit.innerText ||
              el.getAttribute("name") ||
              el.tagName
            )
              .trim()
              .slice(0, 35),
            width: Math.floor(width),
            height: Math.floor(height),
          };
        })
        .filter((t) => t !== undefined);
      const axe = (
        window as unknown as {
          axe: { run: (cfg: object) => Promise<AxeResults> };
        }
      ).axe;
      const { violations, incomplete } = await axe.run({
        runOnly: {
          type: "tag",
          values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
        },
      });
      return {
        count: targets.length,
        small: targets.filter((t) => t.width < 44 || t.height < 44),
        overflow:
          document.documentElement.scrollWidth > window.innerWidth ||
          (root instanceof HTMLElement &&
            root.scrollWidth > root.clientWidth + 1),
        violations: violations.map((v) => ({
          id: v.id,
          nodes: v.nodes.map((n) => ({
            target: n.target,
            summary: n.failureSummary,
          })),
        })),
        manual: incomplete.map((v) => v.id),
      };
    });
    report.push({ view, ...scan });
    console.log(
      view,
      scan.count,
      JSON.stringify(
        scan.small.map((t) => t.name + " " + t.width + "x" + t.height),
      ),
      scan.violations.map((v) => v.id).join(","),
    );
    if (scan.overflow || scan.small.length || scan.violations.length)
      errors.push(view);
  }
  await page.goto("/");
  await audit("beranda");
  await button(page, "Menu utama").click();
  await audit("menu");
  await page.goto("/login");
  await audit("masuk");
  await page.goto("/register");
  await audit("daftar");
  await page.goto("/");
  await button(page, "Coba Demo Gratis").first().click();
  await expect(
    page.getByRole("heading", { name: "Halo, Slamet!" }),
  ).toBeVisible();
  try {
    await audit("dashboard");
    for (const [path, name] of [
      ["/pengaturan", "pengaturan"],
      ["/riwayat", "riwayat"],
      ["/panen", "panen"],
      ["/panen/cabai", "rincian"],
    ]) {
      await page.goto(path);
      await expect(page.locator("main h1")).toBeVisible();
      await audit(name);
    }
    await button(page, "Tambah Tawaran").click();
    await audit("formulir");
    await button(page, "Dari pesan").click();
    await audit("pesan");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: /Pak Hendra.*28.000/ }).click();
    await button(page, "Bandingkan rincian (2)").click();
    await audit("perbandingan");
    await button(page, "Siapkan tawar balik").click();
    await expect(
      page.getByRole("heading", { name: "Tinjau tawar balik" }),
    ).toBeVisible();
    await audit("draf");
  } finally {
    await page.request.post("/api/panen", { data: { action: "logout" } });
    await writeFile(
      info.outputPath("audit.json"),
      JSON.stringify(report, null, 2),
    );
  }
  expect(errors).toEqual([]);
});
test("Fokus keyboard, Escape dan gerakan minimal di menu, FAQ dan dialog", async ({
  page,
}, info) => {
  const production = process.env.PD_UX_TEST === "vercel";
  test.skip(!local && !production);
  const site = production ? "https://panen-deal.vercel.app" : origin;
  await page.goto(site + "/");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Lewati ke konten utama" });
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#konten")).toBeFocused();
  const trigger = button(page, "Menu utama");
  await trigger.focus();
  await page.keyboard.press("Enter");
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator("#menu-utama a").first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  const faq = page.locator("#faq summary").first();
  await faq.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#faq details").first()).toHaveAttribute(
    "open",
    "",
  );
  await page.keyboard.press("Escape");
  await expect(page.locator("#faq details").first()).not.toHaveAttribute(
    "open",
    "",
  );
  await expect(faq).toBeFocused();
  expect(
    await page.evaluate(
      () => getComputedStyle(document.documentElement).scrollBehavior,
    ),
  ).toBe("auto");
  await button(page, "Coba Demo Gratis").first().click();
  await expect(
    page.getByRole("heading", { name: "Halo, Slamet!" }),
  ).toBeVisible();
  try {
    await page.goto(site + "/panen/cabai");
    const add = button(page, "Tambah Tawaran");
    await add.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Tambah tawaran" });
    await expect(dialog).toBeVisible();
    await expect(button(page, "Tutup")).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(button(page, "Formulir")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(add).toBeFocused();
    await button(page, "Bandingkan rincian (2)").click();
    await expect(button(page, "Dipilih Bu Sari")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await page.screenshot({
      path: info.outputPath("panen-mobile.png"),
      fullPage: true,
    });
    for (const width of [390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
  } finally {
    await page.request.post(site + "/api/panen", {
      data: { action: "logout" },
    });
  }
});
