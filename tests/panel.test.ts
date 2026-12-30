import test from "node:test";
import assert from "node:assert/strict";
import { seed, dateInput, crops } from "../src/lib/domain";
import { producerPrice, priceFallback } from "../src/lib/bapanas";
import {
  parsePanel,
  panelURL,
  readPriceJSON,
  producerRegions,
} from "../src/lib/panel";
import { marketVerdict, benchmarkGuide } from "../src/lib/market";
import snapshot from "../src/lib/panel-snapshot.json";

const batch = seed("Uji", "Blitar", true).batches[0];
const iso = dateInput(),
  yesterday = dateInput(Date.now() - 86400000);
const format = (day: string) =>
  new Date(day).toLocaleDateString("id-ID", {
    dateStyle: "long",
    timeZone: "Asia/Jakarta",
  });
const request = {
  nasional: "Jawa Timur",
  level_harga_desc: "Produsen",
  today: format(iso),
  yesterday: format(yesterday),
};
const chili = {
  id: 10,
  name: "Cabai Merah Keriting",
  satuan: "Rp./Kg",
  today: 0,
  yesterday: 40538,
  yesterday_date: yesterday.split("-").reverse().join("-"),
};
const paddy = {
  ...chili,
  id: 2,
  name: "GKP Tingkat Petani",
  satuan: "Rp/kg",
  today: 7976,
};
const payload = {
  status: "success",
  request_data: [request],
  data: [chili, paddy],
};
const load = (item: object) =>
  parsePanel({ ...payload, data: [{ ...chili, ...item }] }, "Jawa Timur")[
    batch.crop
  ];

test("Panel memakai tanggal observasi WIB dan melewati nol", () => {
  assert.deepEqual(load({}), { observed: yesterday, price: 40538 });
  assert.deepEqual(load({ today: 41000 }), { observed: iso, price: 41000 });
  for (const patch of [
    { today: -1 },
    { today: "nol" },
    { yesterday: 0 },
    { yesterday_date: "01-01-2000" },
    { id: 11 },
    { name: "Cabai Merah Besar" },
    { satuan: "Rp/liter" },
  ])
    assert.equal(load(patch), undefined);
  assert.deepEqual(
    parsePanel({ ...payload, data: [chili, chili] }, "Jawa Timur"),
    {},
  );
});

test("Panel menolak wilayah, tanggal, dan tingkat harga yang keliru", () => {
  for (const patch of [
    { nasional: "Jawa Barat" },
    { nasional: "Nasional" },
    { level_harga_desc: "Konsumen" },
    { today: "32 Februari 2026" },
    { yesterday: request.today },
    { today: format(dateInput(Date.now() + 86400000)) },
  ])
    assert.throws(() =>
      parsePanel(
        { ...payload, request_data: [{ ...request, ...patch }] },
        "Jawa Timur",
      ),
    );
  assert.throws(() =>
    parsePanel({ ...payload, status: "error" }, "Jawa Timur"),
  );
  assert.throws(() =>
    parsePanel(payload, "Jawa Timur", Date.now() + 86400000 * 3),
  );
});

test("Panel cukup sekali per provinsi selama enam jam dan tidak mengirim data pengguna", async () => {
  let body = "",
    calls = 0,
    ttl = 0,
    requested = "",
    headers: HeadersInit | undefined;
  const db = async (sql: string, ...values: (string | number)[]) => {
    if (sql.startsWith("insert")) {
      body = String(values[1]);
      ttl = Number(values[2]) - Date.now();
      return [];
    }
    return body ? [{ content: body }] : [];
  };
  const fetcher: typeof fetch = async (url, options) => {
    calls++;
    requested = String(url);
    headers = options?.headers;
    return Response.json(payload);
  };
  const [first, parallel] = await Promise.all([
    producerPrice(batch, db, fetcher, "panel"),
    producerPrice({ ...batch, crop: crops[2] }, db, fetcher, "panel"),
  ]);
  const next = await producerPrice(
    { ...batch, crop: crops[2], grade: "Lainnya" },
    db,
    fetcher,
    "panel",
  );
  assert.equal(requested, panelURL + "?province_id=15&level_harga_id=1");
  assert.deepEqual(headers, { Accept: "application/json" });
  assert.equal(first.source, "live");
  assert.equal(first.observed, yesterday);
  assert.equal(first.comparable, false);
  assert.equal(marketVerdict(first, 26000), null);
  assert.equal(benchmarkGuide(first, 28000, 26000, 100000, 1000), null);
  assert.equal(parallel.price, 7976);
  assert.equal(next.price, 7976);
  assert.equal(next.source, "cache");
  assert.ok(ttl > 21599000 && ttl <= 21600000);
  assert.equal(calls, 1);
  body = "{broken";
  assert.equal(
    (await producerPrice(batch, db, fetcher, "panel")).source,
    "live",
  );
  assert.equal(calls, 2);
});

test("Kegagalan jaringan dan daerah tanpa observasi ditangani tanpa harga karangan", async () => {
  const db = async () => [];
  let calls = 0;
  const fail = async () => {
    calls++;
    throw new Error("offline");
  };
  const missing = await producerPrice(batch, db, fail, "panel");
  assert.equal(missing.source, "archive");
  assert.equal(missing.fallback, "unavailable");
  assert.equal(missing.comparable, false);
  const outside = await producerPrice(
    { ...batch, province: "DKI Jakarta" },
    db,
    fail,
    "panel",
  );
  assert.equal(outside.region, "Nasional");
  assert.equal(outside.fallback, "region");
  assert.equal(
    (await producerPrice({ ...batch, province: "" }, db, fail, "panel"))
      .fallback,
    "province",
  );
  assert.equal(
    (await producerPrice(batch, db, fail, "archive")).source,
    "archive",
  );
  assert.equal(calls, 1);
  const noCrop = await producerPrice(
    batch,
    db,
    async () => Response.json({ ...payload, data: [paddy] }),
    "panel",
  );
  assert.equal(noCrop.fallback, "missing");
  await assert.rejects(() =>
    readPriceJSON(new Response(" ".repeat(64001) + "{}")),
  );
  const noCache = await producerPrice(
    batch,
    async () => {
      throw Error("cache");
    },
    async () => Response.json(payload),
    "panel",
  );
  assert.equal(noCache.source, "live");
});

test("Cadangan memiliki sumber provinsi per komoditas dan tanggal yang valid", () => {
  for (const [region, prices] of Object.entries(snapshot.regions)) {
    assert.ok(Object.hasOwn(producerRegions, region));
    for (const [crop, item] of Object.entries(prices)) {
      assert.ok(crops.some((c) => c === crop));
      assert.ok(item.price > 0);
      assert.match(item.observed, /^\d{4}-\d{2}-\d{2}$/);
      assert.ok(item.observed <= dateInput(snapshot.fetched));
    }
  }
  const local = priceFallback(batch, "offline");
  if (
    dateInput() >=
    snapshot.regions["Jawa Timur"]["Cabai Merah Keriting"].observed
  )
    assert.equal(local.region, "Jawa Timur");
  assert.equal(local.source, "archive");
  assert.equal(marketVerdict(local, 24000), null);
});
test("Sinkronisasi cache hanya menyimpan harga positif, memeriksa hasil dan mempertahankan data yang lebih baru", async () => {
  const { syncRegion } = await import("../scripts/sync-prices");
  let content = "",
    writes = 0,
    expiry = 0;
  const db = async (sql: string, values: (string | number)[]) => {
    assert.equal(values[0], "panel:v1:15");
    if (sql.startsWith("insert")) {
      writes++;
      content = String(values[1]);
      expiry = Number(values[2]);
      return [];
    }
    return content ? [{ content }] : [];
  };
  const run = (data: unknown[]) =>
    syncRegion("Jawa Timur", db, async () =>
      Response.json({ ...payload, data }),
    );
  await run([]);
  assert.equal(writes, 0);
  assert.match(
    await run([{ ...chili, today: 41000 }, paddy]),
    /2 harga tersimpan/,
  );
  assert.equal(expiry - JSON.parse(content).fetched, 21600000);
  assert.equal(JSON.parse(content).prices[batch.crop].price, 41000);
  await run([chili, paddy]);
  await run([paddy]);
  await assert.rejects(() =>
    syncRegion(
      "Jawa Timur",
      db,
      async () => new Response(null, { status: 503 }),
    ),
  );
  assert.equal(writes, 1);
});
