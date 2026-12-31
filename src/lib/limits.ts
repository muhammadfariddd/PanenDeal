import { createHmac } from "node:crypto";
import { query, Problem } from "./db";
import { limitStatements } from "./statements.mjs";

const perMinute = { auth: 20, login: 5, pande: 10, gemini: 10 } as const;
type Scope = keyof typeof perMinute;
type Execute = typeof query;
const pacific = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Los_Angeles",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function limiter(
  db: Execute = query,
  pg = Boolean(process.env.PANENDEAL_EDGE_KEY || process.env.DATABASE_URL),
  now = Date.now,
) {
  const sql = limitStatements(pg);
  async function reserve(kind: Scope, token: string) {
    const at = now();
    const [row] = await db(
      sql.reserveLimit,
      kind + ":" + token,
      at + 60000,
      kind === "gemini" ? pacific.format(at) : "",
      at,
      perMinute[kind],
    );
    if (!row) return;
    const expires = Number(row.expires);
    if (!Number.isSafeInteger(expires)) throw Error("Invalid limit response");
    return expires;
  }
  return {
    async require(kind: Exclude<Scope, "gemini">, token: string) {
      const expires = await reserve(kind, token);
      if (!expires)
        throw new Problem(
          kind === "pande"
            ? "Batas 10 permintaan Pande per menit tercapai. Coba lagi dalam satu menit."
            : kind === "login"
              ? "Terlalu banyak percobaan masuk. Tunggu satu menit sebelum mencoba lagi."
              : "Terlalu banyak permintaan. Coba lagi dalam satu menit.",
          429,
          60,
        );
      return expires;
    },
    // Release only this successful sign-in, even if another request failed concurrently.
    async releaseLogin(token: string, expires: number) {
      await db(sql.releaseLogin, "login:" + token, expires);
    },
    async health() {
      await db(sql.limitHealth);
    },
    async purge() {
      await db(sql.purgeLimits, now());
    },
    async gemini() {
      return Boolean(await reserve("gemini", "project"));
    },
  };
}

export const limits = limiter();
export function fingerprint(kind: "network" | "account", value: string) {
  // No raw network addresses, email or account identifiers in the counters.
  const key =
    process.env.PANENDEAL_EDGE_KEY ||
    process.env.DATABASE_URL ||
    "panendeal-local";
  return createHmac("sha256", key)
    .update("limits:v1:" + kind + ":" + value)
    .digest("hex");
}
export function networkToken(req: Request) {
  // On unmanaged local servers, don't accept client-provided proxy headers.
  const address =
    process.env.VERCEL === "1" ? req.headers.get("x-real-ip") : null;
  return fingerprint("network", address || "local");
}
