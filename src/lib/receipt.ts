import { edgeRequest } from "./edge.mjs";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { type Workspace, type Batch, type Log } from "./domain";
import { period } from "./market";
import { createClient } from "@supabase/supabase-js";
import {
  closed,
  calc,
  day,
  time,
  rp,
  idNumber,
  costs,
  costNames,
} from "@/lib/domain";

export function hasStorage() {
  return !!(
    process.env.SUPABASE_URL &&
    (process.env.SUPABASE_SECRET_KEY || process.env.PANENDEAL_EDGE_KEY) &&
    process.env.SUPABASE_ATTACHMENT_BUCKET
  );
}
export async function receipt(
  user: { id: string; data: Workspace },
  b: Batch,
  quote?: Log,
) {
  const o = quote ? quote.snapshot : closed(b);
  const ref = quote ? "TB-" + quote.id : b.deal?.ref;
  if (!o || !ref) throw Error("Invalid receipt");
  const file = user.id + "/" + b.id + "/" + ref + ".pdf";
  let storage = null;
  const viaEdge =
    !!process.env.PANENDEAL_EDGE_KEY && hasStorage() && !user.data.demo;
  if (viaEdge) {
    try {
      const hit = await edgeRequest("file-read", {}, file);
      if (
        hit &&
        hit.headers.get("content-type")?.startsWith("application/pdf")
      ) {
        return {
          ref,
          bytes: new Uint8Array(await hit.arrayBuffer()),
          stored: true,
        };
      }
    } catch {
      /* Fall back to an on-demand PDF. */
    }
  } else if (hasStorage() && !user.data.demo) {
    try {
      const supa = createClient(
        process.env.SUPABASE_URL!,
        process.env.SUPABASE_SECRET_KEY!,
        {
          auth: { persistSession: false, autoRefreshToken: false },
          global: {
            fetch: (input, init) =>
              fetch(input, { ...init, signal: AbortSignal.timeout(2400) }),
          },
        },
      );
      const bucket = process.env.SUPABASE_ATTACHMENT_BUCKET!;
      const response = await supa.storage.getBucket(bucket);
      if (response.data?.public === false) {
        storage = supa.storage.from(bucket);
        const cached = await storage.download(file);
        if (cached.data)
          return {
            ref,
            bytes: new Uint8Array(await cached.data.arrayBuffer()),
            stored: true,
          };
      }
    } catch {
      storage = null;
    }
  }
  const c = calc(b.weight, o);
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([540, 745]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const green = rgb(0.13, 0.35, 0.21);
  const ink = rgb(0.21, 0.18, 0.13);
  function label(
    s: string,
    x: number,
    y: number,
    size = 12,
    heavy = false,
    right = false,
  ) {
    const text = s.replace(/[^\x20-\x7E]/g, " ");
    const f = heavy ? bold : font;
    if (right)
      size = Math.min(size, (size * 300) / f.widthOfTextAtSize(text, size));
    page.drawText(text, {
      font: f,
      size,
      y,
      x: right ? x - f.widthOfTextAtSize(text, size) : x,
      color: heavy ? green : ink,
    });
  }
  label("PanenDeal", 36, 694, 24, true);
  label(ref, 505, 696, 13, true, true);
  label(
    (quote ? "Ringkasan tawar balik" : "Catatan kesepakatan panen") +
      (user.data.demo ? "  /  SIMULASI" : ""),
    36,
    656,
    18,
    true,
  );
  let y = 618;
  function line(key: string, value: string, em = false) {
    label(key, 36, y, 12, em);
    label(value, 505, y, em ? 15 : 12, em, true);
    y -= 23;
  }
  const at = quote?.time ?? b.deal!.at;
  line(
    quote ? "Disetujui petani" : "Dikonfirmasi petani",
    day(at) + " " + time(at) + " WIB",
  );
  line("Petani", quote?.actor || b.deal?.owner || user.data.name);
  line("Pengepul", o.name);
  line("Komoditas", b.crop + " " + b.grade);
  line("Wilayah", b.city);
  line("Tanggal panen", day(b.date));
  line("Bobot awal", idNumber(b.weight) + " kg");
  line("Susut", idNumber(c.loss) + " kg (" + idNumber(o.shrink) + "%)");
  line("Bobot dibayar", idNumber(c.paid) + " kg");
  line("Harga per kg", rp(o.price));
  line("Penerimaan kotor", rp(c.gross));
  for (const k of costs) line(costNames[k], rp(o[k]));
  y -= 12;
  page.drawRectangle({
    x: 26,
    y: y - 10,
    width: 488,
    height: 36,
    color: rgb(0.92, 0.96, 0.88),
  });
  line("Penerimaan bersih", rp(c.net), true);
  y -= 10;
  line("Bersih per kg awal", rp(c.per));
  const m = quote ? quote.market : b.deal?.market;
  if (m) {
    line(
      "Bapanas (" + m.region + ")",
      (m.source === "archive"
        ? "Arsip"
        : m.source === "cache"
          ? "Tersimpan"
          : "Harian") +
        " " +
        period(m) +
        " / " +
        rp(m.price) +
        "/kg",
    );
    if (!m.comparable)
      label(
        "Referensi saja. Tingkat, mutu atau periode dapat berbeda.",
        36,
        y,
        10,
      );
  }
  label(
    "Berdasarkan data yang dicatat petani. Dokumen ini bukan bukti pembayaran",
    36,
    72,
    11,
  );
  label(
    "atau tanda tangan pengepul. Biaya budidaya tidak termasuk dalam perhitungan.",
    36,
    55,
    11,
  );

  const bytes = await pdf.save();
  let stored = false;
  if (viaEdge) {
    try {
      const uploaded = await edgeRequest("file-add", bytes, file);
      stored = Boolean(uploaded && (await uploaded.json()).stored);
    } catch {
      /* The document remains available for download. */
    }
  } else if (storage) {
    try {
      const uploaded = await storage.upload(file, bytes, {
        contentType: "application/pdf",
        upsert: false,
      });
      stored = !uploaded.error;
    } catch {}
  }
  return { ref, bytes: new Uint8Array(bytes), stored };
}
