"use client";
import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  RefreshCw,
  ChevronDown,
  ChartNoAxesCombined,
  FileDown,
  Hourglass,
  CheckCircle2,
} from "lucide-react";
import {
  type Batch,
  type Market,
  type Offer,
  type Trace,
  type Log,
  rp,
  calc,
  day,
  time,
  provinces,
} from "@/lib/domain";
import {
  priceNote,
  observationAge,
  priceExpiry,
  displayedMarket,
  benchmarkGuide,
  marketVerdict,
  period,
  priceSource,
} from "@/lib/market";
import { useFarm } from "./App";
import { request } from "./shared";
import { Coverage } from "./Coverage";
import { toolLabels } from "@/lib/progress";

export function Province({ value }: { value?: string }) {
  return (
    <label>
      Provinsi
      <select name="province" defaultValue={value ?? ""}>
        <option value="">Belum dipilih</option>
        {provinces.map((name) => (
          <option key={name}>{name}</option>
        ))}
      </select>
    </label>
  );
}
export function PriceCard({ b, o }: { b: Batch; o: Offer }) {
  const [current, setCurrent] = useState<Market>();
  const [attempt, refresh] = useState(0);
  const [loading, setLoading] = useState(!b.deal);
  const [failed, setFailed] = useState(false);
  const { services } = useFarm();
  useEffect(() => {
    if (b.deal) return;
    let active = true;
    setLoading(true);
    setFailed(false);
    request(undefined, {}, "?view=price&batch=" + encodeURIComponent(b.id))
      .then((response) => {
        if (active) setCurrent(response.market);
      })
      .catch(() => {
        if (active) setFailed(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [b.id, b.crop, b.province, b.grade, b.deal, attempt]);
  const original = b.deal?.market ?? current ?? o.trace?.market;
  const [, updateTime] = useState(0);
  const now = Date.now();
  const m = original && !b.deal ? displayedMarket(original, now) : original;
  const expiry =
    !b.deal && m && m.source !== "archive" && m.fetched
      ? priceExpiry(m.observed, m.fetched)
      : undefined;
  useEffect(() => {
    if (b.deal || !original) return;
    const midnight =
      Math.floor((now + 7 * 3600000) / 86400000) * 86400000 + 17 * 3600000;
    const next = Math.min(expiry ?? Infinity, midnight);
    const tick = () => updateTime((n) => n + 1);
    const timer = window.setTimeout(tick, Math.max(0, next - Date.now()) + 50);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [b.deal, original, expiry, now]);
  if (!m)
    return (
      <div className="priceReference" role="status">
        <b>
          <ChartNoAxesCombined /> Harga produsen
        </b>
        {loading ? (
          <p>Memeriksa acuan Bapanas…</p>
        ) : (
          <>
            <p>Acuan belum dapat dimuat. Perhitungan bersih tetap tersedia.</p>
            {!b.deal && (
              <button className="link" onClick={() => refresh((n) => n + 1)}>
                Coba lagi
              </button>
            )}
          </>
        )}
      </div>
    );
  const age = !b.deal && observationAge(m.observed);
  const daily = m.source !== "archive";
  const diff = o.price - m.price;
  const showGap =
    daily &&
    m.provider === "panel" &&
    m.region === b.province &&
    b.crop !== "Gabah Kering Giling";

  const c = calc(b.weight, o),
    verdict = marketVerdict(m, c.per);
  const guide = !b.deal && benchmarkGuide(m, o.price, c.per, c.fee, b.weight);
  return (
    <div className="priceReference">
      <div className="bar">
        <b>
          <ChartNoAxesCombined />{" "}
          {b.crop === "Gabah Kering Giling"
            ? "Harga penggilingan"
            : "Harga produsen"}
        </b>
        <a href={m.reference} target="_blank" rel="noreferrer" className="link">
          Bapanas <ArrowUpRight />
        </a>
      </div>
      <div className="bar marketValue">
        <strong>{rp(m.price)}/kg</strong>
        <span className={"priceBadge" + (daily ? "" : " historical")}>
          {b.deal
            ? "Saat sepakat"
            : m.source === "archive"
              ? "Historis"
              : m.source === "cache"
                ? "Tersimpan"
                : "Dari sumber"}
        </span>
      </div>
      {guide && (
        <p>
          Patokan bawah {rp(guide.floor)}/kg · Usulan menurut acuan{" "}
          {rp(guide.suggested)}/kg. Cek juga target bersih setelah susut.
        </p>
      )}
      <small>
        {m.region} · {period(m)}
        {age && " · " + age}
        {m.region === "Nasional" && b.province && " · Panen di " + b.province}
        {b.crop === "Kedelai Biji Kering" && m.provider === "panel"
          ? " · Kedelai lokal"
          : ""}
        {b.deal && " · " + priceSource(m).split(" · ")[0]}
      </small>
      {showGap && (
        <p>
          {diff === 0
            ? "Harga tawaran sama dengan acuan."
            : "Sebelum potongan, tawaran " +
              rp(Math.abs(diff)) +
              "/kg lebih " +
              (diff > 0 ? "tinggi" : "rendah") +
              " dari acuan."}
        </p>
      )}
      {verdict ? (
        <p>
          {verdict.label} · Selisih bersih {verdict.gap.toLocaleString("id-ID")}
          % dari acuan. Ambang ditetapkan PanenDeal.
        </p>
      ) : (
        <p>{priceNote(m)} Peringkat hanya memakai tawaran panen ini.</p>
      )}
      {!!expiry && (
        <small className="priceExpiry">
          Periksa lagi mulai {day(expiry)} · {time(expiry)} WIB
        </small>
      )}
      {!b.deal && <Coverage key={b.id + b.province} initial={b.province} />}
      {!b.deal && (
        <div className="bar priceCheck">
          <small role="status">
            {loading
              ? "Memeriksa harga…"
              : failed
                ? "Gagal memeriksa ulang."
                : m.fetched
                  ? (daily ? "Diambil " : "Arsip ") +
                    day(m.fetched) +
                    " · " +
                    time(m.fetched) +
                    " WIB"
                  : "Arsip Bapanas"}
          </small>
          {!!b.province && (services.market || failed) && (
            <button
              type="button"
              className="link"
              disabled={loading}
              onClick={() => refresh((n) => n + 1)}
            >
              <RefreshCw /> Cek ulang
            </button>
          )}
        </div>
      )}
    </div>
  );
}
const names: Record<string, string> = toolLabels;
export function TraceCard({ trace, batch }: { trace: Trace; batch: Batch }) {
  const d = trace.decision;
  const pending =
    trace.id && batch.offers.some((o) => o.pending?.analysisId === trace.id);
  const trail = trace.id
    ? batch.logs.filter((l) => l.analysisId === trace.id).reverse()
    : [];
  const records = trail.map((l) => ({
    id: l.id,
    persetujuan: l.proposalId,
    waktu: l.time,
    harga: l.price,
    tindakan: l.action,
    pengiriman: l.delivery
      ? {
          tujuan: l.delivery.destination,
          status: l.delivery.state,
          percobaan: l.delivery.attempts,
          percobaan_terakhir: l.delivery.started,
          http: l.status ?? null,
          ...(l.delivery.blocked && { diblokir_sebelum_kirim: true }),
        }
      : undefined,
  }));
  return (
    <div className="audit">
      {d && (
        <div className="decision">
          <b>
            {d.basis === "target"
              ? "Target bersih"
              : "Menyamai tawaran terbaik lainnya"}{" "}
            · {rp(d.target)}
          </b>
          <p>
            Minimal {rp(d.minimum)}/kg. Dengan harga usulan, hasil bersih{" "}
            {d.margin === 0
              ? "tepat sesuai target"
              : rp(d.margin) + " di atas target"}
            .
          </p>
          {d.basis === "target" &&
            d.versusBest !== undefined &&
            d.target !== d.net - d.versusBest && (
              <p>
                {d.versusBest === 0
                  ? "Setara dengan"
                  : rp(Math.abs(d.versusBest)) +
                    (d.versusBest < 0 ? " di bawah" : " di atas")}{" "}
                tawaran terbaik lainnya.
              </p>
            )}
          {d.withBuyerTransport && (
            <p>
              Jika pengepul menanggung ongkir, batasnya turun menjadi{" "}
              {rp(d.withBuyerTransport)}/kg.
            </p>
          )}
          <small>
            {d.benchmark
              ? "Opsi berdasarkan acuan sebanding " +
                rp(d.benchmark.suggested) +
                "/kg."
              : "Target dan biaya menentukan usulan. Harga " +
                (trace.market?.region === "Nasional" ? "nasional" : "Bapanas") +
                " hanya untuk konteks."}
          </small>
        </div>
      )}
      {trace.steps.map((s, i) => (
        <div className="progressItem" key={i}>
          <CheckCircle2 />
          <div>
            <b>{names[s.tool] || s.tool}</b>
            <p>{s.result}</p>
          </div>
        </div>
      ))}
      <p className={trace.mode === "Kalkulator lokal" ? "notice" : "sub"}>
        {trace.note}
      </p>
      {(pending || trail.length > 0) && (
        <section
          className="approvalTrail"
          aria-label="Keputusan petani dan pengiriman"
        >
          <h4>Setelah analisis</h4>
          {trail.map((log) => (
            <div key={log.id}>
              <b>{log.delivery ? "Pengiriman disetujui" : log.action}</b>
              <small>
                {day(log.time)} · {time(log.time)} WIB · {rp(log.price)}/kg
              </small>
              {log.delivery && (
                <p>
                  {log.delivery.destination} ·{" "}
                  {log.delivery.blocked
                    ? "Tujuan diblokir"
                    : log.delivery.state === "done"
                      ? "Diterima"
                      : log.delivery.state === "failed"
                        ? "Belum terkonfirmasi"
                        : "Sedang dikirim"}
                  {log.status ? " · HTTP " + log.status : ""} ·{" "}
                  {log.delivery.attempts} percobaan
                </p>
              )}
            </div>
          ))}
          {pending && <p>Menunggu keputusanmu. Draf belum dikirim.</p>}
          {trail.some((l) => l.delivery) && (
            <a className="link" href="/pengaturan#inspektor">
              Periksa pengiriman <ArrowUpRight />
            </a>
          )}
        </section>
      )}
      <details>
        <summary>
          Detail teknis agen <ChevronDown />
        </summary>
        <small>
          {trace.mode} · {trace.ms} ms
          {trace.modelCalls !== undefined
            ? " · " + trace.modelCalls + " panggilan model"
            : ""}{" "}
          {trace.at
            ? " · " + day(trace.at) + " " + time(trace.at) + " WIB"
            : ""}
        </small>
        <pre>
          {JSON.stringify(
            {
              mode:
                trace.mode === "Kalkulator lokal"
                  ? "DETERMINISTIC_FALLBACK"
                  : "AI_AGENT",
              model: trace.mode === "Kalkulator lokal" ? undefined : trace.mode,
              panggilan_model: trace.modelCalls,
              alasan_lokal: trace.fallbackReason,
              durasi_ms: trace.ms,
              id_analisis: trace.id,
              keputusan_petani: records,
              dasar_usulan: trace.decision,
              alat: trace.steps,
              acuan: trace.market,
            },
            null,
            2,
          )}
        </pre>
      </details>
    </div>
  );
}
export function PendingCard({
  batches,
  inside = false,
}: {
  batches: Batch[];
  inside?: boolean;
}) {
  const { select, open, busy } = useFarm();
  const items = batches.flatMap((b) =>
    b.offers
      .filter((o) => o.pending && !b.cancelled && !b.deal)
      .map((o) => ({ b, o })),
  );
  if (!items.length) return null;
  return (
    <div className="panel stack pending">
      <h3>
        <Hourglass /> Menunggu persetujuan ({items.length})
      </h3>
      {items.map(({ b, o }) => (
        <div key={o.pending!.id} className="bar row">
          <div>
            <b>
              {o.name} · {rp(o.pending!.price)}/kg
            </b>
            <p className="sub">
              {b.crop} ·{" "}
              {o.pending!.kind === "lock" ? "Kesepakatan akhir" : "Tawar balik"}
            </p>
          </div>
          {inside ? (
            <button
              className="link"
              disabled={busy}
              onClick={() => {
                select(o.id);
                open(o.pending!.kind);
              }}
            >
              Tinjau {o.name} <ArrowUpRight />
            </button>
          ) : (
            <a className="link" href={"/panen/" + b.id}>
              Buka panen <ArrowUpRight />
            </a>
          )}
        </div>
      ))}
    </div>
  );
}
export function Quote({ b, l }: { b: Batch; l: Log }) {
  const { run, busy, notify } = useFarm();
  const [ask, setAsk] = useState(false);
  if (!l.delivery) return null;
  return (
    <div className="stack">
      <a className="link" href={"/api/nota/" + b.id + "?quote=" + l.id}>
        <FileDown /> Unduh PDF tawar balik
      </a>
      {!b.deal &&
        !b.cancelled &&
        b.offers.some((o) => o.name === l.name && !o.rejectedAt) &&
        !b.logs.some(
          (x) =>
            x.name === l.name && x.time > l.time && (x.before || x.delivery),
        ) &&
        l.delivery.state !== "done" &&
        (ask ? (
          <div className="notice">
            <p>
              Kirim kembali ke {l.delivery.destination}? Penerima mungkin sudah
              memproses pesan pertama.
            </p>
            <div className="row">
              <button
                disabled={busy}
                className="link"
                onClick={() =>
                  run("retry", { log: l.id, approved: true }, () => {
                    setAsk(false);
                    notify("Status pengiriman diperbarui");
                  })
                }
              >
                Ya, kirim ulang
              </button>
              <button onClick={() => setAsk(false)}>Batal</button>
            </div>
          </div>
        ) : (
          <button className="link" disabled={busy} onClick={() => setAsk(true)}>
            Kirim ulang webhook
          </button>
        ))}
    </div>
  );
}
export function Manage({ b }: { b: Batch }) {
  const { run, busy } = useFarm();
  const [choice, set] = useState("");
  if (b.deal) return null;
  return (
    <details className="panel manage">
      <summary>
        Kelola panen <ChevronDown />
      </summary>
      {choice ? (
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault();
            run(choice, { confirm: b.id }, () => location.assign("/panen"));
          }}
        >
          <label className="check">
            <input type="checkbox" required />
            {choice === "delete"
              ? "Saya memahami semua tawaran dan aktivitas panen ini akan dihapus permanen."
              : "Saya ingin membatalkan panen dan semua drafnya. Catatan tetap bisa dibaca."}
          </label>
          <button className="btn" disabled={busy}>
            {choice === "delete" ? "Hapus permanen" : "Ya, batalkan panen"}
          </button>
          <button type="button" className="link" onClick={() => set("")}>
            Kembali
          </button>
        </form>
      ) : (
        <div className="row">
          {!b.cancelled && (
            <button className="link" onClick={() => set("cancel")}>
              Batalkan panen
            </button>
          )}
          <button className="link reject" onClick={() => set("delete")}>
            Hapus panen
          </button>
        </div>
      )}
    </details>
  );
}
