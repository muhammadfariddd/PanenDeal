import { z } from "zod";

// Avoid Zod's runtime code-generation probe before creating browser schemas.
if (typeof window !== "undefined") z.config({ jitless: true });

export const crops = [
  "Cabai Merah Keriting",
  "Cabai Rawit Merah",
  "Gabah Kering Panen",
  "Gabah Kering Giling",
  "Jagung Pipilan Kering",
  "Kedelai Biji Kering",
  "Bawang Merah",
] as const;
export const costNames = {
  transport: "Ongkir",
  packaging: "Karung / kemasan",
  labor: "Buruh",
  commission: "Komisi",
  other: "Biaya lain",
};
export type Cost = keyof typeof costNames;
export const costs = Object.keys(costNames) as Cost[];
const money = z.number().int().min(0).max(1e9);
export const priceSchema = money.min(100).max(1e7);
export const clean = z
  .string()
  .trim()
  .min(1)
  .max(65)
  .regex(/^[^\x00-\x1f<>]+$/);
export const provinces = [
  "Aceh",
  "Sumatera Utara",
  "Sumatera Barat",
  "Riau",
  "Kepulauan Riau",
  "Jambi",
  "Sumatera Selatan",
  "Kepulauan Bangka Belitung",
  "Bengkulu",
  "Lampung",
  "DKI Jakarta",
  "Jawa Barat",
  "Banten",
  "Jawa Tengah",
  "DI Yogyakarta",
  "Jawa Timur",
  "Bali",
  "Nusa Tenggara Barat",
  "Nusa Tenggara Timur",
  "Kalimantan Barat",
  "Kalimantan Tengah",
  "Kalimantan Selatan",
  "Kalimantan Timur",
  "Kalimantan Utara",
  "Sulawesi Utara",
  "Gorontalo",
  "Sulawesi Tengah",
  "Sulawesi Barat",
  "Sulawesi Selatan",
  "Sulawesi Tenggara",
  "Maluku",
  "Maluku Utara",
  "Papua",
  "Papua Barat",
  "Papua Barat Daya",
  "Papua Selatan",
  "Papua Tengah",
  "Papua Pegunungan",
] as const;
const province = z.union([z.enum(provinces), z.literal("")]).optional();
const phone = z
  .string()
  .trim()
  .regex(/^(?:(?:\+62|62|0)8[0-9]{7,12})?$/)
  .optional();
export const profileSchema = z.object({
  name: clean.refine((v) => v.length >= 2),
  city: clean,
  province,
  phone,
});
export const batchSchema = z.object({
  crop: z.enum(crops),
  province,
  weight: z.number().min(1).max(1e6).multipleOf(0.01),
  date: z.iso.date(),
  city: clean,
  grade: z.string().trim().max(45),
});
export const termsSchema = z.object({
  name: clean,
  phone,
  price: priceSchema,
  shrink: z.number().min(0).max(50).multipleOf(0.01),
  transport: money,
  packaging: money,
  labor: money,
  commission: money,
  other: money,
});
export type Terms = z.infer<typeof termsSchema>;
export type BatchInput = z.infer<typeof batchSchema>;
export type Market = {
  provider?: "panel";
  fallback?:
    "offline" | "unavailable" | "missing" | "region" | "province" | "stale";
  source: "live" | "cache" | "archive";
  region: string;
  observed: string;
  price: number;
  reference: string;
  comparable: boolean;
  fetched?: number;
};
export type Decision = {
  target: number;
  basis: "target" | "alternative";
  minimum: number;
  proposed: number;
  net: number;
  margin: number;
  versusBest?: number;
  withBuyerTransport?: number;
  benchmark?: { floor: number; suggested: number };
};
export type Pending = {
  analysisId?: string;
  market?: Market;
  id: string;
  kind: "counter" | "lock";
  time: number;
  price: number;
  target?: number;
  waive: boolean;
  reasons: string[];
  intro: string;
};
export type Trace = {
  id?: string;
  decision?: Decision;
  modelCalls?: number;
  fallbackReason?:
    | "LOCAL_CHOICE"
    | "NOT_CONFIGURED"
    | "RATE_LIMIT"
    | "APP_LIMIT"
    | "LIMIT_UNAVAILABLE"
    | "ACCESS"
    | "TIMEOUT"
    | "MODEL"
    | "INCOMPLETE"
    | "UNAVAILABLE";
  market?: Market;
  at?: number;
  draft?: Omit<Pending, "time" | "id" | "kind">;
  mode: string;
  steps: {
    tool: string;
    result: string;
    input?: Record<string, unknown>;
    elapsed?: number;
  }[];
  ms: number;
  note: string;
};
export type Log = {
  analysisId?: string;
  id: string;
  time: number;
  action: string;
  name: string;
  price: number;
  message?: string;
  status?: number;
  before?: Terms;
  proposalId?: string;
  snapshot?: Terms;
  actor?: string;
  market?: Market;
  trace?: Trace;
  delivery?: {
    destination: string;
    hash: string;
    event?: Record<string, unknown>;
    state: "processing" | "failed" | "done";
    attempts: number;
    blocked?: boolean;
    started: number;
    code?: number;
  };
};
export type Offer = Terms & {
  id: string;
  first: number;
  rejectedAt?: number;
  trace?: Trace;
  pending?: Pending;
  sent?: number;
  sentTransport?: number;
};
export type Batch = BatchInput & {
  id: string;
  offers: Offer[];
  cancelled?: boolean;
  logs: Log[];
  deal?: {
    offerId: string;
    at: number;
    ref: string;
    owner?: string;
    market?: Market;
  };
};
export type Workspace = z.infer<typeof profileSchema> & {
  demo: boolean;
  hook?: string;
  batches: Batch[];
  revision: number;
};
export const idNumber = (n: number) =>
  n.toLocaleString("id-ID", { maximumFractionDigits: 2 });
export const rp = (n: number) =>
  (n < 0 ? "−" : "") + "Rp" + idNumber(Math.abs(n));
export const day = (d: number | string) =>
  new Date(d).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  });
export const dateInput = (d = Date.now()) =>
  new Date(d + 7 * 3600000).toISOString().slice(0, 10);
export const time = (d: number) =>
  new Date(d).toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  });
export const zero = {
  transport: 0,
  packaging: 0,
  labor: 0,
  commission: 0,
  other: 0,
};
export const empty: Terms = { ...zero, name: "", price: 0, shrink: 0 };
// Bobot dalam 1/100 kg, persentase dalam basis poin. Produk terbesar 10^15.
export function calc(weight: number, t: Terms) {
  const w = Math.round(weight * 100);
  const loss = Math.floor((w * Math.round(t.shrink * 100) + 5000) / 10000);
  const paid = w - loss;
  const fee = costs.reduce((sum, k) => sum + t[k], 0);
  const gross = Math.floor((paid * t.price + 50) / 100);
  const net = gross - fee;
  return {
    paid: paid / 100,
    loss: loss / 100,
    fee,
    gross,
    net,
    per: Math.round((net * 100) / w),
  };
}

export function simulate(weight: number, t: Terms, target: number) {
  const c = calc(weight, t);
  const minimum = Math.ceil(
    ((target + c.fee) * 100) / Math.round(c.paid * 100),
  );
  const proposed = Math.max(t.price, Math.ceil(minimum / 500) * 500);
  return {
    minimum,
    proposed,
    net: calc(weight, { ...t, price: proposed }).net,
  };
}

export function rank(b: Batch) {
  return b.offers
    .filter((o) => !o.rejectedAt)
    .map((o) => ({ ...o, ...calc(b.weight, o) }))
    .sort((a, b) => b.net - a.net);
}
export function offerState(b: Batch, o: Offer) {
  if (o.rejectedAt) return "Ditolak";
  if (b.cancelled) return "Dibatalkan";
  if (b.deal) return b.deal.offerId === o.id ? "Disepakati" : "Tidak dipilih";
  if (o.pending)
    return o.pending.kind === "lock" ? "Konfirmasi akhir" : "Draf menunggu";
  if (o.sent) return "Tawar balik terkirim";
  return "Sudah dihitung";
}
export function lossValue(kg: number, o: Terms) {
  return (
    Math.floor((Math.round(kg * 100) * o.price + 50) / 100) - calc(kg, o).gross
  );
}
export function closed(b: Batch) {
  return b.offers.find((o) => o.id === b.deal?.offerId);
}
export function seed(name: string, city: string, demo = false): Workspace {
  const at = Date.now() - 4 * 86400000;
  return {
    name,
    city,
    demo,
    province: demo ? "Jawa Timur" : "",
    revision: 0,
    batches: demo
      ? [
          {
            id: "cabai",
            province: "Jawa Timur",
            crop: crops[0],
            grade: "Grade A",
            weight: 1200,
            city,
            date: dateInput(),
            logs: [],
            offers: [
              {
                ...zero,
                id: "hendra",
                name: "Pak Hendra",
                price: 28000,
                shrink: 5,
                transport: 350000,
                packaging: 100000,
                first: 31470000,
              },
              {
                ...zero,
                id: "sari",
                name: "Bu Sari",
                price: 27000,
                shrink: 0,
                first: 32400000,
              },
            ],
          },
          {
            id: "gabah",
            province: "Jawa Timur",
            crop: crops[2],
            grade: "",
            weight: 2500,
            city,
            date: dateInput(at),
            offers: [
              {
                ...zero,
                id: "budi",
                name: "Pak Budi",
                price: 6700,
                shrink: 2,
                transport: 150000,
                first: 15775000,
              },
            ],
            deal: { offerId: "budi", at, ref: "PD-DEMO-01" },
            logs: [
              {
                id: "demo",
                time: at,
                action: "Kesepakatan dikunci",
                name: "Pak Budi",
                price: 6700,
              },
            ],
          },
        ]
      : [],
  };
}

export function readNumber(s: string) {
  const match = s
    .toLowerCase()
    .trim()
    .match(/^((?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d+)?)\s*(juta|jt|ribu|rb|k)?$/);
  if (!match) return NaN;
  return (
    Number(match[1].replace(/\./g, "").replace(",", ".")) *
    (match[2] ? (match[2].startsWith("j") ? 1e6 : 1000) : 1)
  );
}
const unit = String.raw`([\d]+(?:[.,]\d+)*\s*(?:ribu|rb|juta|jt|k\b)?)`;
export function offeredWeights(text: string) {
  return [
    ...text.matchAll(
      /(-?\d+(?:[.,]\d+)*)\s*(kg|kilogram|kilo|ton|kuintal)\b/gi,
    ),
  ].map((match) => {
    const unit = match[2].toLowerCase();
    const value =
      readNumber(match[1]) *
      (unit === "ton" ? 1000 : unit === "kuintal" ? 100 : 1);
    return Math.round(value * 100) / 100;
  });
}
export function parseMessage(text: string) {
  const name = text.match(/(?:pak|ibu|bu|ud|mas|mbak)\s+[\p{L}'-]+/iu)?.[0];
  // Remove quantities and cost clauses before looking for a price. Do not allow
  // a partial match to fall back to the first digits of a weight.
  const offer = text
    .replace(/[\d]+(?:[.,]\d+)*\s*(?:kg|kilogram|kilo|ton|kuintal)\b/gi, " ")
    .split(
      /\b(?:ongkir|angkut|transportasi|karung|kemasan|komisi|buruh|bongkar)\b/i,
    )[0];
  const price =
    offer.match(new RegExp(unit + "\\s*(?:/|per)\\s*kg", "i"))?.[1] ??
    offer.match(
      new RegExp(
        "(?:rp\\.?\\s*|harga\\s+|nawar\\s+)" + unit + "(?![\\d.,]?\\d|\\s*%)",
        "i",
      ),
    )?.[1];
  const shrink =
    text.match(
      /(?:susut|kadar air|potongan berat)\s*(?:sebesar|:)?\s*(\d+(?:[.,]\d+)?)\s*%/i,
    )?.[1] ?? text.match(/(\d+(?:[.,]\d+)?)\s*%\s*susut/i)?.[1];
  const [weight] = offeredWeights(text);
  const partial: Partial<Terms> = {
    name,
    price: price ? readNumber(price) : undefined,
    shrink: shrink
      ? Number(shrink.replace(",", "."))
      : /tanpa susut/i.test(text)
        ? 0
        : undefined,
  };
  const labels = {
    transport: "ongkir|angkut|transportasi",
    packaging: "karung|kemasan",
    commission: "komisi",
    labor: "buruh|bongkar",
    other: "lainnya",
  };
  for (const k of costs) {
    const m = text.match(
      new RegExp("(?:" + labels[k] + ")\\s*(?:rp\\.?\\s*)?" + unit, "i"),
    );
    const free = new RegExp(
      "(?:(?:tanpa|bebas)\\s+(?:" +
        labels[k] +
        ")\\b|(?:" +
        labels[k] +
        ")\\s*(?:gratis|nihil|ditanggung (?:pembeli|pengepul)))",
      "i",
    );
    if (m && (readNumber(m[1]) >= 1000 || readNumber(m[1]) === 0))
      partial[k] = readNumber(m[1]);
    else if (
      free.test(text) ||
      (/tanpa (?:biaya|potongan) (?:lain|tambahan)|semua biaya ditanggung (?:pengepul|pembeli)/i.test(
        text,
      ) &&
        !m)
    )
      partial[k] = 0;
  }
  return {
    partial,
    weight,
  };
}

export const maxCounterLength = 1500;
export const counterIntro = z.string().trim().min(10).max(maxCounterLength);

export function messageBody(intro: string, b: Batch, o: Terms) {
  return (
    intro.trim() +
    "\n" +
    b.crop +
    " " +
    idNumber(b.weight) +
    " kg · " +
    rp(o.price) +
    "/kg, susut " +
    idNumber(o.shrink) +
    "%, biaya saya " +
    rp(calc(b.weight, o).fee) +
    " (termasuk ongkir " +
    rp(o.transport) +
    ")."
  );
}

export type Entry = {
  id: string;
  ref: string;
  crop: string;
  collector: string;
  at: number;
  net: number;
  gain: number;
};
export function ledger(data: Workspace): Entry[] {
  return data.batches.flatMap((b) => {
    const o = closed(b);
    if (!o || !b.deal) return [];
    const net = calc(b.weight, o).net;
    return [
      {
        id: b.id,
        ref: b.deal.ref,
        crop: b.crop,
        collector: o.name,
        at: b.deal.at,
        net,
        gain: net - o.first,
      },
    ];
  });
}
