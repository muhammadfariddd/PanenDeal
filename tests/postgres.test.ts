import { test } from "node:test";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { limiter } from "../src/lib/limits";
import { postgresStore } from "../src/lib/postgres";
import { ledger, seed } from "../src/lib/domain";

test("PostgreSQL memisahkan akun, mengunci catatan dan menolak entri kedua", async () => {
  const url = process.env.PD_TEST_DATABASE_URL;
  if (
    !url ||
    !["127.0.0.1", "localhost", "[::1]"].includes(new URL(url).hostname)
  )
    throw new Error(
      "Gunakan PD_TEST_DATABASE_URL yang menunjuk ke PostgreSQL khusus uji di localhost.",
    );
  const sql = await postgresStore(url);
  const id = randomUUID(),
    other = randomUUID();
  try {
    const [privateCounter] =
      await sql`select relrowsecurity from pg_class where oid='pd_internal.pd_limits'::regclass`;
    assert.equal(privateCounter.relrowsecurity, true);
    const [exposure] =
      await sql`select count(*)::int as grants from information_schema.table_privileges where table_schema='pd_internal' and table_name='pd_limits' and grantee in ('PUBLIC','anon','authenticated','service_role')`;
    assert.equal(exposure.grants, 0);
    const limits = limiter(
      async (q, ...args) => Array.from(await sql.unsafe(q, args)),
      true,
    );
    const results = await Promise.allSettled(
      Array.from({ length: 24 }, () => limits.require("pande", id)),
    );
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 10);
    assert.equal(
      results.filter((r) => r.status === "rejected" && r.reason.status === 429)
        .length,
      14,
    );
    const tables =
      await sql`select relname,relrowsecurity from pg_class where relnamespace='public'::regnamespace and relname in ('pd_users','pd_deals','pd_receipts','pd_sessions','pd_prices')`;
    assert.equal(tables.length, 5);
    assert.ok(tables.every((r) => r.relrowsecurity));
    const grants =
      await sql`select grantee from information_schema.table_privileges where table_schema='public' and table_name in ('pd_users','pd_deals','pd_receipts','pd_sessions','pd_prices') and grantee in ('PUBLIC','anon','authenticated','service_role')`;
    assert.equal(grants.length, 0);
    const doc = seed("Petani Uji", "Blitar", true);
    doc.demo = false;
    const payload = () => JSON.stringify({ ...doc, ledger: ledger(doc) });
    for (const account of [id, other])
      await sql`insert into pd_users(id,secret,data,revision) values(${account},'supabase',${payload()},0)`;
    const [entry] = await sql`select * from pd_deals where owner=${id}`;
    assert.equal(Number(entry.net), 16265000);
    assert.equal(Number(entry.gain), 490000);
    assert.equal(entry.offer_id, "budi");
    doc.name = "Petani Baru";
    await sql`update pd_users set data=${payload()} where id=${id}`;
    doc.batches[1].offers[0].price += 100;
    await assert.rejects(
      sql`update pd_users set data=${payload()} where id=${id}`,
      { code: "23514" },
    );
    doc.batches.pop();
    await assert.rejects(
      sql`update pd_users set data=${payload()} where id=${id}`,
      { code: "23514" },
    );
    await assert.rejects(
      sql`insert into pd_deals select * from pd_deals where owner=${id}`,
      { code: "23505" },
    );
    await sql`delete from pd_users where id=${id}`;
    assert.equal(
      (await sql`select owner from pd_deals where owner=${id}`).length,
      0,
    );
    assert.equal(
      (await sql`select owner from pd_deals where owner=${other}`).length,
      1,
    );
  } finally {
    await sql`delete from pd_internal.pd_limits where scope=${"pande:" + id}`;
    await sql`delete from pd_users where id in (${id},${other})`;
    await sql.end();
  }
});
