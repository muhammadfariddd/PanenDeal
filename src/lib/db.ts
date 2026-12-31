import { edgeQuery, serverSettings } from "./edge.mjs";
import { statements, limitColumns } from "./statements.mjs";
import { randomBytes, scrypt, createHash, timingSafeEqual } from "node:crypto";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { cookies } from "next/headers";
import { postgresStore } from "./postgres";
import { createClient } from "@supabase/supabase-js";
import type { DatabaseSync } from "node:sqlite";
import { profileSchema, ledger, seed, type Workspace } from "./domain";

const remote = process.env.DATABASE_URL;
// Cookies are scoped by host, even when the local servers use different ports.
const sessionCookie = process.env.PANENDEAL_EDGE_KEY
  ? "pd_cloud_token"
  : "pd_token";
const schema = [
  `create table if not exists pd_limits (${limitColumns})`,
  "create index if not exists pd_limit_expiry on pd_limits(expires) where day_tag=''",
  "create table if not exists pd_prices (lookup text primary key,content text not null,expires bigint not null)",
  "create table if not exists pd_users (id text primary key,email text unique,secret text not null,data text not null,revision integer not null)",
  "create table if not exists pd_receipts(id text primary key,owner text not null references pd_users(id) on delete cascade,proof text not null,received bigint,created bigint not null)",
  "create table if not exists pd_sessions (token text primary key,owner text not null references pd_users(id) on delete cascade,expires bigint not null)",
  "create index if not exists pd_session_owner on pd_sessions(owner)",
];
const cache = globalThis as typeof globalThis & {
  pdV5?: Promise<
    (q: string, args: (string | number)[]) => Promise<Record<string, unknown>[]>
  >;
};
async function connect() {
  if (process.env.PANENDEAL_EDGE_KEY) {
    serverSettings();
    return edgeQuery;
  }
  if (remote) {
    const sql = await postgresStore(remote);
    return async (q: string, args: (string | number)[]) =>
      Array.from(await sql.unsafe(q, args));
  }
  if (process.env.VERCEL) throw new Error("DATABASE_URL required");
  const { DatabaseSync } = process.getBuiltinModule(
    "node:sqlite",
  ) as typeof import("node:sqlite");
  const dir = join(process.cwd(), ".panen");
  mkdirSync(dir, { recursive: true });
  const db: DatabaseSync = new DatabaseSync(
    join(dir, process.env.PD_TEST_DB === "1" ? "test.sqlite" : "app.sqlite"),
  );
  db.exec(
    "PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON;" + schema.join(";"),
  );
  return async (q: string, args: (string | number)[]) =>
    db.prepare(q.replace(/\$\d+/g, "?")).all(...args);
}
export async function query(q: string, ...args: (string | number)[]) {
  const current = (cache.pdV5 ??= connect());
  const db = await current.catch((error) => {
    if (cache.pdV5 === current) delete cache.pdV5;
    throw error;
  });
  return db(q, args);
}
const key = () => randomBytes(32).toString("hex");
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
const hash = (pass: string, salt: string) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(pass, salt, 64, (err, value) =>
      err ? reject(err) : resolve(value),
    ),
  );
export class Problem extends Error {
  constructor(
    message: string,
    public status = 400,
    public retryAfter?: number,
  ) {
    super(message);
  }
}
const expired = () => new Problem("Sesi berakhir. Silakan masuk kembali.", 401);
function serialize(data: Workspace) {
  return JSON.stringify({ ...data, ledger: ledger(data) });
}
export async function sessionDigest() {
  const token = (await cookies()).get(sessionCookie)?.value;
  if (!token) throw expired();
  return digest(token);
}
export async function getUser() {
  const [row] = await query(
    statements.readSession,
    await sessionDigest(),
    Date.now(),
  );
  if (!row) throw expired();
  const data = JSON.parse(String(row.data));
  delete data.ledger;
  return { id: String(row.id), data: data as Workspace };
}
export async function save(id: string, data: Workspace, revision: number) {
  data.revision = revision + 1;
  const result = await query(
    statements.updateAccount,
    serialize(data),
    data.revision,
    id,
    revision,
  );
  if (!result.length)
    throw new Problem("Data berubah. Muat ulang sebelum melanjutkan.", 409);
}
export async function logout() {
  const jar = await cookies();
  const token = digest(jar.get(sessionCookie)?.value || "");
  await query(statements.discardDemo, token);
  await query(statements.endSession, token);
  jar.delete(sessionCookie);
}
export async function auth(
  kind: string,
  email = "",
  password = "",
  name = "Slamet Widodo",
  city = "Blitar, Jawa Timur",
  province?: Workspace["province"],
  phone?: string,
) {
  if (process.env.PANENDEAL_EDGE_KEY) serverSettings();
  const demo = kind === "demo";
  const invalid = () => new Problem("Email atau kata sandi belum sesuai.", 400);
  const supaUrl = process.env.SUPABASE_URL,
    supaKey = process.env.SUPABASE_PUBLISHABLE_KEY;
  let id = key();
  let secret = demo ? "demo" : "";
  if (!demo && supaUrl && supaKey) {
    const supa = createClient(supaUrl, supaKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const result =
      kind === "register"
        ? await supa.auth.signUp({
            email,
            password,
            options: {
              data: { name, city, province, phone },
              // Use only the configured origin. Local previews use the Supabase Site URL.
              emailRedirectTo: process.env.APP_URL?.startsWith("https://")
                ? new URL("/login", process.env.APP_URL).href
                : undefined,
            },
          })
        : await supa.auth.signInWithPassword({ email, password });
    if (result.error) {
      const { code, status } = result.error;
      if (status === 429 || code === "over_email_send_rate_limit")
        throw new Problem(
          "Batas permintaan tercapai. Coba lagi nanti atau gunakan demo gratis.",
          429,
        );
      if (code === "email_not_confirmed")
        throw new Problem(
          "Buka tautan konfirmasi di email terlebih dahulu, lalu masuk kembali.",
        );
      if (kind === "register") {
        if (code === "weak_password")
          throw new Problem(
            "Pilih kata sandi yang lebih kuat dan sulit ditebak.",
          );
        if (
          code === "email_address_not_authorized" ||
          code === "signup_disabled"
        )
          throw new Problem(
            "Pendaftaran masih terbatas. Pilih Coba Demo Gratis untuk mencoba PanenDeal tanpa akun.",
            403,
          );
        throw new Problem(
          "Pendaftaran belum berhasil. Periksa email atau coba lagi nanti.",
        );
      }
      throw invalid();
    }
    if (!result.data.user) throw invalid();
    if (!result.data.session) {
      if (kind === "register") return { confirmationRequired: true };
      throw invalid();
    }
    id = result.data.user.id;
    const meta = result.data.user.user_metadata;
    const validated = profileSchema.safeParse({
      name: meta.name || name,
      city: meta.city || city,
      province: meta.province,
      phone: meta.phone,
    });
    if (validated.success) ({ name, city, province, phone } = validated.data);
    secret = "supabase";
  } else if (kind === "login") {
    const [row] = await query(
      "select id,secret from pd_users where email=$1",
      email,
    );
    const [salt, value] = String(row?.secret ?? key()).split(":");
    const derived = await hash(password, salt);
    if (!value || !timingSafeEqual(derived, Buffer.from(value, "hex")))
      throw invalid();
    id = String(row.id);
  } else if (!demo) {
    const salt = key();
    secret = salt + ":" + (await hash(password, salt)).toString("hex");
  }
  if (secret) {
    const added = await query(
      statements.createAccount,
      id,
      demo ? id : email,
      secret,
      serialize({
        ...seed(name, city, demo),
        ...(!demo ? { province, phone } : {}),
      }),
    );
    if (!added.length && secret !== "supabase")
      throw new Problem(
        "Email tidak dapat digunakan. Coba masuk dengan akun Anda.",
      );
  }
  const token = key();
  const ttl = demo ? 86400 : 604800;
  // A demo identity can briefly exist before its session is inserted by another request.
  // Only collect demos with an actual expired session, never one still signing in.
  const now = Date.now();
  await query(statements.expireDemos, now, now);
  await query(statements.expireSessions, now);
  await query(
    statements.startSession,
    digest(token),
    id,
    Date.now() + ttl * 1000,
  );
  (await cookies()).set(sessionCookie, token, {
    maxAge: ttl,
    path: "/",
    sameSite: "lax",
    httpOnly: true,
    secure: !!process.env.VERCEL || process.env.APP_URL?.startsWith("https://"),
  });
}
