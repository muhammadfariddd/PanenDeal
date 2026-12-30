"use client";
import { useState } from "react";
import {
  ArrowUpRight,
  ChevronDown,
  ChartNoAxesCombined,
  FileDown,
  Hourglass,
  CheckCircle2,
} from "lucide-react";
import {
  type Batch,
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
  archive,
  benchmarkGuide,
  marketVerdict,
  period,
  priceSource,
} from "@/lib/market";
import { useFarm } from "./App";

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
  const m = b.deal?.market ?? o.trace?.market ?? archive(b.crop);
  const c = calc(b.weight, o),
    verdict = marketVerdict(m, c.per);
  const guide = !b.deal && benchmarkGuide(m, o.price, c.per, c.fee, b.weight);
  return (
    <div className="priceReference">
      <div className="bar">
        <b>
          <ChartNoAxesCombined /> Harga produsen
        </b>
        <a href={m.reference} target="_blank" rel="noreferrer" className="link">
          Bapanas <ArrowUpRight />
        </a>
      </div>
      <strong>{rp(m.price)}/kg</strong>
      {guide && (
        <p>
          Patokan bawah {rp(guide.floor)}/kg · Usulan menurut acuan{" "}
          {rp(guide.suggested)}/kg. Cek juga target bersih setelah susut.
        </p>
      )}
      <small>
        {priceSource(m)} · {period(m)}
        {b.crop === "Gabah Kering Giling" ? " · Penggilingan" : ""}
      </small>
      {verdict ? (
        <p>
          {verdict.label} · Selisih bersih {verdict.gap.toLocaleString("id-ID")}
          % dari acuan. Ambang ditetapkan PanenDeal.
        </p>
      ) : (
        <p>
          {m.source === "archive"
            ? "Data historis nasional. "
            : "Periode, mutu atau dasar biaya belum sebanding. "}
          Peringkat hanya memakai tawaran panen ini.
        </p>
      )}
    </div>
  );
}
const names: Record<string, string> = {
  calculate_net_income: "Hitung hasil bersih",
  get_bapanas_producer_price: "Periksa acuan Bapanas",
  compare_offers: "Bandingkan tawaran",
  simulate_counter: "Uji harga dan biaya",
  create_negotiation_proposal: "Siapkan usulan",
  get_farmer_history: "Lihat transaksi sebelumnya",
};
export function TraceCard({ trace }: { trace: Trace }) {
  return (
    <div className="audit">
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
      <details>
        <summary>
          Detail teknis agen <ChevronDown />
        </summary>
        <small>
          {trace.mode} · {trace.ms} ms
          {trace.modelCalls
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
