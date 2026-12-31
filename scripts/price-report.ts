import { mkdir, writeFile } from "node:fs/promises";
import { crops, provinces, rp, dateInput, day, time } from "../src/lib/domain";
import {
  type PanelRegion,
  type Prices,
  producerRegions,
} from "../src/lib/panel";
import { type PanelRecord } from "../src/lib/panel-cache";
import { priceExpiry } from "../src/lib/market";
import snapshot from "../src/lib/panel-snapshot.json";

export type Result = {
  region: PanelRegion;
  status:
    | "saved"
    | "kept"
    | "empty"
    | "checked"
    | "panelError"
    | "cacheError"
    | "unmonitored";
  note: string;
  record?: PanelRecord;
};
const stored: Record<string, Prices> = {
  ...snapshot.regions,
  Nasional: snapshot.national,
};
const when = (ms: number) => day(ms) + " · " + time(ms) + " WIB";
const escapeHtml = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

export function regionalCoverage(result: Result, now: number) {
  const { record, region } = result;
  const items = crops.map((crop) => {
    const current = record?.prices[crop];
    const last =
      record && current
        ? { ...current, fetched: record.fetched }
        : record?.previous?.[crop];
    if (current && last && priceExpiry(last.observed, last.fetched) > now)
      return {
        crop,
        kind: "active" as const,
        ...last,
        until: priceExpiry(last.observed, last.fetched),
      };
    const saved = stored[region]?.[crop];
    const bundled =
      saved && saved.observed <= dateInput(now)
        ? { ...saved, fetched: snapshot.fetched }
        : undefined;
    const historical =
      last &&
      (!bundled ||
        last.observed > bundled.observed ||
        (last.observed === bundled.observed && last.fetched >= bundled.fetched))
        ? last
        : bundled;
    if (historical) return { crop, kind: "archive" as const, ...historical };
    return { crop, kind: "none" as const };
  });
  const active = items.filter((item) => item.kind === "active").length;
  const history = items.filter((item) => item.kind === "archive").length;
  return {
    region,
    status: result.status,
    note: result.note,
    active,
    history,
    items,
  };
}

export function report(results: Result[], now = Date.now()) {
  const rows = results.map((r) => regionalCoverage(r, now));
  const monitored = rows.filter(
    (r) => r.region !== "Nasional" && r.status !== "unmonitored",
  );
  const active = monitored.filter((r) => r.active > 0).length;
  const national = rows.find((r) => r.region === "Nasional")?.active;
  const failed = rows.filter(
    (r) => r.status === "panelError" || r.status === "cacheError",
  ).length;
  const observations = monitored.reduce((sum, r) => sum + r.active, 0);
  return {
    checkedAt: now,
    active,
    monitored: monitored.length,
    national,
    observations,
    failed,
    rows,
  };
}

export function reportHtml(data: ReturnType<typeof report>, sync: boolean) {
  const stamp = when(data.checkedAt);
  const body = data.rows
    .map((row) => {
      const state =
        row.status === "unmonitored"
          ? "outside"
          : row.status === "cacheError" || row.status === "panelError"
            ? "error"
            : row.active
              ? "ok"
              : "old";
      const label = {
        outside: "Di luar pantauan",
        error: "Perlu diperiksa",
        ok: "Cache aktif",
        old: row.history ? "Arsip saja" : "Tanpa harga",
      }[state];
      const expires = row.items.flatMap((item) =>
        item.kind === "active" ? [item.until] : [],
      );
      return `<details class="${state}" data-state="${state}"><summary><b>${escapeHtml(row.region)}</b>
    <span class="tag">${label}</span><strong>${row.active}/7 aktif</strong>
    <span>${escapeHtml(row.note)}${expires.length ? " Cek mulai " + when(Math.min(...expires)) : ""}</span></summary>
    <div class="grid">${row.items
      .map(
        (item) =>
          `<article><b>${escapeHtml(item.crop)}</b>${
            item.kind === "none"
              ? "<small>Tanpa observasi wilayah</small>"
              : `<strong>${rp(item.price)}/kg</strong><small>${item.kind === "active" ? "Aktif" : "Historis"} · ${day(item.observed)}</small>
    <small>Diambil ${when(item.fetched)}</small>${item.kind === "active" ? "<small>Cek mulai " + when(item.until) + "</small>" : ""}`
          }</article>`,
      )
      .join("")}</div></details>`;
    })
    .join("");
  return `<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PanenDeal • Cakupan harga</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f6f5ed;font:15px/1.55 system-ui,sans-serif;color:#203a2a}
main{width:min(1050px,94%);margin:28px auto}header{background:#184b36;padding:24px;border-radius:20px;color:white}
h1{line-height:1.12;font-size:clamp(25px,4vw,38px);margin:12px 0}p{max-width:90ch}header small{color:#f7dfa5;font-weight:700;letter-spacing:.12em}
.stats,.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(196px,100%),1fr));gap:10px;margin:16px 0}article,details{border:1px solid #d6e2d7;border-radius:14px;background:white;padding:16px}article strong,small{display:block}.stats strong{font-size:26px;color:#22593d}
details{margin:8px 0;padding:0}.grid{padding:0 14px}.grid article{background:#fafbf6;font-size:14px}
summary{cursor:pointer;display:grid;grid-template-columns:1.5fr 1.2fr 1fr 3fr;align-items:center;gap:10px;padding:14px 16px}
summary b:before{content:"＋ ";color:#456e43}details[open] summary b:before{content:"− "}
.tag{justify-self:start;border-radius:20px;padding:4px 10px;font-size:13px;background:#e8ecea}.ok .tag{background:#d8efd7;color:#18532c}.error .tag{background:#fce1d8;color:#863922}.old .tag{background:#fff0c7;color:#68420b}
summary span:last-child,small{font-size:13px;color:#496452}select{font:inherit;border:1px solid #becdbd;background:white;padding:9px 12px;border-radius:9px;color:inherit;margin:6px 0}
label{display:inline-flex;gap:10px;align-items:center;max-width:100%}select{min-width:0}#count{display:inline-block;white-space:nowrap;font-size:14px;color:#40573e;margin-left:8px}@media(max-width:700px){#count{display:block;margin:2px 0 10px}summary{grid-template-columns:1fr 1fr;font-size:14px}summary span:last-child{grid-column:1/-1}.tag{justify-self:end}.stats{grid-template-columns:1fr 1fr}.stats article{padding:12px}}
</style>
<main><header><small>PANENDEAL · BAPANAS</small><h1>Harga produsen per wilayah</h1>${sync ? "Sinkronisasi" : "Pemeriksaan cache"} · ${stamp}</header>
<div class="stats"><article><strong>${data.active}/${data.monitored}</strong>Provinsi dengan cache aktif</article><article><strong>${data.observations}</strong>Harga aktif tingkat provinsi</article><article><strong>${data.national == null ? "—" : data.national + "/7"}</strong>Harga nasional aktif</article><article><strong>${data.failed}</strong>Wilayah gagal diperiksa atau diperbarui</article></div>
<p>Angka berlaku saat laporan dibuat. Cache aktif maksimal enam jam. Buka wilayah untuk melihat tanggal observasi dan waktu cek ulang. Arsip hanya untuk konteks. Harga nasional ditampilkan terpisah dan tidak dihitung sebagai harga provinsi.</p>
<label>Tampilkan <select id="filter"><option value="">Semua wilayah</option><option value="ok">Cache aktif</option><option value="old">Arsip atau tanpa harga</option><option value="error">Perlu diperiksa</option><option value="outside">Di luar pantauan produsen</option></select></label> <span id="count" role="status"></span>
${body}</main><script>const filter=document.getElementById("filter");function show(){let n=0;for(const el of document.querySelectorAll("details")){el.hidden=!!filter.value&&el.dataset.state!==filter.value;if(!el.hidden)n++}document.getElementById("count").textContent=n?n+" baris ditampilkan":"Tidak ada wilayah yang cocok."}filter.addEventListener("change",show);show()</script></html>`;
}

export async function saveReport(
  results: Result[],
  sync: boolean,
  full: boolean,
) {
  if (full)
    for (const region of provinces)
      if (!producerRegions[region])
        results.push({
          region,
          status: "unmonitored",
          note: "Gunakan acuan nasional jika tersedia.",
        });
  const data = report(results);
  const base =
    ".panen/" +
    (sync ? "sinkronisasi" : "status") +
    "-harga" +
    (full ? "" : "-pilihan");
  await mkdir(".panen", { recursive: true });
  await writeFile(base + ".html", reportHtml(data, sync));
  await writeFile(base + ".json", JSON.stringify(data, null, 2) + "\n");
  console.log(
    data.active + "/" + data.monitored,
    "provinsi aktif ·",
    data.observations,
    "harga provinsi ·",
    data.failed,
    "kendala ·",
    base + ".html",
  );
  return data;
}
