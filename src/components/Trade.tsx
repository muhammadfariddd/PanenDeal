"use client";
import { Comparison, Decline } from "./Comparison";
import { missingFields } from "@/lib/intake";
import { useState } from "react";
import {
  ArrowRight,
  ChevronDown,
  BadgeCheck,
  Pencil,
  Sparkles,
  Check,
  LockKeyhole,
  Send,
  ArrowUpRight,
  MessageCircle,
  Scale,
  NotebookPen,
  Info,
} from "lucide-react";
import {
  messageBody,
  maxCounterLength,
  counterIntro,
  lossValue,
  offerState,
  calc,
  rank,
  rp,
  idNumber,
  costs,
  costNames,
  empty,
  simulate,
  termsSchema,
  type Batch,
  type Terms,
  type Offer,
} from "@/lib/domain";
import { benchmarkGuide } from "@/lib/market";
import { PriceCard, TraceCard, Quote } from "./Review";
import { useFarm } from "./App";
import { Pande } from "./shared";

export function Details({ b, o }: { b: Batch; o: Terms }) {
  const c = calc(b.weight, o);
  return (
    <div className="detail">
      <div>
        <span>Harga tawaran</span>
        <b>{rp(o.price)}/kg</b>
      </div>
      <div>
        <span>Susut {idNumber(o.shrink)}%</span>
        <b>−{idNumber(c.loss)} kg</b>
      </div>
      {c.loss > 0 && (
        <div>
          <span>Nilai susut</span>
          <b>{rp(lossValue(b.weight, o))}</b>
        </div>
      )}
      <div>
        <span>Bobot dibayar</span>
        <b>{idNumber(c.paid)} kg</b>
      </div>
      <div>
        <span>Penerimaan kotor</span>
        <b>{rp(c.gross)}</b>
      </div>
      {costs.map((k) =>
        o[k] > 0 ? (
          <div key={k}>
            <span>{costNames[k]}</span>
            <b>−{rp(o[k])}</b>
          </div>
        ) : null,
      )}
      {!c.fee && (
        <div>
          <span>Biaya penjualan</span>
          <b>Rp0</b>
        </div>
      )}
      <div className="sum">
        <span>Hasil bersih</span>
        <strong>{rp(c.net)}</strong>
      </div>
      <div>
        <span>Per kg awal</span>
        <b>{rp(c.per)}</b>
      </div>
      {c.net <= 0 && (
        <p className="error">Biaya menyamai atau melebihi penerimaan kotor.</p>
      )}
    </div>
  );
}

export function Trading({ b, o }: { b: Batch; o: Offer }) {
  const { open, select, run, busy, ai } = useFarm();
  const list = rank(b);
  const [best, next] = list;
  const active = calc(b.weight, o);
  const gap = next ? best.net - next.net : 0;
  const other = list.find((t) => t.id !== o.id);
  const lead =
    gap > 0
      ? best.name + " unggul " + rp(gap)
      : next
        ? "Dua tawaran tertinggi setara"
        : b.offers.length === 1
          ? "Tawaran pertama tercatat"
          : "Satu tawaran aktif";
  return (
    <>
      <div className="insight">
        <Pande pose="recommending" />
        <div>
          <span className="kicker">Catatan Pande</span>
          <h2>{lead}</h2>
          <p>
            {!next
              ? "Tambahkan pengepul lain untuk membandingkan hasil bersih."
              : gap === 0
                ? "Periksa juga waktu pembayaran dan jadwal pengambilan."
                : best.price < next.price
                  ? "Harga per kg lebih rendah, tetapi total potongan lebih kecil daripada " +
                    next.name +
                    "."
                  : "Selisih dihitung setelah susut dan biaya terhadap " +
                    next.name +
                    "."}
          </p>
        </div>
      </div>
      <Comparison b={b} o={o} />
      <div className="split">
        <section className="stack">
          <div className="panel stack">
            <div>
              <h2>Bandingkan tawaran</h2>
              <p>Pilih pengepul untuk melihat rincian dan menawar.</p>
            </div>
            {list.map((t) => (
              <button
                key={t.id}
                className={"offer " + (t.id === o.id ? "chosen" : "")}
                disabled={busy}
                onClick={() => select(t.id)}
                aria-pressed={t.id === o.id}
              >
                <span className="bar">
                  <strong>{t.name}</strong>
                  {t.net === best.net && list.length > 1 && (
                    <span className="tag">
                      <BadgeCheck /> Bersih tertinggi
                    </span>
                  )}
                </span>
                <span className="bar">
                  <span>{rp(t.price)}/kg</span>
                  <strong className="money">{rp(t.net)}</strong>
                </span>
                <small>
                  Susut {idNumber(t.shrink)}% · Biaya {rp(t.fee)}
                  {(t.pending || t.sent) && (
                    <span className="statusLine">{offerState(b, t)}</span>
                  )}
                </small>
              </button>
            ))}
          </div>
          <section id="detail-offer" className="panel stack" key={o.id}>
            <div className="bar">
              <h3>Rincian {o.name}</h3>
              <button className="link" onClick={() => open("edit")}>
                <Pencil /> Ubah
              </button>
            </div>
            <Details b={b} o={o} />
            {o.sent && (
              <p>
                Tawar balik terakhir {rp(o.sent)}/kg.{" "}
                <button className="link" onClick={() => open("edit")}>
                  Catat balasan
                </button>
              </p>
            )}
            <button
              className="btn outline"
              onClick={() =>
                run("prepareLock", { offer: o.id }, () => open("lock"))
              }
              disabled={active.net <= 0 || busy}
            >
              <LockKeyhole /> Konfirmasi kesepakatan
            </button>
            <Decline b={b} o={o} />
          </section>
        </section>
        <section className="stack">
          <Scenario
            b={b}
            o={o}
            key={o.id + "-" + o.price + "-" + o.transport + "-" + other?.net}
            goal={other?.net}
          />
          <section className="panel stack">
            <div className="bar">
              <h3>Proses Pande</h3>
              <span className="tag">
                {o.trace
                  ? o.trace.mode === "Kalkulator lokal"
                    ? "Mode lokal"
                    : "Dianalisis Gemini"
                  : ai
                    ? "Gemini siap diuji"
                    : "Mode lokal"}
              </span>
            </div>
            <PriceCard b={b} o={o} />
            {o.trace && <TraceCard trace={o.trace} batch={b} />}
            <button
              className="link"
              disabled={busy}
              onClick={() => run("analyze", { offer: o.id })}
            >
              <Sparkles /> {busy ? "Menganalisis…" : "Analisis " + o.name}
            </button>
          </section>
        </section>
      </div>
    </>
  );
}
function Scenario({ b, o, goal }: { b: Batch; o: Offer; goal?: number }) {
  const { open } = useFarm();
  const [waive, setWaive] = useState(false);
  const [target, setTarget] = useState(goal && goal > 0 ? String(goal) : "");
  const valid =
    Number.isSafeInteger(Number(target)) &&
    Number(target) > 0 &&
    Number(target) <= 1e13;
  const scenario = waive ? { ...o, transport: 0 } : o;
  const result = simulate(b.weight, scenario, valid ? Number(target) : 0);
  const enough = valid && calc(b.weight, scenario).net >= Number(target);
  const { run, busy } = useFarm();
  return (
    <section className="panel stack">
      <div className="bar">
        <h2>Simulasi negosiasi</h2>
        <Scale />
      </div>
      <p>Berapa yang ingin kamu terima dari {o.name} setelah biaya?</p>
      <label>
        Target bersih (Rp)
        <input
          type="number"
          min={1}
          max={1e13}
          value={target}
          onChange={(e) => setTarget(e.target.value)}
          placeholder="Masukkan target"
        />
      </label>
      {goal && goal > 0 ? (
        <button className="link match" onClick={() => setTarget(String(goal))}>
          Samai alternatif · {rp(goal)}
        </button>
      ) : null}
      {o.transport > 0 && (
        <label className="check scenarioCheck">
          <input
            type="checkbox"
            checked={waive}
            onChange={(e) => setWaive(e.target.checked)}
          />
          Pengepul menanggung ongkir {rp(o.transport)}
        </label>
      )}
      {valid && result.proposed <= 1e7 ? (
        <div className="prediction">
          <small>
            {enough ? "Tawaran sudah mencapai target" : "Usulan harga per kg"}
          </small>
          <strong>{rp(result.proposed)}/kg</strong>
          <p>
            Estimasi bersih <b>{rp(result.net)}</b>
          </p>
          {!enough && (
            <small>
              Minimal {rp(result.minimum)}/kg, dibulatkan ke atas ke kelipatan
              Rp500.
            </small>
          )}
        </div>
      ) : (
        <p className="sub">
          {target
            ? "Periksa batas target dan harga maksimum Rp10.000.000/kg."
            : "Masukkan target untuk menghitung harga minimum."}
        </p>
      )}
      <button
        className="btn"
        disabled={busy || !valid || result.proposed > 1e7}
        onClick={() =>
          run("analyze", { offer: o.id, target: Number(target), waive }, () => {
            open("counter");
          })
        }
      >
        <MessageCircle /> {busy ? "Menghitung…" : "Siapkan tawar balik"}
      </button>
    </section>
  );
}
export function OfferForm({
  b,
  o,
  quick = false,
  fromDashboard = false,
}: {
  b: Batch;
  o?: Offer;
  quick?: boolean;
  fromDashboard?: boolean;
}) {
  const { select, run, notify, open, ai } = useFarm();
  const [chat, setChat] = useState(quick);
  const [flags, setFlags] = useState<string[]>([]);
  const [msg, setMsg] = useState("");
  const [mismatch, setMismatch] = useState(false);
  const [hint, setHint] = useState("");
  const [v, setV] = useState<Partial<Terms>>(
    o ? termsSchema.parse(o) : { ...empty, price: undefined },
  );
  const parsed = termsSchema.safeParse(v);
  const missing = missingFields(v);
  function field(k: Exclude<keyof Terms, "name">, title: string) {
    return (
      <label key={k}>
        {title}
        <input
          type="number"
          inputMode={k === "shrink" ? "decimal" : "numeric"}
          min={k === "price" ? 100 : 0}
          max={k === "shrink" ? 50 : k === "price" ? 1e7 : 1e9}
          step={k === "shrink" ? ".01" : 1}
          required
          value={v[k] ?? ""}
          placeholder={k === "price" ? "28000" : "Isi 0 jika nihil"}
          onFocus={(e) => e.target.select()}
          onChange={(e) =>
            setV({
              ...v,
              [k]: e.target.value === "" ? undefined : e.target.valueAsNumber,
            })
          }
        />
      </label>
    );
  }
  return (
    <div className="form">
      {!fromDashboard && <h2>{o ? "Perbarui tawaran" : "Tambah tawaran"}</h2>}
      <p>
        {b.crop} · {idNumber(b.weight)} kg untuk seluruh stok
      </p>
      {!o && (
        <div className="tabs">
          <button aria-pressed={!chat} onClick={() => setChat(false)}>
            <NotebookPen /> Formulir
          </button>
          <button aria-pressed={chat} onClick={() => setChat(true)}>
            <MessageCircle /> Dari pesan
          </button>
        </div>
      )}
      {chat ? (
        <>
          <label>
            Ceritakan tawaran pengepul
            <textarea
              rows={4}
              maxLength={1000}
              value={msg}
              onChange={(e) => setMsg(e.target.value)}
              placeholder="Pak Dedi nawar Rp28.000/kg, susut 5%, ongkir Rp350.000, karung Rp100.000."
            />
          </label>
          <button
            className="link"
            onClick={() =>
              setMsg(
                "Pak Dedi nawar Rp28.000/kg, susut 5%, ongkir Rp350.000, karung Rp100.000.",
              )
            }
          >
            Isi dengan contoh
          </button>
          <p className="sub">
            {ai
              ? "Teks dikirim ke Gemini untuk dibaca. Hindari data pribadi."
              : "Pembacaan lokal mengenali pola sederhana. Periksa semua kolom setelahnya."}
          </p>
          <button
            className="btn"
            disabled={msg.trim().length < 3}
            onClick={() =>
              run("extract", { text: msg, batch: b.id }, (r) => {
                setFlags(r.flags || []);
                setV(r.partial);
                setChat(false);
                setMismatch(r.weight != null && r.weight !== b.weight);
                setHint(
                  r.mode +
                    " · " +
                    (r.weight != null && r.weight !== b.weight
                      ? "Bobot pesan " +
                        idNumber(r.weight) +
                        " kg berbeda dari stok " +
                        idNumber(b.weight) +
                        " kg. Periksa kembali. "
                      : "") +
                    "Periksa angka yang terbaca. Isi 0 hanya jika tidak ada biaya.",
                );
              })
            }
          >
            <Sparkles /> Baca tawaran
          </button>
        </>
      ) : (
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault();
            if (parsed.success && !mismatch)
              run(
                "offer",
                { terms: parsed.data, offer: o?.id, batch: b.id },
                (r) => {
                  if (fromDashboard) {
                    location.assign("/panen/" + b.id + "?pilih=" + r.focus);
                    return;
                  }
                  select(r.focus);
                  open(null);
                  notify("Tawaran tersimpan dan dihitung ulang");
                },
              );
          }}
        >
          {hint && (
            <div className="intakeHint">
              <b>Hasil pembacaan Pande</b>
              <p>{hint}</p>
              {flags.map((flag) => (
                <p key={flag}>{flag}</p>
              ))}
              <p role="status">
                {missing.length
                  ? "Masih perlu diisi · " +
                    missing.map((m) => m.label).join(", ")
                  : "Semua isian wajib sudah terisi."}
              </p>
            </div>
          )}
          {mismatch && (
            <button
              type="button"
              className="link"
              onClick={() => setChat(true)}
            >
              Perbaiki bobot pada pesan
            </button>
          )}
          <label>
            Nama pengepul
            <input
              required
              maxLength={65}
              placeholder="Contoh: Pak Dedi"
              readOnly={!!o}
              value={v.name ?? ""}
              onChange={(e) => setV({ ...v, name: e.target.value })}
            />
          </label>
          <label>
            WhatsApp pengepul (opsional)
            <input
              type="tel"
              inputMode="tel"
              pattern="(\+62|62|0)8[0-9]{7,12}"
              placeholder="08xxxxxxxxxx"
              value={v.phone ?? ""}
              onChange={(e) => setV({ ...v, phone: e.target.value })}
            />
          </label>
          {v.phone && !/^(?:\+62|62|0)8\d{7,12}$/.test(v.phone) && (
            <p className="error">Gunakan format 08 atau +628 tanpa spasi.</p>
          )}
          {o?.sent && (
            <button
              type="button"
              className="link"
              onClick={() =>
                setV({
                  ...v,
                  price: o.sent,
                  transport: o.sentTransport ?? o.transport,
                })
              }
            >
              Gunakan harga draf {rp(o.sent)}/kg
            </button>
          )}
          <div className="two">
            {field("price", "Harga (Rp/kg)")}
            {field("shrink", "Susut (%)")}
          </div>
          <h3>Biaya yang kamu bayar (Rp)</h3>
          <div className="two">{costs.map((k) => field(k, costNames[k]))}</div>
          {parsed.success && (
            <div className="bar notice">
              Estimasi bersih{" "}
              <strong>{rp(calc(b.weight, parsed.data).net)}</strong>
            </div>
          )}
          <label className="check">
            <input type="checkbox" required />
            Saya sudah memeriksa bobot, susut, dan semua biaya.
          </label>
          <button className="btn" disabled={!parsed.success || mismatch}>
            Simpan &amp; analisis <ArrowRight />
          </button>
        </form>
      )}
    </div>
  );
}

export function Negotiation({
  b,
  o,
  stage,
}: {
  b: Batch;
  o: Offer;
  stage: "sent" | "counter" | "lock";
}) {
  const { run, open, notify, services, data } = useFarm();
  const p = o.pending;
  const draftPrice = p?.price,
    draftWaive = p?.waive ?? false;
  const external = !!data.hook;
  const destination = external
    ? services.webhook?.label
    : "Sistem uji PanenDeal";
  const c = calc(b.weight, o);
  const [price, setPrice] = useState(String(draftPrice || o.price));
  const n = Number(price);
  const valid = Number.isInteger(n) && n >= 100 && n <= 1e7;
  const [text, setText] = useState(
    p?.intro ||
      "Terima kasih atas tawarannya. Apakah harga berikut bisa disepakati?",
  );
  const proposed = { ...o, price: n, transport: draftWaive ? 0 : o.transport };
  const net = valid ? calc(b.weight, proposed).net : 0;
  const body = messageBody(text, b, proposed);
  const messageValid =
    counterIntro.safeParse(text).success && body.length <= maxCounterLength;
  const last = b.logs.find((l) => l.delivery && l.name === o.name);
  const guide = benchmarkGuide(
    p?.market ?? o.trace?.market,
    o.price,
    c.per,
    c.fee - (draftWaive ? o.transport : 0),
    b.weight,
  );
  const success = last?.delivery?.state === "done";
  const number = o.phone?.replace(/^0/, "62").replace(/^\+/, "") || "";
  if (stage === "sent")
    return (
      <div className="form center">
        <Pande pose={success ? "happy" : "thinking"} />
        <h2>
          {success
            ? external
              ? "Diterima webhook"
              : "Pengiriman uji berhasil"
            : "Pengiriman belum terkonfirmasi"}
        </h2>
        <span className={"tag " + (!success ? "gold" : "")}>
          {success && <Check />}
          {last?.status ? "HTTP " + last.status : "Tidak ada respons"} ·{" "}
          {destination}
        </span>
        <p>
          {external
            ? "Periksa penerimaan dengan pengepul."
            : "Pesan belum dikirim ke " + o.name + "."}{" "}
          Kamu dapat membuka draf WhatsApp dan memeriksanya sebelum mengirim.
        </p>
        <div className="notice">{last?.message}</div>
        {last && <Quote b={b} l={last} />}
        <a className="link" href="/pengaturan#inspektor">
          Lihat inspektor pengiriman <ArrowRight />
        </a>
        <a
          className="btn outline"
          href={
            "https://wa.me/" +
            number +
            "?text=" +
            encodeURIComponent(last?.message ?? "")
          }
          target="_blank"
          rel="noopener noreferrer"
        >
          Buka draf WhatsApp <ArrowUpRight />
        </a>
        <button className="btn" onClick={() => open("edit")}>
          Catat balasan <ArrowRight />
        </button>
        <button className="link" onClick={() => open(null)}>
          Kembali ke panen
        </button>
      </div>
    );
  const lock = stage === "lock";
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault();
        if (lock)
          run(
            "close",
            { offer: o.id, approved: true, price: o.price, proposalId: p?.id },
            () => {
              open(null);
              notify("Kesepakatan terkunci");
              window.scrollTo(0, 0);
            },
          );
        else if (valid && messageValid)
          run(
            "sandbox",
            {
              offer: o.id,
              approved: true,
              price: n,
              intro: text,
              waive: draftWaive,
              proposalId: p?.id,
              destination: data.hook || "internal",
            },
            () => open("sent"),
          );
      }}
    >
      <div className="row heading">
        <Pande pose="thinking" />
        <div>
          <span className="kicker">
            Persetujuan {lock ? "akhir" : "pengiriman"}
          </span>
          <h2>{lock ? "Kunci kesepakatan?" : "Tinjau tawar balik"}</h2>
        </div>
      </div>
      <h3>
        {o.name} · {b.crop}
      </h3>
      {lock ? (
        <>
          <Details b={b} o={o} />
          <p>Selisih dari tawaran awal {rp(c.net - o.first)}.</p>
          <p className="notice">
            <Info /> Catatan akan terkunci permanen. Tawaran lain untuk stok ini
            tidak bisa dipilih lagi.
          </p>
          <label className="check">
            <input required type="checkbox" />
            Pengepul telah menyetujui syarat di atas dan saya sudah memeriksa
            angka akhir.
          </label>
          <button className="btn">
            <LockKeyhole /> Konfirmasi &amp; kunci
          </button>
        </>
      ) : (
        <>
          <label>
            Harga tawar balik (Rp/kg)
            <input
              type="number"
              required
              min="100"
              max="10000000"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
            />
          </label>
          {guide && (
            <small>Patokan bawah berdasarkan acuan {rp(guide.floor)}/kg.</small>
          )}
          {p?.reasons?.length ? (
            <details className="why">
              <summary>
                Dasar usulan {rp(p.price)}/kg <ChevronDown />
              </summary>
              {p.reasons.map((reason) => (
                <p key={reason}>{reason}</p>
              ))}
            </details>
          ) : null}
          {valid && (
            <div>
              Estimasi bersih <b>{rp(net)}</b>
              <p className="sub">
                Selisih dari tawaran saat ini {rp(net - c.net)}
              </p>
              {p?.target && (
                <p
                  className={net < p.target ? "targetGap short" : "targetGap"}
                  role="status"
                >
                  {net === p.target
                    ? "Tepat sesuai target"
                    : net < p.target
                      ? "Kurang " + rp(p.target - net) + " dari target"
                      : "Lebih " + rp(net - p.target) + " dari target"}{" "}
                  {rp(p.target)}
                </p>
              )}
            </div>
          )}
          <label>
            Pesan pembuka
            <textarea
              required
              rows={2}
              minLength={10}
              maxLength={maxCounterLength}
              aria-describedby="message-length"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </label>
          <small
            id="message-length"
            className={messageValid ? "sub" : "targetGap short"}
            role="status"
          >
            {text.trim().length < 10
              ? "Pesan pembuka minimal 10 karakter."
              : body.length > maxCounterLength
                ? "Persingkat pesan sebanyak " +
                  (body.length - maxCounterLength) +
                  " karakter."
                : "Pesan lengkap " + body.length + " dari 1.500 karakter"}
          </small>
          <div className="notice">
            <b>Pratinjau pesan</b>
            <br />
            {valid ? body : "Periksa harga tawar balik."}
          </div>
          <p className="sub">
            {external
              ? "Kirim rincian di atas ke " +
                destination +
                " melalui webhook eksternal."
              : "Tujuan hanya sistem uji PanenDeal. Pesan tidak dikirim ke nomor pengepul."}
          </p>
          <button
            className="btn"
            disabled={
              !valid ||
              !messageValid ||
              net <= 0 ||
              (external && data.hook !== services.webhook?.key)
            }
          >
            <Send />{" "}
            {external ? "Setujui & kirim webhook" : "Setujui & kirim uji"}
          </button>
          <button
            type="button"
            className="link reject"
            onClick={() =>
              run("reject", { offer: o.id, proposalId: p?.id }, () => {
                open(null);
                notify("Draf ditolak. Tidak ada pengiriman.");
              })
            }
          >
            Tolak draf
          </button>
        </>
      )}
      {lock && (
        <button
          type="button"
          className="link reject"
          onClick={() => run("reject", { offer: o.id, proposalId: p?.id })}
        >
          Batalkan penguncian
        </button>
      )}
      <button
        type="button"
        className="link"
        disabled={!lock && (!valid || !messageValid)}
        onClick={() => {
          if (lock || !p || (p.price === n && p.intro === text.trim()))
            open(null);
          else
            run(
              "saveDraft",
              { offer: o.id, proposalId: p.id, price: n, intro: text },
              () => {
                open(null);
                notify("Perubahan draf tersimpan");
              },
            );
        }}
      >
        Tinjau nanti
      </button>
    </form>
  );
}
