import { test } from "node:test";
import assert from "node:assert/strict";
import { postWebhook, webhookUrl, WebhookBlocked } from "../src/lib/webhook";

const url = "https://hooks.example.com:8443/orders?tenant=demo";
const payload = JSON.stringify({ message: "Panen • uji" });
const headers = {
  "Idempotency-Key": "demo-event",
  "X-PanenDeal-Signature": "demo-signature",
};
const ipv4 = { address: "8.8.8.8", family: 4 };
const ipv6 = { address: "2606:4700:4700::1111", family: 6 };

test("Tujuan webhook wajib berupa nama HTTPS yang valid dan tanpa kredensial", () => {
  assert.equal(webhookUrl(url)?.hostname, "hooks.example.com");
  for (const target of [
    "",
    "http://hooks.example.com",
    "https://127.0.0.1",
    "https://[::1]",
    "https://account:password@hooks.example.com",
    "https://hooks.example.com/#secret",
    "https://custom.local",
    "https://custom.localhost",
    "https://custom.internal",
    "https://hook..example.com",
  ]) {
    assert.equal(webhookUrl(target), undefined);
  }
});

test("DNS kosong, internal, khusus, atau campuran menghentikan pengiriman sebelum HTTP", async () => {
  let sent = 0;
  for (const address of [
    "",
    "0.0.0.0",
    "127.0.0.1",
    "10.3.4.5",
    "100.64.1.1",
    "172.31.1.1",
    "192.168.1.2",
    "169.254.169.254",
    "192.0.2.1",
    "198.18.1.1",
    "224.0.0.1",
    "::",
    "::1",
    "::ffff:192.168.0.3",
    "fc00::1",
    "fe80::1",
    "fe80::1%eth0",
    "64:ff9b::1",
    "2001:db8::5",
    "2002::1",
    "ff02::2",
    "not-an-ip",
  ]) {
    const item = { address, family: address.includes(":") ? 6 : 4 };
    for (const results of [address ? [item] : [], [ipv4, item]]) {
      await assert.rejects(
        postWebhook(
          url,
          payload,
          headers,
          new AbortController().signal,
          async () => results,
          async () => {
            sent++;
            return 200;
          },
        ),
        WebhookBlocked,
        address,
      );
    }
  }
  assert.equal(sent, 0);
});

test("Koneksi mengikat hasil DNS sekali, menjaga nama TLS dan tidak mengikuti pengalihan", async () => {
  for (const record of [ipv4, ipv6]) {
    let queries = 0,
      sent = 0;
    const signal = new AbortController().signal;
    const res = await postWebhook(
      url,
      payload,
      headers,
      signal,
      async (host) => {
        queries++;
        assert.equal(host, "hooks.example.com");
        return [record];
      },
      async (target, options, body) => {
        sent++;
        assert.equal(target.href, url);
        assert.equal(options.agent, false);
        assert.equal(options.servername, target.hostname);
        assert.equal(options.rejectUnauthorized, true);
        assert.equal(options.family, record.family);
        assert.equal(options.signal, signal);
        assert.equal(options.method, "POST");
        assert.deepEqual(options.headers, {
          ...headers,
          "Content-Length": Buffer.byteLength(payload),
        });
        assert.equal(body, payload);
        const result = await new Promise((resolve, reject) =>
          options.lookup!(target.hostname, {}, (err, address, family) => {
            if (err) reject(err);
            else resolve({ address, family });
          }),
        );
        assert.deepEqual(result, record);
        return 307;
      },
    );
    assert.deepEqual(res, { ok: false, status: 307 });
    assert.equal(queries, 1);
    assert.equal(sent, 1);
  }
});

test("Setiap percobaan memeriksa ulang tujuan dan menolak hasil yang berubah", async () => {
  let queries = 0,
    sent = 0;
  const attempt = () =>
    postWebhook(
      url,
      payload,
      headers,
      new AbortController().signal,
      async () =>
        ++queries === 1 ? [ipv4] : [{ address: "10.0.0.1", family: 4 }],
      async () => {
        sent++;
        return 204;
      },
    );
  assert.deepEqual(await attempt(), { status: 204, ok: true });
  await assert.rejects(attempt(), WebhookBlocked);
  assert.equal(sent, 1);
});

test("Batas waktu berlaku sejak DNS, hasil terlambat tidak melanjutkan pengiriman", async () => {
  const control = new AbortController();
  let complete!: (results: (typeof ipv4)[]) => void;
  let sent = 0;
  const task = postWebhook(
    url,
    payload,
    headers,
    control.signal,
    () =>
      new Promise((resolve) => {
        complete = resolve;
      }),
    async () => {
      sent++;
      return 200;
    },
  );
  control.abort();
  await assert.rejects(task, { name: "AbortError" });
  complete([ipv4]);
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.equal(sent, 0);
});
