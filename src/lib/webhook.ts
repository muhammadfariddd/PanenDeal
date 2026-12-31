import { lookup } from "node:dns/promises";
import type { LookupAddress } from "node:dns";
import { request, type RequestOptions } from "node:https";
import { BlockList, isIP } from "node:net";

// Conservative policy for the operator's HTTPS endpoint. Internal receipts
// use a separate fixed path and never pass through the external sender.
export function webhookUrl(raw: string) {
  try {
    const url = new URL(raw);
    const host = url.hostname;
    if (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.hash &&
      host.length <= 253 &&
      /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/i.test(host) &&
      !/\.(?:localhost|local|internal|home\.arpa)$/i.test(host)
    )
      return url;
  } catch {
    // Do not echo a configured URL, which may contain a secret in its path.
  }
}

const special = new BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
] as const)
  special.addSubnet(network, prefix, "ipv4");
special.addAddress("168.63.129.16", "ipv4");
const globalV6 = new BlockList();
globalV6.addSubnet("2000::", 3, "ipv6");
for (const [network, prefix] of [
  ["2001::", 23],
  ["2001:db8::", 32],
  ["2002::", 16],
  ["3fff::", 20],
] as const)
  special.addSubnet(network, prefix, "ipv6");

function isPublic({ address, family }: LookupAddress) {
  if (address.includes("%") || isIP(address) !== family) return false;
  if (family === 4) return !special.check(address, "ipv4");
  return (
    family === 6 &&
    globalV6.check(address, "ipv6") &&
    !special.check(address, "ipv6")
  );
}

type Resolve = (hostname: string) => Promise<LookupAddress[]>;
const resolveAll: Resolve = (hostname) => lookup(hostname, { all: true });

export class WebhookBlocked extends Error {
  constructor() {
    super("Tujuan webhook belum lolos pemeriksaan jaringan.");
  }
}

async function verifiedAddress(
  hostname: string,
  signal: AbortSignal,
  resolve: Resolve,
) {
  signal.throwIfAborted();
  let abort: () => void;
  const interrupted = new Promise<never>((_, reject) => {
    abort = () => reject(signal.reason);
    signal.addEventListener("abort", abort, { once: true });
  });
  try {
    const answers = await Promise.race([resolve(hostname), interrupted]);
    if (!answers.length || !answers.every(isPublic)) throw new WebhookBlocked();
    return answers.find((a) => a.family === 4) ?? answers[0];
  } finally {
    signal.removeEventListener("abort", abort!);
  }
}

type Post = (
  url: URL,
  options: RequestOptions,
  body: string,
) => Promise<number>;
const post: Post = (url, options, body) =>
  new Promise((resolve, reject) => {
    // Native HTTPS has no automatic redirects. Only the status is needed.
    const req = request(url, options, (response) => {
      const code = response.statusCode;
      response.destroy();
      if (code) resolve(code);
      else reject(new Error("Tidak ada status HTTP."));
    });
    req.once("error", reject);
    req.end(body);
  });

export async function postWebhook(
  raw: string,
  body: string,
  headers: Record<string, string>,
  signal: AbortSignal,
  resolve: Resolve = resolveAll,
  send: Post = post,
) {
  const url = webhookUrl(raw);
  if (!url) throw new WebhookBlocked();
  const { address, family } = await verifiedAddress(
    url.hostname,
    signal,
    resolve,
  );
  signal.throwIfAborted();
  // Keep the original hostname for Host, SNI and TLS verification. A single
  // vetted address is used for this connection with no second DNS resolution.
  const status = await send(
    url,
    {
      method: "POST",
      agent: false,
      family,
      servername: url.hostname,
      rejectUnauthorized: true,
      lookup: (_hostname, _options, callback) =>
        callback(null, address, family),
      signal,
      headers: { ...headers, "Content-Length": Buffer.byteLength(body) },
    },
    body,
  );
  return { status, ok: status >= 200 && status < 300 };
}
