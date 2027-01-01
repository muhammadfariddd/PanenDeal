# Prioritas PanenDeal untuk demo GDGoC IPB

**Tinjauan 31 Desember 2026.** Enam bagian MVP memiliki alur utama yang dapat dipakai. Lima masih sebagian, yaitu akun, pengelolaan panen, harga pasar, strategi berbasis acuan, dan pengamanan. [Audit PRD](Audit-PRD-PanenDeal.md) memuat rincian tiap bagian. Urutan di bawah mempertimbangkan risiko bagi petani, dampak kegagalan saat penjurian, dan ketergantungan antarlayanan.

## Tahap yang dikerjakan sekarang

| Urutan | Kebutuhan PRD | Perubahan dan batas pengujian |
|---|---|---|
| 1 | §9.1 dan §6.3.F — Tujuan webhook | [Pengirim HTTPS](src/lib/webhook.ts) memeriksa semua alamat hasil resolusi sebelum setiap pengiriman, termasuk pengiriman ulang. Satu alamat yang ditolak membatalkan seluruh permintaan. Koneksi memakai alamat yang lolos dengan nama domain asli untuk TLS. [Tes](tests/webhook.test.ts) menggunakan DNS dan penerima tiruan. Pengujian penerima eksternal sungguhan masih terpisah. |
| 2 | §9.1 dan §9.2 — Pembatasan skrip | [Kebijakan halaman aplikasi](src/proxy.ts) memakai nonce baru per permintaan untuk login, daftar dan ruang kerja. [Beranda](next.config.ts) tetap statis dengan pembatasan dasar dan skrip inline untuk memulai Next.js. [Uji Chrome](tests/security.spec.ts) memeriksa kebijakan, pergantian nonce, serta interaksi sesi demo. |
| 3 | §6.3.D, §7.2 dan §9.3 — Keandalan Bapanas | [Laporan harga](scripts/price-report.ts) memisahkan harga provinsi dan nasional. Pada 31 Desember 2026 pukul 18.54 WIB, 24 dari 25 provinsi produsen memiliki sedikitnya satu harga aktif. [Kartu harga](src/components/Review.tsx) menandai acuan kedaluwarsa sebagai historis dan menyembunyikan perbandingan. |
| 4 | §6.3.D — Ekstraksi Gemini dan klarifikasi angka | Lima [skenario sintetis](scripts/extraction-scenarios.ts) lulus melalui Gemini. Pande menghitung Rp31.470.000 pada tawaran lengkap. Empat lainnya meminta klarifikasi harga ganda, komisi persen, harga dan susut kosong atau bobot bertentangan. [Tes lokal](tests/extraction.test.ts) memeriksa kesalahan model, batas kuota dan waktu tunggu. |

### Hasil pengujian lokal pada 31 Desember 2026

- Pemeriksaan TypeScript dan build produksi berhasil. Beranda tetap statis.
- Sebanyak 70 tes unit dan integrasi lulus. Lima tes khusus pengiriman mencakup persyaratan URL, IP privat dan campuran, koneksi ke alamat terverifikasi, pengalihan, pemeriksaan ulang serta batas waktu DNS.
- Sebanyak 27 skenario Chrome lulus, termasuk [perubahan status harga](tests/price.spec.ts) ketika batas waktu terlewati pada halaman yang tetap terbuka. Delapan pemuatan halaman dinamis menghasilkan delapan nonce berbeda tanpa pelanggaran CSP atau kesalahan JavaScript pada skenario pemeriksaan. Percobaan awal mencatat sembilan peringatan karena Zod memeriksa dukungan pembuatan kode dinamis. Konfigurasi `jitless` di peramban menghilangkan peringatan tanpa menambahkan izin `unsafe-eval` ke produksi.
- Uji memakai SQLite, sesi demo, penerima internal serta simulasi DNS dan HTTPS. Hasil ini tidak mencakup koneksi ke penerima webhook pihak ketiga, akun produksi atau panggilan Gemini sungguhan.

### Uji Gemini terpisah pada 31 Desember 2026

Lima panggilan `gemini-3.5-flash-lite` dengan masukan fiktif memerlukan 489–4.810 ms untuk ekstraksi. Setiap pesan memakai satu panggilan dan berhenti di pratinjau. [Rincian uji](Audit-PRD-PanenDeal.md) memuat hasil tiap pesan. [Pengukuran analisis dan persetujuan](tests/response-time.spec.ts) memakai skenario terpisah.

## Sebelum demonstrasi

**Pemeriksaan harga setiap kali akan demo.** Jalankan `npm run prices:status` lalu bandingkan satu harga provinsi dan satu harga nasional di Vercel. Status saat sinkronisasi tidak menjamin API bisa diakses setelah masa cache habis. Periksa kembali sumber dan tanggal pada saat demo.

| Urutan | Kekurangan dan dampak | Kriteria selesai |
|---|---|---|
| 5 | **Waktu respons dan uji lapangan** · §4, §9.2–9.4. Dua putaran awal di Vercel memenuhi target dengan kalkulator lokal setelah Gemini mencapai batas waktu. [Pemeriksaan Chrome](tests/accessibility.spec.ts) mencakup navigasi keyboard, fokus dan ukuran kontrol pada 13 tampilan. | Pantau durasi serta mode setelah penyesuaian urutan alat. Periksa pengalaman pada perangkat nyata dengan daftar di bawah. |
| 6 | **Bukti lomba dan rencana cadangan** · §6.3.E–H. Demo bergantung pada jaringan, data contoh dan kuota. | Latih satu alur lengkap dari pesan sampai nota. Perlihatkan jejak alat, persetujuan pertama, tanda terima internal, persetujuan akhir, PDF dan riwayat. Ulangi dengan mode lokal serta arsip, lalu beri label yang jelas pada bukti tiap mode. |

### Sisa pemeriksaan di ponsel fisik

Gunakan sesi demo dan data fiktif. Catat jenis ponsel, peramban, jaringan, pengaturan ukuran huruf serta hasil tiap langkah. Pisahkan pengukuran Wi-Fi dan seluler. Jangan merekam data pribadi.

- [ ] Dengan TalkBack di Android atau VoiceOver di iPhone, buka FAQ lalu masuk ke demo. Periksa urutan fokus, judul dialog, status pilihan pengepul, dan pengumuman proses Pande.
- [ ] Aktifkan ukuran huruf yang lebih besar. Pastikan nominal panjang, tombol konfirmasi dan kolom terakhir bisa terlihat saat papan ketik terbuka.
- [ ] Tolak akses mikrofon dan cek bahwa teks lama tetap ada. Bila perangkat mendukung dikte dan penguji bersedia, ucapkan “Pak Dedi nawar 28 ribu per kilogram, susut 5 persen”. Periksa transkrip sebelum memilih **Baca tawaran**.
- [ ] Pada rincian Pak Hendra, dengarkan penyebutan Rp28.000/kg, susut 5% serta bersih Rp31.470.000. Pastikan tombol berhenti berfungsi dan suara berhenti ketika berpindah tawaran.
- [ ] Periksa kejernihan tulisan di atas latar bergambar serta kecocokan teks tombol dengan yang dibacakan. Pemeriksaan otomatis belum mencakup seluruh kombinasi.

## Sebelum pendaftaran umum dan perluasan penggunaan

| Urutan | Kekurangan dan dampak | Kriteria selesai |
|---|---|---|
| 7 | **Konfirmasi email** · §6.3.B. Alur kotak masuk nyata belum terverifikasi penuh. | Dengan kotak masuk uji berizin, verifikasi pendaftaran, tautan produksi, login terpisah, tautan lama, kedaluwarsa, kirim ulang dan pesan saat kuota habis. Nilai kebutuhan SMTP khusus berdasarkan hasil pengujian. |
| 8 | **Ketepatan perbandingan dan rekomendasi** · §6.3.C–D, §7. Tawaran saat ini memakai seluruh stok. Mutu, lokasi dan dasar biaya acuan belum selalu sama. | Tentukan aturan stok parsial sebelum mengaktifkannya. Bandingkan hanya skenario dengan basis bobot setara. Validasi satuan, mutu, waktu, dan tingkat perdagangan sebelum mengaktifkan rekomendasi berbasis pasar. |
| 9 | **Audit pengiriman dan pertumbuhan data** · §6.3.F–H, §8. JSON akun bertambah bersama jurnal. Inspektor menampilkan jumlah percobaan dan hasil terakhir. | Ukur ukuran serta waktu muat akun dengan banyak panen. Pisahkan riwayat percobaan, pertahankan ID peristiwa saat mencoba ulang, dan uji akses lintas pemilik serta pemulihan nota. |
| 10 | **Pengerasan lanjutan** · §9.1. Penerima eksternal dan variasi peramban memerlukan validasi tersendiri. | Uji tujuan HTTPS milik tim dengan data sintetis dan persetujuan eksplisit. Periksa tanda tangan, idempotensi, respons gagal, pembatasan jaringan keluar dan kompatibilitas kebijakan skrip. Evaluasi cara memperketat skrip inline beranda tanpa kehilangan kinerja halaman statis. |

## Cara menjalankan pemeriksaan lokal

1. Gunakan salinan proyek yang terpisah dari kredensial produksi dan ikuti [panduan konfigurasi tim](README.md#konfigurasi-untuk-anggota-tim).
2. Jalankan `npm run check`, `npm test`, dan `npm run build`. Pengujian kebijakan skrip membutuhkan build produksi.
3. Jalankan `npm start` di terminal pertama. Di PowerShell lain, atur `$env:PD_ACCOUNT_TEST="local"` dan jalankan `npm.cmd run e2e -- tests/security.spec.ts tests/clarify.spec.ts --workers=1`. Kedua uji memakai sesi demo, tanpa persetujuan transaksi.
4. Untuk memeriksa pengiriman internal, gunakan akun demo dan buka **Pengaturan → Inspektor pengiriman** setelah menyetujui draf uji. Pastikan tanda terima hanya muncul di akun pemilik.

Bukti uji lokal, uji produksi dan uji layanan eksternal harus dicatat terpisah. Urutan di atas merupakan rekomendasi kerja tim. Fitur suara adalah tambahan yang diminta pemilik dan berada di luar lingkup awal §2.2.
