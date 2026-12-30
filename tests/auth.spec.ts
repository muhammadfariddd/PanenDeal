import { test, expect, type Page } from "@playwright/test";

test.beforeEach(({ baseURL }) => {
  test.skip(
    !baseURL || !["127.0.0.1", "localhost"].includes(new URL(baseURL).hostname),
    "Gunakan server lokal untuk simulasi tautan email.",
  );
});

async function register(page: Page) {
  await page.goto("/register");
  await page.getByLabel("Nama lengkap").fill("Ayu Tani");
  await page.getByLabel("Provinsi").selectOption("Jawa Timur");
  await page.getByLabel("Kota / kabupaten").fill("Malang");
  await page.getByLabel("Email", { exact: true }).fill("ayu@example.invalid");
  await page.locator('input[name="password"]').fill(crypto.randomUUID());
  await page.getByRole("button", { name: "Daftar", exact: true }).click();
}

test("Konfirmasi email tidak membuka dashboard atau menyisakan formulir", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 360, height: 760 });
  let submits = 0;
  await page.route("**/api/panen", async (route) => {
    expect(route.request().postDataJSON().action).toBe("register");
    submits++;
    await route.fulfill({ status: 202, json: { confirmationRequired: true } });
  });
  await register(page);
  await expect(
    page.getByRole("heading", { name: "Periksa emailmu" }),
  ).toBeFocused();
  await expect(page.getByRole("status")).toContainText("ayu@example.invalid");
  await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
  await expect(page.locator('input[name="password"]')).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({ path: info.outputPath("confirmation.png") });
  await page.getByRole("link", { name: "Lanjut ke halaman masuk" }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect(submits).toBe(1);
});

test("Konfirmasi memerlukan login terpisah dan fragmen dibersihkan", async ({
  page,
}) => {
  await page.goto("/login#access_token=fake&refresh_token=sample&type=signup");
  await expect(page).toHaveURL(/\/login$/);
  await expect(
    page.getByText(/yang kamu gunakan saat mendaftar/),
  ).toBeVisible();
  await expect(page.getByLabel("Email", { exact: true })).toBeVisible();
  expect(
    (await page.context().cookies()).some((c) => c.name.startsWith("pd_")),
  ).toBe(false);
  await page.goto(
    "/login?error=access_denied&error_code=otp_expired#error_description=untrusted",
  );
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "kedaluwarsa",
  );
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.locator("body")).not.toContainText("untrusted");
});

test("Tautan lama menuju halaman masuk dan bagian FAQ tetap dapat dibuka", async ({
  page,
}) => {
  await page.goto("/#access_token=fake&refresh_token=sample&type=signup");
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/#faq");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page).toHaveURL(/\/#faq$/);
});

test("Pendaftaran terbatas tetap menyediakan jalur demo", async ({ page }) => {
  await page.route("**/api/panen", (route) =>
    route.fulfill({
      status: 403,
      json: { error: "Pendaftaran masih terbatas." },
    }),
  );
  await register(page);
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Pendaftaran masih terbatas",
  );
  await expect(
    page.getByRole("button", { name: "Coba Demo Gratis" }),
  ).toBeEnabled();
  await expect(page).toHaveURL(/\/register$/);
});
