import test from "node:test";
import assert from "node:assert/strict";
import { serverSettings, edgeQuery } from "../src/lib/edge.mjs";
import {
  ledgerStatement,
  operations,
  statements,
} from "../src/lib/statements.mjs";
import { plan } from "../scripts/plan.mjs";

const profile = {
  SUPABASE_URL: "https://abcdefghijklmnopqrst.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_qa",
  SUPABASE_SECRET_KEY: "",
  DATABASE_URL: "",
  PANENDEAL_EDGE_KEY: "b".repeat(64),
  SUPABASE_ATTACHMENT_BUCKET: "panendeal-nota",
};
test("Pratinjau Edge terpisah dari koneksi langsung, tanpa kunci di keluaran", () => {
  const report = plan({ ...profile, VERCEL: "1" });
  assert.equal(report.ok, true);
  assert.match(report.lines.join(" "), /PostgreSQL melalui Supabase Edge/);
  assert.ok(!JSON.stringify(report).includes(profile.PANENDEAL_EDGE_KEY));
  for (const change of [
    { SUPABASE_URL: "https://example.org" },
    { SUPABASE_URL: profile.SUPABASE_URL + "/rest/v1" },
    { PANENDEAL_EDGE_KEY: "invalid" },
    { SUPABASE_SECRET_KEY: "sb_secret_qa" },
    { DATABASE_URL: "postgres://db/test" },
    { SUPABASE_ATTACHMENT_BUCKET: "another" },
  ]) {
    assert.throws(() => serverSettings({ ...profile, ...change }));
    assert.equal(plan({ ...profile, ...change }).ok, false);
  }
  assert.equal(
    plan({ ...profile, NEXT_PUBLIC_PANENDEAL_EDGE_KEY: "x" }).ok,
    false,
  );
});
test("Operasi riwayat hanya tersedia untuk filter yang didukung", () => {
  for (const key of ["", "naik", "tetap", "turun"]) {
    assert.equal(ledgerStatement(key), operations["history_" + key]);
    assert.equal(ledgerStatement(key, true), operations["legacy_" + key]);
    assert.match(ledgerStatement(key, true, false), /json_each/);
  }
  assert.throws(() => ledgerStatement("invalid"));
  assert.equal(
    new Set(Object.values(operations)).size,
    Object.keys(operations).length,
  );
});
test("Transport mengirim nama operasi dan parameter tanpa mengirim SQL", async (t) => {
  const initial = { ...process.env };
  Object.assign(process.env, profile);
  t.after(() => {
    for (const k in profile)
      if (initial[k] === undefined) delete process.env[k];
      else process.env[k] = initial[k];
  });
  const mock = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, profile.SUPABASE_URL + "/functions/v1/panendeal/run");
    assert.equal(options.redirect, "error");
    assert.equal(options.cache, "no-store");
    assert.equal(options.headers["x-pd-server"], profile.PANENDEAL_EDGE_KEY);
    assert.deepEqual(JSON.parse(options.body), {
      name: "readSession",
      args: ["sample", 600],
    });
    return Response.json([{ id: "abc" }]);
  });
  await assert.rejects(edgeQuery("unexpected", []));
  assert.equal(mock.mock.callCount(), 0);
  assert.deepEqual(await edgeQuery(statements.readSession, ["sample", 600]), [
    { id: "abc" },
  ]);
  assert.equal(mock.mock.callCount(), 1);
});
