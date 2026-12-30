import { statements } from "./statements.mjs";
import { type Batch, type Market, dateInput } from "./domain";
import { archive, feedSchema, validatePrice } from "./market";
import {
  fetchPanel,
  panelKey,
  priceTTL as sixHours,
  observation,
  panelMarket,
  producerRegions,
  readPriceJSON,
  type Prices,
  type PanelRegion,
} from "./panel";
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

type PanelResult = { fetched: number; prices: Prices; failed?: boolean };
const pending = new Map<string, Promise<PanelResult>>();
async function fetchAndCache(
  region: PanelRegion,
  signal: AbortSignal,
  db: Query,
  fetcher: typeof fetch,
  key: string,
): Promise<PanelResult> {
  try {
    const prices = await fetchPanel(region, fetcher, producerRegions, signal);
    const record = { fetched: Date.now(), prices };
    await persist(
      db,
      key,
      record,
      Object.keys(prices).length ? sixHours : retryAfter,
    );
    return record;
  } catch {
    const record = { fetched: Date.now(), prices: {}, failed: true };
    await persist(db, key, record, retryAfter);
    return record;
  }
}
type Lookup = Market | "unavailable" | "missing" | "stale";
async function regionPrice(
  region: PanelRegion,
  crop: Batch["crop"],
  db: Query,
  fetcher: typeof fetch,
  signal: AbortSignal,
  cacheOnly = false,
): Promise<Lookup> {
  const key = panelKey(region);
  function select(
    record: PanelResult,
    source: "live" | "cache",
  ): Lookup | undefined {
    if (record.failed && Date.now() - record.fetched < retryAfter)
      return "unavailable";
    if (!record.prices || record.failed) return;
    const value = record.prices[crop];
    if (!value) return "missing";
    const item = observation.safeParse(value);
    if (
      item.success &&
      item.data.observed <= dateInput() &&
      item.data.observed >= dateInput(Date.now() - 2 * 86400000)
    )
      return panelMarket(item.data, region, source, record.fetched);
  }
  const entry = await cached(db, key);
  const hit = entry && select(entry, "cache");
  if (hit) return hit;
  if (signal.aborted || cacheOnly) return "unavailable";
  let task = pending.get(key);
  if (!task) {
    task = fetchAndCache(region, signal, db, fetcher, key).finally(() =>
      pending.delete(key),
    );
    pending.set(key, task);
  }
  return select(await task, "live") ?? "stale";
}

async function panelPrice(
  b: Batch,
  db: Query,
  fetcher: typeof fetch,
): Promise<Market> {
  const region = b.province;
  const signal = AbortSignal.timeout(4000);
  let reason: NonNullable<Market["fallback"]> = region ? "region" : "province";
  if (region && producerRegions[region]) {
    const local = await regionPrice(region, b.crop, db, fetcher, signal);
    if (typeof local !== "string") return local;
    reason = local;
  }
  // A recent local archive is more specific. If the panel is unreachable,
  // don't spend another network timeout trying the same host.
  const backup = priceFallback(b, reason);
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
  if (typeof national !== "string") return { ...national, fallback: reason };
  return backup;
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
