// Check shape and compatibility only. No client initialization or network access.
import { serverSettings } from "../src/lib/edge.mjs";
import { pathToFileURL } from "node:url";

export function plan(env) {
  const lines = [];
  const has = (k) => Boolean(env[k]?.trim());
  const print = (tag, message) => lines.push("[" + tag + "] " + message);
  const warn = (message) => print("PERIKSA", message);
  const standby = (message) => print("LOKAL", message);
  const set = (message) => print("TERISI", message);
  if (has("GOOGLE_GENERATIVE_AI_API_KEY")) {
    if (
      has("GEMINI_MODEL_ID") &&
      !/^gemini-[a-z0-9_.-]+$/i.test(env.GEMINI_MODEL_ID)
    )
      warn("Gunakan ID model Gemini, tanpa URL atau awalan models/.");
    else
      set(
        "Gemini siap diuji secara terpisah. Pemeriksaan ini belum memanggil model.",
      );
  } else standby("Pande memakai kalkulator lokal. Kunci Gemini belum diisi.");
  let db, project;
  const viaEdge = has("PANENDEAL_EDGE_KEY");
  if (viaEdge) {
    try {
      serverSettings(env);
      set("PostgreSQL melalui Supabase Edge. Akses belum diuji.");
    } catch {
      warn(
        "Periksa kunci Edge, URL dan publishable key. Mode Edge terpisah dari DATABASE_URL dan secret key Storage.",
      );
    }
  } else if (has("VERCEL") && !has("DATABASE_URL"))
    warn("Vercel memerlukan DATABASE_URL ke PostgreSQL.");
  else if (!has("DATABASE_URL"))
    standby("Penyimpanan SQLite. Hosting Vercel memerlukan PostgreSQL.");
  else {
    try {
      db = new URL(env.DATABASE_URL);
      if (
        !["postgres:", "postgresql:"].includes(db.protocol) ||
        !db.hostname ||
        db.hash ||
        /\[YOUR-PASSWORD\]|\[PASSWORD\]|%5b(?:your-)?password%5d/i.test(
          env.DATABASE_URL,
        )
      )
        throw Error();
      set("Alamat PostgreSQL tersedia. Koneksi belum diuji.");
      if (db.hostname.endsWith(".pooler.supabase.com") && db.port !== "6543")
        warn("Untuk Vercel pilih alamat Transaction pooler pada port 6543.");
    } catch {
      warn("Periksa DATABASE_URL dan pengodean karakter khusus di kata sandi.");
    }
  }
  if (has("SUPABASE_URL")) {
    try {
      const url = new URL(env.SUPABASE_URL);
      if (
        url.protocol !== "https:" ||
        url.username ||
        url.password ||
        url.search ||
        url.hash ||
        url.pathname !== "/"
      )
        throw Error();
      project = url.hostname.match(/^([a-z0-9-]+)\.supabase\.co$/)?.[1];
      const ref =
        db?.hostname.match(/^db\.([a-z0-9-]+)\.supabase\.co$/)?.[1] ||
        (db?.hostname.endsWith(".pooler.supabase.com") &&
          db.username.split(".")[1]);
      if (project && ref && project !== ref)
        warn("Referensi proyek di SUPABASE_URL dan DATABASE_URL berbeda.");
    } catch {
      warn("SUPABASE_URL harus berupa origin HTTPS proyek.");
    }
  }
  if (has("SUPABASE_PUBLISHABLE_KEY") && has("SUPABASE_URL")) {
    if (
      env.SUPABASE_PUBLISHABLE_KEY.startsWith("sb_secret_") ||
      env.SUPABASE_PUBLISHABLE_KEY === env.SUPABASE_SECRET_KEY
    )
      warn("Gunakan publishable key khusus Auth, terpisah dari secret key.");
    else set("Konfigurasi login Supabase tersedia.");
  } else if (
    has("SUPABASE_PUBLISHABLE_KEY") ||
    (has("SUPABASE_URL") && !has("SUPABASE_SECRET_KEY"))
  )
    warn(
      "Untuk login Supabase, lengkapi SUPABASE_URL dan SUPABASE_PUBLISHABLE_KEY.",
    );
  else standby("Login lokal.");
  if (viaEdge && has("SUPABASE_ATTACHMENT_BUCKET"))
    set(
      "Arsip PDF melalui Supabase Edge. Periksa status privat dengan uji koneksi.",
    );
  else if (has("SUPABASE_SECRET_KEY") || has("SUPABASE_ATTACHMENT_BUCKET")) {
    if (
      !has("SUPABASE_URL") ||
      !has("SUPABASE_SECRET_KEY") ||
      env.SUPABASE_SECRET_KEY?.startsWith("sb_publishable_") ||
      !/^[a-z0-9][a-z0-9_-]{1,62}$/.test(env.SUPABASE_ATTACHMENT_BUCKET || "")
    )
      warn("Periksa URL proyek, secret key server dan nama bucket PDF.");
    else
      set(
        "Konfigurasi Storage tersedia. Status privat perlu diperiksa lewat cloud:check.",
      );
  } else standby("PDF dibuat saat diunduh.");
  if (has("APP_URL")) {
    try {
      const u = new URL(env.APP_URL);
      if (
        u.username ||
        u.password ||
        u.search ||
        u.hash ||
        u.pathname !== "/" ||
        !(
          u.protocol === "https:" ||
          (u.protocol === "http:" &&
            ["127.0.0.1", "localhost"].includes(u.hostname))
        )
      )
        throw Error();
      if (["localhost", "127.0.0.1"].includes(u.hostname))
        standby("APP_URL lokal. Ganti dengan origin HTTPS saat hosting.");
      else
        set("APP_URL memakai HTTPS. Periksa alamat terhadap domain aplikasi.");
    } catch {
      warn(
        "APP_URL harus berupa origin aplikasi tanpa path, parameter atau kredensial.",
      );
    }
  } else standby("Origin bawaan http://127.0.0.1:3140.");
  const feed =
    env.BAPANAS_FEED_URL?.trim() || (env.VERCEL === "1" ? "panel" : "archive");
  if (feed === "panel")
    set("Panel Harga Bapanas tingkat produsen, dengan arsip cadangan.");
  else if (feed === "archive")
    standby("Arsip provinsi dan nasional tanpa permintaan harga langsung.");
  else if (feed.startsWith("https://"))
    set("Aplikasi dapat meminta harga dari penyedia eksternal.");
  else warn("BAPANAS_FEED_URL harus berupa panel, archive atau URL HTTPS.");
  if (has("PANENDEAL_WEBHOOK_URL") !== has("WEBHOOK_SIGNING_SECRET"))
    warn("Konfigurasi webhook eksternal belum lengkap.");
  else if (has("PANENDEAL_WEBHOOK_URL"))
    set("Tujuan webhook eksternal tersedia. Periksa alamat sebelum mengirim.");
  else standby("Webhook internal untuk simulasi pengiriman.");
  if (
    Object.keys(env).some(
      (k) =>
        /^NEXT_PUBLIC_.*(SECRET|PANENDEAL_EDGE_KEY|DATABASE_URL|GEMINI|GOOGLE_GENERATIVE|SERVICE_ROLE|PRIVATE_KEY|BAPANAS_API_KEY)/i.test(
          k,
        ) && has(k),
    )
  )
    warn(
      "Ada variabel sensitif dengan awalan NEXT_PUBLIC_. Pindahkan ke server dan rotasi bila sudah tersebar.",
    );
  return { lines, ok: !lines.some((s) => s.startsWith("[PERIKSA]")) };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const result = plan(process.env);
  console.log("PanenDeal • Pemeriksaan konfigurasi tanpa jaringan");
  for (const line of result.lines) console.log(line);
  if (!result.ok) process.exitCode = 1;
}
