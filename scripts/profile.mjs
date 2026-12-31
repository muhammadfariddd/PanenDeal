// Run from the app directory. Only known configuration fields are loaded.
import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { serverSettings } from "../src/lib/edge.mjs";
const base = process.env.LOCALAPPDATA;
const mode = process.argv[2];
const commands = {
  start: [
    "node_modules/next/dist/bin/next",
    "start",
    "-H",
    "127.0.0.1",
    "-p",
    "3145",
  ],
  check: ["scripts/cloud.mjs"],
  prices: [
    "--import",
    "tsx",
    "scripts/sync-prices.ts",
    ...process.argv.slice(3),
  ],
  plan: ["scripts/plan.mjs"],
  extract: ["--import", "tsx", "scripts/extraction-check.ts", "--gemini"],
  gemini: ["--import", "tsx", "scripts/pande-check.ts", "--gemini"],
};
if (!Object.hasOwn(commands, mode)) throw Error("Unknown operation");
const fields = [
  "APP_URL",
  "DATABASE_URL",
  "SUPABASE_URL",
  "SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_ATTACHMENT_BUCKET",
  "SUPABASE_SECRET_KEY",
  "PANENDEAL_EDGE_KEY",
  "GOOGLE_GENERATIVE_AI_API_KEY",
  "GEMINI_MODEL_ID",
  "BAPANAS_FEED_URL",
  "BAPANAS_API_KEY",
  "PANENDEAL_WEBHOOK_URL",
  "WEBHOOK_SIGNING_SECRET",
];
let profile;
try {
  if (!base) throw Error();
  profile = parseEnv(
    readFileSync(
      existsSync(
        join(
          base,
          "Packages",
          "OpenAI.Codex_2p2nqsd0c76g0",
          "LocalCache",
          "Local",
          "PanenDeal",
          "cloud.env",
        ),
      )
        ? join(
            base,
            "Packages",
            "OpenAI.Codex_2p2nqsd0c76g0",
            "LocalCache",
            "Local",
            "PanenDeal",
            "cloud.env",
          )
        : join(base, "PanenDeal", "cloud.env"),
      "utf8",
    ),
  );
  if (mode !== "plan") {
    serverSettings(profile);
    if (profile.APP_URL !== "http://127.0.0.1:3145") throw Error();
  }
} catch {
  console.error(
    "Periksa profil Supabase di %LOCALAPPDATA%\\PanenDeal\\cloud.env. Jalankan demo:check untuk simulasi tanpa cloud.",
  );
  process.exit(1);
}
const env = { ...process.env };
const priceKeys = new Set([
  "SUPABASE_URL",
  "SUPABASE_PUBLISHABLE_KEY",
  "PANENDEAL_EDGE_KEY",
]);
for (const field of fields) {
  if (
    (mode === "prices" && !priceKeys.has(field)) ||
    (mode === "extract" &&
      !priceKeys.has(field) &&
      !["GOOGLE_GENERATIVE_AI_API_KEY", "GEMINI_MODEL_ID"].includes(field))
  )
    delete env[field];
  else env[field] = profile[field] || "";
}
const proc = spawn(process.execPath, commands[mode], {
  env,
  stdio: "inherit",
  windowsHide: true,
});
proc.on("exit", (code) => (process.exitCode = code ?? 1));
