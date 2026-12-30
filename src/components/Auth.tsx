"use client";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Eye, EyeOff, MailCheck } from "lucide-react";
import { provinces } from "@/lib/domain";
import { Brand, Pande, Demo, request, consumeEmailReturn } from "./shared";
export function Auth({ register }: { register: boolean }) {
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pendingEmail, setPendingEmail] = useState("");
  const [fromEmail, setFromEmail] = useState(false);
  useEffect(() => {
    if (register) return;
    const result = consumeEmailReturn();
    if (result === "error")
      setError(
        "Tautan konfirmasi tidak valid atau sudah kedaluwarsa. Periksa email terbaru. Jika sudah pernah mengonfirmasi, coba masuk.",
      );
    if (result === "login") setFromEmail(true);
  }, [register]);
  return (
    <main className="auth">
      <div className="wrap bar">
        <Brand />
        <a href="/" className="link">
          <ArrowLeft /> Kembali
        </a>
      </div>
      <div className="wrap authGrid">
        {pendingEmail ? (
          <section
            className="panel form emailPending"
            aria-labelledby="email-title"
            role="status"
          >
            <MailCheck aria-hidden="true" />
            <h1
              id="email-title"
              tabIndex={-1}
              ref={(el) => {
                el?.focus();
              }}
            >
              Periksa emailmu
            </h1>
            <p>
              Buka tautan konfirmasi di email <strong>{pendingEmail}</strong>,
              lalu masuk dengan kata sandi yang kamu buat.
            </p>
            <p>
              Belum ada email? Periksa folder spam atau pastikan alamatnya
              benar.
            </p>
            <a className="btn" href="/login">
              Lanjut ke halaman masuk <ArrowRight />
            </a>
            <a className="link" href="/register">
              <ArrowLeft /> Ubah alamat email
            </a>
          </section>
        ) : (
          <form
            method="post"
            className="panel form"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError("");
              try {
                const fields = Object.fromEntries(
                  new FormData(e.currentTarget),
                );
                const result = await request(
                  register ? "register" : "login",
                  fields,
                );
                if (register && result.confirmationRequired) {
                  setPendingEmail(String(fields.email));
                  return;
                }
                location.assign("/dashboard");
              } catch (e) {
                setError((e as Error).message);
                setBusy(false);
              }
            }}
          >
            <h1>{register ? "Buat akun" : "Selamat datang!"}</h1>
            <p>
              {register
                ? "Simpan catatan panen dan tawaranmu."
                : fromEmail
                  ? "Masuk dengan email dan kata sandi yang kamu gunakan saat mendaftar."
                  : "Masuk untuk melanjutkan bersama Pande."}
            </p>
            {register && (
              <>
                <label>
                  Nama lengkap
                  <input
                    name="name"
                    autoComplete="name"
                    minLength={2}
                    required
                    maxLength={65}
                  />
                </label>
                <label>
                  Provinsi
                  <select name="province" required defaultValue="">
                    <option value="" disabled>
                      Pilih provinsi
                    </option>
                    {provinces.map((p) => (
                      <option key={p}>{p}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Kota / kabupaten
                  <input
                    name="city"
                    required
                    maxLength={65}
                    placeholder="Contoh: Blitar"
                  />
                </label>
                <label>
                  WhatsApp petani (opsional)
                  <input
                    type="tel"
                    autoComplete="tel"
                    name="phone"
                    placeholder="08xxxxxxxxxx"
                    pattern="(\+62|62|0)8[0-9]{7,12}"
                  />
                </label>
              </>
            )}
            <label>
              Email
              <input
                name="email"
                required
                type="email"
                autoComplete="email"
                maxLength={240}
              />
            </label>
            <label>
              Kata sandi
              <span className="pw">
                <input
                  required
                  name="password"
                  type={show ? "text" : "password"}
                  autoComplete={register ? "new-password" : "current-password"}
                  minLength={8}
                  maxLength={128}
                  placeholder="Minimal 8 karakter"
                />
                <button
                  type="button"
                  className="icon"
                  aria-label="Tampilkan kata sandi"
                  aria-pressed={show}
                  onClick={() => setShow(!show)}
                >
                  {show ? <EyeOff /> : <Eye />}
                </button>
              </span>
            </label>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <button disabled={busy} className="btn">
              {busy ? "Sebentar…" : register ? "Daftar" : "Masuk"}
              <ArrowRight />
            </button>
            <Demo label="Coba Demo Gratis" outline />
            <p>
              {register ? "Sudah punya akun? " : "Belum punya akun? "}
              <a className="link" href={register ? "/login" : "/register"}>
                {register ? "Masuk" : "Daftar gratis"}
              </a>
            </p>
          </form>
        )}
        <Pande pose="idle" />
      </div>
    </main>
  );
}
