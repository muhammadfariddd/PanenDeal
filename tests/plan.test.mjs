import { test } from "node:test";
import assert from "node:assert/strict";
import { plan } from "../scripts/plan.mjs";

const config = {
  GOOGLE_GENERATIVE_AI_API_KEY: "test-value-xyz",
  GEMINI_MODEL_ID: "gemini-3.5-flash-lite",
  SUPABASE_URL: "https://kebuncontoh.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_uji",
  SUPABASE_SECRET_KEY: "sb_secret_uji",
  SUPABASE_ATTACHMENT_BUCKET: "panendeal-nota",
  DATABASE_URL:
    "postgresql://postgres.kebuncontoh:pass%23unik@demo.pooler.supabase.com:6543/postgres?sslmode=require",
  APP_URL: "http://127.0.0.1:3145",
};

test("Mode bawaan sepenuhnya lokal", () => {
  const result = plan({});
  assert.equal(result.ok, true);
  assert.equal(result.lines.length, 7);
  assert.ok(result.lines.every((line) => line.startsWith("[LOKAL]")));
});
test("Konfigurasi campuran diperbolehkan tanpa menampilkan nilai", () => {
  for (const data of [
    config,
    { GOOGLE_GENERATIVE_AI_API_KEY: config.GOOGLE_GENERATIVE_AI_API_KEY },
    { DATABASE_URL: config.DATABASE_URL },
    { ...config, SUPABASE_PUBLISHABLE_KEY: "" },
  ]) {
    const result = plan(data);
    assert.equal(result.ok, true);
    assert.ok(result.lines.some((line) => line.startsWith("[TERISI]")));
    assert.doesNotMatch(
      JSON.stringify(result),
      /pass%23unik|kebuncontoh|test-value-xyz|sb_secret_uji|sb_publishable_uji/,
    );
  }
});
test("Kesalahan alamat, pasangan kunci, dan referensi proyek dilaporkan tanpa rahasia", () => {
  for (const override of [
    {
      DATABASE_URL:
        "postgresql://postgres:[YOUR-PASSWORD]@db.kebuncontoh.supabase.co/postgres",
    },
    {
      DATABASE_URL:
        "postgres://postgres:pass%23unik@db.lain.supabase.co/postgres",
    },
    { DATABASE_URL: config.DATABASE_URL.replace("6543", "5432") },
    { DATABASE_URL: "", VERCEL: "1" },
    { SUPABASE_URL: "https://berbeda.supabase.co" },
    { SUPABASE_URL: "https://user:pass%23unik@kebuncontoh.supabase.co" },
    { SUPABASE_PUBLISHABLE_KEY: config.SUPABASE_SECRET_KEY },
    { SUPABASE_SECRET_KEY: config.SUPABASE_PUBLISHABLE_KEY },
    { SUPABASE_ATTACHMENT_BUCKET: "" },
    { GEMINI_MODEL_ID: "models/abc" },
    { APP_URL: "http://demo.example.com" },
    { APP_URL: "https://demo.example.com/dashboard" },
    { NEXT_PUBLIC_SUPABASE_SECRET_KEY: "sb_secret_uji" },
    { PANENDEAL_WEBHOOK_URL: "https://example.org/endpoint" },
  ]) {
    const result = plan({ ...config, ...override });
    assert.equal(result.ok, false);
    assert.match(JSON.stringify(result), /PERIKSA/);
    assert.doesNotMatch(
      JSON.stringify(result),
      /pass%23unik|kebuncontoh|test-value-xyz|sb_secret_uji|sb_publishable_uji|example.org/,
    );
  }
});
test("Templat tim berisi konfigurasi pengembangan tanpa kredensial", async () => {
  const { readFile } = await import("node:fs/promises");
  const { parseEnv } = await import("node:util");
  const env = parseEnv(
    await readFile(new URL("../.env.example", import.meta.url), "utf8"),
  );
  const expected = [
    "APP_URL",
    "GEMINI_MODEL_ID",
    "GOOGLE_GENERATIVE_AI_API_KEY",
    "DATABASE_URL",
    "SUPABASE_URL",
    "SUPABASE_PUBLISHABLE_KEY",
    "SUPABASE_SECRET_KEY",
    "SUPABASE_ATTACHMENT_BUCKET",
    "PANENDEAL_EDGE_KEY",
    "BAPANAS_FEED_URL",
    "BAPANAS_API_KEY",
    "PANENDEAL_WEBHOOK_URL",
    "WEBHOOK_SIGNING_SECRET",
  ];
  assert.deepEqual(Object.keys(env).sort(), expected.sort());
  assert.ok(env.APP_URL === "http://127.0.0.1:3140");
  assert.ok(/^gemini-[a-z0-9.-]+$/.test(env.GEMINI_MODEL_ID));
  for (const key of expected)
    if (!["GEMINI_MODEL_ID", "APP_URL"].includes(key))
      assert.ok(!env[key], key + " harus kosong");
  const p = plan(env);
  assert.ok(p.ok && p.lines.every((l) => l.startsWith("[LOKAL]")));
});
