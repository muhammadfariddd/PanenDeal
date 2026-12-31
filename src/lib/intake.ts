import {
  batchSchema,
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
  const reading = parseMessage(message);
  const { weights, warnings, priceConflict, shrinkConflict } = reading;
  const issues: Partial<Record<keyof Terms, string>> = {};
  const weightIssue =
    weights.some(
      (value) => !batchSchema.shape.weight.safeParse(value).success,
    ) ||
    new Set(weights).size > 1 ||
    /\d\s*(?:(?:kg|kilogram|kilo|ton|kuintal)\s*)?(?:[-–]|sampai|s\/d|atau)\s*\d+(?:[.,]\d+)*\s*(?:kg|kilogram|kilo|ton|kuintal)\b/i.test(
      message,
    );
  if (shrinkConflict)
    issues.shrink =
      "Ada beberapa angka susut. Pastikan satu persentase yang disepakati.";
  if (priceConflict)
    issues.price =
      "Ada beberapa kemungkinan harga. Pastikan satu harga per kilogram.";
  for (const k of costs) {
    const warning = warnings[k];
    const label = costNames[k];
    if (warning === "percent")
      issues[k] =
        label +
        " berupa persentase. Masukkan total " +
        label.toLowerCase() +
        " dalam rupiah.";
    else if (warning === "rate")
      issues[k] = label + " masih berupa tarif satuan. Isi total biayanya.";
    else if (warning === "conflict")
      issues[k] = label + " belum jelas. Periksa total dalam rupiah.";
    else if (warning)
      issues[k] =
        label +
        " tertulis " +
        warning.small +
        ". Pastikan satuannya lalu isi total rupiah.";
  }
  return { reading, issues, weightIssue };
}

export function finalizeReading(
  text: string,
  mode: string,
  parsed?: { partial: Partial<Terms>; weight?: number },
) {
  const { reading, issues, weightIssue } = inspectMessage(text);
  const partial: Partial<Terms> = {};
  for (const k of [...required, "phone"] as const) {
    if (issues[k]) continue;
    const explicit = reading.partial[k];
    const inferred = parsed?.partial[k];
    // Evidence is field-specific. A number appearing elsewhere in the
    // message cannot establish a price, a fee, a percentage or a contact.
    if (
      k !== "phone" &&
      typeof explicit === "number" &&
      typeof inferred === "number" &&
      explicit !== inferred
    ) {
      issues[k] =
        labels[k] + " terbaca berbeda. Periksa kembali angka yang benar.";
      continue;
    }
    let raw = explicit;
    if (
      k === "name" &&
      typeof inferred === "string" &&
      /\p{L}/u.test(inferred) &&
      text.toLowerCase().includes(inferred.trim().toLowerCase()) &&
      (!explicit ||
        inferred.toLowerCase().startsWith(String(explicit).toLowerCase()))
    )
      raw = inferred;
    const result = termsSchema.shape[k].safeParse(raw);
    if (result.success && result.data !== undefined)
      Object.assign(partial, { [k]: result.data });
  }
  const unclearWeight =
    weightIssue ||
    (parsed?.weight !== undefined && reading.weight !== parsed.weight);
  return {
    partial,
    weight: unclearWeight ? undefined : reading.weight,
    weightIssue: unclearWeight
      ? "Bobot tawaran belum jelas. Cantumkan satu bobot untuk seluruh stok dalam kilogram."
      : undefined,
    mode,
    // Expose field names only, never raw tool inputs or discarded values.
    verified: parsed
      ? [...required, "weight" as const].filter((k) =>
          k === "weight"
            ? !unclearWeight &&
              parsed.weight !== undefined &&
              parsed.weight === reading.weight
            : partial[k] !== undefined && partial[k] === parsed.partial[k],
        )
      : [],
    issues,
    flags: Object.values(issues),
    missing: missingFields(partial),
  };
}
