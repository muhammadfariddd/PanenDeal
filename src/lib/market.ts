import { z } from "zod";
import {
  type Batch,
  type Market,
  crops,
  priceSchema,
  dateInput,
} from "./domain";

export const archiveUrl =
  "https://data.badanpangan.go.id/nfs_storage/public/publication/documents/1796616639.pdf#page=21";
// Harga nasional, Agustus 2026, Tabel Tingkat Produsen, halaman 21. GKG di penggilingan.
const august: Record<Batch["crop"], number> = {
  "Cabai Merah Keriting": 26496,
  "Cabai Rawit Merah": 38830,
  "Gabah Kering Panen": 7097,
  "Gabah Kering Giling": 8309,
  "Jagung Pipilan Kering": 5826,
  "Kedelai Biji Kering": 10916,
  "Bawang Merah": 21540,
};
export function archive(crop: Batch["crop"]): Market {
  return {
    observed: "2026-08",
    price: august[crop],
    source: "archive",
    region: "Nasional",
    reference: archiveUrl,
    comparable: false,
  };
}
export const feedSchema = z.object({
  crop: z.enum(crops),
  province: z.string(),
  date: z.iso.date(),
  price: priceSchema,
  unit: z.literal("Rp/kg"),
  level: z.literal("PRODUCER"),
  grade: z.string().max(45).optional(),
  basis: z
    .enum(["NET_INITIAL_KG", "GROSS", "UNSPECIFIED"])
    .default("UNSPECIFIED"),
});
export function validatePrice(
  raw: unknown,
  b: Batch,
  now = Date.now(),
): Market {
  const item = feedSchema.parse(raw);
  if (
    !b.province ||
    item.crop !== b.crop ||
    item.province !== b.province ||
    item.date > dateInput(now) ||
    item.date < dateInput(now - 86400000 * 2)
  )
    throw Error("Acuan tidak sebanding");
  return {
    source: "live",
    observed: item.date,
    price: item.price,
    region: item.province,
    fetched: now,
    reference: "https://panelharga.badanpangan.go.id/",
    comparable:
      !!b.grade &&
      item.grade === b.grade &&
      item.basis === "NET_INITIAL_KG" &&
      b.crop !== "Gabah Kering Giling",
  };
}
export function marketVerdict(m: Market, per: number) {
  if (
    !m.comparable ||
    m.region === "Nasional" ||
    m.source === "archive" ||
    m.provider === "panel" ||
    m.observed > dateInput() ||
    m.observed < dateInput(Date.now() - 86400000 * 2)
  )
    return null;
  const delta = (per - m.price) * 100;
  return {
    gap: Math.round((delta * 10) / m.price) / 10,
    label:
      delta < -10 * m.price
        ? "Di bawah acuan"
        : delta < -3 * m.price
          ? "Perlu negosiasi"
          : delta <= 5 * m.price
            ? "Dekat acuan"
            : "Kompetitif",
  };
}
// Round once, to the nearest Rp500, after applying the percentages from section 7.2.
export function benchmarkGuide(
  m: Market | undefined,
  offer: number,
  per: number,
  fee: number,
  kg: number,
) {
  if (!m || !marketVerdict(m, per)) return null;
  const cost = Math.round(fee / kg) * 100;
  const nearest = (units: number) => Math.round(units / 50000) * 500;
  const floor = nearest(Math.max(m.price * 95 + cost, offer * 100));
  const suggested = nearest(
    per * 100 < m.price * 97
      ? m.price * 105 + cost
      : Math.max(offer * 100, m.price * 102) + 50000,
  );
  return { floor, suggested };
}
export const priceTTL = 6 * 60 * 60 * 1000;

// Daily observations are usable through the second following day in WIB.
// The six-hour window starts when the server fetched the data, not on display.
export function priceExpiry(observed: string, fetched: number) {
  return Math.min(
    fetched + priceTTL,
    Date.parse(observed + "T00:00:00+07:00") + 3 * 86400000,
  );
}

export function displayedMarket(m: Market, now = Date.now()): Market {
  if (m.source === "archive") return m;
  if (
    m.fetched &&
    m.fetched <= now &&
    m.observed <= dateInput(now) &&
    priceExpiry(m.observed, m.fetched) > now
  )
    return m;
  return { ...m, source: "archive", comparable: false, fallback: "stale" };
}

export function observationAge(observed: string, now = Date.now()) {
  if (!z.iso.date().safeParse(observed).success) return "";
  const days = (Date.parse(dateInput(now)) - Date.parse(observed)) / 86400000;
  return days < 0
    ? ""
    : days === 0
      ? "hari ini"
      : days === 1
        ? "kemarin"
        : days + " hari lalu";
}

export function period(m: Market) {
  return m.observed === "2026-08"
    ? "Agustus 2026"
    : new Date(m.observed).toLocaleDateString("id-ID", {
        dateStyle: "medium",
        timeZone: "Asia/Jakarta",
      });
}
export const priceSource = (m: Market) =>
  m.source === "archive"
    ? m.region === "Nasional"
      ? "Arsip nasional"
      : "Arsip · " + m.region
    : m.source === "cache"
      ? "Tersimpan · " + m.region
      : m.region === "Nasional"
        ? "Data nasional"
        : "Data provinsi · " + m.region;

export function priceNote(m: Market) {
  if (m.source === "archive" || m.region === "Nasional") {
    const reason = {
      province: "Provinsi belum dipilih.",
      region: "Provinsi ini belum dipantau di tingkat produsen.",
      missing: "Harga harian komoditas ini belum tersedia di provinsimu.",
      unavailable: "Panel Harga belum dapat dijangkau.",
      offline: "Mode arsip aktif.",
      stale:
        "Waktu pemeriksaan ulang sudah tiba. Cek ulang untuk memperbarui harga.",
    }[m.fallback ?? "missing"];
    if (m.region === "Nasional")
      return (
        reason +
        (m.source === "archive" ? " Arsip nasional" : " Harga nasional") +
        " hanya untuk gambaran umum."
      );
    return reason + " Data ini hanya untuk referensi historis.";
  }
  if (m.provider === "panel")
    return "Harga wilayah ini belum memperhitungkan mutu, susut, dan biaya panenmu.";
  return "Periode, mutu atau dasar biaya belum sebanding.";
}
