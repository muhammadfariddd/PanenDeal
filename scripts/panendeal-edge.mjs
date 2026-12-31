// Supabase Edge Function. Deploy together with statements.mjs. Substitute the
// SHA-256 verifier at deploy time. Never package the server's random bearer key.
import { timingSafeEqual, createHash } from "node:crypto";
import postgres from "npm:postgres@3.4.7";
import { createClient } from "npm:@supabase/supabase-js@2.57.4";
import { operations } from "../src/lib/statements.mjs";
const verifier = "__EDGE_SHA256__";
const bucket = "panendeal-nota";
const db = postgres(Deno.env.get("SUPABASE_DB_URL"), {
  prepare: false,
  max: 1,
  idle_timeout: 10,
  connect_timeout: 8,
  onnotice: () => {},
});
const privateKey =
  JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default ||
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const service = createClient(Deno.env.get("SUPABASE_URL"), privateKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
});
const reply = (value, status = 200) =>
  Response.json(value, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
function authorized(req) {
  const key = req.headers.get("x-pd-server") || "";
  return (
    /^[a-f0-9]{64}$/.test(key) &&
    /^[a-f0-9]{64}$/.test(verifier) &&
    timingSafeEqual(
      new TextEncoder().encode(createHash("sha256").update(key).digest("hex")),
      new TextEncoder().encode(verifier),
    )
  );
}
async function privateBucket(create = false) {
  let found = await service.storage.getBucket(bucket);
  if (
    create &&
    found.error &&
    Number(found.error.statusCode ?? found.error.status) === 404
  ) {
    const made = await service.storage.createBucket(bucket, {
      public: false,
      allowedMimeTypes: ["application/pdf"],
      fileSizeLimit: 2097152,
    });
    if (made.error) throw Error("create");
    found = await service.storage.getBucket(bucket);
  }
  if (
    found.error ||
    found.data?.public !== false ||
    !found.data.allowed_mime_types?.includes("application/pdf") ||
    Number(found.data.file_size_limit) !== 2097152
  )
    throw Error("bucket");
  return service.storage.from(bucket);
}
Deno.serve(async (req) => {
  if (req.method !== "POST" || !authorized(req))
    return reply({ error: "Forbidden" }, 403);
  if (Number(req.headers.get("content-length")) > 4194304)
    return reply({ error: "Size" }, 413);
  const action = new URL(req.url).pathname.split("/").at(-1);
  try {
    if (action === "file-read" || action === "file-add") {
      const path = req.headers.get("x-pd-path") || "";
      if (
        !/^[a-f0-9-]{36}\/[a-f0-9-]{36}\/(?:TB-[a-f0-9-]{36}|PD-[0-9A-F]{8})\.pdf$/.test(
          path,
        )
      )
        return reply({ error: "File" }, 400);
      const store = await privateBucket();
      if (action === "file-add") {
        const pdf = new Uint8Array(await req.arrayBuffer());
        if (
          pdf.byteLength > 2097152 ||
          new TextDecoder().decode(pdf.slice(0, 5)) !== "%PDF-"
        )
          return reply({ error: "PDF" }, 400);
        const result = await store.upload(path, pdf, {
          contentType: "application/pdf",
          upsert: false,
        });
        return reply({ stored: !result.error }, result.error ? 409 : 200);
      }
      const result = await store.download(path);
      if (result.error || !result.data) return reply({ error: "Missing" }, 404);
      return new Response(result.data, {
        headers: {
          "content-type": "application/pdf",
          "cache-control": "private, no-store",
        },
      });
    }
    if (action === "bucket" || action === "create-bucket") {
      await privateBucket(action === "create-bucket");
      return reply({ private: true, pdf: true, max: 2097152 });
    }
    if (action === "check") {
      const [result] = await db`select
      (select count(*)::int from pg_class where relnamespace='public'::regnamespace and relname in ('pd_users','pd_deals','pd_sessions','pd_prices','pd_receipts') and relrowsecurity) as secured,
      (select count(*)::int from information_schema.table_privileges where table_schema='public' and table_name in ('pd_users','pd_deals','pd_sessions','pd_prices','pd_receipts') and grantee in ('PUBLIC','anon','authenticated','service_role')) as exposed,
      exists(select 1 from pg_class where oid=to_regclass('pd_internal.pd_limits') and relrowsecurity)
      and not exists(select 1 from information_schema.table_privileges where table_schema='pd_internal' and table_name='pd_limits' and grantee in ('PUBLIC','anon','authenticated','service_role')) as limited,
      exists(select 1 from pg_trigger where tgrelid='public.pd_users'::regclass and tgname='pd_project_deals' and tgenabled in ('A','O')) as locked`;
      return reply(result);
    }
    if (action !== "run") return reply({ error: "Unknown" }, 404);
    const { name, args } = await req.json();
    if (
      typeof name !== "string" ||
      !Object.hasOwn(operations, name) ||
      !Array.isArray(args) ||
      args.length > 5 ||
      args.some((v) => typeof v !== "string" && typeof v !== "number")
    )
      return reply({ error: "Invalid" }, 400);
    if (name === "createAccount" && !["supabase", "demo"].includes(args[2]))
      return reply({ error: "Provider" }, 400);
    const rows = await db.unsafe(operations[name], args);
    return reply(Array.from(rows));
  } catch (e) {
    console.error(
      "PanenDeal",
      action === "run" ? "database" : "service",
      e?.code || e?.name || "error",
    );
    return reply({ error: "Unavailable" }, 503);
  }
});
