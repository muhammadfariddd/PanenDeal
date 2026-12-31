import { limits, networkToken, fingerprint } from "@/lib/limits";
import type { AgentTool } from "@/lib/progress";
import { analysisResponse } from "@/lib/analysis-stream";
import { history } from "@/lib/ledger";
import { webhookConfig, dispatch, envelope, target } from "@/lib/delivery";
import { receipt, hasStorage } from "@/lib/receipt";
import { producerPrice, priceProvider } from "@/lib/bapanas";
import { z } from "zod";
import { auth, logout, getUser, save, Problem } from "@/lib/db";
import { analyze, enabled, extract } from "@/lib/agent";
import {
  messageBody,
  counterIntro,
  maxCounterLength,
  batchSchema,
  calc,
  profileSchema,
  seed,
  termsSchema,
  priceSchema,
  provinces,
  type Offer,
  type Batch,
  type Log,
  type Workspace,
} from "@/lib/domain";

export const runtime = "nodejs";
export const maxDuration = 30;
const ok = Response.json.bind(Response);
function failed(e: unknown) {
  if (e instanceof Problem)
    return ok(
      { error: e.message },
      {
        status: e.status,
        headers: e.retryAfter
          ? {
              "Retry-After": String(e.retryAfter),
              "Cache-Control": "private, no-store",
            }
          : undefined,
      },
    );
  if (e instanceof z.ZodError || e instanceof SyntaxError)
    return ok(
      { error: "Periksa isian, angka, dan batas nilainya." },
      { status: 400 },
    );
  console.error(e instanceof Error ? e.name : "Server error");
  return ok(
    { error: "Layanan belum tersedia. Coba lagi sebentar." },
    { status: 500 },
  );
}
function services(data: Workspace) {
  const wh = webhookConfig(data.demo);
  return {
    ai: enabled(),
    webhook: wh ? { label: wh.label, key: wh.key } : null,
    storage: hasStorage() && !data.demo,
    postgres: !!(process.env.DATABASE_URL || process.env.PANENDEAL_EDGE_KEY),
    market: priceProvider() !== "archive",
  };
}
function supersede(b: Batch, offers = b.offers) {
  for (const o of offers) {
    if (!o.pending) continue;
    b.logs.unshift({
      id: crypto.randomUUID(),
      analysisId: o.pending.analysisId,
      proposalId: o.pending.id,
      time: Date.now(),
      name: o.name,
      price: o.pending.price,
      action: "Persetujuan lama dibatalkan",
    });
    delete o.pending;
  }
}
async function archive(data: Workspace, id: string, b: Batch, l?: Log) {
  if (hasStorage() && !data.demo) {
    try {
      return (await receipt({ id, data }, b, l)).stored ? "stored" : "pending";
    } catch {
      return "pending";
    }
  }
  return "on-demand";
}
export async function GET(req: Request) {
  try {
    const params = new URL(req.url).searchParams;
    if (params.get("view") === "session") {
      const signed = await getUser()
        .then(() => true)
        .catch((e) => {
          if (e instanceof Problem && e.status === 401) return false;
          throw e;
        });
      return ok(
        { signed },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }
    if (params.get("view") === "history")
      return ok(await history(params), {
        headers: { "Cache-Control": "private, no-store" },
      });
    const { data } = await getUser();
    if (params.get("view") === "price") {
      const batch = data.batches.find((b) => b.id === params.get("batch"));
      if (!batch || batch.cancelled)
        throw new Problem("Panen tidak ditemukan.", 404);
      const market = batch.deal
        ? batch.deal.market
        : await producerPrice(batch);
      if (!market)
        throw new Problem("Harga saat kesepakatan tidak tercatat.", 404);
      return ok(
        { market },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }
    return ok(
      { data, ...services(data) },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (e) {
    return failed(e);
  }
}
const credentials = z.object({
  email: z.email().max(240).toLowerCase(),
  password: z.string().min(8).max(128),
});
const message = z.string().trim().min(3).max(1000);
export async function POST(req: Request) {
  try {
    const origin = req.headers.get("origin");
    if (
      (origin && new URL(origin).host !== req.headers.get("host")) ||
      !req.headers.get("content-type")?.startsWith("application/json")
    )
      throw new Problem("Permintaan tidak valid.", 403);
    if (Number(req.headers.get("content-length")) > 18000)
      throw new Problem("Data terlalu panjang.");
    const payload = await req.json();
    const action = z.string().parse(payload?.action);
    if (action === "logout") {
      await logout();
      return ok({ ok: true });
    }
    if (["register", "login", "demo"].includes(action)) {
      const network = networkToken(req);
      await limits.require("auth", network);
      const p =
        action === "register"
          ? profileSchema.extend({ province: z.enum(provinces) }).parse(payload)
          : undefined;
      const c = action === "demo" ? undefined : credentials.parse(payload);
      const reservation =
        action === "login" ? await limits.require("login", network) : undefined;
      const result = await auth(
        action,
        c?.email,
        c?.password,
        p?.name,
        p?.city,
        p?.province,
        p?.phone,
      );
      if (result?.confirmationRequired)
        return ok(result, {
          status: 202,
          headers: { "Cache-Control": "no-store" },
        });
      if (reservation)
        await limits.releaseLogin(network, reservation).catch(() => {});
      await limits.purge().catch(() => {});
      return ok({ ok: true });
    }
    const { id, data } = await getUser();
    const revision = data.revision;
    if (payload.revision !== revision)
      throw new Problem("Versi data berubah. Muat ulang halaman.", 409);
    let focus: string | undefined;
    let archiveResult: string | undefined;
    const ongoing = data.batches.some((b) =>
      b.logs.some(
        (l) =>
          l.delivery?.state === "processing" &&
          Date.now() - l.delivery.started < 30000,
      ),
    );
    if (ongoing)
      throw new Problem(
        "Pengiriman masih diproses. Muat ulang sesaat lagi.",
        409,
      );
    if (action === "profile") {
      const hook = z.string().parse(payload.hook ?? "");
      if (hook && hook !== webhookConfig(data.demo)?.key)
        throw new Problem("Tujuan tidak tersedia.");
      if (hook !== (data.hook || ""))
        for (const b of data.batches) supersede(b);
      Object.assign(data, profileSchema.parse(payload), { hook });
    } else if (action === "reset" && data.demo)
      Object.assign(data, seed("Slamet Widodo", "Blitar, Jawa Timur", true));
    else if (action === "create") {
      focus = crypto.randomUUID();
      data.batches.unshift({
        ...batchSchema.parse(payload),
        id: focus,
        offers: [],
        logs: [],
      });
    } else {
      const batch = data.batches.find((b) => b.id === payload.batch);
      if (!batch || batch.deal || (batch.cancelled && action !== "delete"))
        throw new Problem("Panen sudah dikunci atau tidak ditemukan.", 409);
      if (action === "delete" || action === "cancel") {
        if (payload.confirm !== batch.id)
          throw new Problem("Konfirmasi diperlukan.");
        if (action === "delete")
          data.batches = data.batches.filter((x) => x !== batch);
        else {
          supersede(batch);
          batch.cancelled = true;
        }
        await save(id, data, revision);
        return ok({ data });
      }
      if (action === "retry") {
        const log = batch.logs.find((l) => l.id === payload.log);
        if (
          !log?.delivery ||
          log.delivery.state === "done" ||
          payload.approved !== true ||
          !batch.offers.some(
            (x) =>
              !x.rejectedAt &&
              x.name === log.name &&
              x.price === log.before?.price,
          ) ||
          batch.logs.some(
            (l) =>
              l.name === log.name &&
              l.time > log.time &&
              (l.delivery || l.before),
          )
        )
          throw new Problem("Pengiriman ulang tidak tersedia.", 409);
        log.delivery.attempts++;
        log.delivery.started = Date.now();
        log.delivery.state = "processing";
        delete log.status;
        return ok(await dispatch(id, data, batch, log));
      }
      const offer = batch.offers.find((o) => o.id === payload.offer);
      if (action === "declineOffer" || action === "restoreOffer") {
        const decline = action === "declineOffer";
        if (
          !offer ||
          payload.confirm !== offer.id ||
          !!offer.rejectedAt === decline
        )
          throw new Problem("Periksa kembali status tawaran.", 409);
        const time = Date.now();
        supersede(batch);
        if (decline) offer.rejectedAt = time;
        else delete offer.rejectedAt;
        batch.logs.unshift({
          id: crypto.randomUUID(),
          action: decline ? "Tawaran ditolak" : "Tawaran diaktifkan kembali",
          actor: data.name,
          name: offer.name,
          time,
          price: offer.price,
          before: termsSchema.parse(offer),
        });
        await save(id, data, revision);
        return ok({ data });
      }
      if (offer?.rejectedAt)
        throw new Problem(
          "Tawaran sudah ditolak. Aktifkan kembali untuk melanjutkan.",
          409,
        );
      if (action === "extract") {
        const text = message.parse(payload.text);
        await limits.require("pande", fingerprint("account", id));
        return ok(
          await extract(text, undefined, undefined, payload.localOnly === true),
        );
      }
      if (action === "offer" || action === "analyze") {
        if (payload.offer && !offer) throw new Problem("Tawaran tidak ada.");
        if (!offer && batch.offers.length >= 10)
          throw new Problem("Maksimal 10 tawaran per panen.");
        const t = termsSchema.parse(action === "offer" ? payload.terms : offer);
        if (offer && offer.name !== t.name)
          throw new Problem("Pengepul tidak dapat diganti.");
        if (
          batch.offers.some(
            (o) =>
              o.id !== offer?.id &&
              o.name.toLowerCase() === t.name.toLowerCase(),
          )
        )
          throw new Problem(
            batch.offers.some(
              (o) =>
                o.rejectedAt && o.name.toLowerCase() === t.name.toLowerCase(),
            )
              ? "Tawaran pengepul ini sudah ditolak. Aktifkan kembali di rincian panen."
              : "Nama pengepul sudah ada. Pilih ubah tawaran.",
          );
        const oid = offer?.id ?? crypto.randomUUID();
        const target = z
          .number()
          .int()
          .min(1)
          .max(1e13)
          .optional()
          .parse(payload.target);
        await limits.require("pande", fingerprint("account", id));
        return await analysisResponse(
          req,
          async (progress) => {
            const trace = await analyze(
              data,
              batch,
              t,
              oid,
              target,
              payload.waive === true,
              undefined,
              undefined,
              { progress, localOnly: payload.localOnly === true },
            );
            if (action === "offer") supersede(batch);
            else if (offer && target) supersede(batch, [offer]);
            const updated: Offer = {
              ...t,
              id: oid,
              first: offer?.first ?? calc(batch.weight, t).net,
              trace,
            };
            if (offer?.pending) updated.pending = offer.pending;
            if (payload.target !== undefined) {
              if (!trace.draft)
                throw new Problem(
                  "Target tidak dapat dipenuhi pada batas harga ini.",
                );
              updated.pending = {
                ...trace.draft,
                analysisId: trace.id,
                market: trace.market,
                id: crypto.randomUUID(),
                time: Date.now(),
                kind: "counter",
              };
            }
            batch.logs.unshift({
              id: trace.id,
              name: t.name,
              time: Date.now(),
              price: t.price,
              action: trace.draft
                ? "Usulan tawar balik disiapkan"
                : "Analisis tawaran",
              trace,
              proposalId: trace.draft ? updated.pending?.id : undefined,
            });
            if (offer) {
              if (action === "offer")
                batch.logs.unshift({
                  id: crypto.randomUUID(),
                  name: t.name,
                  price: t.price,
                  before: termsSchema.parse(offer),
                  action: "Tawaran diperbarui",
                  time: Date.now(),
                });
              else {
                updated.sent = offer.sent;
                updated.sentTransport = offer.sentTransport;
              }
              batch.offers[batch.offers.indexOf(offer)] = updated;
            } else batch.offers.push(updated);
            const completed = trace.steps.map((s) => s.tool as AgentTool);
            progress?.({
              mode: trace.mode === "Kalkulator lokal" ? "local" : "gemini",
              plan: completed,
              done: completed,
              running: [],
              saving: true,
            });
            await save(id, data, revision);
            return { data, focus: oid };
          },
          failed,
        );
      } else {
        if (!offer) throw new Problem("Tawaran tidak ditemukan.");
        const log: Log = {
          actor: data.name,
          action: "",
          id: crypto.randomUUID(),
          name: offer.name,
          time: Date.now(),
          price: offer.price,
        };
        if (action === "prepareLock") {
          if (calc(batch.weight, offer).net <= 0)
            throw new Problem("Periksa angka akhir.");
          supersede(batch, [offer]);
          offer.pending = {
            id: crypto.randomUUID(),
            kind: "lock",
            waive: false,
            time: log.time,
            price: offer.price,
            intro: "",
            reasons: [],
          };
          batch.logs.unshift({
            ...log,
            action: "Menunggu konfirmasi akhir",
            proposalId: offer.pending.id,
          });
          await save(id, data, revision);
          return ok({ data });
        }
        const pending = offer.pending;
        if (!pending || pending.id !== payload.proposalId)
          throw new Problem("Persetujuan telah berubah. Muat ulang.", 409);
        log.proposalId = pending.id;
        log.analysisId = pending.analysisId;
        delete offer.pending;
        if (action === "saveDraft" && pending.kind === "counter") {
          const price = priceSchema.parse(payload.price);
          const intro = counterIntro.parse(payload.intro);
          if (
            messageBody(intro, batch, {
              ...offer,
              price,
              transport: pending.waive ? 0 : offer.transport,
            }).length > maxCounterLength
          )
            throw new Problem("Pesan lengkap maksimal 1.500 karakter.");
          offer.pending = {
            ...pending,
            id: crypto.randomUUID(),
            time: log.time,
            price,
            intro,
          };
          batch.logs.unshift({
            ...log,
            price,
            action: "Draf diperbarui",
            proposalId: offer.pending.id,
          });
        } else if (action === "reject") {
          batch.logs.unshift({
            ...log,
            price: pending.price,
            action:
              pending.kind === "lock"
                ? "Penguncian dibatalkan"
                : "Draf ditolak",
          });
        } else if (action === "sandbox" && payload.approved === true) {
          if (
            pending.kind !== "counter" ||
            payload.destination !== target(data).key ||
            pending.waive !== payload.waive
          )
            throw new Problem("Mohon tinjau ulang usulan.", 409);
          const price = priceSchema.parse(payload.price);
          const transport = payload.waive === true ? 0 : offer.transport;
          const proposed = { ...offer, price, transport };
          const body = messageBody(
            counterIntro.parse(payload.intro),
            batch,
            proposed,
          );
          if (body.length > maxCounterLength)
            throw new Problem("Pesan lengkap maksimal 1.500 karakter.");
          if (calc(batch.weight, proposed).net <= 0)
            throw new Problem("Periksa kembali penerimaan bersih.");
          Object.assign(log, {
            price,
            action: "Pengiriman disetujui",
            message: body,
            before: termsSchema.parse(offer),
            snapshot: termsSchema.parse(proposed),
            market: pending.market ?? offer.trace?.market,
          });
          log.delivery = envelope(data, batch, log);
          batch.logs.unshift(log);
          const result = await dispatch(id, data, batch, log);
          return ok({
            ...result,
            archive: await archive(data, id, batch, log),
          });
        } else if (action === "close" && payload.approved === true) {
          if (
            calc(batch.weight, offer).net <= 0 ||
            pending.kind !== "lock" ||
            payload.price !== offer.price
          )
            throw new Problem("Periksa kembali angka akhir.");
          supersede(batch);
          batch.deal = {
            market: await producerPrice(batch),
            owner: data.name,
            offerId: offer.id,
            ref: "PD-" + log.id.slice(0, 8).toUpperCase(),
            at: log.time,
          };
          batch.logs.unshift({ ...log, action: "Kesepakatan dikunci" });
        } else throw new Problem("Tindakan tidak valid.");
      }
    }
    await save(id, data, revision);
    if (action === "close") {
      const final = data.batches.find((b) => b.id === payload.batch)!;
      archiveResult = await archive(data, id, final);
    }
    return ok({ data, focus, archive: archiveResult });
  } catch (e) {
    return failed(e);
  }
}
