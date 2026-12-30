import { test, expect } from "@playwright/test";
test("Pratinjau Supabase dan demo SQLite mempertahankan sesi masing-masing", async ({
  context,
}) => {
  test.skip(
    process.env.PD_DUAL_TEST !== "1",
    "Memerlukan dua server PanenDeal di port 3140 dan 3145",
  );
  const app = (port: number) => "http://127.0.0.1:" + port + "/api/panen";
  const api = context.request;
  const post = async (port: number, action: string) => {
    const r = await api.post(app(port), { data: { action } });
    expect(r.ok()).toBeTruthy();
  };
  const state = async (port: number) => {
    const r = await api.get(app(port));
    expect(r.ok()).toBeTruthy();
    return r.json();
  };
  await post(3140, "demo");
  try {
    await post(3145, "demo");
    try {
      expect((await state(3140)).postgres).toBe(false);
      expect((await state(3145)).postgres).toBe(true);
      const names = (await context.cookies())
        .filter((c) => c.httpOnly)
        .map((c) => c.name);
      expect(names).toContain("pd_cloud_token");
      expect(names).toContain("pd_token");
    } finally {
      await post(3145, "logout");
    }
    expect((await api.get(app(3145))).status()).toBe(401);
    expect((await state(3140)).data.demo).toBe(true);
  } finally {
    await post(3140, "logout");
  }
});
