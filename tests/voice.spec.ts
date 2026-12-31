import { test, expect, type Page } from "@playwright/test";
const production = process.env.PD_VOICE_TEST === "vercel";
const site = production
  ? "https://panen-deal.vercel.app"
  : process.env.TEST_URL || "http://127.0.0.1:3140";
test.use({ baseURL: site });
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

async function demo(page: Page, supported = true) {
  // Substitute both browser interfaces before the application is loaded.
  // No permission grant, recorded audio, system playback or real speech service.
  await page.addInitScript((enabled) => {
    const state = {
      starts: 0,
      aborts: 0,
      cancels: 0,
      lang: "",
      spoken: "",
      voice: "",
      reads: 0,
    };
    let recognition: FakeRecognition;
    class FakeRecognition {
      lang = "";
      onstart = () => {};
      onerror = (_error: object) => {};
      onend = () => {};
      onresult = (_result: object) => {};
      start() {
        state.starts++;
        recognition = this;
        state.lang = this.lang;
        this.onstart();
      }
      stop() {
        this.onend();
      }
      abort() {
        state.aborts++;
        this.onend();
      }
    }
    class Utterance {
      constructor(public text: string) {}
    }
    const synth = Object.assign(new EventTarget(), {
      getVoices: () => [
        { lang: "en-US", localService: true },
        { lang: "id-ID", localService: false },
        { lang: "id-ID", localService: true },
      ],
      speak: (u: SpeechSynthesisUtterance) => {
        state.spoken = u.text;
        state.voice = u.voice?.lang + " " + u.voice?.localService;
        state.reads++;
      },
      cancel: () => {
        state.cancels++;
      },
    });
    Object.defineProperties(window, {
      speechTest: { value: state },
      SpeechRecognition: { value: undefined },
      webkitSpeechRecognition: { value: enabled ? FakeRecognition : undefined },
      SpeechSynthesisUtterance: { value: enabled ? Utterance : undefined },
      speechSynthesis: { value: enabled ? synth : undefined },
    });
    window.addEventListener("voice-test", (e) => {
      const detail = (e as CustomEvent).detail;
      if (detail.error) recognition.onerror(detail);
      else recognition.onresult({ results: [{ isFinal: true, 0: detail }] });
      recognition.onend();
    });
  }, supported);
  await page.goto("/");
  await button(page, "Coba Demo Gratis").first().click();
  await expect(
    page.getByRole("heading", { name: "Halo, Slamet!" }),
  ).toBeVisible();
  await page.goto("/panen/cabai");
  await page.getByRole("button", { name: /Pak Hendra.*28.000/ }).click();
}
const state = (page: Page) =>
  page.evaluate(() => Reflect.get(window, "speechTest"));
const speechEvent = (
  page: Page,
  detail: { error?: string; transcript?: string },
) =>
  page.evaluate(
    (d) => window.dispatchEvent(new CustomEvent("voice-test", { detail: d })),
    detail,
  );
test.beforeEach(async ({ page }) => {
  test.skip(
    !production &&
      (process.env.PD_ACCOUNT_TEST !== "local" ||
        !["localhost", "127.0.0.1"].includes(new URL(site).hostname)),
    "Pilih server uji.",
  );
  await page.setViewportSize({ width: 360, height: 800 });
});
test.afterEach(async ({ page }) => {
  if (page.url().startsWith(site + "/"))
    await page.request.post("/api/panen", { data: { action: "logout" } });
});

test("Dikte berizin mengisi teks tanpa transaksi dan suara mengikuti tawaran yang dipilih", async ({
  page,
}, info) => {
  await demo(page);
  const actions: string[] = [];
  await page.route("**/api/panen", (route) => {
    const req = route.request();
    if (req.method() === "POST") {
      const action = req.postDataJSON().action;
      actions.push(action);
      if (production || action !== "extract") return route.abort();
    }
    return route.continue();
  });
  const listen = button(page, "Dengarkan ringkasan");
  await expect(listen).toBeVisible();
  expect(await state(page)).toMatchObject({ starts: 0, reads: 0 });
  await listen.click();
  const first = await state(page);
  expect(first.voice).toBe("id-ID true");
  expect(first.spoken).toContain("31470000 rupiah");
  expect(first.spoken).toContain("930000 rupiah lebih rendah");
  expect(first.spoken).not.toMatch(/Hendra|Sari|Slamet/);
  await button(page, "Hentikan suara").click();
  await listen.click();
  await page.getByRole("button", { name: /Bu Sari.*27.000/ }).click();
  expect((await state(page)).cancels).toBe(2);
  await listen.click();
  expect((await state(page)).spoken).toContain("32400000 rupiah");
  expect((await state(page)).spoken).toContain("930000 rupiah lebih tinggi");
  await page
    .locator("#detail-offer")
    .screenshot({ path: info.outputPath("summary.png") });
  await button(page, "Tambah Tawaran").click();
  expect((await state(page)).cancels).toBe(3);
  await button(page, "Dari pesan").click();
  const field = page.getByLabel("Ceritakan tawaran pengepul");
  await field.fill("Pak Dedi");
  const start = button(page, "Dikte tawaran");
  const read = button(page, "Baca tawaran");
  await start.click();
  await expect(read).toBeDisabled();
  expect((await state(page)).lang).toBe("id-ID");
  await page
    .getByRole("dialog")
    .screenshot({ path: info.outputPath("dictation.png") });
  await speechEvent(page, {
    transcript: "nawar 28 ribu rupiah per kilogram, susut 5 persen",
  });
  await expect(field).toHaveValue(
    "Pak Dedi nawar 28 ribu rupiah per kilogram, susut 5 persen",
  );
  await expect(read).toBeEnabled();
  await expect(page.getByText(/Dikte selesai/)).toBeVisible();
  await field.fill(
    "Pak Dedi nawar 29 ribu rupiah per kilogram, susut 4 persen",
  );
  expect(actions).toEqual([]);
  expect(
    await page
      .getByRole("dialog")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
  if (!production) {
    await read.click();
    await expect(page.getByLabel("Harga (Rp/kg)")).toHaveValue("29000");
    await expect(page.getByLabel("Susut (%)")).toHaveValue("4");
    expect(actions).toEqual(["extract"]);
  }
});
test("Dikte dibatalkan atau ditolak tidak menghapus pesan", async ({
  page,
}) => {
  test.skip(production);
  await demo(page);
  await button(page, "Tambah Tawaran").click();
  await button(page, "Dari pesan").click();
  const field = page.getByLabel("Ceritakan tawaran pengepul");
  const start = button(page, "Dikte tawaran");
  await field.fill("Pak Dedi");
  await start.click();
  await button(page, "Batal dikte").click();
  await speechEvent(page, { transcript: "hasil terlambat" });
  await expect(field).toHaveValue("Pak Dedi");
  await start.click();
  await speechEvent(page, { error: "not-allowed" });
  await expect(page.getByText(/Izin mikrofon belum/)).toBeVisible();
  await start.click();
  await speechEvent(page, { transcript: "9".repeat(1000) });
  await expect(page.getByText(/melebihi 1.000/)).toBeVisible();
  await expect(field).toHaveValue("Pak Dedi");
  await start.click();
  await button(page, "Formulir").click();
  expect((await state(page)).aborts).toBe(2);
  await button(page, "Dari pesan").click();
  await expect(field).toHaveValue("Pak Dedi");
});
test("Tanpa dukungan suara, petani tetap dapat mengetik tawaran", async ({
  page,
}) => {
  test.skip(production);
  await demo(page, false);
  await expect(page.getByText(/Pembacaan suara belum didukung/)).toBeVisible();
  await button(page, "Tambah Tawaran").click();
  await button(page, "Dari pesan").click();
  await expect(button(page, "Dikte tawaran")).toHaveCount(0);
  await expect(page.getByText(/Dikte belum didukung/)).toBeVisible();
  await page
    .getByLabel("Ceritakan tawaran pengepul")
    .fill("Pak Budi nawar 30 ribu");
  await expect(button(page, "Baca tawaran")).toBeEnabled();
});
