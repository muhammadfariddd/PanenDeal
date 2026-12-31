import { statements } from "./statements.mjs";
import { type Batch, type Market, dateInput } from "./domain";
import { archive, feedSchema, validatePrice, priceExpiry } from "./market";
import {
  fetchPanel,
  panelKey,
  priceTTL as sixHours,
  panelMarket,
  producerRegions,
  readPriceJSON,
  type Prices,
  type PanelRegion,
} from "./panel";
import {
  mergePanelRecord,
  readPanelRecord,
  type PanelRecord,
} from "./panel-cache";
import snapshot from "./panel-snapshot.json";
import { query } from "./db";

type Query = typeof query;
const retryAfter = 5 * 60 * 1000;
const stored: Record<string, Prices> = snapshot.regions;
export function priceProvider() {
  return (
    process.env.BAPANAS_FEED_URL?.trim() ||
    (process.env.VERCEL === "1" ? "panel" : "archive")
  );
}

export function priceFallback(
  b: Batch,
  reason: NonNullable<Market["fallback"]>,
): Market {
  const region = b.province;
  const item = region && stored[region]?.[b.crop];
  if (region && item && item.observed <= dateInput()) {
    return {
      ...panelMarket(item, region, "archive", snapshot.fetched),
      fallback: reason,
    };
  }
  const national = snapshot.national[b.crop];
  if (national && national.observed <= dateInput())
    return {
      ...panelMarket(national, "Nasional", "archive", snapshot.fetched),
      fallback: reason,
    };
  return { ...archive(b.crop), fallback: reason };
}

async function cached(db: Query, key: string) {
  try {
    const [row] = await db(statements.price, key, Date.now());
    if (row) {
      const stored = JSON.parse(String(row.content));
      if (
        Number.isSafeInteger(stored?.fetched) &&
        stored.fetched <= Date.now() &&
        Date.now() - stored.fetched < sixHours
      )
        return stored;
    }
  } catch {
    // A broken cache must not prevent us from getting the official price.
  }
}
async function persist(db: Query, key: string, data: object, ttl = sixHours) {
  try {
    await db(
      statements.cachePrice,
      key,
      JSON.stringify(data),
      Date.now() + ttl,
    );
  } catch {
    /* A fresh observation is still usable. */
  }
}

type Problem = "unavailable" | "missing" | "stale";
type Result = PanelRecord | { problem: Problem };
const pending = new Map<string, Promise<Result>>();

async function fetchAndCache(
  region: PanelRegion,
  signal: AbortSignal,
  db: Query,
  fetcher: typeof fetch,
  key: string,
  old?: PanelRecord,
): Promise<Result> {
  let problem: Problem;
  try {
    const prices = await fetchPanel(region, fetcher, producerRegions, signal);
    if (Object.keys(prices).length) {
      const record = mergePanelRecord(old, prices, Date.now());
      if (Object.keys(record.prices).length) {
        await persist(db, key, record);
        return record;
      }
      problem = "stale";
    } else problem = "missing";
  } catch {
    problem = "unavailable";
  }
  await persist(
    db,
    "retry:" + key,
    { fetched: Date.now(), problem },
    retryAfter,
  );
  return { problem };
}

type Lookup = Market | { problem: Problem; last?: Market };
async function regionPrice(
  region: PanelRegion,
  crop: Batch["crop"],
  db: Query,
  fetcher: typeof fetch,
  signal: AbortSignal,
  cacheOnly = false,
): Promise<Lookup> {
  const key = panelKey(region);
  // Read expired records for historical display only. Freshness is checked below.
  const [row] = await db(statements.price, key, 0).catch(() => []);
  const entry = readPanelRecord(row?.content);
  function select(
    record: PanelRecord | undefined,
    source: "live" | "cache",
    problem?: Problem,
  ): Lookup {
    const current = record?.prices[crop];
    const item =
      current && record
        ? { ...current, fetched: record.fetched }
        : record?.previous?.[crop];
    if (!item) return { problem: problem ?? "missing" };
    if (
      !problem &&
      current &&
      priceExpiry(item.observed, item.fetched) > Date.now()
    )
      return panelMarket(item, region, source, item.fetched);
    return {
      problem: problem ?? (current ? "stale" : "missing"),
      last: panelMarket(item, region, "archive", item.fetched),
    };
  }
  if (entry && Date.now() - entry.fetched < sixHours) {
    const hit = select(entry, "cache");
    if (!("problem" in hit) || hit.problem !== "stale") return hit;
  }
  if (signal.aborted || cacheOnly) return select(entry, "cache", "unavailable");
  const retry = await cached(db, "retry:" + key);
  if (
    retry &&
    Date.now() - retry.fetched < retryAfter &&
    ["missing", "unavailable", "stale"].includes(retry.problem)
  )
    return select(entry, "cache", retry.problem);
  let task = pending.get(key);
  if (!task) {
    task = fetchAndCache(region, signal, db, fetcher, key, entry).finally(() =>
      pending.delete(key),
    );
    pending.set(key, task);
  }
  const result = await task;
  return "problem" in result
    ? select(entry, "cache", result.problem)
    : select(result, "live");
}

function newestArchive(backup: Market, last?: Market) {
  if (
    last &&
    (last.observed > backup.observed ||
      (last.observed === backup.observed &&
        (last.fetched ?? 0) >= (backup.fetched ?? 0)))
  )
    return { ...last, fallback: backup.fallback };
  return backup;
}

async function panelPrice(
  b: Batch,
  db: Query,
  fetcher: typeof fetch,
): Promise<Market> {
  const region = b.province;
  const signal = AbortSignal.timeout(4000);
  let reason: NonNullable<Market["fallback"]> = region ? "region" : "province";
  let localHistory: Market | undefined;
  if (region && producerRegions[region]) {
    const local = await regionPrice(region, b.crop, db, fetcher, signal);
    if (!("problem" in local)) return local;
    reason = local.problem;
    localHistory = local.last;
  }
  const backup = newestArchive(priceFallback(b, reason), localHistory);
  if (
    backup.region === region &&
    backup.observed >= dateInput(Date.now() - 2 * 86400000)
  )
    return backup;
  const national = await regionPrice(
    "Nasional",
    b.crop,
    db,
    fetcher,
    signal,
    reason === "unavailable",
  );
  if (!("problem" in national)) return { ...national, fallback: reason };
  return newestArchive(backup, national.last);
}

export async function producerPrice(
  b: Batch,
  db: Query = query,
  fetcher = fetch,
  url = priceProvider(),
): Promise<Market> {
  if (url === "panel") return panelPrice(b, db, fetcher);
  if (!b.province) return priceFallback(b, "province");
  if (!url || url === "archive")
    return priceFallback(b, producerRegions[b.province] ? "offline" : "region");
  // Backwards-compatible, administrator-configured normalized feed.
  try {
    const endpoint = new URL(url);
    if (
      endpoint.protocol !== "https:" ||
      endpoint.username ||
      endpoint.password
    )
      return priceFallback(b, "unavailable");
    const key = JSON.stringify([
      endpoint.host,
      endpoint.pathname,
      b.crop,
      b.province,
      b.grade,
    ]);
    const record = await cached(db, key);
    if (record) {
      try {
        return {
          ...validatePrice(record.data, b),
          fetched: record.fetched,
          source: "cache",
        };
      } catch {
        /* Ignore stale or invalid cache rows. */
      }
    }
    endpoint.searchParams.set("crop", b.crop);
    endpoint.searchParams.set("province", b.province);
    endpoint.searchParams.set("level", "PRODUCER");
    const token = process.env.BAPANAS_API_KEY;
    const response = await fetcher(endpoint, {
      signal: AbortSignal.timeout(4000),
      cache: "no-store",
      redirect: "error",
      headers: token ? { "X-API-Key": token } : {},
    });
    const data = feedSchema.parse(await readPriceJSON(response));
    const market = validatePrice(data, b);
    await persist(db, key, { data, fetched: market.fetched });
    return market;
  } catch {
    return priceFallback(b, "unavailable");
  }
}
