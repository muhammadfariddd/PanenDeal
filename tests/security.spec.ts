import { test, expect } from "@playwright/test";
const production = process.env.PD_SECURITY_TEST === "vercel";
const site = production
  ? "https://panen-deal.vercel.app"
  : process.env.TEST_URL || "http://127.0.0.1:3140";
test.use({ baseURL: site });

test("Kebijakan halaman menjaga login, hidrasi dan sesi demo tanpa pelanggaran CSP", async ({
  page,
}) => {
  test.skip(
    !production &&
      (process.env.PD_ACCOUNT_TEST !== "local" ||
        !["127.0.0.1", "localhost"].includes(new URL(site).hostname)),
  );
  const violations: string[] = [];
  const errors: string[] = [];
  await page.exposeFunction("reportPolicy", (directive: string) =>
    violations.push(directive),
  );
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (e) => {
      Reflect.get(window, "reportPolicy")(e.effectiveDirective);
    });
  });
  page.on("pageerror", (e) => errors.push(e.name));
  const nonces = new Set<string>();
  const visit = async (path: string) => {
    const response = await page.goto(path);
    expect(response?.ok()).toBeTruthy();
    const h = response!.headers();
    const csp = h["content-security-policy"];
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'none'");
    expect(csp).toContain("form-action 'self'");
    expect(csp).toContain("script-src-attr 'none'");
    expect(csp).not.toContain("'unsafe-eval'");
    expect(h["permissions-policy"]).toContain("microphone=(self)");
    if (path === "/") {
      await expect(
        page
          .getByRole("button", { name: "Coba Demo Gratis", exact: true })
          .first(),
      ).toBeVisible();
      return;
    }
    const scripts = csp
      .split(";")
      .find((s: string) => s.trim().startsWith("script-src "))!;
    expect(scripts).toContain("'strict-dynamic'");
    expect(scripts).not.toContain("'unsafe-inline'");
    expect(h["cache-control"]).toContain("no-store");
    const nonce = scripts.match(/'nonce-([^']+)'/)?.[1];
    expect(nonce).toBeTruthy();
    expect(nonces.has(nonce!)).toBe(false);
    nonces.add(nonce!);
    const inline = await page
      .locator("script:not([src])")
      .evaluateAll((elements) =>
        elements.map((el) => (el as HTMLScriptElement).nonce),
      );
    expect(inline.length).toBeGreaterThan(0);
    expect(inline.every((item) => item === nonce)).toBe(true);
  };
  await visit("/login");
  await visit("/login");
  await visit("/register");
  await visit("/");
  await page
    .getByRole("button", { name: "Coba Demo Gratis", exact: true })
    .first()
    .click();
  try {
    await expect(
      page.getByRole("heading", { name: "Halo, Slamet!" }),
    ).toBeVisible();
    for (const path of [
      "/dashboard",
      "/panen",
      "/riwayat",
      "/pengaturan",
      "/panen/cabai",
    ]) {
      await visit(path);
      await expect(page.getByRole("navigation").first()).toBeVisible();
    }
    await page.getByRole("button", { name: /Pak Hendra.*28.000/ }).click();
    await expect(
      page.getByRole("heading", { name: "Rincian Pak Hendra" }),
    ).toBeVisible();
    expect(violations).toEqual([]);
    expect(errors).toEqual([]);
    console.log(
      nonces.size,
      "nonce unik, tanpa kesalahan CSP atau JavaScript.",
    );
  } finally {
    await page.request.post("/api/panen", { data: { action: "logout" } });
    expect((await page.request.get("/api/panen")).status()).toBe(401);
  }
});
