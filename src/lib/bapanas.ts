import { statements } from "./statements.mjs";
import { type Batch, type Market, dateInput } from "./domain";
import { archive, feedSchema, validatePrice } from "./market";
import {
  fetchPanel,
  observation,
  panelMarket,
  producerRegions,
  readPriceJSON,
  type Prices,
} from "./panel";
import snapshot from "./panel-snapshot.json";
import { query } from "./db";

type Query = typeof query;
const sixHours = 6 * 60 * 60 * 1000;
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
async function provincePrices(
  region: Exclude<Batch["province"], undefined | "">,
  db: Query,
  fetcher: typeof fetch,
  key: string,
): Promise<PanelResult> {
  try {
    const prices = await fetchPanel(region, fetcher);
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
async function panelPrice(b: Batch, db: Query, fetcher: typeof fetch) {
  const region = b.province || "";
  if (!region || !producerRegions[region]) return priceFallback(b, "region");
  // A single response contains all monitored crops. Never include farmer or offer details in this key.
  const key = "panel:v1:" + producerRegions[region];
  const entry = await cached(db, key);
  function select(
    record: PanelResult,
    source: "live" | "cache",
  ): Market | undefined {
    if (record.failed && Date.now() - record.fetched < retryAfter)
      return priceFallback(b, "unavailable");
    if (!record.prices || record.failed) return;
    const price = record.prices[b.crop];
    if (!price) return priceFallback(b, "missing");
    const item = observation.safeParse(price);
    if (
      item.success &&
      item.data.observed <= dateInput() &&
      item.data.observed >= dateInput(Date.now() - 2 * 86400000)
    )
      return panelMarket(item.data, region, source, record.fetched);
  }
  const hit = entry && select(entry, "cache");
  if (hit) return hit;
  let task = pending.get(key);
  if (!task) {
    task = provincePrices(region, db, fetcher, key).finally(() =>
      pending.delete(key),
    );
    pending.set(key, task);
  }
  return select(await task, "live") ?? priceFallback(b, "stale");
}

export async function producerPrice(
  b: Batch,
  db: Query = query,
  fetcher = fetch,
  url = priceProvider(),
): Promise<Market> {
  if (!b.province) return priceFallback(b, "province");
  if (!url || url === "archive") return priceFallback(b, "offline");
  if (url === "panel") return panelPrice(b, db, fetcher);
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
