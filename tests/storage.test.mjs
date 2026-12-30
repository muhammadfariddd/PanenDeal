import { test } from "node:test";
import { createServer } from "node:http";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { once } from "node:events";
import assert from "node:assert/strict";

test("Storage hanya membuat bucket PDF privat saat diminta secara eksplisit", async () => {
  let bucket = null;
  let count = 0;
  const api = createServer(async (req, res) => {
    res.setHeader("Content-Type", "application/json");
    if (req.method === "POST") {
      count++;
      let body = "";
      for await (const part of req) body += part;
      bucket = JSON.parse(body);
      res.end(JSON.stringify({ name: "nota-qa" }));
    } else if (!bucket) {
      res.statusCode = 404;
      res.end(
        JSON.stringify({
          statusCode: "404",
          error: "not_found",
          message: "Bucket not found",
        }),
      );
    } else res.end(JSON.stringify(bucket));
  });
  api.listen(0, "127.0.0.1");
  await once(api, "listening");
  try {
    const env = {
      ...process.env,
      DATABASE_URL: "",
      SUPABASE_URL: "http://127.0.0.1:" + api.address().port,
      SUPABASE_SECRET_KEY: "dummy-qa-only",
      SUPABASE_ATTACHMENT_BUCKET: "nota-qa",
    };
    const run = async (...args) =>
      promisify(execFile)(process.execPath, ["scripts/cloud.mjs", ...args], {
        env,
      });
    await assert.rejects(run(), { code: 1 });
    assert.equal(count, 0);
    await run("--create-private-bucket");
    assert.equal(bucket.public, false);
    assert.deepEqual(bucket.allowed_mime_types, ["application/pdf"]);
    assert.equal(bucket.file_size_limit, 2097152);
    await run("--create-private-bucket");
    assert.equal(count, 1);
    bucket.public = true;
    await assert.rejects(run("--create-private-bucket"), { code: 1 });
    assert.equal(count, 1);
  } finally {
    api.close();
  }
});
