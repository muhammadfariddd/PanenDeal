// Create an offline report from a completed synthetic Playwright run.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";

const folder = process.argv[2];
if (!folder) throw Error("Pilih folder yang berisi jejak-gemini.json");
const raw = readFileSync(join(folder, "jejak-gemini.json"), "utf8");
const result = JSON.parse(raw);
const [compare, proposal] = result.scenarios;
assert.equal(result.synthetic, true);
assert.equal(result.scenarios.length, 2);
assert.equal(compare.price, null);
assert.equal(compare.net, 31470000);
assert.equal(proposal.net, 32610000);
assert.equal(proposal.price, 29000);
assert.doesNotMatch(
  raw,
  /api[_-]?key|authorization|session|sb_secret_|AIza|google_generative|edge_key/i,
);
const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const file = (name, type = "png") =>
  "data:image/" + type + ";base64," + readFileSync(name).toString("base64");
const date = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  dateStyle: "long",
  timeStyle: "short",
}).format(new Date(result.checkedAt));
const titles = ["Bandingkan tawaran", "Siapkan tawar balik"];
const labels = {
  calculate_net_income: "Hitung hasil bersih",
  get_bapanas_producer_price: "Periksa acuan Bapanas",
  compare_offers: "Bandingkan tawaran",
  simulate_counter: "Uji harga dan biaya",
  create_negotiation_proposal: "Siapkan usulan",
};
const content = result.scenarios
  .map((s, i) => {
    assert.equal(s.execution_mode, "AI_AGENT");
    assert.equal(s.model, "gemini-3.5-flash-lite");
    assert.equal(s.source, "archive");
    assert.equal(s.locked, false);
    assert.equal(s.delivery, false);
    assert.ok(s.calls >= 1 && s.calls <= 5 && s.ms > 0);
    const steps = s.tools.map((t) => t.tool);
    assert.ok(steps.every((t) => Object.hasOwn(labels, t)));
    assert.equal(steps.includes("create_negotiation_proposal"), !!i);
    const trace = s.tools
      .map(
        (t, k) =>
          `<li><i>${k + 1}</i><div><b>${labels[t.tool]}</b><p>${esc(t.result)}</p></div></li>`,
      )
      .join("");
    const screenshot = file(join(folder, i ? "tawar.png" : "banding.png"));
    const dialog = i ? file(join(folder, "persetujuan.png")) : null;
    return `<section id="run${i}" class="run">
 <div class="evidence">
 <article><div class="micro">Skenario 0${i + 1} &nbsp; / &nbsp; AI_AGENT</div><h2>${titles[i]}</h2>
 <div class="numbers"><span><b>${esc(s.calls)}</b> panggilan model</span><span><b>${s.tools.length}</b> alat</span><span><b>${Number(s.ms).toLocaleString("id-ID")}</b> ms</span></div>
 <ol>${trace}</ol>
 <div class="outcome"><strong>${i ? "Draf menunggu persetujuan" : "Perbandingan selesai tanpa draf"}</strong>
 <p>${i ? "Petani memilih “Tinjau nanti”. Nilai simulasi bersih Rp210.000 di atas tawaran Bu Sari." : "Bu Sari menawarkan Rp32.400.000 bersih, unggul Rp930.000 dari Pak Hendra. Pande menghitung simulasi tanpa membuat pesan."}</p></div>
 <details><summary>Periksa jejak JSON</summary><pre>${esc(JSON.stringify(s, null, 2))}</pre></details>
 </article>
 <figure><figcaption>${i ? "Formulir persetujuan" : "Panel proses Pande"} <small>Chrome</small></figcaption>
 <a href="${dialog || screenshot}" download="PanenDeal-${i ? "persetujuan" : "bandingkan"}.png" title="Unduh tangkapan layar"><img alt="Tangkapan layar ${titles[i]}" src="${dialog || screenshot}"></a>
 ${i ? `<details><summary>Lihat panel proses tawar balik</summary><img alt="Panel proses tawar balik" src="${screenshot}"></details>` : ""}</figure></div></section>`;
  })
  .join("");
const html = `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none';img-src data:;style-src 'unsafe-inline';script-src 'unsafe-inline';base-uri 'none'"><title>PanenDeal • Bukti uji Gemini</title>
<style>
*{box-sizing:border-box}body{background:#f5f6ee;color:#203c31;font:16px/1.53 "Segoe UI",system-ui,sans-serif;margin:0}main{max-width:1110px;padding:20px 28px 42px;margin:auto}header,figcaption,.numbers,.top,footer{display:flex;align-items:center;justify-content:space-between;gap:12px}header{margin-bottom:18px}header b{font:bold 26px "Trebuchet MS",sans-serif;letter-spacing:-1px;color:#215a38}header b span{color:#b65906}small,footer{font-size:13px;color:#54685c}h1,h2{font-family:"Trebuchet MS",sans-serif;letter-spacing:-.04em;line-height:1.13;margin:10px 0}h1{font-size:clamp(30px,4vw,44px);color:#fff}h2{font-size:29px}p{margin:4px 0}.top{background:#10472e;color:#edf7e7;position:relative;border-radius:25px;overflow:hidden;padding:32px 38px}.top div{max-width:76%}.top img{position:absolute;height:96%;object-fit:contain;right:3%;bottom:0;max-width:23%;object-position:center bottom}.top p{max-width:40em}.micro{font:bold 12px "Segoe UI",sans-serif;letter-spacing:.11em;text-transform:uppercase;color:#276342}.top .micro{color:#ffda7d}.top .model{font-family:Consolas,monospace;color:#ceeac3;font-size:14px;margin-top:18px}.nav{display:flex;gap:10px;margin:22px 0 16px}.nav button{color:#244632;background:#fff;border:1px solid #d6e2d2;border-radius:13px;font:600 16px "Segoe UI",sans-serif;padding:14px;flex:1;cursor:pointer}.nav button:hover{border-color:#226843}.nav button[aria-pressed=true]{background:#226442;color:#fff;border-color:#226442}.evidence{display:grid;grid-template-columns:1.45fr 1fr;gap:18px;align-items:start}article,figure{min-width:0;background:#fff;border:1px solid #e1e6db;border-radius:21px;padding:28px 30px;margin:0}figure{padding:18px 20px}figcaption{font-size:14px;font-weight:700;margin-bottom:14px}figure img{display:block;width:100%;height:auto}.numbers{justify-content:flex-start;flex-wrap:wrap;gap:10px 20px;font-size:14px;color:#556658;padding:10px 0 16px;border-bottom:1px solid #e7ebe3}.numbers b{font-size:19px;color:#23613d}ol{padding:0;margin:20px 0}li{display:flex;align-items:flex-start;gap:13px;margin-bottom:16px;list-style:none}i{flex:0 0 27px;text-align:center;background:#e3f4dc;border-radius:50%;color:#245938;font:700 14px/27px "Segoe UI",sans-serif}li p,.outcome p{font-size:15px;color:#435a4e}.outcome{background:#fff4d6;padding:16px 18px;border-radius:14px;color:#573c06}summary{cursor:pointer;font-weight:600;color:#245938;padding:14px 0}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#113d29;color:#fbfff3;padding:15px;font-size:13px;border-radius:12px}footer{align-items:flex-start;margin-top:20px}footer p{max-width:54em}footer a{color:#145235;white-space:nowrap;font-weight:700}button:focus-visible,summary:focus-visible,a:focus-visible{outline:3px solid #e08919;outline-offset:3px}
@media(max-width:740px){main{padding:12px}.evidence{display:block}article,figure{padding:19px 16px;margin-bottom:12px}.top{padding:22px}.top div{max-width:100%}.top img{display:none}header small{max-width:46%;text-align:right}.nav button{padding:10px;font-size:14px}footer{display:block}.numbers{gap:5px 12px}h2{font-size:25px}.numbers b{font-size:16px}}
@media print{body{background:white;font-size:10pt}main{padding:0}.run[hidden],.run{display:block!important}.run+.run{break-before:page}.top,.top h1,.top .micro,.top .model{background:white;color:#153f27;padding:0}.top img,.nav,details,footer a{display:none}.top div{max-width:100%}.evidence{display:grid;grid-template-columns:1.4fr 1fr;gap:8px;margin-top:16px}article,figure{padding:12px}h1{font-size:23pt}li{margin-bottom:8px}li p,.outcome p{font-size:10pt}}
</style></head><body><main><header><b>Panen<span>Deal</span></b><small>${esc(date)} WIB</small></header>
<div class="top"><div><span class="micro">Hasil uji aplikasi &nbsp; / &nbsp; Data sintetis</span><h1>Gemini menyiapkan tawaran.<br>Petani memutuskan.</h1><p>Pande membandingkan dua tawaran untuk 1.200 kg cabai merah keriting. Draf hanya dibuat saat diminta. Tidak ada pesan terkirim atau kesepakatan terkunci.</p><p class="model">gemini-3.5-flash-lite · Supabase</p></div>
<img alt="" src="${file("public/mascot/pande_teaching.webp", "webp")}"></div>
<div class="nav" role="group" aria-label="Pilih skenario"><button aria-pressed="true" aria-controls="run0">01 &nbsp; Bandingkan tawaran</button><button aria-pressed="false" aria-controls="run1">02 &nbsp; Tawar balik</button></div>
${content}
<footer><p>Arsip Bapanas nasional Agustus 2026 hanya memberi konteks historis. Durasi menunjukkan satu pengamatan per skenario. Laporan ini dapat dibuka tanpa internet dan tidak memanggil API.</p>
<a download="jejak-gemini.json" href="data:application/json;base64,${Buffer.from(raw).toString("base64")}">Unduh jejak JSON ↓</a></footer></main>
<script>const buttons=[...document.querySelectorAll("button")];function select(n){buttons.forEach((button,i)=>{button.setAttribute("aria-pressed",String(n===i));document.getElementById("run"+i).hidden=i!==n})}buttons.forEach((btn,i)=>btn.onclick=()=>select(i));select(0)</script>
</body></html>`;
writeFileSync("Bukti-Uji-Gemini.html", html);
