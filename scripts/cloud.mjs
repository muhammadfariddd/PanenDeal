// No credentials are printed, even when a remote request fails.
import { edgeRequest, serverSettings } from "../src/lib/edge.mjs";
import postgres from "postgres";
import { createClient } from "@supabase/supabase-js";

const {
  DATABASE_URL: db,
  SUPABASE_URL: origin,
  SUPABASE_PUBLISHABLE_KEY: publishable,
  SUPABASE_SECRET_KEY: secret,
  SUPABASE_ATTACHMENT_BUCKET: bucket,
} = process.env;
const create = process.argv.includes("--create-private-bucket");
const report = (ok, message) => {
  if (!ok) process.exitCode = 1;
  console.log((ok ? "[OK] " : "[PERIKSA] ") + message);
};

async function database() {
  if (!db) {
    console.log("[LOKAL] DATABASE_URL kosong. Aplikasi memakai SQLite.");
    return;
  }
  let sql;
  try {
    sql = postgres(db, {
      prepare: false,
      max: 1,
      connect_timeout: 8,
      idle_timeout: 5,
      onnotice: () => {},
    });
    const tables =
      await sql`select relname,relrowsecurity from pg_class where relnamespace='public'::regnamespace and relname in ('pd_prices','pd_users','pd_sessions','pd_receipts','pd_deals')`;
    const grants =
      await sql`select grantee from information_schema.table_privileges where table_schema='public' and table_name in ('pd_prices','pd_users','pd_sessions','pd_receipts','pd_deals') and grantee in ('PUBLIC','anon','authenticated','service_role')`;
    const [limits] = await sql`select
       exists(select 1 from pg_class where oid=to_regclass('pd_internal.pd_limits') and relrowsecurity)
       and not exists(select 1 from information_schema.table_privileges where table_schema='pd_internal' and table_name='pd_limits' and grantee in ('PUBLIC','anon','authenticated','service_role')) as limited`;
    report(
      limits.limited === true,
      "Penghitung privat untuk autentikasi dan Pande.",
    );
    const trigger =
      await sql`select 1 from pg_trigger where tgrelid=to_regclass('public.pd_users') and tgname='pd_project_deals' and tgenabled in ('O','A')`;
    report(
      tables.length === 5 &&
        tables.every((t) => t.relrowsecurity) &&
        !grants.length,
      "Lima tabel PanenDeal, RLS, dan pembatasan akses langsung.",
    );
    report(trigger.length === 1, "Pemicu penguncian kesepakatan PostgreSQL.");
  } catch {
    report(
      false,
      "Koneksi PostgreSQL. Periksa alamat, peran server dan akses jaringan.",
    );
  } finally {
    await sql?.end({ timeout: 1 });
  }
}

async function storage() {
  if (!origin && !secret && !bucket && !publishable && !create) {
    console.log(
      "[LOKAL] Supabase belum diatur. Login lokal dan PDF saat diunduh.",
    );
    return;
  }
  try {
    const url = new URL(origin);
    if (
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash ||
      (url.protocol !== "https:" &&
        !(
          url.protocol === "http:" &&
          ["127.0.0.1", "localhost"].includes(url.hostname)
        ))
    )
      throw Error();
  } catch {
    report(false, "SUPABASE_URL harus berupa origin proyek yang sah.");
    return;
  }
  if (publishable)
    console.log(
      "[KONFIGURASI] Kunci Auth terisi. Uji masuk dengan akun terkonfirmasi di aplikasi.",
    );
  else console.log("[LOKAL] SUPABASE_PUBLISHABLE_KEY kosong. Login lokal.");
  if (!create && !secret && !bucket) {
    console.log("[LOKAL] PDF dibuat saat diunduh.");
    return;
  }
  if (!secret || !bucket || !/^[a-z0-9][a-z0-9_-]{1,62}$/.test(bucket)) {
    report(false, "Periksa SUPABASE_SECRET_KEY dan nama bucket privat.");
    return;
  }
  try {
    const client = createClient(origin, secret, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: (input, init) =>
          fetch(input, {
            ...init,
            redirect: "error",
            signal: AbortSignal.timeout(7500),
          }),
      },
    });
    let check = await client.storage.getBucket(bucket);
    if (
      create &&
      check.error &&
      Number(check.error.statusCode ?? check.error.status) === 404
    ) {
      const result = await client.storage.createBucket(bucket, {
        public: false,
        allowedMimeTypes: ["application/pdf"],
        fileSizeLimit: 2097152,
      });
      if (result.error) throw Error();
      check = await client.storage.getBucket(bucket);
    }
    const info = check.data;
    if (!info || check.error) throw Error();
    if (info.public !== false) {
      report(
        false,
        "Bucket ini publik. Tidak ada perubahan. Pilih bucket privat khusus nota.",
      );
      return;
    }
    report(
      (!info.allowed_mime_types ||
        info.allowed_mime_types.includes("application/pdf")) &&
        (!info.file_size_limit || Number(info.file_size_limit) >= 65536),
      "Bucket privat dengan dukungan PDF.",
    );
  } catch {
    report(
      false,
      "Bucket belum dapat diverifikasi. Periksa konfigurasi, jaringan dan izin Storage.",
    );
  }
}
if (process.env.PANENDEAL_EDGE_KEY) {
  try {
    serverSettings();
    if (!create) {
      const res = await edgeRequest("check");
      const status = await res.json();
      report(
        status.secured === 5 &&
          status.exposed === 0 &&
          status.locked === true &&
          status.limited === true,
        "PostgreSQL melalui Edge, lima tabel aplikasi dan penghitung privat terlindungi, pemicu aktif.",
      );
      const settings = await fetch(new URL("/auth/v1/settings", origin), {
        headers: { apikey: publishable },
        redirect: "error",
        signal: AbortSignal.timeout(10000),
      });
      const config = await settings.json();
      report(
        settings.ok && config.external?.email === true,
        "Supabase Auth merespons dan login email tersedia.",
      );
      if (settings.ok && config.external?.email) {
        if (config.disable_signup === true) {
          console.log("[AUTH] Pendaftaran pengguna baru dinonaktifkan.");
        } else if (typeof config.mailer_autoconfirm === "boolean") {
          console.log(
            config.mailer_autoconfirm
              ? "[AUTH] Email dikonfirmasi otomatis."
              : "[AUTH] Pengguna perlu membuka tautan konfirmasi email. Periksa SMTP dan URL pengalihan.",
          );
        }
      }
    }
    if (bucket) {
      const res = await edgeRequest(create ? "create-bucket" : "bucket");
      const status = await res.json();
      report(
        status.private === true &&
          status.pdf === true &&
          status.max === 2097152,
        "Bucket privat PDF dengan batas 2 MiB.",
      );
    } else if (create) report(false, "Tentukan bucket PDF.");
  } catch {
    report(
      false,
      "Periksa konfigurasi Supabase Edge, koneksi dan izin server.",
    );
  }
} else {
  if (!create) await database();
  await storage();
}
