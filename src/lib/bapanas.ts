import { statements } from "./statements.mjs";
import { type Batch, type Market } from "./domain";
import { archive, validatePrice } from "./market";
import { query } from "./db";

type Query = typeof query;
// An administrator supplies an authorized endpoint serving the documented normalized schema.
export async function producerPrice(
  b: Batch,
  db: Query = query,
  fetcher = fetch,
  url = process.env.BAPANAS_FEED_URL,
): Promise<Market> {
  const fallback = archive(b.crop);
  if (!url || !b.province) return fallback;
  try {
    const endpoint = new URL(url);
    if (
      endpoint.protocol !== "https:" ||
      endpoint.username ||
      endpoint.password
    )
      return fallback;
    const key = JSON.stringify([endpoint.host, b.crop, b.province, b.grade]);
    const [row] = await db(statements.price, key, Date.now());
    if (row) {
      const cached = JSON.parse(String(row.content));
      try {
        return {
          ...validatePrice(cached.data, b),
          fetched: cached.fetched,
          source: "cache",
        };
      } catch {}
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
    if (!response.ok || Number(response.headers.get("content-length")) > 64000)
      return fallback;
    const data = await response.json();
    const market = validatePrice(data, b);
    await db(
      statements.cachePrice,
      key,
      JSON.stringify({ data, fetched: market.fetched }),
      Date.now() + 21600000,
    );
    return market;
  } catch {
    return fallback;
  }
}
