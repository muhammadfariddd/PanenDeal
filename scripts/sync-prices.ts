import { pathToFileURL } from "node:url";
import { setTimeout as pause } from "node:timers/promises";
import { crops, provinces } from "../src/lib/domain";
import {
  fetchPanel,
  panelKey,
  priceTTL,
  producerRegions,
  observation,
  type PanelRegion,
} from "../src/lib/panel";
import { edgeQuery, serverSettings } from "../src/lib/edge.mjs";
import { statements } from "../src/lib/statements.mjs";

export async function syncRegion(
  region: PanelRegion,
  db = edgeQuery,
  fetcher = fetch,
) {
  const key = panelKey(region);
  const prices = await fetchPanel(region, fetcher).catch(async (error) => {
    // Retry a transient connection failure once, before any database writes.
    if (!(error instanceof TypeError) && error?.name !== "TimeoutError")
      throw error;
    await pause(1200);
    return fetchPanel(region, fetcher);
  });
  const count = Object.keys(prices).length;
  if (!count) return "Tidak ada observasi valid";
  const fetched = Date.now();
  const [active] = await db(statements.price, [key, fetched]);
  if (active) {
    const old = JSON.parse(String(active.content));
    if (!old.failed && old.prices) {
      if (
        old.fetched >= fetched ||
        crops.some((crop) => {
          const previous = observation.safeParse(old.prices[crop]);
          return (
            previous.success &&
            (!prices[crop] || prices[crop].observed < previous.data.observed)
          );
        })
      )
        return "Cache aktif dipertahankan";
    }
  }
  const value = JSON.stringify({ fetched, prices });
  await db(statements.cachePrice, [key, value, fetched + priceTTL]);
  const [saved] = await db(statements.price, [key, Date.now()]);
  if (!saved || String(saved.content) !== value)
    throw Error("Cache belum dapat diverifikasi");
  return count + " harga tersimpan dan terverifikasi";
}
async function main() {
  serverSettings();
  const selected = new Set(process.argv.slice(2));
  const targets: PanelRegion[] = [
    "Nasional",
    ...provinces.filter((p) => producerRegions[p]),
  ];
  const regions = targets.filter((p) => !selected.size || selected.has(p));
  if (selected.size && selected.size !== regions.length)
    throw Error("Wilayah tidak didukung");
  for (const [i, region] of regions.entries()) {
    if (i) await pause(800);
    try {
      console.log(region, await syncRegion(region));
    } catch {
      process.exitCode = 1;
      console.error(
        region,
        "Sinkronisasi belum dapat diverifikasi. Periksa Panel Harga dan Supabase.",
      );
    }
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main().catch(() => {
    console.error("Periksa konfigurasi server atau nama provinsi produsen.");
    process.exitCode = 1;
  });
