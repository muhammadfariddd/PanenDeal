"use client";
import { useEffect, useRef, useState } from "react";
import { Mic, Square, Volume2, X, Sparkles } from "lucide-react";
import { type Batch, type Offer, calc, rank } from "@/lib/domain";

interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onstart: () => void;
  onresult: (event: { results: SpeechRecognitionResultList }) => void;
  onerror: (event: { error: string }) => void;
  onend: () => void;
}

function voiceInput() {
  const browser = window as Window & {
    SpeechRecognition?: new () => Recognition;
    webkitSpeechRecognition?: new () => Recognition;
  };
  return browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
}

const problems: Record<string, string> = {
  "not-allowed":
    "Izin mikrofon belum diberikan. Izinkan lewat pengaturan situs atau ketik tawaran.",
  "service-not-allowed":
    "Layanan dikte diblokir peramban. Ketik tawaran di kolom pesan.",
  "audio-capture": "Mikrofon tidak tersedia. Cek perangkat atau ketik tawaran.",
  "no-speech": "Suara belum terdengar. Coba lagi atau ketik tawaran.",
  "language-not-supported":
    "Dikte bahasa Indonesia belum tersedia di perangkat ini.",
  network: "Dikte perlu koneksi yang stabil. Coba lagi atau ketik tawaran.",
};
const limit = 1000;

export function MessageInput({
  value,
  change,
  ai,
  busy,
  read,
}: {
  value: string;
  change: (text: string) => void;
  ai: boolean;
  busy: boolean;
  read: () => void;
}) {
  const session = useRef<Recognition | null>(null);
  const [supported, setSupported] = useState(false);
  const [phase, setPhase] = useState<
    "idle" | "starting" | "listening" | "stopping"
  >("idle");
  const [notice, setNotice] = useState("");
  const active = phase !== "idle";
  function cancel() {
    const current = session.current;
    if (!current) return;
    session.current = null;
    current.abort();
    setPhase("idle");
    setNotice("Dikte dibatalkan. Teks awal tetap tersimpan di kolom.");
  }
  useEffect(() => {
    setSupported(!!voiceInput());
    const hide = () => {
      if (document.hidden) cancel();
    };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", cancel);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", cancel);
      const current = session.current;
      session.current = null;
      current?.abort();
    };
  }, []);
  useEffect(() => {
    if (!active) return;
    const timer = window.setTimeout(
      () => {
        cancel();
        setNotice("Waktu dikte habis. Coba lagi dengan kalimat pendek.");
      },
      phase === "stopping" ? 8000 : 45000,
    );
    return () => window.clearTimeout(timer);
  }, [active, phase]);
  function dictate() {
    if (session.current) {
      setPhase("stopping");
      setNotice("Menunggu hasil dikte…");
      session.current.stop();
      return;
    }
    const Input = voiceInput();
    if (!Input) return;
    try {
      const current = new Input();
      session.current = current;
      current.lang = "id-ID";
      current.continuous = false;
      current.interimResults = false;
      current.maxAlternatives = 1;
      function finish(message: string) {
        if (session.current !== current) return;
        session.current = null;
        setPhase("idle");
        setNotice(message);
      }
      current.onstart = () => {
        if (session.current !== current) return;
        setPhase("listening");
        setNotice(
          "Mendengarkan… Sebutkan harga per kilogram, susut, dan biaya.",
        );
      };
      current.onerror = ({ error }) =>
        finish(
          problems[error] ?? "Dikte terhenti. Coba lagi atau ketik tawaran.",
        );
      current.onend = () => finish(problems["no-speech"]);
      current.onresult = ({ results }) => {
        if (session.current !== current) return;
        const transcript = Array.from(results)
          .filter((r) => r.isFinal)
          .map((r) => r[0]?.transcript.trim())
          .filter(Boolean)
          .join(" ");
        if (!transcript) return;
        const next = [value.trimEnd(), transcript].filter(Boolean).join(" ");
        if (next.length > limit) {
          finish(
            "Hasil dikte melebihi 1.000 karakter. Persingkat pesan lalu coba lagi.",
          );
          return;
        }
        change(next);
        finish(
          "Dikte selesai. Periksa angka dan satuan sebelum memilih Baca tawaran.",
        );
      };
      setPhase("starting");
      setNotice("Menunggu mikrofon…");
      current.start();
    } catch {
      session.current = null;
      setPhase("idle");
      setNotice("Dikte belum bisa dimulai. Coba lagi atau ketik tawaran.");
    }
  }
  return (
    <>
      <label>
        Ceritakan tawaran pengepul
        <textarea
          rows={4}
          maxLength={limit}
          value={value}
          readOnly={active || busy}
          onChange={(e) => {
            change(e.target.value);
            setNotice("");
          }}
          placeholder="Pak Dedi nawar Rp28.000/kg, susut 5%, ongkir Rp350.000, karung Rp100.000."
        />
      </label>
      <div className="voiceControl">
        <div className="bar">
          {supported && (
            <button
              type="button"
              className="voiceButton"
              aria-pressed={active}
              disabled={
                busy ||
                phase === "starting" ||
                phase === "stopping" ||
                (!active && value.length >= limit)
              }
              onClick={dictate}
            >
              {active ? (
                <>
                  <Square /> Selesai
                </>
              ) : (
                <>
                  <Mic /> Dikte tawaran
                </>
              )}
            </button>
          )}
          {active ? (
            <button className="link" type="button" onClick={cancel}>
              <X /> Batal dikte
            </button>
          ) : (
            <button
              type="button"
              className="link"
              disabled={busy}
              onClick={() => {
                change(
                  "Pak Dedi nawar Rp28.000/kg, susut 5%, ongkir Rp350.000, karung Rp100.000.",
                );
                setNotice("");
              }}
            >
              Isi dengan contoh
            </button>
          )}
        </div>
        <small role="status">
          {notice ||
            (supported
              ? "Peramban bisa memproses suara secara daring. Hindari data pribadi."
              : "Dikte belum didukung di peramban ini. Ketik tawaran atau gunakan mikrofon papan ketik.")}
        </small>
      </div>
      <p className="sub">
        {ai
          ? "Teks dikirim ke Gemini saat kamu memilih Baca tawaran. Hindari data pribadi."
          : "Pembacaan lokal mengenali pola sederhana. Periksa semua kolom setelahnya."}
      </p>
      <button
        type="button"
        className="btn"
        disabled={busy || active || value.trim().length < 3}
        onClick={read}
      >
        <Sparkles /> Baca tawaran
      </button>
    </>
  );
}

function summary(batch: Batch, offer: Offer) {
  const { net, fee, paid } = calc(batch.weight, offer);
  const other = rank(batch).find((item) => item.id !== offer.id);
  const difference = other ? net - other.net : 0;
  const comparison = !other
    ? "Belum ada tawaran lain untuk dibandingkan."
    : difference === 0
      ? "Hasilnya sama dengan tawaran lain yang tertinggi."
      : "Hasil ini " +
        Math.abs(difference) +
        " rupiah lebih " +
        (difference > 0 ? "tinggi" : "rendah") +
        " dari tawaran lain yang tertinggi.";
  return [
    "Tawaran pilihanmu untuk " +
      batch.crop +
      ", " +
      offer.price +
      " rupiah per kilogram.",
    "Setelah susut, berat yang dibayar " +
      String(paid).replace(".", ",") +
      " kilogram.",
    fee ? "Total biaya " + fee + " rupiah." : "Tanpa biaya tambahan.",
    net < 0
      ? "Kerugian " + Math.abs(net) + " rupiah."
      : "Hasil bersih " + net + " rupiah.",
    comparison,
  ].join(" ");
}

function indonesianVoice() {
  const voices = window.speechSynthesis
    .getVoices()
    .filter((v) => /^id([-_]|$)/i.test(v.lang));
  return voices.find((v) => v.localService) ?? voices[0];
}

export function SpeakSummary({ batch, offer }: { batch: Batch; offer: Offer }) {
  const message = summary(batch, offer);
  const current = useRef<SpeechSynthesisUtterance | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [notice, setNotice] = useState("");
  const [available, setAvailable] = useState(false);
  const [local, setLocal] = useState(false);
  function stop() {
    if (!current.current) return;
    current.current = null;
    window.speechSynthesis.cancel();
    setSpeaking(false);
  }
  useEffect(() => {
    const synth = window.speechSynthesis;
    if (!synth || !window.SpeechSynthesisUtterance) return;
    setAvailable(true);
    const refresh = () => setLocal(!!indonesianVoice()?.localService);
    refresh();
    const hide = () => {
      if (document.hidden) stop();
    };
    const dialog = (e: FocusEvent) => {
      if (e.target instanceof Element && e.target.closest("dialog")) stop();
    };
    synth.addEventListener("voiceschanged", refresh);
    document.addEventListener("visibilitychange", hide);
    document.addEventListener("focusin", dialog);
    window.addEventListener("pagehide", stop);
    return () => {
      synth.removeEventListener("voiceschanged", refresh);
      document.removeEventListener("visibilitychange", hide);
      document.removeEventListener("focusin", dialog);
      window.removeEventListener("pagehide", stop);
      stop();
    };
  }, [message]);
  function play() {
    if (current.current) return stop();
    const synth = window.speechSynthesis;
    const voice = indonesianVoice();
    if (!voice && synth.getVoices().length) {
      setNotice(
        "Suara bahasa Indonesia belum tersedia. Tambahkan bahasa Indonesia di pengaturan suara perangkat.",
      );
      return;
    }
    const failure =
      "Suara belum bisa diputar. Coba lagi atau baca rincian di bawah.";
    try {
      const speech = new SpeechSynthesisUtterance(message);
      speech.lang = "id-ID";
      if (voice) speech.voice = voice;
      speech.rate = 0.95;
      function finish(error = false) {
        if (current.current !== speech) return;
        current.current = null;
        setSpeaking(false);
        setNotice(error ? failure : "");
      }
      speech.onend = () => finish();
      speech.onerror = () => finish(true);
      current.current = speech;
      setNotice("");
      setSpeaking(true);
      synth.speak(speech);
    } catch {
      current.current = null;
      setSpeaking(false);
      setNotice(failure);
    }
  }
  return (
    <div className="voiceControl">
      {available && (
        <button
          type="button"
          className="voiceButton"
          onClick={play}
          aria-pressed={speaking}
        >
          {speaking ? (
            <>
              <Square />
              Hentikan suara
            </>
          ) : (
            <>
              <Volume2 />
              Dengarkan ringkasan
            </>
          )}
        </button>
      )}
      <small role="status">
        {notice ||
          (!available
            ? "Pembacaan suara belum didukung di peramban ini."
            : local
              ? "Suara bahasa Indonesia dari perangkat."
              : "Peramban bisa membacakan angka tawaran melalui layanan daring.")}
      </small>
    </div>
  );
}
