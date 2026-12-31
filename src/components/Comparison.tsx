"use client";
import { useState } from "react";
import {
  ArrowDown,
  Check,
  ChevronDown,
  Columns2,
  RotateCcw,
  CircleX,
} from "lucide-react";
import {
  type Batch,
  type Offer,
  rank,
  rp,
  costNames,
  costs,
  idNumber,
  lossValue,
  offerState,
  calc,
  day,
} from "@/lib/domain";
import { marketVerdict } from "@/lib/market";
import { useFarm } from "./App";

type Row = ReturnType<typeof rank>[number];

export function Comparison({ b, o }: { b: Batch; o: Offer }) {
  const { select, busy } = useFarm();
  const [shown, show] = useState(false);
  const list = rank(b);
  if (list.length < 2) return null;
  const best = list[0];
  const rows: [string, (t: Row) => string][] = [
    ["Harga / kg", (t) => rp(t.price)],
    ["Susut", (t) => idNumber(t.loss) + " kg · " + idNumber(t.shrink) + "%"],
    ["Nilai susut", (t) => rp(lossValue(b.weight, t))],
    ["Dibayar", (t) => idNumber(t.paid) + " kg"],
    ["Hasil kotor", (t) => rp(t.gross)],
    ...costs
      .filter((k) => list.some((t) => t[k]))
      .map((k): [string, (t: Row) => string] => [
        costNames[k],
        (t) => rp(t[k]),
      ]),
    ["Total biaya", (t) => rp(t.fee)],
    ["Bersih / kg awal", (t) => rp(t.per)],
    ["Hasil bersih", (t) => rp(t.net)],
    [
      "Selisih",
      (t) => (t.net === best.net ? "Tertinggi" : rp(t.net - best.net)),
    ],
    [
      "Acuan pasar",
      (t) =>
        (t.trace?.market && marketVerdict(t.trace.market, t.per)?.label) ||
        "Belum sebanding",
    ],
  ];
  return (
    <section className={"comparePanel" + (shown ? " expanded" : "")}>
      <button
        className="compareToggle"
        aria-expanded={shown}
        aria-controls="matrix"
        onClick={() => show(!shown)}
      >
        <Columns2 /> Bandingkan rincian ({list.length}) <ChevronDown />
      </button>
      <div id="matrix" hidden={!shown}>
        {shown && (
          <>
            <p className="sub">
              Urutan berdasarkan hasil bersih. Nilai susut sudah diperhitungkan
              dalam bobot yang dibayar.{" "}
              {list.length > 2 && "Geser tabel untuk melihat semua tawaran."}
            </p>
            <div
              className="matrixWrap"
              role="region"
              tabIndex={0}
              aria-label="Perbandingan semua pengepul"
            >
              <table className="matrix">
                <thead>
                  <tr>
                    <th scope="col">Rincian</th>
                    {list.map((t) => (
                      <th scope="col" key={t.id}>
                        <span>{t.name}</span>
                        <small>{offerState(b, t)}</small>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map(([label, read]) => (
                    <tr
                      key={label}
                      className={label === "Hasil bersih" ? "total" : ""}
                    >
                      <th scope="row">{label}</th>
                      {list.map((t) => (
                        <td key={t.id}>{read(t)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <th scope="row">Rincian</th>
                    {list.map((t) => (
                      <td key={t.id}>
                        <button
                          className="link"
                          disabled={busy}
                          aria-label={
                            (o.id === t.id ? "Dipilih " : "Pilih ") + t.name
                          }
                          aria-pressed={o.id === t.id}
                          onClick={() => {
                            select(t.id);
                            document
                              .getElementById("detail-offer")
                              ?.scrollIntoView({ block: "start" });
                          }}
                        >
                          {o.id === t.id ? (
                            <>
                              <Check />
                              Dipilih
                            </>
                          ) : (
                            <>
                              Pilih <ArrowDown />
                            </>
                          )}
                        </button>
                      </td>
                    ))}
                  </tr>
                </tfoot>
              </table>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

export function Decline({ b, o }: { b: Batch; o: Offer }) {
  const [ask, set] = useState(false);
  const { run, busy, select, notify } = useFarm();
  if (!ask)
    return (
      <button className="link reject" disabled={busy} onClick={() => set(true)}>
        <CircleX /> Tolak tawaran
      </button>
    );
  return (
    <div className="notice stack" role="group" aria-label="Tolak tawaran">
      <b>Tolak tawaran {o.name}?</b>
      <p>
        Tawaran ini keluar dari peringkat. Kamu bisa mengaktifkannya lagi.{" "}
        {b.offers.some((x) => x.pending)
          ? "Semua persetujuan tertunda untuk panen ini akan dibatalkan."
          : ""}
      </p>
      <div className="row">
        <button
          className="link reject"
          disabled={busy}
          onClick={() =>
            run("declineOffer", { offer: o.id, confirm: o.id }, () => {
              select("");
              notify("Tawaran " + o.name + " ditolak");
            })
          }
        >
          Ya, tolak tawaran
        </button>
        <button className="link" onClick={() => set(false)}>
          Batal
        </button>
      </div>
    </div>
  );
}

export function Rejected({ b }: { b: Batch }) {
  const { run, busy, select, notify } = useFarm();
  const list = b.offers.filter((o) => o.rejectedAt);
  if (b.deal || b.cancelled || !list.length) return null;
  return (
    <section className="panel stack declined">
      <h3>Tawaran ditolak ({list.length})</h3>
      {b.offers.some((o) => o.pending) && (
        <p className="notice">
          Mengaktifkan tawaran akan membatalkan semua persetujuan tertunda untuk
          panen ini.
        </p>
      )}
      {list.map((o) => (
        <div key={o.id} className="bar row">
          <div>
            <b>{o.name}</b>
            <p className="sub">
              {day(o.rejectedAt!)} · Bersih {rp(calc(b.weight, o).net)}
            </p>
          </div>
          <button
            className="link"
            disabled={busy}
            onClick={() =>
              run("restoreOffer", { offer: o.id, confirm: o.id }, () => {
                select(o.id);
                notify("Tawaran aktif kembali");
              })
            }
          >
            <RotateCcw />
            Aktifkan kembali
          </button>
        </div>
      ))}
    </section>
  );
}
