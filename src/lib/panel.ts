import { z } from "zod";
import {
  type Batch,
  type Market,
  crops,
  dateInput,
  priceSchema,
} from "./domain";

// Internal Panel Harga IDs, not the BPS province codes. Only provinces marked
// is_produsen=y at https://api-panelhargav2.badanpangan.go.id/api/provinces?search=
export type Province = Exclude<Batch["province"], undefined | "">;
export const priceTTL = 6 * 60 * 60 * 1000;
export function panelKey(region: Province) {
  const id = producerRegions[region];
  if (!id) throw Error("Wilayah tidak terpantau");
  return "panel:v1:" + id;
}
export const producerRegions: Partial<Record<Province, number>> = {
  Aceh: 1,
  "Sumatera Utara": 2,
  "Sumatera Barat": 3,
  Riau: 4,
  Jambi: 5,
  "Sumatera Selatan": 6,
  Bengkulu: 7,
  Lampung: 8,
  "Jawa Barat": 12,
  "Jawa Tengah": 13,
  "DI Yogyakarta": 14,
  "Jawa Timur": 15,
  Banten: 16,
  Bali: 17,
  "Nusa Tenggara Barat": 18,
  "Nusa Tenggara Timur": 19,
  "Kalimantan Barat": 20,
  "Kalimantan Tengah": 21,
  "Kalimantan Selatan": 22,
  "Sulawesi Utara": 25,
  "Sulawesi Tengah": 26,
  "Sulawesi Selatan": 27,
  "Sulawesi Tenggara": 28,
  Gorontalo: 29,
  "Sulawesi Barat": 30,
};
export const panelURL =
  "https://api-panelhargav2.badanpangan.go.id/api/front/harga-pangan-informasi";
const identities: Record<Batch["crop"], [number, string]> = {
  "Gabah Kering Panen": [2, "GKP Tingkat Petani"],
  "Gabah Kering Giling": [4, "GKG Tingkat Penggilingan"],
  "Jagung Pipilan Kering": [7, "Jagung Pipilan Kering"],
  "Kedelai Biji Kering": [8, "Kedelai Biji Kering (Lokal)"],
  "Bawang Merah": [9, "Bawang Merah"],
  "Cabai Merah Keriting": [10, "Cabai Merah Keriting"],
  "Cabai Rawit Merah": [11, "Cabai Rawit Merah"],
};
const months =
  "Januari Februari Maret April Mei Juni Juli Agustus September Oktober November Desember".split(
    " ",
  );
function panelDate(value: string) {
  const [day, month, year] = value.split(" ");
  const iso = [
    year,
    String(months.indexOf(month) + 1).padStart(2, "0"),
    day.padStart(2, "0"),
  ].join("-");
  return z.iso.date().parse(iso);
}
export const observation = z.object({
  observed: z.iso.date(),
  price: priceSchema,
});
export type Prices = Partial<
  Record<Batch["crop"], z.infer<typeof observation>>
>;
const rowSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  satuan: z.string().regex(/^Rp\.?\/kg$/i),
  today: z.unknown(),
  yesterday: z.unknown(),
  yesterday_date: z.unknown(),
});
const panelResponse = z.object({
  status: z.literal("success"),
  request_data: z.tuple([
    z.object({
      nasional: z.string(),
      today: z.string(),
      yesterday: z.string(),
      level_harga_desc: z.literal("Produsen"),
    }),
  ]),
  data: z.array(z.unknown()).max(200),
});
export function parsePanel(
  payload: unknown,
  province: string,
  now = Date.now(),
): Prices {
  const {
    data,
    request_data: [info],
  } = panelResponse.parse(payload);
  const region =
    info.nasional === "D.I Yogyakarta" ? "DI Yogyakarta" : info.nasional;
  if (region !== province) throw Error("Wilayah Panel Harga tidak sesuai");
  const today = panelDate(info.today);
  const yesterday = panelDate(info.yesterday);
  if (
    today > dateInput(now) ||
    today < dateInput(now - 86400000) ||
    yesterday !== dateInput(Date.parse(today) - 86400000)
  )
    throw Error("Tanggal Panel Harga tidak sesuai");
  const rows = data.flatMap((item) => {
    const parsed = rowSchema.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  });
  const prices: Prices = {};
  for (const crop of crops) {
    const [id, name] = identities[crop];
    const entries = rows.filter((r) => r.id === id);
    if (entries.length !== 1 || entries[0].name !== name) continue;
    const r = entries[0];
    const current = priceSchema.safeParse(r.today);
    const previous = priceSchema.safeParse(r.yesterday);
    if (current.success)
      prices[crop] = { observed: today, price: current.data };
    else if (
      (r.today === 0 || r.today == null) &&
      previous.success &&
      r.yesterday_date === yesterday.split("-").reverse().join("-")
    )
      prices[crop] = { observed: yesterday, price: previous.data };
  }
  return prices;
}

export async function readPriceJSON(response: Response): Promise<unknown> {
  if (
    !response.ok ||
    !response.body ||
    Number(response.headers.get("content-length")) > 64000
  )
    throw Error("Respons harga tidak tersedia");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let size = 0,
    json = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 64000) {
      await reader.cancel();
      throw Error("Respons harga terlalu besar");
    }
    json += decoder.decode(value, { stream: true });
  }
  return JSON.parse(json + decoder.decode());
}

export async function fetchPanel(
  region: Province,
  fetcher = fetch,
): Promise<Prices> {
  const id = producerRegions[region];
  if (!id) throw Error("Wilayah tidak terpantau");
  const url = new URL(panelURL);
  url.searchParams.set("province_id", String(id));
  url.searchParams.set("level_harga_id", "1");
  const response = await fetcher(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(4000),
    cache: "no-store",
    redirect: "error",
  });
  return parsePanel(await readPriceJSON(response), region);
}
export function panelMarket(
  item: z.infer<typeof observation>,
  region: string,
  source: Market["source"],
  fetched: number,
): Market {
  return {
    ...item,
    region,
    source,
    fetched,
    provider: "panel",
    reference: "https://panelharga.badanpangan.go.id/harga-produsen",
    comparable: false,
  };
}
