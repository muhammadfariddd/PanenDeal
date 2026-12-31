import { pathToFileURL } from "node:url";
import { setTimeout as pause } from "node:timers/promises";
import { writeFile } from "node:fs/promises";
import { crops, provinces } from "../src/lib/domain";
import {
  fetchPanel,
  panelKey,
  priceTTL,
  producerRegions,
  directoryURL,
  parseDirectory,
  readPriceJSON,
  type PanelRegion,
  type Prices,
} from "../src/lib/panel";
import snapshot from "../src/lib/panel-snapshot.json";
import { mergePanelRecord, readPanelRecord } from "../src/lib/panel-cache";
import { edgeQuery, serverSettings } from "../src/lib/edge.mjs";
import { statements } from "../src/lib/statements.mjs";
import { saveReport, type Result } from "./price-report";

type Db = typeof edgeQuery;
const targets: PanelRegion[] = [
  "Nasional",
  ...provinces.filter((p) => producerRegions[p]),
];

export async function checkRegion(
  region: PanelRegion,
  db: Db = edgeQuery,
  now = Date.now(),
): Promise<Result> {
  try {
    const [row] = await db(statements.price, [panelKey(region), 0]);
    const record = readPanelRecord(row?.content, now);
    if (!record)
      return {
        region,
        status: "empty",
        note: "Belum ada observasi valid di cache.",
      };
    const active = now - record.fetched < priceTTL;
    return {
      region,
      status: "checked",
      record,
      note: active
        ? "Cache dibaca tanpa memperbarui data."
        : "Masa cache enam jam sudah lewat.",
    };
  } catch {
    return {
      region,
      status: "cacheError",
      note: "Cache Supabase tidak dapat dibaca.",
    };
  }
}

async function fetchRegion(region: PanelRegion, fetcher: typeof fetch) {
  // A manual operation can wait longer than the interactive four-second limit.
  const load = () =>
    fetchPanel(region, fetcher, producerRegions, AbortSignal.timeout(8000));
  try {
    return await load();
  } catch (error) {
    if (
      !(error instanceof TypeError) &&
      !(error instanceof Error && error.name === "TimeoutError")
    )
      throw error;
    await pause(1200);
    return load();
  }
}

export async function updateRegion(
  region: PanelRegion,
  db: Db = edgeQuery,
  fetcher: typeof fetch = fetch,
): Promise<Result> {
  const key = panelKey(region);
  let prices: Prices;
  try {
    prices = await fetchRegion(region, fetcher);
  } catch (error) {
    const before = await checkRegion(region, db);
    const cause =
      error instanceof Error && error.name === "TimeoutError"
        ? "Panel Harga melewati batas waktu."
        : error instanceof TypeError
          ? "Jaringan Panel Harga tidak tersedia."
          : "Respons Panel Harga tidak lolos validasi.";
    return {
      region,
      record: before.record,
      status: "panelError",
      note: cause + (before.status === "cacheError" ? " " + before.note : ""),
    };
  }
  const fetched = Date.now();
  const current = await checkRegion(region, db);
  if (current.status === "cacheError") return current;
  if (!Object.keys(prices).length)
    return {
      ...current,
      status: "empty",
      note: "Tidak ada observasi valid di Panel Harga.",
    };
  const old = current.record;
  if (old && old.fetched >= fetched)
    return {
      ...current,
      status: "kept",
      note: "Cache lebih baru dipertahankan.",
    };
  const record = mergePanelRecord(old, prices, fetched);
  if (
    old &&
    fetched - old.fetched < priceTTL &&
    crops.some((crop) => old.prices[crop] && !record.prices[crop])
  )
    return { ...current, status: "kept", note: "Cache aktif dipertahankan." };
  const updated = Object.keys(record.prices).length;
  if (!updated)
    return {
      ...current,
      status: "kept",
      note: "Arsip lebih baru dipertahankan.",
    };
  const value = JSON.stringify(record);
  try {
    await db(statements.cachePrice, [key, value, fetched + priceTTL]);
  } catch {
    return {
      region,
      status: "cacheError",
      note: "Penulisan ke Supabase belum terkonfirmasi.",
    };
  }
  try {
    const [saved] = await db(statements.price, [key, Date.now()]);
    if (saved && String(saved.content) === value)
      return {
        region,
        status: "saved",
        record,
        note: updated + " harga tersimpan dan terverifikasi.",
      };
  } catch {
    /* Do not print raw errors or assume a failed read means a failed write. */
  }
  return {
    region,
    status: "cacheError",
    note: "Hasil tulis Supabase belum dapat diverifikasi.",
  };
}

export async function syncRegion(
  region: PanelRegion,
  db: Db = edgeQuery,
  fetcher: typeof fetch = fetch,
) {
  const result = await updateRegion(region, db, fetcher);
  if (result.status === "panelError" || result.status === "cacheError")
    throw Error(result.note);
  return result.note;
}

export function verifiedSnapshot(results: Result[], now = Date.now()) {
  // Only a complete, verified run with no loss of previously published
  // coverage may replace the fallback bundled with the application.
  if (targets.length !== results.length) return;
  const regions: Record<string, Prices> = {};
  let national: Prices = {};
  const old: Record<string, Prices> = {
    ...snapshot.regions,
    Nasional: snapshot.national,
  };
  for (const region of targets) {
    const row = results.find((item) => item.region === region);
    if (!row || !["saved", "empty"].includes(row.status)) return;
    const prices = row.status === "saved" ? row.record?.prices : {};
    if (
      !prices ||
      (row.status === "saved" &&
        (!row.record ||
          row.record.fetched > now ||
          now - row.record.fetched >= priceTTL))
    )
      return;
    for (const crop of crops) {
      const previous = old[region]?.[crop];
      if (
        previous &&
        (!prices[crop] || prices[crop].observed < previous.observed)
      )
        return;
    }
    if (region === "Nasional") national = prices;
    else if (Object.keys(prices).length) regions[region] = prices;
  }
  if (!crops.every((crop) => national[crop])) return;
  return { fetched: now, producers: producerRegions, national, regions };
}

async function main() {
  serverSettings();
  const args = new Set(process.argv.slice(2));
  const check = args.delete("--status");
  const archive = args.delete("--refresh-archive");
  const regions = targets.filter((region) => !args.size || args.has(region));
  if (
    (args.size && args.size !== regions.length) ||
    (archive && (check || args.size))
  )
    throw Error("Pilihan tidak didukung");
  let sameDirectory = false;
  if (archive) {
    try {
      const directory = parseDirectory(
        await readPriceJSON(
          await fetch(directoryURL, {
            redirect: "error",
            signal: AbortSignal.timeout(10000),
          }),
        ),
      );
      sameDirectory = provinces.every(
        (p) => directory[p] === producerRegions[p],
      );
    } catch {
      /* The archive must remain intact if the directory cannot be checked. */
    }
    if (!sameDirectory)
      console.warn("Direktori belum cocok. Arsip bawaan dipertahankan.");
  }
  const results: Result[] = [];
  for (const [i, region] of regions.entries()) {
    if (i && !check) await pause(800);
    const result = check
      ? await checkRegion(region)
      : await updateRegion(region);
    results.push(result);
    console.log(region, "·", result.note);
  }
  if (archive && sameDirectory) {
    const next = verifiedSnapshot(results);
    if (next) {
      await writeFile(
        "src/lib/panel-snapshot.json",
        JSON.stringify(next, null, 2) + "\n",
      );
      console.log("Arsip bawaan diperbarui dari hasil terverifikasi.");
    } else
      console.warn(
        "Cakupan atau hasil belum lengkap. Arsip bawaan dipertahankan.",
      );
  }
  const data = await saveReport(results, !check, !args.size);
  if (data.failed) process.exitCode = 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main().catch(() => {
    console.error(
      "Periksa profil server, pilihan wilayah, dan akses berkas laporan.",
    );
    process.exitCode = 1;
  });
