"use client";
import { ArrowLeft, ArrowRight, FileDown, ChevronRight } from "lucide-react";
import { rp, day, crops } from "@/lib/domain";
import type { LedgerPage } from "@/lib/ledger";
import { Pande } from "./shared";

export function Ledger({ view: v }: { view: LedgerPage }) {
  const pages = Math.max(1, Math.ceil(v.total / 10));
  const link = (page: number) =>
    "/riwayat?" +
    new URLSearchParams({ page: String(page), crop: v.crop, result: v.result });
  return (
    <>
      <h1>Riwayat kesepakatan</h1>
      <form
        action="/riwayat"
        className="ledgerFilter"
        onChange={(e) => e.currentTarget.requestSubmit()}
      >
        <label>
          Komoditas
          <select name="crop" defaultValue={v.crop}>
            <option value="">Semua komoditas</option>
            {crops.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Hasil negosiasi
          <select name="result" defaultValue={v.result}>
            <option value="">Semua hasil</option>
            <option value="naik">Bersih naik</option>
            <option value="tetap">Bersih tetap</option>
            <option value="turun">Bersih turun</option>
          </select>
        </label>
      </form>
      {v.total > 0 && (
        <section className="panel stack ledgerStats">
          <div className="bar row">
            <div>
              <small>Total bersih · {v.total} transaksi</small>
              <h2>{rp(v.net)}</h2>
            </div>
            <div>
              <small>Selisih rata-rata per transaksi</small>
              <h2>{rp(Math.round(v.gain / v.total))}</h2>
            </div>
          </div>
          <p className="sub">
            Selisih dihitung dari tawaran pertama pengepul yang dipilih.
          </p>
        </section>
      )}
      {v.entries.map((l) => (
        <article key={l.id} className="panel stack ledgerItem">
          <div className="bar row">
            <div>
              <h3>{l.crop}</h3>
              <small>
                {l.collector} · {day(l.at)} · {l.ref}
              </small>
            </div>
            <div>
              <strong>{rp(l.net)}</strong>
              <small>Selisih {rp(l.gain)}</small>
            </div>
          </div>
          <div className="bar">
            <a className="link" href={"/api/nota/" + l.id}>
              <FileDown /> Unduh nota PDF
            </a>
            <a className="link" href={"/panen/" + l.id}>
              Lihat rincian <ChevronRight />
            </a>
          </div>
        </article>
      ))}
      {!v.entries.length && (
        <section className="panel empty">
          <Pande pose="idle" />
          <h3>
            {v.crop || v.result || v.page !== 1
              ? "Belum ada catatan yang cocok"
              : "Belum ada kesepakatan"}
          </h3>
          {v.crop || v.result || v.page !== 1 ? (
            <a href="/riwayat" className="link">
              Tampilkan semua
            </a>
          ) : (
            <p>Panen yang sudah dikunci akan muncul di sini.</p>
          )}
        </section>
      )}
      {pages > 1 && v.entries.length > 0 && (
        <div className="bar">
          {v.page > 1 ? (
            <a className="link" href={link(v.page - 1)}>
              <ArrowLeft /> Sebelumnya
            </a>
          ) : (
            <span />
          )}
          <small>
            {v.page} / {pages}
          </small>
          {v.page < pages ? (
            <a className="link" href={link(v.page + 1)}>
              Berikutnya <ArrowRight />
            </a>
          ) : (
            <span />
          )}
        </div>
      )}
    </>
  );
}
