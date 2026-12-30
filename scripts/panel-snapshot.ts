// Run manually from the repository root. Never commit raw responses.
import { writeFile } from "node:fs/promises";
import { setTimeout as pause } from "node:timers/promises";
import { provinces } from "../src/lib/domain";
import { fetchPanel, producerRegions, type Prices } from "../src/lib/panel";

async function main() {
  const output: Record<string, Prices> = {};
  let count = 0;
  for (const region of provinces) {
    if (!producerRegions[region]) continue;
    await pause(650);
    let prices: Prices;
    try {
      prices = await fetchPanel(region);
    } catch (err) {
      if (!(
        err instanceof TypeError ||
        (err instanceof Error && err.name === "TimeoutError")
      ))
        throw err;
      await pause(1700);
      prices = await fetchPanel(region);
    }
    const n = Object.keys(prices).length;
    if (n) output[region] = prices;
    console.log(region, n);
    count += n;
  }
  if (!output["Jawa Timur"]?.["Cabai Merah Keriting"])
    throw Error(
      "Data skenario utama belum tersedia, arsip lama dipertahankan.",
    );
  console.log(Object.keys(output).length, "provinsi", count, "observasi");
  if (process.argv.includes("--write"))
    await writeFile(
      "src/lib/panel-snapshot.json",
      JSON.stringify({ fetched: Date.now(), regions: output }, null, 2) + "\n",
    );
}
main().catch((e) => {
  console.error("Pengambilan terhenti", e.name, e.message.slice(0, 125));
  process.exitCode = 1;
});
