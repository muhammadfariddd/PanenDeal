import { statements } from "./statements.mjs";
import { createHmac, createHash, randomBytes } from "node:crypto";
import { Problem, query, save } from "./db";
import { calc, type Batch, type Log, type Workspace } from "./domain";

export const sandbox = "Sistem uji PanenDeal";
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
// Only vetted, operator-configured destinations are selectable. No arbitrary URL supplied by clients.
export function webhookConfig(demo: boolean) {
  const url = process.env.PANENDEAL_WEBHOOK_URL;
  if (!demo && url && process.env.WEBHOOK_SIGNING_SECRET) {
    try {
      const parsed = new URL(url);
      if (
        parsed.protocol === "https:" &&
        !parsed.username &&
        !parsed.password &&
        /^[a-z\d.-]+\.[a-z]{2,}$/i.test(parsed.hostname) &&
        !parsed.hostname.endsWith(".local")
      )
        return { label: parsed.origin, key: hash(url), url };
    } catch {}
  }
  return undefined;
}
export function target(user: Workspace) {
  const wh = webhookConfig(user.demo);
  if (!user.hook) return { label: sandbox, key: "internal", url: "" };
  if (!wh || wh.key !== user.hook)
    throw new Problem(
      "Tujuan berubah. Perbarui pengaturan terlebih dahulu.",
      409,
    );
  return wh;
}
function internalOrigin() {
  const port = process.env.PORT || "3140";
  const site =
    process.env.APP_URL ||
    (process.env.VERCEL_URL
      ? "https://" + process.env.VERCEL_URL
      : "http://127.0.0.1:" + port);
  const url = new URL(site);
  if (
    url.protocol !== "https:" &&
    !["127.0.0.1", "localhost"].includes(url.hostname)
  )
    throw Error("Host");
  return url.origin;
}
export function envelope(data: Workspace, b: Batch, log: Log) {
  const dest = target(data);
  return {
    hash: dest.key,
    destination: dest.label,
    state: "processing" as const,
    started: Date.now(),
    attempts: 1,
    event: {
      id: log.id,
      type: "counter_offer.sent",
      commodity: b.crop,
      kg: b.weight,
      price: log.price,
      collector: log.name,
      shrink: log.snapshot!.shrink,
      cost: calc(b.weight, log.snapshot!).fee,
      message: log.message,
    },
  };
}
export async function dispatch(
  id: string,
  data: Workspace,
  b: Batch,
  log: Log,
) {
  const delivery = log.delivery!;
  const dest = target(data);
  if (dest.key !== delivery.hash)
    throw new Problem("Tujuan asli telah berubah.", 409);
  // Commit the approved event before HTTP, using optimistic concurrency for double clicks.
  await save(id, data, data.revision);
  let success = false;
  try {
    const json = JSON.stringify(delivery.event);
    const internal = dest.key === "internal";
    const secret = internal
      ? randomBytes(32).toString("hex")
      : process.env.WEBHOOK_SIGNING_SECRET!;
    const proof = createHmac("sha256", secret).update(json).digest("hex");
    if (internal) {
      await query(
        statements.queueReceipt,
        log.id,
        id,
        hash(proof + json),
        Date.now(),
      );
    }
    const res = await fetch(
      internal ? internalOrigin() + "/api/webhook-sandbox" : dest.url,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-PanenDeal-Signature": proof,
          "Idempotency-Key": log.id,
        },
        body: json,
        redirect: "error",
        signal: AbortSignal.timeout(5000),
        cache: "no-store",
      },
    );
    log.status = res.status;
    success = res.ok && (!internal || (await res.json()).id === log.id);
    if (!internal) await res.body?.cancel();
  } catch {
    /* A timeout means unknown delivery. Retrying uses the same event ID. */
  }
  delivery.state = success ? "done" : "failed";
  log.action = success
    ? dest.key === "internal"
      ? "Diterima sistem uji"
      : "Diterima webhook"
    : "Pengiriman belum terkonfirmasi";
  const offer = b.offers.find((x) => x.name === log.name);
  if (offer && success) {
    offer.sent = log.price;
    offer.sentTransport = log.snapshot?.transport;
  }
  await save(id, data, data.revision);
  return { data };
}
export async function receive(req: Request) {
  const key = req.headers.get("Idempotency-Key") || "";
  const signature = req.headers.get("X-PanenDeal-Signature") || "";
  if (!signature || !key || Number(req.headers.get("content-length")) > 16000)
    return new Response(null, { status: 403 });
  const body = await req.text();
  const [receipt] = await query(
    statements.receiveReceipt,
    Date.now(),
    key,
    hash(signature + body),
  );
  if (!receipt) return new Response(null, { status: 403 });
  await query(
    statements.trimReceipts,
    String(receipt.owner),
    String(receipt.owner),
  );
  return Response.json({ id: key, received: receipt.received });
}
