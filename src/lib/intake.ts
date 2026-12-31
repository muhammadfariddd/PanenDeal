import {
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

export function missingFields(partial: Partial<Terms>) {
  return required
    .filter((k) => partial[k] === undefined || partial[k] === "")
    .map((key) => ({ key, label: labels[key] }));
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
      /\d+(?:[.,]\d+)*\s*(?:ribu|rb|k)?\s*(?:\/|per)\s*kg\b/gi,
    ),
  ];
  if (
    numbers.length > 1 ||
    /\d\s*(?:rb|ribu)?\s*(?:-|–|sampai|s\/d|atau)\s*(?:Rp\s*)?\d/i.test(text)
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
    const amount = text.match(
      new RegExp(
        "(?:" +
          units[k] +
          ")\\s*(?:rp\\.?\\s*)?(\\d+(?:[.,]\\d+)*)\\s*(ribu|rb|k\\b|juta|jt|%)?",
        "i",
      ),
    );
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
  return { reading, flags, ambiguous };
}

export function finalizeReading(
  text: string,
  mode: string,
  parsed?: { partial: Partial<Terms>; weight?: number },
) {
  const { reading, flags, ambiguous } = inspectMessage(text);
  const partial: Partial<Terms> = {};
  for (const k of [...required, "phone"] as const) {
    if (ambiguous.has(k)) continue;
    const raw = reading.partial[k] ?? parsed?.partial[k];
    if (
      raw === undefined ||
      termsSchema.shape[k].safeParse(raw).success === false
    )
      continue;
    // A model must not turn missing costs into zeroes without explicit support in the message.
    if (raw === 0 && reading.partial[k] === undefined) continue;
    Object.assign(partial, { [k]: raw });
  }
  const weight = reading.weight ?? parsed?.weight;
  return { partial, weight, mode, flags, missing: missingFields(partial) };
}
