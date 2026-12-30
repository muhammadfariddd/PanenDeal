// Integration test for a dedicated, empty pair of Supabase test accounts.
// Creates a real synthetic deal. Supply the accounts through QA-only variables.
import assert from "node:assert/strict";
export async function verifyAccounts(accounts) {
  const host = "http://127.0.0.1:3145";
  function newSession() {
    let cookie = "";
    async function request(path, body, expect = 200) {
      const res = await fetch(host + path, {
        method: body ? "POST" : "GET",
        headers: {
          "Content-Type": "application/json",
          Origin: host,
          Cookie: cookie,
        },
        body: body ? JSON.stringify(body) : undefined,
        redirect: "error",
        signal: AbortSignal.timeout(45000),
      });
      if (res.headers.has("set-cookie"))
        cookie = res.headers.get("set-cookie").split(";")[0];
      assert.equal(
        res.status,
        expect,
        (body?.action || path.split("?")[0]) + " HTTP " + res.status,
      );
      return res;
    }
    const account = async (body, expect) =>
      (await request("/api/panen", body, expect)).json();
    const pdf = async (path, code = 200) => {
      const res = await request(path, null, code);
      if (code === 200) {
        assert.equal(
          res.headers.get("X-PanenDeal-Archive"),
          "private",
          "PDF belum tersimpan",
        );
        assert.equal(
          Buffer.from(await res.arrayBuffer())
            .subarray(0, 5)
            .toString(),
          "%PDF-",
        );
      }
    };
    return { account, pdf, request };
  }
  const [a, b] = accounts.map(() => newSession());
  const login = async (client, user) =>
    client.account({
      action: "login",
      email: user.email,
      password: user.password,
    });
  await login(a, accounts[0]);
  await login(b, accounts[1]);
  try {
    const state = await a.account();
    assert.equal(state.postgres, true);
    assert.equal(state.storage, true);
    assert.equal(state.data.demo, false);
    assert.equal(state.ai, false, "Uji akun memerlukan kalkulator lokal");
    assert.equal(state.market, false);
    console.log("[OK] Dua akun uji masuk melalui Supabase Auth");
    let revision = state.data.revision;
    let batch, offer;
    const act = async (action, params = {}) => {
      const r = await a.account({ action, revision, batch, offer, ...params });
      revision = r.data.revision;
      return r;
    };
    batch = (
      await act("create", {
        crop: "Cabai Merah Keriting",
        weight: 1200,
        grade: "Grade A",
        date: new Date().toISOString().slice(0, 10),
        province: "Jawa Timur",
        city: "Blitar",
      })
    ).focus;
    const terms = {
      name: "Pengepul Uji",
      shrink: 5,
      price: 28000,
      transport: 350000,
      packaging: 100000,
      labor: 0,
      commission: 0,
      other: 0,
    };
    offer = (await act("offer", { terms })).focus;
    const current = (r) => r.data.batches.find((b) => b.id === batch);
    const proposal = (r) =>
      current(r).offers.find((o) => o.id === offer).pending;
    const draft = proposal(await act("analyze", { target: 32400000 }));
    assert.equal(draft.price, 29000);
    const sent = await act("sandbox", {
      price: draft.price,
      intro: draft.intro,
      proposalId: draft.id,
      approved: true,
      destination: "internal",
      waive: false,
    });
    const event = current(sent).logs.find((l) => l.delivery);
    assert.equal(event.delivery.state, "done", "Penerimaan internal");
    assert.equal(sent.archive, "stored", "Arsip usulan");
    const quote = "/api/nota/" + batch + "?quote=" + event.id;
    await a.pdf(quote);
    console.log(
      "[OK] Usulan diterima webhook internal dan PDF tawar balik tersimpan privat",
    );
    await act("offer", { terms: { ...terms, price: draft.price } });
    const pending = proposal(await act("prepareLock"));
    const closed = await act("close", {
      approved: true,
      price: draft.price,
      proposalId: pending.id,
    });
    assert.equal(closed.archive, "stored", "Arsip nota");
    const url = "/api/nota/" + batch;
    await a.pdf(url);
    await a.account({ action: "prepareLock", batch, offer, revision }, 409);
    await b.pdf(url, 404);
    await b.pdf(quote, 404);
    const history = async (c) =>
      (await (await c.request("/api/panen?view=history&result=naik")).json())
        .view;
    assert.ok(
      (await history(a)).entries.some(
        (x) => x.id === batch && x.net === 32610000,
      ),
    );
    assert.equal(
      (await history(b)).entries.some((x) => x.id === batch),
      false,
    );
    await a.account({ action: "logout" });
    await a.pdf(url, 404);
    await login(a, accounts[0]);
    await a.pdf(url);
    console.log(
      "[OK] Rp32.610.000, nota tersedia setelah login ulang. Perubahan transaksi terkunci ditolak. Akun B tidak dapat membaca kedua PDF dan riwayat A.",
    );
  } finally {
    await Promise.allSettled(
      [a, b].map((c) => c.account({ action: "logout" })),
    );
  }
}
