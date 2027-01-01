import { seed, rank, rp, idNumber } from "@/lib/domain";
import {
  Sprout,
  ArrowRight,
  ChartNoAxesCombined,
  ChevronsUp,
  Scale,
  Calculator,
  MessagesSquare,
  Plus,
  ShieldCheck,
} from "lucide-react";
import { Brand, Demo, Navbar, Pande } from "@/components/shared";
export const metadata = {
  alternates: { canonical: "/" },
  keywords: [
    "harga panen",
    "tawaran pengepul",
    "hasil bersih petani",
    "negosiasi panen",
  ],
};
const problems = [
  {
    icon: Scale,
    title: "Harga sulit dibandingkan",
    text: "Tawaran per kilogram bisa berbeda antarpengepul. Harga acuan pun bergantung pada wilayah dan mutu panen.",
  },
  {
    icon: Calculator,
    title: "Potongan belum jelas",
    text: "Susut, ongkir, dan karung mengurangi uang yang diterima. Harga tertinggi belum tentu memberi hasil bersih terbesar.",
  },
  {
    icon: MessagesSquare,
    title: "Kesepakatan tercecer",
    text: "Saat harga berubah lewat telepon atau chat, rincian biaya dan syarat terakhir mudah terlupa.",
  },
];
const solutions = [
  {
    icon: ChartNoAxesCombined,
    title: "Cek harga produsen",
    text: "Lihat wilayah, periode, dan sumber data Bapanas.",
  },
  {
    icon: Calculator,
    title: "Hitung hasil bersih",
    text: "Periksa bobot yang dibayar dan seluruh biaya penjualan.",
  },
  {
    icon: Scale,
    title: "Bandingkan dan tawar",
    text: "Urutkan tawaran lalu siapkan pesan sesuai targetmu.",
  },
  {
    icon: ShieldCheck,
    title: "Kamu yang memutuskan",
    text: "Tinjau pesan dan konfirmasi kesepakatan secara terpisah.",
  },
];
const faq = [
  [
    "Apakah PanenDeal gratis?",
    "Ya. Coba dulu dengan data contoh tanpa mendaftar. Buat akun jika ingin menyimpan catatan panen sendiri.",
  ],
  [
    "Bagaimana Pande membandingkan harga?",
    "Pande menghitung bobot yang dibayar setelah susut, mengalikannya dengan harga per kg, lalu mengurangi biaya yang kamu tanggung. Jika komisi ditulis dalam persen, Pande meminta total rupiahnya sebelum menghitung hasil bersih. Di peramban yang mendukung, buka Dari pesan untuk mendikte tawaran. Pilih Dengarkan ringkasan di rincian tawaran untuk mendengar hasilnya.",
  ],
  [
    "Apakah harga di sini berasal dari Bapanas?",
    "Pande memeriksa API Panel Harga Bapanas. Buka Cakupan arsip Bapanas untuk melihat 7 komoditas di 38 provinsi. Jika data provinsi kosong, harga nasional ditandai terpisah. Di kartu harga, periksa tanggal pengamatan dan waktu cek ulang dalam WIB. Peringkat dihitung dari tawaranmu sendiri.",
  ],
  [
    "Apakah Pande bisa mengirim pesan tanpa izin?",
    "Tidak. Pengiriman uji hanya tercatat di PanenDeal. Webhook eksternal memerlukan tujuan yang telah diatur dan persetujuanmu. Untuk mengirim ke pengepul, buka draf WhatsApp, pilih penerima, lalu kirim sendiri.",
  ],
  [
    "Apa yang terjadi jika AI tidak tersedia?",
    "Kamu bisa memilih mode lokal di Pengaturan. Pande juga beralih ke kalkulator lokal saat jatah AI habis atau respons model terlalu lama. Ikuti langkah analisis di layar, lalu buka Detail teknis agen untuk melihat sumber harga, panggilan model, dan hasil pengiriman. Batasnya 10 permintaan Pande per akun per menit.",
  ],
  [
    "Komoditas apa saja yang bisa dicatat?",
    "Cabai merah keriting, cabai rawit merah, gabah kering panen, gabah kering giling, jagung pipilan kering, kedelai biji kering, dan bawang merah.",
  ],
  [
    "Siapa yang bisa melihat catatan panen saya?",
    "Riwayat dan unduhan nota memerlukan sesi akun pemilik. Sesi demo terpisah dan hanya memakai data contoh. Jangan masukkan data pribadi dalam demo.",
  ],
  [
    "Apakah PanenDeal menerima pembayaran?",
    "Tidak. Nota PDF merangkum kesepakatan yang kamu catat. Pembayaran dan serah terima dilakukan langsung dengan pengepul.",
  ],
];
export default function Home() {
  const sample = seed("Slamet", "Blitar", true).batches[0];
  const [first, second] = rank(sample);
  return (
    <div className="landing" id="beranda">
      <a className="skipLink" href="#konten">
        Lewati ke konten utama
      </a>
      <Navbar />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@graph": [
              {
                "@type": "SoftwareApplication",
                name: "PanenDeal",
                applicationCategory: "BusinessApplication",
                operatingSystem: "Web",
                offers: { "@type": "Offer", price: "0", priceCurrency: "IDR" },
              },
              {
                "@type": "FAQPage",
                mainEntity: faq.map(([name, text]) => ({
                  "@type": "Question",
                  name,
                  acceptedAnswer: { "@type": "Answer", text },
                })),
              },
            ],
          }),
        }}
      />
      <main id="konten" tabIndex={-1}>
        <section className="hero">
          <div className="wrap heroInside">
            <div className="intro">
              <div className="eyebrow">
                <Sprout size={19} /> Asisten AI untuk Petani
              </div>
              <h1>
                Lebih yakin jual
                <br />
                <em>
                  hasil panenmu
                  <svg
                    viewBox="0 0 340 16"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M3 13 Q122 -7 336 9 Q340 11 332 12 Q150 3 5 16Z"
                      fill="#edb63d"
                    />
                  </svg>
                </em>
                .
              </h1>
              <p>
                Bandingkan tawaran pengepul, hitung hasil bersih, dan siapkan
                negosiasi bersama Pande.
              </p>
              <div className="actions">
                <a className="btn" href="/register">
                  Daftar Gratis <ArrowRight />
                </a>
                <Demo label="Coba Demo Gratis" outline />
              </div>
              <div className="safe">
                <ShieldCheck size={18} /> Demo bisa dicoba tanpa daftar, dengan
                data contoh.
              </div>
            </div>
            <div className="scene">
              <div className="shadow" />
              <Pande hero />
              <div className="hello">Halo, aku Pande!</div>
            </div>
          </div>
        </section>
        <section className="wrap features" id="masalah">
          <h2>
            <Sprout /> Sebelum menyepakati harga <Sprout />
          </h2>
          <div className="cards">
            {problems.map(({ icon: Icon, title, text }) => (
              <article key={title}>
                <div className="tile">
                  <Icon />
                </div>
                <div>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
              </article>
            ))}
          </div>
        </section>
        <section className="wrap solution" id="solusi">
          <div>
            <span className="kicker">Solusi PanenDeal</span>
            <h2>Cek berapa yang kamu terima</h2>
            {solutions.map(({ icon: Icon, title, text }) => (
              <div key={title} className="benefit">
                <Icon />
                <div>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
              </div>
            ))}
          </div>
          <article className="example">
            <span className="kicker">Contoh perbandingan</span>
            <h3>
              {sample.crop} ·{" "}
              <span style={{ whiteSpace: "nowrap" }}>
                {idNumber(sample.weight)} kg
              </span>
            </h3>
            {[first, second].map((t) => (
              <div key={t.id} className="exampleOffer">
                <div className="bar">
                  <b>{t.name}</b>
                  <span>{rp(t.price)}/kg</span>
                </div>
                <p>
                  Susut {idNumber(t.shrink)}% · Biaya {rp(t.fee)}
                </p>
                <div className="bar">
                  <span>Bersih</span>
                  <strong>{rp(t.net)}</strong>
                </div>
              </div>
            ))}
            <p className="exampleConclusion">
              Dengan harga per kg lebih rendah, tawaran {first.name} memberi
              hasil bersih <b>{rp(first.net - second.net)} lebih banyak.</b>
            </p>
          </article>
        </section>
        <section id="cara-kerja" className="how wrap">
          <div className="teacher">
            <Pande pose="teaching" />
          </div>
          <div>
            <span className="kicker">Cara kerja</span>
            <h2>Dari tawaran sampai sepakat</h2>
            {[
              "Catat panen dan tawaran dari pengepul.",
              "Pande menghitung hasil bersih dan membandingkan tawaran.",
              "Periksa draf tawar balik sebelum menyetujui pengiriman.",
              "Konfirmasi kesepakatan dan unduh nota.",
            ].map((s, i) => (
              <div key={s} className="step">
                <b>{i + 1}</b>
                {s}
              </div>
            ))}
          </div>
        </section>
        <section id="faq" className="wrap faq">
          <h2>Pertanyaan yang sering muncul</h2>
          {faq.map(([q, a]) => (
            <details key={q}>
              <summary>
                {q}
                <Plus />
              </summary>
              <p>{a}</p>
            </details>
          ))}
        </section>
        <section className="bottom">
          <Pande pose="happy" />
          <h2>Siap bandingkan tawaranmu?</h2>
          <div className="actions">
            <a className="btn" href="/register">
              Daftar Gratis <ArrowRight />
            </a>
            <Demo label="Coba Demo Gratis" outline />
          </div>
        </section>
      </main>
      <footer className="wrap bar">
        <Brand />
        <p className="credit">
          © 2026 PanenDeal · Acuan dari{" "}
          <a
            href="https://data.badanpangan.go.id/nfs_storage/public/publication/documents/1796616639.pdf#page=21"
            target="_blank"
            rel="noreferrer"
          >
            Badan Pangan Nasional
          </a>
          .<br />
          Hasil perhitungan berupa estimasi berdasarkan data petani.
        </p>
        <a href="#beranda" className="link">
          <ChevronsUp /> Kembali ke atas
        </a>
      </footer>
    </div>
  );
}
