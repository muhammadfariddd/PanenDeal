"use client";
import { useState, useEffect, useRef } from "react";
import { readAnalysis, streamType, type OnProgress } from "@/lib/progress";
import Image from "next/image";
import { ArrowRight, LoaderCircle, Menu, X } from "lucide-react";

export async function request(
  action?: string,
  body: object = {},
  query = "",
  progress?: OnProgress,
) {
  const r = await fetch(
    "/api/panen" + query,
    action
      ? {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(progress ? { Accept: streamType } : {}),
          },
          body: JSON.stringify({ ...body, action }),
        }
      : { cache: "no-store" },
  );
  if (progress && r.ok && r.headers.get("content-type")?.startsWith(streamType))
    return readAnalysis(r, progress);
  const response = await r.json();
  if (!r.ok) {
    if (r.status === 401) location.assign("/login");
    throw new Error(response.error || "Coba lagi sebentar.");
  }
  return response;
}
export function Brand() {
  return (
    <a href="/" className="brand">
      <Image src="/mascot/logo_panendeal.webp" alt="" width="46" height="43" />
      <span>
        Panen<b>Deal</b>
      </span>
    </a>
  );
}
export function Pande({
  pose = "welcoming",
  className = "",
  hero = false,
}: {
  pose?: string;
  className?: string;
  hero?: boolean;
}) {
  const [w, h] =
    pose === "welcoming"
      ? [1920, 2092]
      : pose === "idle"
        ? [737, 887]
        : [860, 887];
  const descriptions: Record<string, string> = {
    welcoming: "Pande menyapa petani di sawah",
    teaching: "Pande menjelaskan cara kerja PanenDeal",
    thinking: "Pande memeriksa catatan panen",
    recommending: "Pande menunjukkan hasil perbandingan",
    happy: "Pande merayakan kesepakatan",
    idle: "Pande, maskot rusa bercaping",
  };
  return (
    <Image
      width={w}
      height={h}
      preload={hero}
      sizes={
        hero
          ? "(max-width:760px) 260px, 460px"
          : pose === "teaching" || pose === "idle"
            ? "360px"
            : "180px"
      }
      className={"pande " + className}
      src={"/mascot/pande_" + pose + (pose === "idle" ? ".png" : ".webp")}
      alt={descriptions[pose] ?? "Pande"}
      draggable={false}
    />
  );
}
export function Demo({
  label = "Coba Demo",
  outline = false,
}: {
  label?: string;
  outline?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <>
      <button
        type="button"
        className={"btn " + (outline ? "outline" : "")}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await request("demo");
            location.assign("/dashboard");
          } catch {
            setBusy(false);
            setError("Demo belum dapat dibuka. Coba lagi.");
          }
        }}
      >
        {busy ? <LoaderCircle className="spin" /> : null}
        {label}
        {!busy && <ArrowRight />}
      </button>
      {error && (
        <button
          type="button"
          onClick={() => setError("")}
          role="alert"
          className="toast"
        >
          {error} <X />
        </button>
      )}
    </>
  );
}
// PanenDeal uses its own HttpOnly session after password login. Never use
// the email link fragment as proof of identity or forward its tokens.
export function consumeEmailReturn() {
  const hash = new URLSearchParams(location.hash.slice(1));
  const query = new URLSearchParams(location.search);
  const error =
    hash.has("error") ||
    hash.has("error_code") ||
    query.has("error") ||
    query.has("error_code");
  if (
    !error &&
    !hash.has("access_token") &&
    !hash.has("refresh_token") &&
    !query.has("code")
  )
    return;
  history.replaceState(history.state, "", location.pathname);
  return error ? "error" : "login";
}

// Native details already handles Enter and Space. Escape closes the
// innermost disclosure before the enclosing dialog can be dismissed.
export function useDisclosureEscape() {
  useEffect(() => {
    function onEscape(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        event.key !== "Escape" ||
        !(event.target instanceof Element)
      )
        return;
      const section = event.target.closest<HTMLDetailsElement>("details[open]");
      if (!section || event.target.closest("select")) return;
      event.preventDefault();
      section.open = false;
      section.querySelector<HTMLElement>(":scope > summary")?.focus();
    }
    document.addEventListener("keydown", onEscape);
    return () => document.removeEventListener("keydown", onEscape);
  }, []);
}
export function Navbar() {
  useDisclosureEscape();
  const toggleButton = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLElement>(null);
  const [signed, setSigned] = useState(false);
  useEffect(() => {
    // Older confirmation emails can still return to the Site URL.
    const confirmation = consumeEmailReturn();
    if (confirmation) {
      location.replace(
        confirmation === "error" ? "/login?error=confirmation" : "/login",
      );
      return;
    }
    let active = true;
    request(undefined, {}, "?view=session")
      .then((r) => {
        if (active) setSigned(r.signed);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  const [open, toggle] = useState(false);
  useEffect(() => {
    if (open) menu.current?.querySelector("a")?.focus({ preventScroll: true });
  }, [open]);
  return (
    <header
      className="top"
      onBlur={(event) => {
        if (open && !event.currentTarget.contains(event.relatedTarget))
          toggle(false);
      }}
      onKeyDown={(event) => {
        if (open && event.key === "Escape") {
          event.preventDefault();
          toggle(false);
          toggleButton.current?.focus();
        }
      }}
    >
      <div className="wrap bar">
        <Brand />
        <nav
          id="menu-utama"
          aria-label="Navigasi utama"
          ref={menu}
          className={open ? "show" : ""}
          onClick={() => toggle(false)}
        >
          <a href="#masalah">Masalah</a>
          <a href="#solusi">Solusi</a>
          <a href="#cara-kerja">Cara Kerja</a>
          <a href="#faq">FAQ</a>
          {!signed && (
            <a className="onlySmall" href="/login">
              Masuk
            </a>
          )}
        </nav>
        <div className="row">
          {signed ? (
            <a className="btn" href="/dashboard">
              Buka Beranda <ArrowRight />
            </a>
          ) : (
            <>
              <a href="/login" className="loginLink">
                Masuk
              </a>
              <Demo />
            </>
          )}
          <button
            ref={toggleButton}
            aria-controls="menu-utama"
            aria-label="Menu utama"
            className="icon onlySmall"
            aria-expanded={open}
            onClick={() => toggle(!open)}
          >
            {open ? <X /> : <Menu />}
          </button>
        </div>
      </div>
    </header>
  );
}
