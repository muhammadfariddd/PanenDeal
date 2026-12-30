import { operations } from "./statements.mjs";
const names = new Map(
  Object.entries(operations).map(([name, sql]) => [sql, name]),
);
export function serverSettings(env = process.env) {
  const origin = env.SUPABASE_URL || "";
  const key = env.PANENDEAL_EDGE_KEY || "";
  const publicKey = env.SUPABASE_PUBLISHABLE_KEY || "";
  if (
    !/^https:\/\/[a-z0-9]{20}\.supabase\.co\/?$/.test(origin) ||
    !/^sb_publishable_/.test(publicKey) ||
    !/^[a-f0-9]{64}$/.test(key) ||
    env.DATABASE_URL ||
    env.SUPABASE_SECRET_KEY ||
    (env.SUPABASE_ATTACHMENT_BUCKET &&
      env.SUPABASE_ATTACHMENT_BUCKET !== "panendeal-nota")
  )
    throw new Error("Invalid Supabase Edge configuration");
  return {
    endpoint: origin.replace(/\/$/, "") + "/functions/v1/panendeal/",
    publicKey,
    key,
  };
}
export async function edgeRequest(action, body = {}, file = "") {
  const { endpoint, publicKey, key } = serverSettings();
  const binary = body instanceof Uint8Array;
  const response = await fetch(endpoint + action, {
    method: "POST",
    headers: {
      "Content-Type": binary ? "application/pdf" : "application/json",
      apikey: publicKey,
      "x-pd-server": key,
      ...(file ? { "x-pd-path": file } : {}),
    },
    body: binary ? body : JSON.stringify(body),
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  if (action === "file-read" && response.status === 404) return null;
  if (!response.ok) throw Error("Supabase Edge " + response.status);
  return response;
}
/** @param {string} sql @param {(string|number)[]} args @returns {Promise<Record<string,unknown>[]>} */
export async function edgeQuery(sql, args) {
  const name = names.get(sql);
  if (!name) throw Error("Operation unavailable");
  const response = await edgeRequest("run", { name, args });
  const rows = await response.json();
  if (!Array.isArray(rows)) throw Error("Invalid database response");
  return rows;
}
