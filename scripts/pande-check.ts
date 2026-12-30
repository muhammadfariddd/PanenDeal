import { seed, calc, rank, rp } from "../src/lib/domain";
import { analyze, enabled } from "../src/lib/agent";

async function run() {
  const live = process.argv.includes("--gemini");
  if (!live) delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  // No external price feed, customer accounts or outbound delivery in either scenario.
  delete process.env.BAPANAS_FEED_URL;
  if (
    live &&
    (!enabled() || !process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim())
  ) {
    console.error(
      "[PERIKSA] GOOGLE_GENERATIVE_AI_API_KEY kosong. Tidak ada permintaan ke Gemini.",
    );
    process.exitCode = 1;
    return;
  }
  const data = seed("Petani Demo", "Blitar", true);
  const batch = data.batches[0];
  const offer = batch.offers.find((item) => item.id === "hendra")!;
  const goal = rank(batch)[0].net;
  const before = JSON.stringify(data);
  const baseTools = [
    "calculate_net_income",
    "compare_offers",
    "get_bapanas_producer_price",
    "simulate_counter",
  ];
  const proposal = "create_negotiation_proposal";
  const currentNet = calc(batch.weight, offer).net;
  if (goal !== 32400000 || currentNet !== 31470000) throw Error();
  for (const draftRequested of [false, true]) {
    const trace = await analyze(
      data,
      batch,
      offer,
      offer.id,
      draftRequested ? goal : undefined,
    );
    const steps = trace.steps.map((s) => s.tool);
    const local = trace.mode === "Kalkulator lokal";
    if (
      live &&
      (local ||
        trace.mode !== (process.env.GEMINI_MODEL_ID || "gemini-3.5-flash-lite"))
    ) {
      console.error(
        "[PERIKSA] " +
          trace.note +
          " Hasil lokal tidak dihitung sebagai uji Gemini.",
      );
      process.exitCode = 1;
      return;
    }
    if (
      (!live && !local) ||
      !baseTools.every((name) => steps.includes(name)) ||
      before !== JSON.stringify(data)
    )
      throw Error();
    if (!draftRequested) {
      if (trace.draft || steps.includes(proposal)) throw Error();
      console.log(
        "1. Bandingkan saja • Bu Sari " +
          rp(goal) +
          " • Pak Hendra " +
          rp(currentNet) +
          " • Tanpa draf.",
      );
    } else {
      const price = trace.draft?.price;
      if (price !== 29000 || steps.at(-1) !== proposal) throw Error();
      const net = calc(batch.weight, { ...offer, price }).net;
      if (net !== 32610000) throw Error();
      console.log(
        "2. Siapkan tawar balik • Draf " +
          rp(price) +
          "/kg • Estimasi bersih " +
          rp(net),
      );
    }
    console.log(
      (local
        ? "Kalkulator lokal"
        : trace.mode + " • " + trace.modelCalls + " panggilan model") +
        " • " +
        trace.ms +
        " ms • " +
        steps.join(" → "),
    );
  }
  console.log(
    "[OK] " +
      (live
        ? "Gemini menyelesaikan pemanggilan alat untuk kedua skenario."
        : "Kalkulator lokal. Gemini tidak dipanggil."),
  );
  console.log(
    "Berhenti sebelum persetujuan. Tanpa webhook, WhatsApp, penyimpanan draf atau penguncian.",
  );
}
run().catch(() => {
  console.error(
    "[PERIKSA] Hasil simulasi berbeda dari skenario acuan. Tidak ada persetujuan yang dijalankan.",
  );
  process.exitCode = 1;
});
