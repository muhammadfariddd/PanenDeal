import test from "node:test";
import assert from "node:assert/strict";
import { seed, dateInput, crops, provinces } from "../src/lib/domain";
import { producerPrice, priceFallback } from "../src/lib/bapanas";
import {
  parsePanel,
  parseDirectory,
  panelKey,
  type Prices,
  panelURL,
  readPriceJSON,
  producerRegions,
} from "../src/lib/panel";
import { readPanelRecord } from "../src/lib/panel-cache";
import {
  observationAge,
  marketVerdict,
  benchmarkGuide,
} from "../src/lib/market";
import snapshot from "../src/lib/panel-snapshot.json";
import {
  checkRegion,
  updateRegion,
  verifiedSnapshot,
} from "../scripts/sync-prices";
import { type Result, report, reportHtml } from "../scripts/price-report";
import { displayedMarket, priceExpiry, priceTTL } from "../src/lib/market";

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
  assert.equal(calls, 3);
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
test("Direktori provinsi cocok satu per satu, termasuk nama dan kode DI Yogyakarta", () => {
  const data = provinces.map((name, i) => ({
    nama: name === "DI Yogyakarta" ? "D.I Yogyakarta" : name,
    id: i + 1,
    is_produsen: name === "DKI Jakarta" ? "n" : "y",
  }));
  const parse = (rows: typeof data) =>
    parseDirectory({ status: "success", data: rows });
  assert.equal(
    parse(data)["DI Yogyakarta"],
    provinces.indexOf("DI Yogyakarta") + 1,
  );
  assert.equal(parse(data)["DKI Jakarta"], undefined);
  assert.throws(() => parse(data.slice(1)));
  assert.throws(() =>
    parse([{ ...data[0], id: data[1].id }, ...data.slice(1)]),
  );
  assert.throws(() =>
    parse([{ ...data[0], nama: "Tidak dikenal" }, ...data.slice(1)]),
  );
});
test("Arsip mencakup 38 × 7 tanpa mengarang harga lokal", () => {
  const local: Record<string, Prices> = snapshot.regions;
  let checked = 0;
  for (const province of provinces)
    for (const crop of crops) {
      const price = priceFallback({ ...batch, province, crop }, "offline");
      const item = local[province]?.[crop];
      if (item && item.observed <= iso) {
        assert.equal(price.region, province);
        assert.equal(price.price, item.price);
      } else {
        assert.equal(price.region, "Nasional");
        const ref = snapshot.national[crop];
        assert.ok(ref.price > 0 && ref.observed <= dateInput(snapshot.fetched));
        if (ref.observed <= iso) assert.equal(price.price, ref.price);
      }
      assert.equal(price.comparable, false);
      assert.equal(marketVerdict(price, 10000), null);
      checked++;
    }
  assert.equal(checked, 266);
});
test("Nasional memakai permintaan dan cache terpisah, termasuk saat wilayah produsen kosong", async () => {
  const store = new Map<string, string>();
  const db = async (sql: string, ...args: (string | number)[]) => {
    const key = String(args[0]);
    if (sql.startsWith("insert")) {
      store.set(key, String(args[1]));
      return [];
    }
    return store.has(key) ? [{ content: store.get(key)! }] : [];
  };
  const archive: Record<string, Prices> = snapshot.regions;
  const noPrice = provinces.find(
    (p) => producerRegions[p] && !archive[p]?.[batch.crop],
  );
  assert.ok(noPrice);
  const urls: string[] = [];
  const fetcher: typeof fetch = async (url) => {
    urls.push(String(url));
    const local = String(url).includes("province_id=");
    return Response.json({
      ...payload,
      request_data: [{ ...request, nasional: local ? noPrice : "Nasional" }],
      data: local ? [] : [chili],
    });
  };
  const first = await producerPrice(
    { ...batch, province: "DKI Jakarta" },
    db,
    fetcher,
    "panel",
  );
  assert.equal(first.region, "Nasional");
  assert.equal(first.source, "live");
  assert.equal(first.fallback, "region");
  assert.equal(
    marketVerdict({ ...first, provider: undefined, comparable: true }, 25000),
    null,
  );
  assert.equal(urls[0], panelURL + "?level_harga_id=1");
  assert.ok(store.has(panelKey("Nasional")));
  const second = await producerPrice(
    { ...batch, province: noPrice },
    db,
    fetcher,
    "panel",
  );
  assert.equal(second.fallback, "missing");
  assert.equal(second.source, "cache");
  assert.equal(second.region, "Nasional");
  assert.ok(!store.has(panelKey(noPrice)));
  assert.ok(store.has("retry:" + panelKey(noPrice)));
  assert.equal(urls.length, 2);
  assert.throws(() => parsePanel(payload, "Nasional"));
});

test("Umur observasi mengikuti pergantian hari di WIB dan tidak mengarang hari untuk arsip bulanan", () => {
  const now = Date.parse("2026-12-31T17:00:00Z");
  assert.equal(observationAge("2027-01-01", now), "hari ini");
  assert.equal(observationAge("2026-12-31", now), "kemarin");
  assert.equal(observationAge("2026-12-27", now), "5 hari lalu");
  assert.equal(observationAge("2026-08", now), "");
  assert.equal(observationAge("2027-01-02", now), "");
});

function expiredPanel() {
  const key = panelKey("Jawa Timur");
  const fetched = Date.now() - 7 * 3600000;
  const saved = { price: 43567, observed: dateInput(fetched) };
  const value = JSON.stringify({ fetched, prices: { [batch.crop]: saved } });
  const rows = new Map([[key, value]]);
  const db = async (sql: string, ...args: (string | number)[]) => {
    const lookup = String(args[0]);
    if (sql.startsWith("insert")) {
      rows.set(lookup, String(args[1]));
      return [];
    }
    if (
      lookup === key &&
      rows.get(key) === value &&
      Number(args[1]) > fetched + 21600000
    )
      return [];
    return rows.has(lookup) ? [{ content: rows.get(lookup)! }] : [];
  };
  return { key, rows, db, fetched, saved, value };
}

test("Kegagalan dan respons kosong tidak mengganti harga terakhir atau memperpanjang masa berlakunya", async () => {
  for (const problem of ["unavailable", "missing"]) {
    const { key, rows, db, fetched, saved, value } = expiredPanel();
    let calls = 0;
    const fetcher = async () => {
      calls++;
      if (problem === "unavailable") throw Error("offline");
      return Response.json({ ...payload, data: [] });
    };
    for (let i = 0; i < 2; i++) {
      const price = await producerPrice(batch, db, fetcher, "panel");
      assert.equal(price.source, "archive");
      assert.equal(price.fallback, problem);
      assert.equal(marketVerdict(price, 25000), null);
      if (
        saved.observed > snapshot.regions["Jawa Timur"][batch.crop].observed ||
        fetched >= snapshot.fetched
      ) {
        assert.equal(price.price, saved.price);
        assert.equal(price.fetched, fetched);
      }
    }
    assert.equal(calls, 1);
    assert.equal(rows.get(key), value);
    rows.set(
      "retry:" + key,
      JSON.stringify({ problem, fetched: Date.now() - 301000 }),
    );
    const recovered = await producerPrice(
      batch,
      db,
      async () =>
        Response.json({ ...payload, data: [{ ...chili, today: 45000 }] }),
      "panel",
    );
    assert.equal(recovered.source, "live");
    assert.equal(recovered.price, 45000);
  }
});

test("Sinkronisasi dan pembacaan parsial mempertahankan arsip tiap komoditas", async () => {
  const { syncRegion } = await import("../scripts/sync-prices");
  for (const manual of [true, false]) {
    const { key, rows, db, fetched, saved } = expiredPanel();
    const partial = async () => Response.json({ ...payload, data: [paddy] });
    if (manual)
      await syncRegion("Jawa Timur", (sql, args) => db(sql, ...args), partial);
    else await producerPrice(batch, db, partial, "panel");
    const stored = readPanelRecord(rows.get(key));
    assert.equal(stored?.prices[batch.crop], undefined);
    assert.deepEqual(stored?.previous?.[batch.crop], { ...saved, fetched });
    const price = await producerPrice(batch, db, partial, "panel");
    assert.equal(price.source, "archive");
    const fresh = await producerPrice(
      { ...batch, crop: crops[2] },
      db,
      partial,
      "panel",
    );
    assert.equal(fresh.source, "cache");
    assert.equal(fresh.price, 7976);
  }
});
test("Cache rusak, harga negatif, atau tanggal mendatang ditolak", () => {
  const now = Date.now();
  for (const item of [
    {
      fetched: now + 1,
      prices: { [batch.crop]: { observed: iso, price: 45000 } },
    },
    { fetched: now, prices: { [batch.crop]: { observed: iso, price: -1 } } },
    {
      fetched: now,
      prices: {},
      previous: {
        [batch.crop]: {
          fetched: now,
          observed: dateInput(now + 86400000),
          price: 44000,
        },
      },
    },
    {
      fetched: now,
      prices: { [batch.crop]: { observed: iso, price: 45000 } },
      failed: true,
    },
  ])
    assert.equal(readPanelRecord(JSON.stringify(item), now), undefined);
  assert.equal(readPanelRecord("{broken"), undefined);
});

test("Sisa masa acuan mengikuti batas enam jam dan pergantian tanggal WIB", () => {
  const fetched = Date.parse("2026-12-31T21:30:00+07:00");
  const staleAt = Date.parse("2027-01-01T00:00:00+07:00");
  assert.equal(priceExpiry("2026-12-31", fetched), fetched + priceTTL);
  assert.equal(priceExpiry("2026-12-29", fetched), staleAt);
  const item = {
    ...priceFallback(batch, "offline"),
    fetched,
    observed: "2026-12-29",
    source: "cache" as const,
  };
  assert.equal(displayedMarket(item, staleAt - 1).source, "cache");
  assert.equal(displayedMarket(item, staleAt).source, "archive");
  assert.equal(displayedMarket(item, staleAt).fallback, "stale");
  assert.equal(item.source, "cache");
  assert.equal(marketVerdict(displayedMarket(item, staleAt), 26000), null);
});

test("Status hanya membaca cache dan memisahkan nasional, provinsi, serta arsip", async () => {
  const at = Date.now();
  const entry = JSON.stringify({
    fetched: at,
    prices: { [batch.crop]: { observed: iso, price: 42123 } },
  });
  let reads = 0;
  const region = await checkRegion(
    "Jawa Timur",
    async (sql, args) => {
      assert.ok(sql.startsWith("select"));
      assert.deepEqual(args, ["panel:v1:15", 0]);
      reads++;
      return [{ content: entry }];
    },
    at,
  );
  assert.equal(reads, 1);
  const rows: Result[] = [
    region,
    { ...region, region: "Nasional" },
    { region: "DKI Jakarta", status: "unmonitored", note: "Tidak dipantau" },
  ];
  const fresh = report(rows, at + priceTTL - 1);
  assert.equal(fresh.observations, 1);
  assert.equal(fresh.national, 1);
  assert.equal(fresh.active, 1);
  assert.equal(fresh.monitored, 1);
  const expired = report(rows, at + priceTTL);
  assert.equal(expired.active, 0);
  assert.equal(expired.national, 0);
  assert.equal(expired.rows[0].items[0].kind, "archive");
  assert.equal(expired.rows[2].active, 0);
  assert.match(reportHtml(fresh, false), /Rp42.123/);
});

test("Laporan membedakan kegagalan Panel, pembacaan, penulisan, dan verifikasi tanpa kunci", async () => {
  const panel = async () => Response.json(payload);
  const problem = () => {
    throw Error("TEST_INTERNAL_DETAIL");
  };
  const read = await updateRegion("Jawa Timur", async () => problem(), panel);
  const write = await updateRegion(
    "Jawa Timur",
    async (sql) => (sql.startsWith("insert") ? problem() : []),
    panel,
  );
  const verify = await updateRegion("Jawa Timur", async () => [], panel);
  const source = await updateRegion(
    "Jawa Timur",
    async () => [],
    async () => Response.json({ status: "fail" }),
  );
  assert.match(read.note, /dibaca/);
  assert.match(write.note, /Penulisan/);
  assert.match(verify.note, /diverifikasi/);
  assert.equal(source.status, "panelError");
  const data = report([source, read, write, verify]);
  assert.equal(data.failed, 4);
  assert.doesNotMatch(reportHtml(data, true), /TEST_INTERNAL_DETAIL/);
  assert.doesNotMatch(JSON.stringify(data), /TEST_INTERNAL_DETAIL/);
});
test("Arsip bawaan hanya boleh diperbarui dari sinkronisasi lengkap tanpa kehilangan cakupan", () => {
  const prices: Record<string, Prices> = snapshot.regions;
  const now = Date.now();
  const entries: Result[] = provinces
    .filter((r) => producerRegions[r])
    .map((region) => ({
      region,
      status: prices[region] ? ("saved" as const) : ("empty" as const),
      note: "",
      record: prices[region]
        ? { fetched: now, prices: prices[region] }
        : undefined,
    }));
  entries.unshift({
    region: "Nasional",
    status: "saved",
    record: { fetched: now, prices: snapshot.national },
    note: "",
  });
  assert.ok(verifiedSnapshot(entries, now));
  assert.equal(verifiedSnapshot(entries.slice(1), now), undefined);
  assert.equal(verifiedSnapshot(entries, now + priceTTL), undefined);
  assert.equal(
    verifiedSnapshot(
      entries.map((row) =>
        row.region === "Jawa Timur" ? { ...row, status: "empty" } : row,
      ),
      now,
    ),
    undefined,
  );
  assert.equal(
    verifiedSnapshot(
      entries.map((row) =>
        row.region === "Nasional" ? { ...row, status: "cacheError" } : row,
      ),
      now,
    ),
    undefined,
  );
});
