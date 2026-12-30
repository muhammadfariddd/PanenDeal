"use client";
import { useState } from "react";
import { ArrowLeft, ArrowRight, Eye, EyeOff } from "lucide-react";
import { provinces } from "@/lib/domain";
import { Brand, Pande, Demo, request } from "./shared";
export function Auth({ register }: { register: boolean }) {
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <main className="auth">
      <div className="wrap bar">
        <Brand />
        <a href="/" className="link">
          <ArrowLeft /> Kembali
        </a>
      </div>
      <div className="wrap authGrid">
        <form
          className="panel form"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            try {
              await request(
                register ? "register" : "login",
                Object.fromEntries(new FormData(e.currentTarget)),
              );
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
          <Demo outline />
          <p>
            {register ? "Sudah punya akun? " : "Belum punya akun? "}
            <a className="link" href={register ? "/login" : "/register"}>
              {register ? "Masuk" : "Daftar gratis"}
            </a>
          </p>
        </form>
        <Pande pose="idle" />
      </div>
    </main>
  );
}
