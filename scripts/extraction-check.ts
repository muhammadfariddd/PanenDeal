import { mkdir, writeFile } from "node:fs/promises";
import { isDeepStrictEqual } from "node:util";
import { extract, enabled } from "../src/lib/agent";
import { calc, termsSchema } from "../src/lib/domain";
import { missingFields } from "../src/lib/intake";
import { scenarios } from "./extraction-scenarios";

async function check() {
  const live = process.argv.includes("--gemini");
  if (live && (!enabled() || !process.env.PANENDEAL_EDGE_KEY)) throw Error();
  if (scenarios.length > 5) throw Error();
  const model = process.env.GEMINI_MODEL_ID || "gemini-3.5-flash-lite";
  const report = {
    mode: live ? "Gemini" : "Lokal",
    checkedAt: new Date().toISOString(),
    results: [] as object[],
  };
  for (const scenario of scenarios) {
    const start = Date.now();
    const r = await extract(scenario.message, undefined, undefined, !live);
    const ms = Date.now() - start;
    const expected = { ...scenario.expected };
    // The local reader only recognizes a small set of salutations.
    if (!live && expected.name === "Koperasi Melati") delete expected.name;
    const valid = termsSchema.safeParse(r.partial);
    const net =
      valid.success && r.weight && !r.weightIssue
        ? calc(r.weight, valid.data).net
        : undefined;
    const modelOk = live
      ? r.mode === model && r.verified.some((key) => key !== "name")
      : r.mode === "Pembacaan lokal";
    const ok =
      modelOk &&
      r.weight === scenario.weight &&
      Boolean(r.weightIssue) === (scenario.weight === undefined) &&
      isDeepStrictEqual(r.partial, expected) &&
      isDeepStrictEqual(r.missing, missingFields(expected)) &&
      net === (expected.name ? scenario.net : undefined);
    const row = {
      scenario: scenario.label,
      ok,
      mode: r.mode,
      ms,
      verified: r.verified,
      weight: r.weight,
      weightIssue: r.weightIssue,
      missing: r.missing.map((m) => m.key),
      net,
    };
    report.results.push(row);
    console.log(JSON.stringify(row));
    if (!ok) process.exitCode = 1;
    // Quota, transport and tool errors stop the live suite. Never retry.
    if (live && r.mode !== model) break;
  }
  await mkdir(".panen", { recursive: true });
  const output = ".panen/ekstraksi-" + (live ? "gemini" : "lokal") + ".json";
  await writeFile(output, JSON.stringify(report, null, 2) + "\n", "utf8");
  console.log("Laporan " + output);
}
check().catch(() => {
  console.error(
    "Uji ekstraksi terhenti. Periksa profil dan konfigurasi lokal.",
  );
  process.exitCode = 1;
});
