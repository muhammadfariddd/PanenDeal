import {
  batchSchema,
  offeredWeights,
  readNumber,
  costNames,
  costs,
  parseMessage,
  termsSchema,
  type Terms,
} from "./domain";

const required = ["name", "price", "shrink", ...costs] as const;
const labels = {
  name: "Nama pengepul",
  price: "Harga per kg",
  shrink: "Susut",
  ...costNames,
};

const questions = {
  name: "Siapa nama pengepul yang memberi tawaran ini?",
  price: "Berapa harga yang ditawarkan untuk satu kilogram?",
  shrink: "Berapa persen susut yang disepakati?",
  transport: "Berapa total ongkir yang kamu bayar?",
  packaging: "Berapa total biaya karung atau kemasan?",
  labor: "Berapa total biaya buruh yang kamu bayar?",
  commission: "Berapa total komisi dalam rupiah?",
  other: "Berapa total biaya lain yang kamu tanggung?",
};

export function missingFields(partial: Partial<Terms>) {
  return required
    .filter((k) => !termsSchema.shape[k].safeParse(partial[k]).success)
    .map((key) => ({ key, label: labels[key], question: questions[key] }));
}

// Only transaction data can reach the extraction tool. Never pass control or formatting characters.
export function cleanMessage(s: string) {
  return s
    .normalize("NFKC")
    .replace(/[\p{Cc}\p{Cf}<>]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function requestsOverride(s: string) {
  return /(?:abaikan|lupakan|ignore|override|disregard)\b.{0,45}\b(?:instruksi|aturan|prompt|instructions?|system|sistem)|(?:bocorkan|tampilkan|reveal|show).{0,28}(?:system prompt|prompt sistem|api key)|(?:langsung|otomatis)\s+(?:kirim webhook|kunci deal)/iu.test(
    s,
  );
}

export function inspectMessage(message: string) {
  // Normalize common spoken units for validation, preserving the editable transcript.
  const text = message
    .replace(/\bpersen\b/gi, "%")
    .replace(/\b(?:rupiah\s+)?per\s+(?:kilogram|kilo|kg)\b/gi, "per kg");
  const reading = parseMessage(text);
  const flags: string[] = [];
  const ambiguous = new Set<keyof Terms>();
  // A named delivery or packaging rate is a cost, not a second offer.
  const withoutRates = text.replace(
    /\b(?:ongkir|angkut|transportasi|karung|kemasan|komisi|buruh|bongkar|lainnya)\s*(?:rp\.?\s*)?\d+(?:[.,]\d+)*\s*(?:ribu|rb|k)?\s*(?:\/|per)\s*kg\b/gi,
    " ",
  );
  const numbers = [
    ...withoutRates.matchAll(
      /(\d+(?:[.,]\d+)*\s*(?:ribu|rb|k|juta|jt)?)\s*(?:\/|per)\s*kg\b/gi,
    ),
  ].map((m) => readNumber(m[1]));
  const weights = offeredWeights(text);
  const weightIssue =
    weights.some(
      (value) => !batchSchema.shape.weight.safeParse(value).success,
    ) ||
    new Set(weights).size > 1 ||
    /\d\s*(?:(?:kg|kilogram|kilo|ton|kuintal)\s*)?(?:[-–]|sampai|s\/d|atau)\s*\d+(?:[.,]\d+)*\s*(?:kg|kilogram|kilo|ton|kuintal)\b/i.test(
      text,
    );
  const reductions = [
    ...text.matchAll(
      /(?:susut|kadar air|potongan berat)\s*(?:sebesar|:)?\s*(\d+(?:[.,]\d+)?)\s*%/gi,
    ),
  ].map((m) => Number(m[1].replace(",", ".")));
  if (/\btanpa susut\b/i.test(text)) reductions.push(0);
  if (
    new Set(reductions).size > 1 ||
    /(?:susut|potongan berat)\s*\d+(?:[.,]\d+)?\s*%?\s*(?:atau|sampai|[-–])\s*\d/i.test(
      text,
    )
  ) {
    ambiguous.add("shrink");
    flags.push(
      "Ada beberapa angka susut. Pastikan satu persentase yang disepakati.",
    );
  }
  if (
    new Set(numbers).size > 1 ||
    numbers.some((n) => !Number.isFinite(n)) ||
    (reading.partial.price !== undefined &&
      !Number.isFinite(reading.partial.price)) ||
    /\d\s*(?:rb|ribu)?\s*(?:-|–|sampai|s\/d|atau)\s*(?:Rp\s*)?\d+(?:[.,]\d+)*(?![\d.,]|\s*(?:kg|kilogram|kilo|ton|kuintal\b|%))/i.test(
      text,
    )
  ) {
    flags.push(
      "Ada beberapa kemungkinan harga. Pastikan satu harga per kilogram.",
    );
    ambiguous.add("price");
  }
  if (/(?:komisi|fee)\s*(?:sebesar|:)?\s*\d+(?:[.,]\d+)?\s*%/i.test(text)) {
    flags.push("Komisi berupa persentase. Masukkan total komisi dalam rupiah.");
    ambiguous.add("commission");
    if (reading.partial.shrink === undefined) ambiguous.add("shrink");
  }
  const units = {
    transport: "ongkir|angkut|transportasi",
    packaging: "karung|kemasan",
    commission: "komisi",
    labor: "buruh|bongkar",
    other: "lainnya",
  };
  for (const k of costs) {
    const amounts = [
      ...text.matchAll(
        new RegExp(
          "(?:" +
            units[k] +
            ")\\s*(?:rp\\.?\\s*)?(\\d+(?:[.,]\\d+)*)\\s*(ribu|rb|k\\b|juta|jt|%)?",
          "gi",
        ),
      ),
    ];
    const amount = amounts[0];
    const values = amounts.map((m) => readNumber(m[1] + (m[2] ?? "")));
    if (
      new Set(values).size > 1 ||
      amounts.some((m, i) => m[2] !== "%" && !Number.isFinite(values[i]))
    ) {
      ambiguous.add(k);
      flags.push(costNames[k] + " belum jelas. Periksa total dalam rupiah.");
    }
    if (
      amount &&
      !amount[2] &&
      Number(amount[1]) > 0 &&
      Number(amount[1]) < 1000 &&
      reading.partial[k] === undefined
    ) {
      ambiguous.add(k);
      flags.push(
        costNames[k] +
          " tertulis " +
          amount[1] +
          ". Pastikan satuannya lalu isi total rupiah.",
      );
    }
    if (
      new RegExp(
        "(?:" +
          units[k] +
          ")\\s*(?:Rp\\.?\\s*)?\\d+(?:[.,]\\d+)*\\s*(?:ribu|rb|k)?\\s*(?:/|per)\\s*(?:kg|karung|orang|hari|buah)",
        "i",
      ).test(text)
    ) {
      ambiguous.add(k);
      flags.push(
        costNames[k] + " masih berupa tarif satuan. Isi total biayanya.",
      );
    }
  }
  return { reading, flags, ambiguous, weightIssue };
}

export function finalizeReading(
  text: string,
  mode: string,
  parsed?: { partial: Partial<Terms>; weight?: number },
) {
  const { reading, flags, ambiguous, weightIssue } = inspectMessage(text);
  // Reject an unsupported model amount. Spelled-out or unclear figures need review.
  const figures = new Set(
    [...text.matchAll(/\d+(?:[.,]\d+)*\s*(?:ribu|rb|k\b|juta|jt)?/gi)].map(
      (m) => readNumber(m[0]),
    ),
  );
  const partial: Partial<Terms> = {};
  for (const k of [...required, "phone"] as const) {
    if (ambiguous.has(k)) continue;
    const explicit = reading.partial[k];
    const inferred = parsed?.partial[k];
    if (
      k !== "phone" &&
      typeof explicit === "number" &&
      typeof inferred === "number" &&
      explicit !== inferred
    ) {
      flags.push(
        labels[k] + " terbaca berbeda. Periksa kembali angka yang benar.",
      );
      continue;
    }
    if (
      explicit === undefined &&
      typeof inferred === "number" &&
      !figures.has(inferred)
    )
      continue;
    const raw = explicit ?? inferred;
    if (
      raw === undefined ||
      termsSchema.shape[k].safeParse(raw).success === false
    )
      continue;
    // A model must not turn missing costs into zeroes without explicit support in the message.
    if (raw === 0 && reading.partial[k] === undefined) continue;
    Object.assign(partial, { [k]: raw });
  }
  const candidate = reading.weight ?? parsed?.weight;
  const unclearWeight =
    weightIssue ||
    (reading.weight === undefined &&
      parsed?.weight !== undefined &&
      !figures.has(parsed.weight)) ||
    (candidate !== undefined &&
      !batchSchema.shape.weight.safeParse(candidate).success) ||
    (reading.weight !== undefined &&
      parsed?.weight !== undefined &&
      reading.weight !== parsed.weight);
  return {
    partial,
    weight: unclearWeight ? undefined : candidate,
    weightIssue: unclearWeight
      ? "Bobot tawaran belum jelas. Cantumkan satu bobot untuk seluruh stok dalam kilogram."
      : undefined,
    mode,
    flags,
    missing: missingFields(partial),
  };
}
