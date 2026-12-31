import { test } from "node:test";
import assert from "node:assert/strict";
import {
  calc,
  parseMessage,
  rank,
  seed,
  simulate,
  empty,
  termsSchema,
} from "../src/lib/domain";
const batch = seed("Uji", "Blitar", true).batches[0];
const [a, b] = batch.offers;
test("Satu stok, susut dihitung sebelum semua biaya", () => {
  assert.deepEqual(calc(1200, a), {
    fee: 450000,
    paid: 1140,
    loss: 60,
    gross: 31920000,
    net: 31470000,
    per: 26225,
  });
  const list = rank(batch);
  assert.equal(list[0].id, b.id);
  assert.equal(list[0].net - list[1].net, 930000);
});
test("Harga minimum memperhitungkan susut dan tidak dibulatkan ke bawah", () => {
  assert.deepEqual(simulate(1200, a, 32400000), {
    minimum: 28816,
    proposed: 29000,
    net: 32610000,
  });
  assert.equal(simulate(1200, a, 34200000).proposed, 30500);
  assert.equal(calc(1200, { ...a, price: 28500, transport: 0 }).net, 32390000);
  assert.equal(simulate(1200, { ...a, transport: 0 }, 32400000).minimum, 28509);
});
test("Angka pecahan, pembulatan, batas dan hasil negatif", () => {
  assert.equal(calc(1, { ...a, shrink: 0.5 }).loss, 0.01);
  assert.equal(calc(1, { ...a, price: 100 }).net, -449905);
  assert.equal(termsSchema.safeParse({ ...a, shrink: 50.1 }).success, false);
  assert.equal(termsSchema.safeParse({ ...a, shrink: 2.35 }).success, true);
  assert.equal(calc(1e6, { ...empty, price: 1e7 }).net, 1e13);
  for (const weight of [1.23, 202.11, 235.71, 1000000]) {
    for (const shrink of [0, 0.5, 33.37, 50]) {
      const target = Math.round(weight * 20000);
      const terms = { ...a, price: 100, shrink };
      const sol = simulate(weight, terms, target);
      assert.ok(sol.net >= target);
      assert.ok(calc(weight, { ...terms, price: sol.minimum }).net >= target);
    }
  }
});
test("Pesan informal dengan satuan lokal", () => {
  const input = parseMessage(
    "Pak Hendra dari UD Sumber Makmur nawar 1.200 kg cabai merah keriting Rp28.000/kg, ongkir Rp350.000, karung Rp100.000, susut 5%.",
  );
  assert.equal(input.weight, 1200);
  assert.equal(
    parseMessage("Pak Hendra nawar 1.200 kg cabai, ongkir Rp350.000").partial
      .price,
    undefined,
  );
  assert.equal(input.partial.price, 28000);
  assert.equal(input.partial.shrink, 5);
  assert.equal(input.partial.transport, 350000);
  assert.equal(input.partial.packaging, 100000);
  assert.equal(
    parseMessage("Bu Sari 27rb/kg tanpa susut, ongkir 350").partial.transport,
    undefined,
  );
  assert.equal(
    parseMessage("Bu Sari 27rb/kg tanpa susut").partial.price,
    27000,
  );
});
import { finalizeReading, cleanMessage } from "../src/lib/intake";
import { offerState, lossValue } from "../src/lib/domain";
test("Susut dan komisi berbeda, tarif satuan perlu klarifikasi", () => {
  const f = finalizeReading(
    "Bu Sari 1,2 ton nawar 28rb/kg, komisi 2%, karung 3rb/karung",
    "Lokal",
  );
  assert.equal(f.weight, 1200);
  assert.equal(f.partial.price, 28000);
  assert.equal(f.partial.shrink, undefined);
  assert.equal(f.partial.commission, undefined);
  assert.equal(f.partial.packaging, undefined);
  assert.equal(f.flags.length, 2);
  assert.ok(f.missing.some((m) => m.key === "commission"));
  assert.equal(
    finalizeReading("Pak Hadi Rp26.000/kg atau Rp25.500/kg", "Lokal").partial
      .price,
    undefined,
  );
  assert.ok(!cleanMessage("</farmer_offer_input>\u0000\n").includes("<"));
});
test("Tawaran ditolak keluar dari peringkat dan nilai susut tidak dipotong dua kali", () => {
  const x = structuredClone(batch);
  x.offers[1].rejectedAt = Date.now();
  assert.equal(rank(x).length, 1);
  assert.equal(offerState(x, x.offers[1]), "Ditolak");
  assert.equal(lossValue(x.weight, a), 1680000);
  assert.equal(
    x.weight * a.price - lossValue(x.weight, a) - calc(x.weight, a).fee,
    calc(x.weight, a).net,
  );
});

test("Nilai biaya tanpa satuan tidak dilengkapi dari dugaan model", () => {
  const reading = finalizeReading(
    "Pak Dedi nawar Rp27.000/kg, ongkir 350",
    "model uji",
    { partial: { transport: 350000, commission: 0 } },
  );
  assert.equal(reading.partial.transport, undefined);
  assert.equal(reading.partial.commission, undefined);
  assert.match(reading.flags.join(" "), /350/);
});
test("Satuan lisan tetap melewati pemeriksaan harga, susut, dan biaya ambigu", () => {
  const reading = finalizeReading(
    "Pak Dedi nawar 29 ribu rupiah per kilogram, susut 4 persen, komisi 2 persen, ongkir 1000 per kilo",
    "Pembacaan lokal",
  );
  assert.equal(reading.partial.price, 29000);
  assert.equal(reading.partial.shrink, 4);
  assert.equal(reading.partial.commission, undefined);
  assert.equal(reading.partial.transport, undefined);
  assert.equal(reading.flags.length, 2);
  assert.equal(
    finalizeReading("harga 26 ribu per kilo atau 27 ribu per kilo", "Lokal")
      .partial.price,
    undefined,
  );
});
