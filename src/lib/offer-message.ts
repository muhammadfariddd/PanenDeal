import type { Cost, Terms } from "./domain";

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

export function offeredWeights(text: string) {
  return [
    ...text.matchAll(
      /(-?\d+(?:[.,]\d+)*)\s*(kg|kilogram|kilo|ton|kuintal)\b/gi,
    ),
  ].map((match) => {
    const unit = match[2].toLowerCase();
    return (
      readNumber(match[1]) *
      (unit === "ton" ? 1000 : unit === "kuintal" ? 100 : 1)
    );
  });
}

// Keep every amount tied to its label. A price search must never see a cost,
// a phone number, a percentage, or a weight as an unlabelled sum of money.
const costLabels = {
  transport: "ongkir|ongkos kirim|ongkos angkut|angkut|transportasi|pengiriman",
  packaging: "karung|kemasan|kemas",
  labor: "buruh|bongkar(?: muat)?|tenaga kerja",
  commission: "komisi|fee",
  other: "biaya lain(?:nya)?|lainnya",
} satisfies Record<Cost, string>;
const precedingLabel = new RegExp(
  "(?:susut|kadar air|potongan berat|" +
    Object.values(costLabels).join("|") +
    ")\\s*(?:sebesar|:)?\\s*$",
  "i",
);
const digit = String.raw`\d+(?:[.,]\d+)*`;
const amount = digit + String.raw`(?:\s*(?:ribu|rb|juta|jt|k)\b)?`;
const currency = String.raw`(?:rp\.?\s*)?`;
const range = String.raw`\s*(?:[-–—]|sampai|s\/d|atau)\s*` + currency + amount;
const per = String.raw`\s*(?:rupiah\s*)?(?:/|per)\s*`;
const rate =
  per +
  String.raw`(?:kg|karung|orang|hari|buah|ton|kuintal|liter|sak|ikat|dus|jam)\b`;
const mobile = /(?<!\d)(?:\+62|62|0)8\d{7,12}(?!\d)/g;
export const maskContact = (text: string) => text.replace(mobile, "[kontak]");

function readCosts(text: string, partial: Partial<Terms>) {
  const restFree =
    /\btanpa (?:biaya|potongan) (?:lain(?:nya)?|tambahan)\b/i.test(text);
  const allFree = /\bsemua biaya ditanggung (?:pengepul|pembeli)\b/i.test(text);
  const warnings: Partial<
    Record<Cost, "percent" | "rate" | "conflict" | { small: string }>
  > = {};
  let rest = text.replace(
    /\btanpa (?:biaya|potongan) (?:lain(?:nya)?|tambahan)\b/gi,
    "|",
  );
  for (const key of Object.keys(costLabels) as Cost[]) {
    const label = "\\b(?:" + costLabels[key] + ")\\b";
    const pattern = new RegExp(
      "(?:(tanpa|bebas)\\s+)?" +
        label +
        "\\s*(?:(?:sebesar|total|sekitar|:|=)\\s*)?" +
        "(?:(gratis|nihil|ditanggung (?:pembeli|pengepul))|" +
        currency +
        "(" +
        amount +
        ")" +
        "(\\s*%|" +
        rate +
        ")?" +
        "(" +
        range +
        ")?)?",
      "gi",
    );
    const values = new Set<number>();
    let mentioned = false;
    if (allFree) values.add(0);
    // Spoken messages may put the percentage before the fee label.
    rest = rest.replace(
      new RegExp(digit + "\\s*%\\s*(?:untuk\\s+)?" + label, "gi"),
      (s, offset, whole) => {
        if (precedingLabel.test(whole.slice(0, offset))) return s;
        warnings[key] = "percent";
        return "|";
      },
    );
    rest = rest.replace(
      pattern,
      (
        _,
        negative,
        free,
        raw: string | undefined,
        unit: string | undefined,
        interval,
      ) => {
        mentioned = true;
        if (negative || free) values.add(0);
        if (raw) {
          const n = readNumber(raw);
          values.add(n);
          if (unit?.includes("%")) warnings[key] = "percent";
          else if (unit) warnings[key] = "rate";
          else if (interval || !Number.isFinite(n)) warnings[key] = "conflict";
          else if (n > 0 && n < 1000) warnings[key] = { small: raw };
        }
        return "|";
      },
    );
    if (values.size > 1) warnings[key] = "conflict";
    if (warnings[key]) continue;
    if (values.size) partial[key] = [...values][0];
    else if (!mentioned && restFree) partial[key] = 0;
  }
  return { rest, warnings };
}

function readPrices(rest: string) {
  const prices = new Set<number>();
  // A range may have only one currency prefix or a single trailing unit.
  const kg = per + "kg\\b";
  const label = String.raw`\b(?:harga(?:nya)?|seharga|nawar|menawar|tawar(?:an)?|dihargai)\s*(?:[:=]\s*)?`;
  const prefix = label + currency;
  const pattern = new RegExp(
    "(" +
      prefix +
      ")?(" +
      amount +
      ")(" +
      range +
      ")?(" +
      kg +
      ")?(?!\\d|[.,]\\d)",
    "gi",
  );
  let conflict = false;
  for (const match of rest.matchAll(pattern)) {
    const [, start, raw, interval, unit] = match;
    if (!start && !unit) continue;
    if (
      !unit &&
      (/^\s*(?:%|(?:\/|per)\s*\w)/i.test(
        rest.slice(match.index + match[0].length),
      ) ||
        /(?:total|borongan|seluruhnya)\s*$/i.test(rest.slice(0, match.index)))
    )
      continue;
    const price = readNumber(raw);
    if (
      interval ||
      !Number.isFinite(price) ||
      (unit &&
        new RegExp("^" + range, "i").test(
          rest.slice(match.index + match[0].length),
        ))
    )
      conflict = true;
    prices.add(price);
  }
  return { price: [...prices][0], conflict: conflict || prices.size > 1 };
}

export function parseMessage(message: string) {
  const contacts = new Set(message.match(mobile) ?? []);
  const text = maskContact(message)
    .replace(/\bpersen\b/gi, "%")
    .replace(/(?:\bper|\/)\s*(?:kilogram|kilo)\b/gi, " per kg");
  const partial: Partial<Terms> = {};
  const name = text.match(/\b(?:pak|ibu|bu|ud|mas|mbak)\s+[\p{L}'-]+/iu)?.[0];
  if (name) partial.name = name;
  if (contacts.size === 1) partial.phone = [...contacts][0];
  const weights = offeredWeights(text);
  const { rest, warnings } = readCosts(text, partial);
  const reductions = new Set(
    [
      ...rest.matchAll(
        /(?:susut|kadar air|potongan berat)\s*(?:sebesar|:)?\s*(\d+(?:[.,]\d+)?)\s*%|(\d+(?:[.,]\d+)?)\s*%\s*susut\b/gi,
      ),
    ].map((m) => Number((m[1] ?? m[2]).replace(",", "."))),
  );
  if (/\btanpa susut\b/i.test(text)) reductions.add(0);
  const shrinkConflict =
    reductions.size > 1 ||
    /(?:susut|kadar air|potongan berat)\s*(?:sebesar|:)?\s*\d+(?:[.,]\d+)?\s*%?\s*(?:atau|sampai|[-–])\s*\d/i.test(
      text,
    );
  if (!shrinkConflict && reductions.size) partial.shrink = [...reductions][0];
  const prices = readPrices(
    rest.replace(
      /-?\d+(?:[.,]\d+)*\s*(?:kg|kilogram|kilo|ton|kuintal)\b/gi,
      "|",
    ),
  );
  if (!prices.conflict && prices.price !== undefined)
    partial.price = prices.price;
  return {
    partial,
    weight: weights[0],
    weights,
    warnings,
    priceConflict: prices.conflict,
    shrinkConflict,
  };
}
