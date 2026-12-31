import { test } from "node:test";
import assert from "node:assert/strict";
import { MockLanguageModelV4 } from "ai/test";
import { extract } from "../src/lib/agent";
import { finalizeReading } from "../src/lib/intake";
import { termsSchema, calc } from "../src/lib/domain";
import { scenarios } from "../scripts/extraction-scenarios";

function modelWith(...calls: object[]) {
  return new MockLanguageModelV4({
    doGenerate: async () => ({
      content: calls.map((input, i) => ({
        type: "tool-call" as const,
        toolCallId: "input-" + i,
        toolName: "catat_input",
        input: JSON.stringify(input),
      })),
      finishReason: { unified: "tool-calls" as const, raw: undefined },
      warnings: [],
      usage: {
        inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
        outputTokens: { total: 1, text: 1, reasoning: 0 },
      },
    }),
  });
}
test("Ekstraksi AI hanya memanggil alat pratinjau dan memeriksa lima tawaran sebelum kalkulasi", async () => {
  let reserved = 0;
  for (const s of scenarios) {
    const model = modelWith({ ...s.expected, weight: s.weight });
    const r = await extract(s.message, model, async () => {
      reserved++;
      return true;
    });
    assert.equal(
      r.mode,
      process.env.GEMINI_MODEL_ID || "gemini-3.5-flash-lite",
      s.label,
    );
    assert.equal(model.doGenerateCalls.length, 1);
    assert.deepEqual(
      model.doGenerateCalls[0].tools?.map((t) => t.name),
      ["catat_input"],
    );
    assert.deepEqual(r.partial, s.expected, s.label);
    assert.ok(r.verified.some((k) => k !== "name"));
    assert.equal(r.weight, s.weight);
    assert.equal(Boolean(r.weightIssue), s.weight === undefined);
    const terms = termsSchema.safeParse(r.partial);
    assert.equal(
      terms.success && r.weight ? calc(r.weight, terms.data).net : undefined,
      s.net,
    );
  }
  assert.equal(reserved, 5);
});
test("Satu angka tidak boleh berpindah dari bobot, susut atau ongkir ke kolom lain", async () => {
  const model = modelWith({
    name: "Rekaan",
    weight: 1200,
    price: 350000,
    transport: 350000,
    shrink: 2,
    packaging: 1200,
    labor: 2,
    commission: 0,
  });
  const r = await extract(
    "Pak Dedi 1.200 kg cabai, ongkir Rp350.000, susut 2%",
    model,
    async () => true,
  );
  assert.deepEqual(r.partial, {
    name: "Pak Dedi",
    transport: 350000,
    shrink: 2,
  });
  assert.deepEqual(r.verified.sort(), ["shrink", "transport", "weight"]);
  assert.ok(r.missing.some((m) => m.key === "price"));
  assert.equal(
    finalizeReading("Pak Dedi 28rb/kg", "uji", { weight: 28000, partial: {} })
      .weight,
    undefined,
  );
  assert.equal(
    finalizeReading("Bu Sari, ongkir sekitar Rp350.000", "lokal").partial.price,
    undefined,
  );
});
test("Identitas dan kontak rekaan diabaikan, nomor seluler dalam format langsung disamarkan sebelum pemanggilan model", async () => {
  const model = modelWith({ name: "Pak Rekaan", phone: "081234567899" });
  const r = await extract(
    "Koperasi Melati, WA +6281234567890, harga 28000/kg",
    model,
    async () => true,
  );
  assert.equal(r.partial.name, undefined);
  assert.equal(r.partial.phone, "+6281234567890");
  assert.doesNotMatch(JSON.stringify(model.doGenerateCalls), /6281234567890/);
  assert.equal(
    finalizeReading("Rp28.000/kg", "uji", {
      partial: { phone: "081234567890" },
    }).partial.phone,
    undefined,
  );
});
test("Pande membedakan harga ganda, biaya berulang, tarif satuan, dan penghapusan biaya yang bertentangan", () => {
  for (const p of [
    "harga Rp28.000, harga Rp30.000",
    "28rb/kg atau 29rb",
    "28–29rb/kg",
    "Rp28.000/kg atau Rp29.000/kg",
  ]) {
    const r = finalizeReading("Pak Dedi " + p + ", ongkir 300rb", "uji", {
      partial: { price: 28000 },
    });
    assert.equal(r.partial.price, undefined, p);
    assert.equal(r.partial.transport, 300000);
  }
  for (const fee of [
    "ongkir 300-400 ribu",
    "ongkir 350rb atau Rp400.000",
    "ongkir 350rb, tanpa ongkir",
    "ongkir Rp2.000 per kilogram",
    "ongkir 2%",
    "2 persen ongkir",
  ]) {
    const r = finalizeReading(
      "Pak Dedi " +
        fee +
        ", harga Rp28.000/kg, tanpa susut, tanpa biaya tambahan",
      "uji",
      { partial: { transport: 2 } },
    );
    assert.equal(r.partial.price, 28000, fee);
    assert.deepEqual(
      r.missing.map((m) => m.key),
      ["transport"],
      fee,
    );
    assert.ok(r.issues.transport, fee);
  }
  const consistent = finalizeReading(
    "Pak Dedi ongkir 350rb, ongkir Rp350.000, harga 28rb/kg, biaya lain Rp25.000",
    "lokal",
  );
  assert.equal(consistent.partial.transport, 350000);
  assert.equal(consistent.partial.other, 25000);
  assert.equal(consistent.partial.price, 28000);
});
test("Persentase biaya tetap terpisah dari susut meskipun urutan kata berubah", () => {
  for (const fee of [
    "komisi 2%",
    "2% komisi",
    "fee 2 persen",
    "komisi sebesar 2%",
  ]) {
    const local = finalizeReading(
      "Pak Budi 1,2 ton cabai, Rp28.000/kg, " + fee + ", tanpa biaya lain",
      "uji",
      { partial: { commission: 2, shrink: 2 } },
    );
    assert.equal(local.partial.commission, undefined);
    assert.equal(local.partial.shrink, undefined);
    assert.equal(local.weight, 1200);
  }
  const r = finalizeReading(
    "Pak Budi 27rb/kg komisi 2% susut 3% ongkir Rp350.000",
    "lokal",
  );
  assert.equal(r.partial.shrink, 3);
  assert.equal(r.partial.transport, 350000);
  assert.equal(r.partial.commission, undefined);
});
test("Dua pemanggilan alat pada satu jawaban memicu pembacaan lokal", async () => {
  const m = modelWith({ name: "Koperasi Melati" }, { price: 1000 });
  const r = await extract(scenarios[0].message, m, async () => true);
  assert.match(r.mode, /Pembacaan lokal/);
  assert.deepEqual(r.verified, []);
  assert.equal(r.partial.price, 28000);
  assert.equal(r.partial.name, undefined);
  assert.equal(m.doGenerateCalls.length, 1);
});
test("429 dan timeout langsung memakai jalur lokal tanpa membocorkan detail atau mencoba ulang", async () => {
  for (const error of [{ statusCode: 429 }, { name: "TimeoutError" }]) {
    const model = new MockLanguageModelV4({
      doGenerate: async () => {
        throw Object.assign(Error("raw-provider-details"), error);
      },
    });
    const msg =
      "Pak Hendra 1.200 kg harga 28rb/kg susut 5%, ongkir 350rb, karung 100rb, tanpa biaya lain";
    const r = await extract(msg, model, async () => true);
    assert.match(r.mode, /Pembacaan lokal/);
    assert.match(r.mode, error.statusCode ? /Batas permintaan/ : /tepat waktu/);
    assert.doesNotMatch(JSON.stringify(r), /raw-provider-details/);
    assert.deepEqual(r.verified, []);
    assert.equal(calc(r.weight!, termsSchema.parse(r.partial)).net, 31470000);
    assert.equal(model.doGenerateCalls.length, 1);
  }
});
