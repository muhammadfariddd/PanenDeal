"use client";
import {
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  createContext,
  useContext,
  type ReactNode,
} from "react";
import {
  Home,
  History,
  Sprout,
  Settings,
  LogOut,
  X,
  MapPin,
  Plus,
  ArrowRight,
  ArrowLeft,
  ChevronRight,
  Wheat,
  Leaf,
  Scale,
  RotateCcw,
  Check,
  FileDown,
  CalendarDays,
  ClipboardList,
  LoaderCircle,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { AnalysisProgress } from "./AnalysisProgress";
import type { Progress } from "@/lib/progress";
import { Brand, Pande, request, useDisclosureEscape } from "./shared";
import {
  type Workspace,
  type Batch,
  type Offer,
  calc,
  closed,
  day,
  time,
  rp,
  idNumber,
  dateInput,
  crops,
  rank,
  offerState,
} from "@/lib/domain";
import { Rejected } from "./Comparison";
import { Ledger } from "./Ledger";
import type { LedgerPage } from "@/lib/ledger";
import {
  Province,
  PendingCard,
  TraceCard,
  PriceCard,
  Quote,
  Manage,
} from "./Review";
import { Trading, OfferForm, Negotiation, Details } from "./Trade";

const nav = [
  ["dashboard", "Beranda", Home],
  ["panen", "Panen", Sprout],
  ["riwayat", "Riwayat", History],
  ["pengaturan", "Pengaturan", Settings],
] as const;
type Modal =
  | "quick"
  | "quickNew"
  | "new"
  | "reset"
  | "edit"
  | "counter"
  | "lock"
  | "sent"
  | "logout"
  | "add";
type Services = {
  webhook?: { key: string; label: string };
  storage?: boolean;
  postgres?: boolean;
  market?: boolean;
};
type Context = {
  services: Services;
  data: Workspace;
  ai: boolean;
  localOnly: boolean;
  chooseLocal: (value: boolean) => void;
  busy: boolean;
  open: (type: Modal | null) => void;
  notify: (text: string) => void;
  run: (
    action: string,
    args?: object,
    callback?: (r: any) => void,
  ) => Promise<void>;
  select: (id: string) => void;
};
export const Farm = createContext<Context>({} as Context);
export function useFarm() {
  return useContext(Farm);
}
export default function App({
  section,
  batchId,
}: {
  section: string;
  batchId?: string;
}) {
  useDisclosureEscape();
  const [view, setView] = useState<LedgerPage>();
  const [data, setData] = useState<Workspace>();
  const [services, setServices] = useState<Services>({});
  const [ai, setAi] = useState(false);
  const [fromMessage, setFromMessage] = useState(false);
  const [selected, select] = useState("");
  const [error, fail] = useState("");
  const [toast, notify] = useState("");
  const [busy, wait] = useState(false);
  const [progress, setProgress] = useState<Progress>();
  const [localOnly, setLocalOnly] = useState(false);
  function chooseLocal(value: boolean) {
    try {
      sessionStorage.setItem("pd-local", value ? "1" : "0");
      setLocalOnly(value);
    } catch {
      fail("Izinkan penyimpanan sesi untuk mengubah pilihan ini.");
    }
  }
  const [modal, setModal] = useState<Modal | null>(null);
  const open = (m: Modal | null) => {
    if (m !== "add") setFromMessage(false);
    fail("");
    setModal(m);
  };
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    params.set("view", "history");
    request(undefined, {}, section === "riwayat" ? "?" + params : "")
      .then((r) => {
        setView(r.view);
        if (batchId) {
          const activeBatch = r.data.batches.find(
            (b: Batch) => b.id === batchId,
          );
          select(params.get("pilih") ?? "");
          if (
            activeBatch &&
            !activeBatch.deal &&
            !activeBatch.cancelled &&
            activeBatch.offers.length < 10 &&
            params.get("input") === "pesan"
          ) {
            setFromMessage(true);
            open("add");
          }
          if (params.has("pilih") || params.has("input"))
            window.history.replaceState(
              window.history.state,
              "",
              window.location.pathname,
            );
        }
        setData(r.data);
        setAi(r.ai);
        try {
          setLocalOnly(sessionStorage.getItem("pd-local") === "1");
        } catch {
          /* Storage may be disabled. */
        }
        setServices({
          webhook: r.webhook,
          storage: r.storage,
          postgres: r.postgres,
          market: r.market,
        });
      })
      .catch((e) => fail(e.message));
  }, [section, batchId]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => notify(""), 4400);
    return () => clearTimeout(t);
  }, [toast]);
  async function run(
    action: string,
    args: object = {},
    callback?: (r: any) => void,
  ) {
    if (busy) return;
    wait(true);
    fail("");
    try {
      const analysis = action === "offer" || action === "analyze";
      if (analysis)
        setProgress({
          mode: "preparing",
          plan: [],
          running: [],
          done: [],
          saving: false,
        });
      const r = await request(
        action,
        {
          batch: batchId,
          ...args,
          revision: data?.revision,
          ...((analysis || action === "extract") && { localOnly }),
        },
        "",
        analysis ? setProgress : undefined,
      );
      if (r.data) setData(r.data);
      if (callback) callback(r);
      else open(null);
      if (r.archive === "pending")
        notify(
          "Tersimpan. Arsip cloud belum tersedia, unduh PDF untuk mencoba lagi.",
        );
    } catch (e) {
      fail((e as Error).message || "Koneksi terputus. Coba lagi.");
    } finally {
      setProgress(undefined);
      wait(false);
    }
  }
  if (!data)
    return (
      <main className="loader">
        <Pande pose="thinking" />
        {error ? (
          <>
            <p>{error}</p>
            {section === "riwayat" ? (
              <a className="btn" href="/riwayat">
                Buka riwayat
              </a>
            ) : (
              <a className="btn" href="/login">
                Masuk kembali
              </a>
            )}
          </>
        ) : (
          <h2>Menyiapkan catatan panen…</h2>
        )}
      </main>
    );
  const batch = data.batches.find((b) => b.id === batchId);
  const offer =
    batch &&
    (batch.offers.find((o) => o.id === selected && !o.rejectedAt) ||
      rank(batch)[0]);
  const current = nav.find((n) => n[0] === section)!;
  const CurrentIcon = current[2];
  return (
    <Farm.Provider
      value={{
        data,
        ai: ai && !localOnly,
        localOnly,
        chooseLocal,
        services,
        busy,
        open,
        run,
        notify,
        select,
      }}
    >
      <div className="app">
        <a className="skipLink" href="#konten">
          Lewati ke konten utama
        </a>
        <aside className="side">
          <Brand />
          <div className="identity">
            <span className="avatar">{data.name[0].toUpperCase()}</span>
            <div>
              <strong>{data.name}</strong>
              <small>
                <MapPin />
                {data.city}
              </small>
            </div>
          </div>
          <nav aria-label="Navigasi aplikasi">
            {nav.map(([key, title, Icon]) => (
              <a
                key={key}
                className={section === key ? "active" : ""}
                href={"/" + key}
                aria-current={section === key ? "page" : undefined}
              >
                <Icon />
                {title}
              </a>
            ))}
          </nav>
          <button className="out" onClick={() => open("logout")}>
            <LogOut /> Keluar
          </button>
        </aside>
        <div className="workspace">
          <div className="worktop">
            <Brand />
            <div className="crumb">
              <CurrentIcon />
              {current[1]}
              {batch && (
                <>
                  <ChevronRight />
                  Rincian panen
                </>
              )}
            </div>
            <div className="row">
              {data.demo && <span className="tag gold">Mode demo</span>}
              <a className="avatar" href="/pengaturan" aria-label="Profil">
                {data.name[0].toUpperCase()}
              </a>
            </div>
          </div>
          <main className="main" id="konten" tabIndex={-1}>
            {error && !modal && (
              <div className="bar error" role="alert">
                {error}
                <button onClick={() => location.reload()}>Muat ulang</button>
              </div>
            )}
            {batchId ? (
              batch ? (
                <BatchView b={batch} o={offer} />
              ) : (
                <div className="panel">
                  <h2>Panen tidak ditemukan</h2>
                  <a href="/panen" className="link">
                    Kembali ke daftar
                  </a>
                </div>
              )
            ) : section === "dashboard" ? (
              <Dashboard />
            ) : section === "pengaturan" ? (
              <SettingsView />
            ) : view ? (
              <Ledger view={view} />
            ) : (
              <List />
            )}
          </main>
        </div>
        {modal && (
          <Dialog key={modal} error={error}>
            {modal === "quick" ? (
              <QuickOffer />
            ) : modal === "new" || modal === "quickNew" ? (
              <NewBatch quick={modal === "quickNew"} />
            ) : modal === "reset" || modal === "logout" ? (
              <Confirm reset={modal === "reset"} />
            ) : (
              batch &&
              (modal === "add" || modal === "edit" ? (
                <OfferForm
                  b={batch}
                  quick={fromMessage}
                  o={modal === "edit" ? offer : undefined}
                />
              ) : (
                offer && <Negotiation b={batch} o={offer} stage={modal} />
              ))
            )}
          </Dialog>
        )}
        {progress && <AnalysisProgress progress={progress} />}
        {toast && (
          <button role="status" className="toast" onClick={() => notify("")}>
            <Check />
            {toast}
            <X />
          </button>
        )}
      </div>
    </Farm.Provider>
  );
}
function Dialog({ children, error }: { children: ReactNode; error: string }) {
  const { open, busy } = useFarm();
  const d = useRef<HTMLDialogElement>(null);
  // Close before React detaches the node so the browser restores focus.
  useLayoutEffect(() => {
    const el = d.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={d}
      aria-labelledby="dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) open(null);
      }}
    >
      <div className="modal">
        <button
          className="icon close"
          disabled={busy}
          aria-label="Tutup"
          onClick={() => open(null)}
        >
          <X />
        </button>
        {children}
        {busy && (
          <div role="status" className="overlay">
            <Pande pose="thinking" />
            <b>
              <LoaderCircle className="spin" /> Sebentar, ya…
            </b>
          </div>
        )}
        {error && (
          <div role="alert" className="error modalError">
            {error}{" "}
            {error.includes("ulang") && (
              <button onClick={() => location.reload()}>Muat ulang</button>
            )}
          </div>
        )}
      </div>
    </dialog>
  );
}
function Confirm({ reset }: { reset: boolean }) {
  const { run, open } = useFarm();
  return (
    <div className="form">
      <h2 id="dialog-title">
        {reset ? "Atur ulang demo?" : "Keluar dari PanenDeal?"}
      </h2>
      <p>
        {reset
          ? "Perubahan pada sesi demo ini akan diganti dengan contoh awal. Sesi pengguna lain tetap aman."
          : "Pastikan kamu sudah menyimpan semua perubahan. Sesi demo tidak bisa dibuka kembali setelah keluar."}
      </p>
      <button
        className="btn"
        onClick={() =>
          run(reset ? "reset" : "logout", {}, () =>
            location.assign(reset ? "/dashboard" : "/"),
          )
        }
      >
        {reset ? "Atur ulang" : "Ya, keluar"}
      </button>
      <button className="link" onClick={() => open(null)}>
        Batal
      </button>
    </div>
  );
}
function QuickOffer() {
  const { data, open } = useFarm();
  const choices = data.batches.filter(
    (b) => !b.deal && !b.cancelled && b.offers.length < 10,
  );
  const [choice, set] = useState(choices[0]?.id);
  const selected = choices.find((b) => b.id === choice);
  return (
    <div className="form">
      <h2 id="dialog-title">Analisis cepat</h2>
      <label>
        Panen aktif
        <select value={choice} onChange={(e) => set(e.target.value)}>
          {choices.map((b) => (
            <option key={b.id} value={b.id}>
              {b.crop} · {idNumber(b.weight)} kg · {day(b.date)} · {b.city}{" "}
              {b.grade}
            </option>
          ))}
        </select>
      </label>
      <button className="link" onClick={() => open("quickNew")}>
        <Plus /> Gunakan panen baru
      </button>
      {selected && (
        <OfferForm key={selected.id} b={selected} quick fromDashboard />
      )}
    </div>
  );
}
function NewBatch({ quick = false }: { quick?: boolean }) {
  const { data, run } = useFarm();
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.currentTarget));
        run("create", { ...f, weight: Number(f.weight) }, (r) =>
          location.assign("/panen/" + r.focus + (quick ? "?input=pesan" : "")),
        );
      }}
    >
      <h2 id="dialog-title">Catat panen baru</h2>
      <p>Bandingkan tawaran untuk seluruh stok dengan mutu yang sama.</p>
      <label>
        Komoditas
        <select name="crop">
          {crops.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <div className="two">
        <label>
          Bobot awal (kg)
          <input
            name="weight"
            required
            type="number"
            step=".01"
            placeholder="1200"
            min="1"
            max="1000000"
          />
        </label>
        <label>
          Tanggal panen
          <input name="date" type="date" defaultValue={dateInput()} required />
        </label>
      </div>
      <label>
        Kota / kabupaten
        <input name="city" defaultValue={data.city} required maxLength={65} />
      </label>
      <Province value={data.province} />
      <label>
        Mutu (opsional)
        <input name="grade" maxLength={45} placeholder="Contoh: Grade A" />
      </label>
      <button className="btn">
        {quick ? "Lanjut ke tawaran" : "Simpan panen"} <ArrowRight />
      </button>
    </form>
  );
}
function Add() {
  const { open } = useFarm();
  return (
    <button className="btn" onClick={() => open("new")}>
      <Plus /> Catat Panen
    </button>
  );
}
function Dashboard() {
  const { data, open } = useFarm();
  const active = data.batches.filter((b) => !b.deal && !b.cancelled),
    done = data.batches.filter((b) => b.deal);
  const net = done.reduce((s, b) => s + calc(b.weight, closed(b)!).net, 0);
  return (
    <>
      <div className="welcome">
        <div>
          <h1>Halo, {data.name.split(" ")[0]}!</h1>
          <p>
            {active.length
              ? "Yuk, cek tawaran untuk panenmu hari ini."
              : "Siap menghitung hasil panen bersama Pande?"}
          </p>
          <div className="quickActions">
            <button
              className="btn"
              onClick={() =>
                open(
                  active.some((b) => b.offers.length < 10)
                    ? "quick"
                    : "quickNew",
                )
              }
            >
              <Sparkles />
              Analisis cepat
            </button>
            <Add />
          </div>
        </div>
        <Pande pose="welcoming" />
      </div>
      <PendingCard batches={active} />
      <section className="metrics">
        {[
          { title: "Panen aktif", num: active.length, Icon: Sprout },
          {
            title: "Tawaran aktif",
            num: active.reduce((s, b) => s + rank(b).length, 0),
            Icon: Scale,
          },
          { title: "Bersih tercatat", num: rp(net), Icon: ClipboardList },
          {
            title: "Selisih negosiasi",
            num: rp(
              done.reduce(
                (s, b) => s + calc(b.weight, closed(b)!).net - closed(b)!.first,
                0,
              ),
            ),
            Icon: History,
          },
        ].map(({ title, num, Icon }) => (
          <div className="panel" key={title}>
            <span className="tile">
              <Icon />
            </span>
            <div>
              <small>{title}</small>
              <strong>{num}</strong>
            </div>
          </div>
        ))}
      </section>
      <div className="bar">
        <h2>Panen aktif</h2>
        <a className="link" href="/panen">
          Lihat semua <ArrowRight />
        </a>
      </div>
      {active.length ? (
        active.slice(0, 3).map((b) => <BatchLink key={b.id} b={b} />)
      ) : (
        <Empty />
      )}
      {done.length > 0 && (
        <>
          <div className="bar">
            <h2>Kesepakatan terakhir</h2>
            <a className="link" href="/riwayat">
              Riwayat <ArrowRight />
            </a>
          </div>
          <BatchLink b={done.sort((a, b) => b.deal!.at - a.deal!.at)[0]} />
        </>
      )}
    </>
  );
}
function BatchLink({ b }: { b: Batch }) {
  const o = closed(b) || rank(b)[0];
  return (
    <a className="panel batchlink" href={"/panen/" + b.id}>
      <div className="row">
        <span className={"tile " + (b.deal ? "gold" : "")}>
          {b.crop.includes("Gabah") ? <Wheat /> : <Leaf />}
        </span>
        <div>
          <h3>{b.crop}</h3>
          <small>
            {idNumber(b.weight)} kg · {day(b.date)} ·{" "}
            {b.cancelled
              ? "Dibatalkan"
              : b.deal
                ? "Selesai"
                : rank(b).length + " tawaran aktif"}
          </small>
        </div>
      </div>
      <div className="value">
        {o ? (
          <>
            <small>{b.deal ? "Bersih tercatat" : "Bersih tertinggi"}</small>
            <strong>{rp(calc(b.weight, o).net)}</strong>
          </>
        ) : (
          <b className="link">
            {b.offers.length ? "Lihat rincian" : "Tambah tawaran"}
          </b>
        )}
      </div>
      <ChevronRight />
    </a>
  );
}
function Empty({ history = false }: { history?: boolean }) {
  return (
    <div className="panel empty">
      <Pande pose="idle" />
      <h3>{history ? "Belum ada kesepakatan" : "Belum ada panen aktif"}</h3>
      <p>
        {history
          ? "Panen yang sudah dikunci akan muncul di sini."
          : "Mulai dengan mencatat panenmu."}
      </p>
    </div>
  );
}
function List() {
  const { data } = useFarm();
  const [filter, set] = useState("Semua");
  const [count, more] = useState(10);
  const [find, q] = useState("");
  const list = data.batches.filter(
    (b) =>
      (filter === "Semua" ||
        filter ===
          (b.cancelled ? "Dibatalkan" : b.deal ? "Selesai" : "Aktif")) &&
      b.crop.toLowerCase().includes(find.trim().toLowerCase()),
  );
  return (
    <>
      <div className="bar">
        <h1>Panen saya</h1>
        <Add />
      </div>

      <div className="bar filter">
        <input
          type="search"
          placeholder="Cari komoditas"
          aria-label="Cari komoditas"
          value={find}
          onChange={(e) => q(e.target.value)}
        />
        {
          <select
            value={filter}
            aria-label="Status"
            onChange={(e) => set(e.target.value)}
          >
            <option>Semua</option>
            <option>Aktif</option>
            <option>Selesai</option>
            <option>Dibatalkan</option>
          </select>
        }
      </div>
      {!list.length ? (
        find || filter !== "Semua" ? (
          <p>Belum ada panen yang cocok.</p>
        ) : (
          <Empty />
        )
      ) : (
        list.slice(0, count).map((b) => <BatchLink b={b} key={b.id} />)
      )}
      {list.length > count && (
        <button className="link" onClick={() => more(count + 10)}>
          Tampilkan lebih banyak
        </button>
      )}
    </>
  );
}
function SettingsView() {
  const {
    data,
    run,
    notify,
    open,
    ai,
    busy,
    services,
    localOnly,
    chooseLocal,
  } = useFarm();
  return (
    <>
      <h1>Pengaturan</h1>
      <div className="split">
        <form
          className="panel form"
          onSubmit={(e) => {
            e.preventDefault();
            run(
              "profile",
              Object.fromEntries(new FormData(e.currentTarget)),
              () => notify("Profil disimpan"),
            );
          }}
        >
          <h2>Profil petani</h2>
          <label>
            Nama lengkap
            <input
              defaultValue={data.name}
              name="name"
              required
              maxLength={65}
            />
          </label>
          <label>
            Kota / kabupaten
            <input
              defaultValue={data.city}
              name="city"
              required
              maxLength={65}
            />
          </label>
          <Province value={data.province} />
          <label>
            WhatsApp petani (opsional)
            <input
              type="tel"
              name="phone"
              placeholder="08xxxxxxxxxx"
              pattern="(\+62|62|0)8[0-9]{7,12}"
              defaultValue={data.phone}
            />
          </label>
          <label>
            Tujuan pengiriman
            <select name="hook" defaultValue={data.hook || ""}>
              <option value="">Sistem uji PanenDeal</option>
              {services.webhook && (
                <option value={services.webhook.key}>
                  {services.webhook.label}
                </option>
              )}
            </select>
          </label>
          <p className="sub">
            Perubahan tujuan membatalkan draf yang tertunda.{" "}
            {data.demo
              ? "Demo dibatasi ke sistem uji."
              : "Hanya tujuan yang disiapkan pengelola server yang tersedia."}
          </p>
          <button className="btn" disabled={busy}>
            Simpan perubahan
          </button>
        </form>
        <section className="panel form">
          <h2>Sesi dan layanan</h2>
          <div className="serviceList">
            {[
              ["Data", services.postgres ? "PostgreSQL" : "SQLite lokal"],
              [
                "Harga Bapanas",
                services.market
                  ? "Harga harian dan arsip"
                  : "Arsip provinsi dan nasional",
              ],
              [
                "Nota PDF",
                services.storage
                  ? "Arsip privat diatur"
                  : "Dibuat saat diunduh",
              ],
            ].map(([key, v]) => (
              <div key={key} className="bar">
                <b>{key}</b>
                <small>{v}</small>
              </div>
            ))}
          </div>
          <label className="check">
            <input
              type="checkbox"
              checked={localOnly}
              onChange={(e) => chooseLocal(e.currentTarget.checked)}
            />
            Gunakan mode lokal tanpa Gemini di tab ini
          </label>
          <p>
            {localOnly
              ? "Pande membaca dan menghitung di server PanenDeal tanpa mengirim tawaran ke Gemini. Harga Bapanas tetap diperiksa."
              : ai
                ? "Gemini dikonfigurasi. Lihat hasil tiap analisis di detail proses."
                : "Kalkulator lokal aktif. Gemini belum diatur di server."}
          </p>
          {data.demo && (
            <>
              <p>
                Data contoh hanya untuk sesi demo ini. Sesi berlaku maksimal 24
                jam.
              </p>
              <button className="btn outline" onClick={() => open("reset")}>
                <RotateCcw /> Atur ulang demo
              </button>
            </>
          )}
          <button className="link" onClick={() => open("logout")}>
            <LogOut /> Keluar
          </button>
        </section>
      </div>
      <section className="panel form">
        <h2 id="inspektor">Inspektor pengiriman</h2>
        <p>Hingga 50 permintaan terbaru untuk akun ini.</p>
        {data.batches
          .flatMap((b) =>
            b.logs.filter((l) => l.delivery || l.status).map((l) => ({ b, l })),
          )
          .sort((a, b) => b.l.time - a.l.time)
          .slice(0, 50)
          .map(({ b, l }) => (
            <details key={l.id}>
              <summary>
                {l.name} · {rp(l.price)} ·{" "}
                {l.status ? "HTTP " + l.status : "Belum terkonfirmasi"}
                <ChevronRight />
              </summary>
              <p>
                {b.crop} · {day(l.time)} {time(l.time)} WIB ·{" "}
                {l.delivery?.destination || "Sistem uji"}
              </p>
              <p>{l.message}</p>
              <pre>
                {JSON.stringify(
                  {
                    id: l.id,
                    headers: {
                      "Content-Type": "application/json",
                      "Idempotency-Key": l.id,
                    },
                    percobaan: l.delivery?.attempts,
                    hasil: l.delivery?.state,
                    payload: l.delivery?.event,
                  },
                  null,
                  2,
                )}
              </pre>
            </details>
          ))}
      </section>
    </>
  );
}
function BatchView({ b, o }: { b: Batch; o?: Offer }) {
  const { open } = useFarm();
  const done = closed(b);
  return (
    <>
      <a className="link back" href={done ? "/riwayat" : "/panen"}>
        <ArrowLeft /> {done ? "Riwayat" : "Panen saya"}
      </a>
      <div className="bar title">
        <div>
          <h1>{b.crop}</h1>
          <div className="row meta">
            <b>{idNumber(b.weight)} kg</b>
            <span>
              <MapPin /> {b.city}
            </span>
            <span>
              <CalendarDays /> {day(b.date)}
            </span>
            {b.grade}
          </div>
        </div>
        {!done && !b.cancelled && b.offers.length < 10 && (
          <button className="btn" onClick={() => open("add")}>
            <Plus /> Tambah Tawaran
          </button>
        )}
      </div>
      <PendingCard batches={[b]} inside />
      {b.cancelled ? (
        <div className="panel stack">
          <h2>Panen dibatalkan</h2>
          {b.offers.map((x) => (
            <div key={x.id}>
              {x.name} · {rp(x.price)}/kg
            </div>
          ))}
        </div>
      ) : done ? (
        <section className="panel final">
          <div className="row">
            <Pande pose="happy" />
            <div>
              <span className="tag">
                <ShieldCheck /> Terkunci
              </span>
              <h2>Sepakat dengan {done.name}</h2>
              <p>
                {b.deal?.ref} · {day(b.deal!.at)}
              </p>
            </div>
          </div>
          <Details b={b} o={done} />
          {b.offers
            .filter((x) => x.id !== done.id)
            .map((x) => (
              <p key={x.id}>
                {offerState(b, x)} · {x.name} · {rp(x.price)}/kg
              </p>
            ))}
          {b.deal?.market && <PriceCard b={b} o={done} />}
          <a className="btn" href={"/api/nota/" + b.id}>
            <FileDown /> Unduh nota PDF
          </a>
          <p>
            Catatan berdasarkan konfirmasi petani. Pembayaran dilakukan di luar
            PanenDeal.
          </p>
        </section>
      ) : o ? (
        <Trading b={b} o={o} />
      ) : (
        <div className="panel empty">
          <Pande pose="thinking" />
          <h2>
            {b.offers.length
              ? "Semua tawaran sudah ditolak"
              : "Berapa tawaran pertamamu?"}
          </h2>
          <p>Masukkan harga, susut, dan biaya yang kamu tanggung.</p>
          {b.offers.length < 10 && (
            <button className="btn outline" onClick={() => open("add")}>
              {b.offers.length ? "Catat tawaran baru" : "Catat tawaran pertama"}
            </button>
          )}
        </div>
      )}
      <Rejected b={b} />
      <Manage b={b} />
      {b.logs.length > 0 && (
        <section className="panel journal">
          <h3>Aktivitas panen</h3>
          {b.logs.map((l) => (
            <div key={l.id}>
              <strong>
                {l.action} · {l.name}
              </strong>
              <p>
                {rp(l.price)}/kg · {day(l.time)} {time(l.time)} WIB{" "}
                {l.status ? " · HTTP " + l.status : ""}
              </p>
              {l.message && <p>{l.message}</p>}
              <Quote b={b} l={l} />
              {l.trace && (
                <details>
                  <summary>
                    Lihat proses Pande <ChevronRight />
                  </summary>
                  <TraceCard trace={l.trace} batch={b} />
                </details>
              )}
              {l.proposalId && (
                <small>
                  Persetujuan {l.proposalId.slice(0, 8)}{" "}
                  {l.actor ? "· " + l.actor : ""}
                </small>
              )}
              {l.before &&
                l.action !== "Tawaran ditolak" &&
                l.action !== "Tawaran diaktifkan kembali" && (
                  <small>
                    Sebelumnya {rp(l.before.price)}/kg · bersih{" "}
                    {rp(calc(b.weight, l.before).net)}
                  </small>
                )}
            </div>
          ))}
        </section>
      )}
    </>
  );
}
