import { z } from "zod";
import {
  type Batch,
  type Market,
  crops,
  provinces,
  dateInput,
  priceSchema,
} from "./domain";

import snapshot from "./panel-snapshot.json";
// Internal Panel Harga identifiers differ from BPS province codes.
export type Province = Exclude<Batch["province"], undefined | "">;
export type PanelRegion = Province | "Nasional";
export const priceTTL = 6 * 60 * 60 * 1000;
export function panelKey(region: PanelRegion) {
  if (region === "Nasional") return "panel:v1:national";
  const id = producerRegions[region];
  if (!id) throw Error("Wilayah tidak terpantau");
  return "panel:v1:" + id;
}
export const producerRegions: Partial<Record<Province, number>> =
  snapshot.producers;
export const directoryURL =
  "https://api-panelhargav2.badanpangan.go.id/api/provinces?search=";
function canonical(name: string) {
  return name === "D.I Yogyakarta" ? "DI Yogyakarta" : name;
}
export function parseDirectory(payload: unknown) {
  const { data } = z
    .object({
      status: z.literal("success"),
      data: z
        .array(
          z.object({
            id: z.number().int().positive(),
            nama: z.string(),
            is_produsen: z.enum(["y", "n"]),
          }),
        )
        .length(provinces.length),
    })
    .parse(payload);
  if (new Set(data.map((p) => p.id)).size !== provinces.length)
    throw Error("Kode wilayah ganda");
  const directory: Partial<Record<Province, number>> = {};
  for (const region of provinces) {
    const entry = data.find((p) => canonical(p.nama) === region);
    if (!entry)
      throw Error("Nama provinsi tidak cocok dengan daftar wilayah PanenDeal");
    if (entry.is_produsen === "y") directory[region] = entry.id;
  }
  return directory;
}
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
  const region = canonical(info.nasional);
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
  region: PanelRegion,
  fetcher = fetch,
  directory = producerRegions,
  signal = AbortSignal.timeout(4000),
): Promise<Prices> {
  const url = new URL(panelURL);
  if (region !== "Nasional") {
    const id = directory[region];
    if (!id) throw Error("Wilayah tidak terpantau");
    url.searchParams.set("province_id", String(id));
  }
  url.searchParams.set("level_harga_id", "1");
  const response = await fetcher(url, {
    headers: { Accept: "application/json" },
    signal,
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
