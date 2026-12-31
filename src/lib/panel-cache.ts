import { z } from "zod";
import { crops, dateInput, type Batch } from "./domain";
import { observation, type Prices } from "./panel";

type Previous = Partial<
  Record<Batch["crop"], z.infer<typeof observation> & { fetched: number }>
>;
export type PanelRecord = {
  fetched: number;
  prices: Prices;
  previous?: Previous;
};

const stamp = z.number().int().positive();
const persisted = z.object({
  fetched: stamp,
  prices: z.record(z.string(), z.unknown()),
  previous: z.record(z.string(), z.unknown()).optional(),
  failed: z.literal(false).optional(),
});
const historical = observation.extend({ fetched: stamp });

export function readPanelRecord(
  content: unknown,
  now = Date.now(),
): PanelRecord | undefined {
  if (typeof content !== "string") return;
  try {
    const parsed = persisted.safeParse(JSON.parse(content));
    if (!parsed.success || parsed.data.fetched > now) return;
    const { fetched, prices, previous } = parsed.data;
    const valid: PanelRecord = { fetched, prices: {} };
    for (const crop of crops) {
      const item = observation.safeParse(prices[crop]);
      if (
        item.success &&
        item.data.observed <= dateInput(fetched) &&
        item.data.observed >= dateInput(fetched - 2 * 86400000)
      ) {
        valid.prices[crop] = item.data;
        continue;
      }
      const old = historical.safeParse(previous?.[crop]);
      if (
        old.success &&
        old.data.fetched <= fetched &&
        old.data.observed <= dateInput(old.data.fetched) &&
        old.data.observed >= dateInput(old.data.fetched - 2 * 86400000)
      ) {
        (valid.previous ??= {})[crop] = old.data;
      }
    }
    if (Object.keys(valid.prices).length || valid.previous) return valid;
  } catch {
    // Corrupt content must not block the next request.
  }
}

// Keep at most one observation per crop. Carrying a price forward must
// never change its fetch time or make it a current observation again.
export function mergePanelRecord(
  old: PanelRecord | undefined,
  prices: Prices,
  fetched: number,
): PanelRecord {
  const next: PanelRecord = { fetched, prices: { ...prices } };
  if (!old) return next;
  for (const crop of crops) {
    const item = old.prices[crop];
    const last = item
      ? { ...item, fetched: old.fetched }
      : old.previous?.[crop];
    if (last && (!prices[crop] || prices[crop].observed < last.observed)) {
      (next.previous ??= {})[crop] = last;
      delete next.prices[crop];
    }
  }
  return next;
}
