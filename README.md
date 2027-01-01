# PanenDeal

Aplikasi web untuk petani yang ingin membandingkan tawaran pembelian seluruh stok panen, mencoba syarat negosiasi, dan mencatat hasil kesepakatan. Pande mendampingi pengguna dari pengisian biaya sampai penerbitan nota.

## Coba di Vercel

Buka [PanenDeal](https://panen-deal.vercel.app) dan pilih **Coba Demo Gratis**. Juri bisa langsung mencoba negosiasi dengan data contoh tanpa membuat akun. Pilih **Cabai Merah Keriting → Pak Hendra → Siapkan tawar balik**. Tinjau harga dan tujuan sebelum menyetujui. Pengiriman demo hanya menuju penerima uji internal. Gunakan data fiktif.

### Pendaftaran dan konfirmasi email

- Atur `APP_URL` di Vercel dan **Site URL** di Supabase Authentication ke `https://panen-deal.vercel.app`. Izinkan alamat lengkap `https://panen-deal.vercel.app/login` di **Redirect URLs**. Sesuaikan keduanya jika domain berganti. Lihat [panduan pengalihan Supabase](https://supabase.com/docs/guides/auth/redirect-urls).
- Saat konfirmasi email aktif, pendaftaran yang menunggu konfirmasi mendapat HTTP 202. Buka tautan konfirmasi lalu masuk dengan email dan kata sandi. Hanya proses masuk yang membuat sesi aplikasi dalam alur ini. Tautan lama yang kembali ke beranda juga ditangani.
- [SMTP bawaan Supabase](https://supabase.com/docs/guides/auth/auth-smtp) hanya mengirim ke alamat anggota tim proyek. Untuk membuka pendaftaran bagi pengguna lain, hubungkan SMTP khusus dan uji dengan kotak masuk yang diizinkan. Pertahankan konfirmasi email. Jangan memasukkan kredensial SMTP ke repositori.

### Uji setelah deployment

Jalankan dari PowerShell dengan Chrome terpasang. Mode `public` hanya membuka halaman umum dan memeriksa layanan. File hasil uji tersimpan di `test-results/vercel`.

```powershell
$env:PD_DEPLOY_TEST = 'public'
try {
  npm.cmd run e2e -- tests/deployment.spec.ts --retries=0 --output test-results/vercel
} finally {
  Remove-Item Env:PD_DEPLOY_TEST
}
```

Mode `demo` juga membuat sesi sintetis di Vercel, menyiapkan tawar balik, mengirim ke penerima internal, mencatat balasan contoh, mengunci kesepakatan, memeriksa dua PDF serta riwayat, lalu keluar. Mode ini memakai kuota Gemini bila model terhubung. Pastikan kuota gratis tersedia sebelum mengubah `public` menjadi `demo`. Pengujian membatasi tujuan ke domain produksi di atas. Jangan jalankan seluruh suite lokal terhadap URL publik.

## Mulai di komputer lokal

Gunakan Node.js 22.14+ dengan dukungan `node:sqlite`, npm, dan peramban modern. Pengembangan awal diuji di Windows dengan Node.js 22.14 dan Chrome. Dari direktori berisi `package.json`, jalankan perintah berikut.

```sh
npm ci
npm run dev
```

Buka [PanenDeal di port 3140](http://127.0.0.1:3140). Bila dependensi sudah terpasang, cukup jalankan `npm run dev`. Di PowerShell dengan pembatasan skrip, gunakan `npm.cmd` sebagai pengganti `npm`.

Pilih **Coba Demo Gratis**. Kredensial tidak diperlukan. Setiap sesi demo mendapat data sintetis sendiri dan berlaku hingga 24 jam atau sampai keluar. Untuk kembali ke kondisi awal, buka **Pengaturan → Atur ulang demo**. Untuk catatan yang bisa diakses kembali, masuk melalui **Masuk → Daftar gratis**. Tampilan beranda aplikasi ada di `/dashboard`.

### Konfigurasi untuk anggota tim

Untuk salinan proyek yang baru, salin [templat pengembangan](.env.example) menjadi `.env.local` di sebelah `package.json`. Jika menerima paket tim, berkas `.env` di dalam ZIP berisi nilai awal yang sama. Simpan sebagai `.env.local` agar Next.js dan perintah pemeriksaan konfigurasi memakai berkas yang sama. Pertahankan konfigurasi pribadi yang sudah ada.

```powershell
if (-not (Test-Path -LiteralPath .env.local)) {
  Copy-Item -LiteralPath .env.example -Destination .env.local
}
npm.cmd run cloud:plan
```

Pada salinan baru dengan templat bawaan dan tanpa konfigurasi eksternal, seluruh baris hasil pemeriksaan bertanda **LOKAL**. Pengujian templat memeriksa nama variabel serta memastikan kunci, tujuan webhook, dan data koneksi kosong. Untuk menguji Panel Harga, isi `BAPANAS_FEED_URL=panel` di berkas pribadi lalu mulai ulang server. Integrasi lain membutuhkan akses pengembangan masing-masing anggota. Gunakan templat kosong untuk berbagi konfigurasi. Jangan kirim berkas pribadi, profil cloud, atau database.

## Verifikasi Gemini dan Supabase

[Buka laporan uji Gemini di peramban](Bukti-Uji-Gemini.html) untuk membandingkan jejak dua skenario dari Chrome. Laporan memuat data sintetis dan tangkapan layar hasil uji. Model `gemini-3.5-flash-lite` memanggil empat alat dalam dua permintaan untuk perbandingan. Saat petani meminta tawar balik, lima alat dipanggil dalam tiga permintaan. Draf Rp29.000/kg muncul di halaman persetujuan dan pengujian berhenti sebelum mengirim pesan.

Untuk mengulang uji antarmuka di Windows, pastikan proyek masih menggunakan Free tier dan punya kuota. Jalankan pratinjau dengan Gemini, Supabase dan arsip harga di port 3145. Dari terminal PowerShell terpisah, jalankan perintah ini. Pengujian menghubungi Google dan Supabase. Jangan menjalankan seluruh rangkaian transaksi biasa terhadap server berkunci karena setiap analisis dapat memakan kuota.

```powershell
$env:PD_GEMINI_TEST = 'free-confirmed'
try {
  npm.cmd run e2e -- tests/gemini.spec.ts --retries=0 --output test-results/agent-live
} finally {
  Remove-Item Env:PD_GEMINI_TEST
}
```

Berkas `jejak-gemini.json` beserta tiga tangkapan layar tersimpan dalam subfolder hasil uji. Pengujian gagal bila kalkulator lokal mengambil alih. Sesi demo uji dikeluarkan setelah pengecekan. Laporan HTML adalah salinan hasil uji terdahulu. Untuk membuat ulang laporan, jalankan `node scripts/gemini-report.mjs "path-ke-subfolder"` dari direktori proyek dengan jalur folder hasil uji yang memuat JSON dan ketiga PNG. Perintah ini memperbarui `Bukti-Uji-Gemini.html` tanpa permintaan ke model.

## Pratinjau Supabase yang sudah terhubung

Di komputer yang sudah dikonfigurasi, klik dua kali **Mulai-PanenDeal.cmd** atau buka [pratinjau di port 3145](http://127.0.0.1:3145/) jika prosesnya masih berjalan. Gunakan data fiktif. Seluruh data pratinjau, termasuk sesi demo, disimpan di Supabase Singapura. Port 3140 dan 3145 memiliki cookie berbeda. SQLite lokal tetap terpisah.

| Perintah PowerShell | Fungsi |
|---|---|
| `npm.cmd run preview:plan` | Memeriksa profil Windows tanpa jaringan atau pencetakan nilai kunci. |
| `npm.cmd run preview:check` | Memeriksa PostgreSQL, ketersediaan login email dan konfigurasi bucket privat melalui jaringan. |
| `npm.cmd run build` lalu `npm.cmd run preview:start` | Membangun aplikasi dan menyalakan server lokal pada 127.0.0.1 port 3145. Hentikan pratinjau lama sebelum membangun ulang. |
| `npm.cmd run preview:gemini` | Opsional. Periksa status Free tier dan model yang dipilih terlebih dahulu. Menggunakan kuota untuk dua skenario sintetis. |

Gunakan **Buka-Konfigurasi.cmd** di direktori proyek untuk membuka profil Windows. Peluncur memeriksa `Packages\OpenAI.Codex_2p2nqsd0c76g0\LocalCache\Local\PanenDeal\cloud.env` dalam `%LOCALAPPDATA%` lebih dahulu, lalu `%LOCALAPPDATA%\PanenDeal\cloud.env`. Berkas memuat rahasia khusus mesin. Jangan mengirimkannya lewat chat, membagikan layar saat dibuka atau menyalinnya ke OneDrive. Arsip sumber tidak membawa profil ini. Jika memasang di komputer baru, gunakan `npm ci` untuk dependensi dan siapkan konfigurasi server secara terpisah.

### Cara koneksi Edge bekerja

- Supabase menjalankan migrasi `panendeal_initial_ledger` dari `pgSetup` di `src/lib/postgres.ts`. Kelima tabel aplikasi dilengkapi migrasi `panendeal_shared_limits` dari `limitSetup` untuk tabel penghitung `pd_internal.pd_limits`. RLS aktif tanpa kebijakan klien dan akses langsung dicabut. Pemeriksaan pemilik catatan dijalankan di server Next.js.
- Fungsi Edge `panendeal` menerima nama operasi yang telah ditentukan di `src/lib/statements.mjs` dan parameter terikat. Ia menolak permintaan tanpa kunci server. Layanan menggunakan [variabel lingkungan bawaan Supabase](https://supabase.com/docs/guides/functions/secrets) untuk database dan Storage. Bucket `panendeal-nota` menerima PDF privat maksimum 2 MiB.
- Mode Edge menggunakan `PANENDEAL_EDGE_KEY`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` dan `SUPABASE_ATTACHMENT_BUCKET=panendeal-nota`. Kosongkan `DATABASE_URL` dan `SUPABASE_SECRET_KEY` pada mode ini. Kode yang dijalankan pada peramban tidak memerlukan rahasia.
- Sumber fungsi ada di `scripts/panendeal-edge.mjs`. Pada deployment, bundel dengan `src/lib/statements.mjs` sebagai `./statements.mjs`, sesuaikan jalur impornya dan ganti `__EDGE_SHA256__` dengan digest SHA-256 heksadesimal dari teks kunci server acak 64 karakter heksadesimal. Autentikasi fungsi memeriksa kunci melalui header `x-pd-server`. Verifikasi JWT gateway dinonaktifkan untuk fungsi ini. Jangan pasang kode dengan pemeriksaan kunci dinonaktifkan. Saat merotasi kunci, perbarui digest fungsi dan profil server bersama.
- Dua akun uji sementara dengan email terkonfirmasi telah menguji login, riwayat, penguncian dan penolakan akses silang. Akun dan dua PDF uji kemudian dibersihkan. Kedua URL produksi sudah diperiksa di dashboard. Penerimaan email dan perjalanan tautan dari kotak masuk nyata masih perlu diuji sebelum mengundang pengguna. Gunakan [pengaturan URL Auth](https://supabase.com/docs/guides/auth/redirect-urls).
- Untuk menguji dua server yang sedang menyala, gunakan `$env:PD_DUAL_TEST='1'` lalu `npm.cmd run e2e -- tests/preview.spec.ts`. Kode `scripts/two-accounts.mjs` mengekspor `verifyAccounts` untuk sepasang akun uji terkonfirmasi. Uji ini menulis kesepakatan sungguhan dalam lingkungan uji. Gunakan hanya akun khusus QA.

### Ikuti langkah Pande dan periksa keputusan

1. Pilih **Coba Demo Gratis**. Jika ingin menguji alur tanpa menggunakan Gemini, buka **Pengaturan → Sesi dan layanan**, lalu centang **Gunakan mode lokal tanpa Gemini di tab ini**. Pilihan berlaku di tab tersebut sampai dimatikan atau sesi tab berakhir. Server tetap menyimpan perubahan dan dapat mengambil harga Bapanas.
2. Di **Panen → Cabai Merah Keriting**, pilih **Pak Hendra** dan tekan **Siapkan tawar balik**. Panel menampilkan pekerjaan yang terkonfirmasi oleh server. Langkah yang sangat cepat dapat tampil bersama. Pada koneksi lambat, tunggu hasil tersimpan sebelum beralih halaman.
3. Periksa harga dan pembuka pesan. Gunakan minimal 10 karakter untuk pembuka, maksimal 1.500 karakter untuk seluruh pesan termasuk rincian transaksi. Ubah harga lalu pilih **Tinjau nanti**. ID persetujuan berubah agar versi lama tidak bisa dikirim. ID analisis tetap sama.
4. Buka kembali draf, kemudian tolak atau setujui pengiriman uji. Di bagian **Proses Pande → Setelah analisis**, periksa keputusan dan hasil terakhir pengiriman. Buka **Detail teknis agen** untuk memeriksa alat, jumlah panggilan model, status HTTP dan ID yang berkaitan. Hasil diterima sistem uji hanya membuktikan penerimaan di PanenDeal. Kesepakatan akhir tetap memerlukan konfirmasi terpisah.

Klien aplikasi mengirim `Accept: application/x-ndjson` hanya untuk aksi `offer` dan `analyze`. Server memeriksa sesi, kepemilikan, revisi, masukan dan batas pemakaian sebelum memulai aliran. Setiap baris progres berisi mode, daftar nama alat yang direncanakan, berjalan, dan telah selesai, serta status penyimpanan. Hanya peristiwa `result` yang menyatakan bahwa perubahan sudah tersimpan. Jika koneksi terputus, muat ulang catatan terlebih dahulu. Klien tidak mengirim ulang aksi otomatis. Pemanggil JSON biasa tetap mendapat satu respons seperti sebelumnya.

Uji `tests/agent.spec.ts` memakai sesi demo khusus. Mode lokal memakai `PD_ACCOUNT_TEST=local` dan server uji tanpa kredensial eksternal. Dalam mode ini tes menahan sebentar satu peristiwa asli di peramban untuk memeriksa ukuran tampilan. Mode `PD_AGENT_TEST=vercel` memakai situs publik, mengaktifkan kalkulator lokal, memeriksa revisi, menolak draf, dan keluar tanpa memanggil Gemini atau mengirim webhook.

### Mengukur respons dan memeriksa aksesibilitas

Pande mulai mengambil acuan harga ketika analisis dimulai. Waktu tunggu acuan dibatasi empat detik. Model dan pemeriksaan jatahnya berbagi anggaran enam detik sejak awal analisis. Jika batas ini tercapai, kalkulator memakai hasil pencarian harga yang sama atau arsip. Dua detik sisanya dalam target delapan detik memberi ruang untuk autentikasi, jaringan dan penyimpanan. Durasi akhir tetap bergantung pada layanan tersebut. Pengiriman setelah persetujuan adalah permintaan terpisah.

Pada salinan lokal tanpa kredensial, jalankan `npm.cmd run build` lalu `npm.cmd start`. Jalankan perintah berikut di PowerShell kedua.

```powershell
$env:PD_ACCOUNT_TEST = "local"
npm.cmd run e2e -- tests/accessibility.spec.ts tests/response-time.spec.ts --workers=1 --retries=0
```

- [Uji aksesibilitas](tests/accessibility.spec.ts) memeriksa tombol, tautan, label kotak centang dan isian pada lebar 360 piksel. Navigasi dengan Tab, Enter dan Escape diuji bersama pengurangan gerak dan pengembalian fokus. `audit.json` memuat hasil axe, ukuran kontrol serta daftar aturan yang memerlukan pemeriksaan manual.
- [Uji waktu](tests/response-time.spec.ts) menjalankan dua putaran pada sesi demo yang sama dengan tujuan internal. `requestMs` dihitung hingga respons HTTP lengkap diterima, termasuk bagian akhir aliran progres. `uiMs` memperkirakan waktu dari klik hingga tampilan hasil melalui dua bingkai peramban. `engineMs` hanya mengukur fungsi analisis. Target PRD untuk permintaan analisis di bawah 8.000 ms dan untuk persetujuan di bawah 5.000 ms. Putaran pertama pada sesi tersebut belum tentu memulai instans server baru.
- Hasil Playwright berada dalam subfolder `test-results`. Arsipkan sebelum menjalankan ulang. Pengujian lokal mensyaratkan kunci Gemini tidak aktif. Pengujian Vercel memakai opsi terpisah. `PD_UX_TEST=vercel` memeriksa navigasi tanpa analisis. `PD_TIMING_TEST=vercel-free-confirmed` hanya untuk kuota yang sudah disetujui, maksimal dua analisis, sepuluh panggilan model dan dua pengiriman internal per eksekusi. Untuk mengukur satu draf tanpa pengiriman, gunakan `PD_TIMING_TEST=vercel-draft-confirmed` pada `tests/response-time.spec.ts` dengan izin maksimal lima panggilan. Skenario ini gagal bila kalkulator lokal mengambil alih, walaupun respons masih di bawah delapan detik. Jangan mengaktifkan opsi produksi dalam CI rutin.

### Pengaman kuota Pande

| Lingkup | Batas internal PanenDeal | Ketika habis |
|---|---|---|
| Daftar, demo, dan masuk dari satu alamat jaringan | 20 permintaan per menit secara gabungan | HTTP 429 dan petunjuk waktu tunggu |
| Login dari satu alamat jaringan | 5 percobaan gagal per menit | HTTP 429. Login yang berhasil melepaskan slotnya sendiri |
| Baca pesan, simpan dan analisis tawaran, serta simulasi oleh agen | 10 permintaan gabungan per akun per menit | HTTP 429 dengan `Retry-After: 60`. Rincian panen dan acuan harga tetap bisa dibaca |
| Panggilan model seluruh instans dengan basis data yang sama | 10 per menit dan 100 per hari | Pande beralih ke kalkulator atau pembacaan pesan lokal |

Periode satu menit dimulai saat permintaan pertama. Setiap langkah yang memerlukan model memakai satu slot, termasuk ekstraksi teks. Panggilan yang gagal tetap menghabiskan slot. Penolakan karena batas internal, masalah akses ke penghitung model, dan respons 429 dari penyedia dibedakan di **Detail teknis agen**. Jika akses akun atau penghitung permintaan akun gagal, layanan menolak permintaan tersebut.

Batas tersebut adalah kebijakan aplikasi. [Kuota Gemini](https://ai.google.dev/gemini-api/docs/rate-limits) berlaku untuk proyek, dengan pergantian hari pada tengah malam waktu Pasifik. Periksa kuota asli di AI Studio. Pemakaian di luar PanenDeal dan jumlah token tidak dihitung oleh aplikasi. Penghitung tidak mengubah paket atau penagihan.

Di Vercel, server mengubah [alamat jaringan dari header platform](https://vercel.com/docs/headers/request-headers#x-real-ip) dan ID akun menjadi penanda HMAC sebelum menyimpan penghitung. Koneksi langsung lokal memakai satu kelompok jaringan. Baris menit yang kedaluwarsa dibersihkan saat autentikasi berhasil. Baris Gemini dipakai ulang. Satu operasi basis data menangani perebutan slot terakhir. SQLite dan PostgreSQL menggunakan aturan yang sama.

Urutan peluncuran untuk proyek baru adalah skema awal, `limitSetup`, pembaruan Edge Function dengan daftar operasi yang sama, `npm.cmd run preview:check`, lalu aplikasi. Rute `/api/health` juga memeriksa keterbacaan tabel penghitung tanpa mengembalikan datanya. Mode PostgreSQL langsung memasang tabel saat koneksi pertama. Pengujian `npm run test:postgres` memakai basis data uji tersendiri di localhost.

## Perintah demo dan alternatif konfigurasi langsung

Buka [panduan interaktif PanenDeal](Panduan-Cloud-PanenDeal.html) di peramban dari folder proyek. Tahap pertama cukup untuk demo. Tahap lainnya bersifat opsional. Panduan menyimpan centang di peramban bila diizinkan dan tidak meminta kunci. Jika proyek berada di OneDrive, pertahankan demo tanpa kunci di folder ini. Siapkan salinan uji terpisah di luar folder sinkronisasi sebelum mengisi `.env.local`.

| Perintah PowerShell | Yang diperiksa |
|---|---|
| `npm.cmd run cloud:plan` | Memeriksa format, pasangan variabel dan beberapa kesalahan konfigurasi tanpa jaringan. [LOKAL] menandai mode bawaan, [TERISI] menandai nilai yang tersedia dan [PERIKSA] meminta koreksi. Koneksi serta izin belum diuji. |
| `npm.cmd run demo:check` | Menjalankan simulasi sintetis dengan kalkulator dan arsip harga lokal. Perbandingan saja berhenti tanpa draf. Saat diminta, lima alat menghasilkan draf Rp29.000/kg dan estimasi bersih Rp32.610.000. Tidak perlu server, akun atau kunci. |
| `npm.cmd run demo:extract` | Memeriksa lima pesan fiktif tanpa Gemini. Nama badan usaha yang tidak dikenali pembaca lokal perlu diisi sendiri. Laporan ada di `.panen/ekstraksi-lokal.json`. |
| `npm.cmd run preview:extract` | Uji Gemini opsional dengan profil server tim. Periksa kuota dan status penagihan terlebih dahulu. Maksimal lima panggilan, satu per pesan. Pengalihan ke mode lokal menghentikan uji dan tidak dihitung sebagai keberhasilan. Hasil ada di `.panen/ekstraksi-gemini.json`. |
| `npm.cmd run cloud:gemini` | Opsional. Mengirim dua skenario sintetis ke Gemini, dapat memakai kuota API dan berhenti pada usulan. Kunci kosong atau pengalihan ke kalkulator menyebabkan uji gagal. |
| `npm.cmd run cloud:check` | Membaca metadata PostgreSQL dan bucket jika diatur. Uji masuk, akses dua akun dan penyimpanan PDF tetap dilakukan di aplikasi. |
| `npm.cmd run cloud:storage` | Dapat membuat bucket PDF privat jika belum ada dan layanan memberi 404. Jalankan hanya di proyek yang sudah dipilih tim. |

Tidak ada perpindahan data otomatis dari SQLite ke PostgreSQL. Gunakan akun sintetis untuk demo. Pengujian layanan eksternal, pengaturan biaya dan publikasi memerlukan keputusan tim.

## Perubahan setelah audit PRD

Lihat [audit PRD dan prioritas lomba](Audit-PRD-PanenDeal.md). Untuk memeriksa fitur terbaru, mulai dari **Coba Demo Gratis**.

- **Analisis cepat** di beranda membuka isian pesan untuk panen aktif. Gunakan pilihan panen baru untuk alur pencatatan awal. Contoh pesan lengkap untuk demo adalah “Pak Rudi nawar 1,2 ton cabai 26rb/kg tanpa susut, ongkir 100rb, tanpa biaya tambahan”. Hasil bersihnya Rp31.100.000. Pastikan seluruh isi pesan sudah sesuai sebelum menyimpan.
- **Bandingkan rincian** menampilkan susut dalam kg dan rupiah, rincian biaya, harga efektif dan selisih dengan peringkat pertama. Jika banyak pengepul, geser tabel secara horizontal.
- **Tolak tawaran** mengeluarkan satu pengepul dari peringkat. **Aktifkan kembali** memulihkannya beserta catatannya. Kedua tindakan membatalkan semua draf persetujuan pada panen itu. Untuk hanya membatalkan pesan, gunakan **Tolak draf**.
- Pendaftaran memerlukan pilihan provinsi dan menyediakan isian WhatsApp opsional. Saat membuat panen, periksa ulang lokasi sebelum meminta acuan harga.

## Coba alur utama

1. Buka **Cabai Merah Keriting**. Untuk stok 1.200 kg, Bu Sari menawarkan Rp27.000/kg tanpa potongan. Pak Hendra menawarkan Rp28.000/kg dengan susut 5%, ongkir Rp350.000 dan karung Rp100.000.
2. Bandingkan hasil bersih Rp32.400.000 dan Rp31.470.000. Pilih Pak Hendra dan periksa simulasi untuk menyamai Bu Sari. Harga minimum Rp28.816/kg atau Rp28.509/kg bila Pak Hendra menanggung ongkir.
3. Biarkan biaya awal tetap. Pilih **Siapkan tawar balik** dan tinjau Rp29.000/kg. Ubah draf, tekan **Tinjau nanti**, lalu muat ulang dan buka bagian **Menunggu persetujuan**. Menolak draf hanya mencatat penolakan. Menyetujui pengiriman uji mengirim permintaan HTTP ke penerima internal. Draf WhatsApp hanya dibuka jika pengguna memilih tombolnya. Nomor WhatsApp opsional dapat diisi pada formulir pengepul. Pengguna memeriksa kontak dan menekan kirim sendiri. Buka **Pengaturan → Inspektor pengiriman** untuk memeriksa kode HTTP dan muatan, atau unduh PDF tawar balik lewat **Aktivitas panen**.
4. Pilih **Catat balasan**. Dalam simulasi, anggap pengepul menerima usul. Gunakan harga draf, periksa kembali biaya dan simpan. Hasil baru Rp32.610.000 atau Rp210.000 di atas Bu Sari.
5. Pilih **Konfirmasi kesepakatan** untuk pengepul terpilih. Sesudah persetujuan akhir, panen terkunci. Di **Riwayat**, pilih hasil negosiasi **Bersih naik** dan komoditas **Cabai Merah Keriting**. Selisih dari harga awal Pak Hendra adalah Rp1.140.000. Unduh nota PDF dari rincian atau riwayat. Nota adalah catatan pengguna dan tidak memverifikasi pembayaran.
6. Coba juga **Catat Panen → Tambah Tawaran → Dari pesan**. Teks seperti “Pak Dedi nawar Rp28.000/kg, susut 5%, ongkir Rp350.000, karung Rp100.000” akan mengisi sebagian formulir. Isilah komponen yang belum diketahui. Gunakan nol hanya jika tidak ada biaya. Periksa hasil pembacaan sebelum menyimpan.

### Mencoba klarifikasi angka

Di **Tambah Tawaran → Dari pesan**, coba “Pak Dedi nawar 1,2 ton cabai 28rb/kg atau 29rb/kg, ongkir 350 ribu, tanpa biaya tambahan” untuk stok 1.200 kg. Pilih **Baca tawaran**, lalu **Isi harga per kg** untuk menuju kolom yang perlu diperiksa. Jika harga yang benar Rp29.000 dan pengepul menyatakan tidak ada susut, pilih **Tanpa susut**. Estimasi bersih menjadi Rp34.450.000. Jika ada biaya atau susut, masukkan nilai sebenarnya.

Pesan yang menyebut dua bobot berbeda perlu diperbaiki sebelum estimasi muncul. Bila bobot tidak disebutkan, formulir tetap menggunakan seluruh stok yang tertera. Perubahan isian membatalkan centang pemeriksaan. Menjawab pertanyaan tidak mengirim pesan atau menyimpan tawaran. [Uji klarifikasi](tests/clarify.spec.ts) memakai mode lokal, berhenti sebelum menyimpan, dan menutup sesi demo.

Tuliskan **satu pengepul per pesan**, harga dalam rupiah per kg dan biaya sebagai total rupiah. Coba “Pak Dedi 1.200 kg cabai, ongkir 300–400 ribu, harga 28rb/kg, susut 5%, komisi 2%, tanpa biaya lain”. Pande mempertahankan harga Rp28.000/kg dan meminta total ongkir serta komisi. Misalnya, jika hasil konfirmasi ongkir Rp350.000 dan komisi Rp100.000, estimasinya Rp31.470.000. Aplikasi tidak menentukan sendiri dasar komisi dari persentase itu.

Pemeriksa lokal mengaitkan tiap angka dengan kolomnya. Jika teks tidak mendukung angka dari Gemini atau hasilnya bertentangan, periksa kolom yang belum terisi. Gunakan tombol Rp0 hanya bila biaya tersebut memang tidak ada. Untuk nilai yang ditandai rancu, ketik nominal yang sudah dikonfirmasi. Tambahkan kontak langsung di formulir dan hindari informasi pribadi di dalam pesan. [Lima contoh uji](scripts/extraction-scenarios.ts) memeriksa pratinjau saja. Laporan membedakan isian yang cocok dengan model (`verified`) dan pertanyaan tersisa (`missing`, `weightIssue`).

### Dikte dan pembacaan suara Pande

1. Buka sebuah panen, lalu pilih **Tambah Tawaran → Dari pesan → Dikte tawaran**. Beri izin mikrofon jika diminta. Ucapkan satu kalimat pendek, misalnya “Pak Dedi nawar 29 ribu rupiah per kilogram, susut 4 persen”. Berhenti bicara atau tekan **Selesai**. Pilih **Batal dikte** untuk membuang masukan suara yang sedang berlangsung.
2. Hasil dikte ditambahkan ke teks yang sudah ada. Periksa angka, satuan, dan nama sebelum memilih **Baca tawaran**. Jika angka tertulis dengan huruf, ubah ke digit agar mudah dibaca kalkulator lokal. Isi komponen biaya yang masih kosong dan periksa kembali sebelum menyimpan. Dikte tidak menyimpan tawaran, mengirim pesan, atau menyetujui kesepakatan.
3. Pilih pengepul dan cari **Dengarkan ringkasan** di bagian **Rincian**. Pande menyebutkan komoditas, harga, bobot dibayar, biaya, hasil bersih, dan perbandingan dengan tawaran aktif lain yang tertinggi. Pilih **Hentikan suara** untuk berhenti. Ringkasan tidak menyertakan nama, nomor telepon, atau teks bebas dari pesan.

PanenDeal tidak menyimpan audio atau mengirim rekaman ke server aplikasi. [Dikte peramban](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition) bisa memerlukan koneksi dan mengirim suara ke penyedia peramban. [Pembacaan](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesis) mengutamakan suara Indonesia di perangkat. Suara daring dapat mengirim teks ringkasan ke penyedia suara. Mode lokal PanenDeal menonaktifkan Gemini di tab itu dan tidak mengatur layanan suara perangkat. Saat Gemini aktif, teks baru dikirim untuk ekstraksi ketika pengguna menekan **Baca tawaran**. Hindari data pribadi.

Pada peramban tanpa dukungan, gunakan papan ketik dan rincian tertulis. Jika suara bahasa Indonesia tidak tersedia, periksa pengaturan bahasa dan suara perangkat. [Uji peramban](tests/voice.spec.ts) menyimulasikan kedua antarmuka suara tanpa izin mikrofon atau pemutaran audio. Untuk uji manual, periksa kembali transkripsi harga dan persentase, pengucapan rupiah, pembatalan, serta penolakan izin di perangkat target.

## Cara kerja

- Aplikasi memakai Next.js App Router, React, TypeScript, CSS responsif, Lucide serta font lokal Nunito dan Plus Jakarta Sans. Logo dan pose Pande untuk aplikasi berada di `public/mascot`.
- `src/lib/domain.ts` memvalidasi data dengan Zod. Perhitungan harga menggunakan rupiah bulat, bobot dalam 0,01 kg dan susut dalam 0,01%. Simulasi memperhitungkan biaya dan susut untuk mencapai target bersih. Biaya budidaya dan transaksi pembayaran berada di luar perhitungan.
- `src/lib/agent.ts` menggunakan AI SDK dengan batas lima langkah analisis. Pande dapat menghitung, membandingkan, melihat acuan, membaca maksimal lima transaksi sejenis, menyimulasikan dan menyiapkan draf atas permintaan. Pengiriman dan penguncian hanya tersedia lewat tindakan petani. Buka **Proses Pande → Detail teknis agen** untuk melihat mode, jumlah panggilan model, alat, hasil dan waktu proses. Pande berhenti memanggil model setelah seluruh alat wajib selesai. Jika analisis dialihkan ke kalkulator, `alasan_lokal` menjelaskan penyebab tanpa menyimpan galat mentah penyedia. Jika Gemini belum disetel atau pemanggilan alat tidak lengkap, aplikasi mengulang perhitungan secara lokal. Pengisian dari pesan mengirim teks ke Gemini bila dikonfigurasi. Hindari data pribadi.
- `src/app/api/panen/route.ts` memeriksa sesi, kepemilikan, versi catatan dan ID usulan. Perubahan syarat atau tujuan pengiriman membatalkan persetujuan yang terdampak. Penguncian menutup seluruh stok. Panen terbuka dapat dibatalkan dan dihapus dengan konfirmasi. Panen terkunci tidak bisa dihapus, kecuali pengaturan ulang data demonstrasi.
- `src/lib/db.ts` memakai satu dokumen per akun dengan pembaruan atomik berdasarkan revisi. Klik ganda atau data lama dapat menghasilkan HTTP 409. Riwayat memakai ringkasan yang disimpan bersama transaksi, dengan filter, total, `LIMIT` dan `OFFSET` di SQL untuk sepuluh transaksi per halaman. Catatan lengkap tiap panen tersedia di halaman rinciannya. Login lokal menggunakan scrypt dan cookie HttpOnly.
- Basis data lokal tersimpan di `.panen/app.sqlite`. Folder ini dapat tersinkronisasi oleh OneDrive. Jangan memublikasikannya. Gunakan data sintetis saat presentasi.

## Konfigurasi layanan

Salin `.env.example` ke `.env.local` untuk layanan yang ingin dipakai, lalu mulai ulang server. Biarkan variabel opsional kosong untuk menjalankan demo lokal. Simpan semua rahasia hanya di server. Jangan menuliskannya di chat, repositori atau kode peramban.

| Variabel | Kegunaan |
|---|---|
| `APP_URL` | Origin aplikasi untuk metadata, cookie Secure, pengalihan konfirmasi email dan webhook internal. Gunakan `http://127.0.0.1:3140` saat demo lokal dan URL HTTPS sebenarnya di hosting sebelum build. |
| `GOOGLE_GENERATIVE_AI_API_KEY`, `GEMINI_MODEL_ID` | Mengaktifkan Google Gemini. ID bawaan mengikuti PRD, `gemini-3.5-flash-lite`. Pastikan model dan pemanggilan alat tersedia di proyek yang dipilih. |
| `DATABASE_URL` | Koneksi PostgreSQL termasuk Supabase. Gunakan koneksi terenkripsi dan basis data khusus yang bisa diakses server. Pada Vercel gunakan PostgreSQL langsung atau koneksi Edge di atas. |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | Isi keduanya untuk Supabase Auth. Sesi aplikasi tetap dikelola PanenDeal setelah proses masuk. |
| `SUPABASE_SECRET_KEY`, `SUPABASE_ATTACHMENT_BUCKET` | Bersama `SUPABASE_URL`, mengaktifkan arsip PDF di bucket privat untuk akun terdaftar. Nama bucket bebas, misalnya `panendeal-nota`. |
| `BAPANAS_FEED_URL`, `BAPANAS_API_KEY` | Pilih `panel`, `archive`, atau URL HTTPS berizin. `X-API-Key` hanya digunakan untuk URL khusus. |
| `PANENDEAL_WEBHOOK_URL`, `WEBHOOK_SIGNING_SECRET` | Aktifkan pilihan webhook eksternal yang telah diverifikasi pengelola. Gunakan rahasia acak unik yang dibagikan secara aman dengan penerima. |

### Harga produsen

Buka **Coba Demo Gratis → Cabai Merah Keriting → Proses Pande**. Buka **Cakupan arsip Bapanas**, lalu pilih salah satu dari 38 provinsi untuk melihat ketujuh komoditas tanpa mengubah panen. Panel utama menampilkan harga per kg, tanggal observasi, sumber, waktu pengambilan dan selisih dengan harga tawaran sebelum potongan. Pilih **Cek ulang** untuk membaca acuan dari server. Ini tidak menjalankan Gemini dan tetap menghormati masa simpan cache. Sesudah kesepakatan dikunci, acuan pada saat itu tetap melekat pada transaksi dan nota.

- Di Vercel, `BAPANAS_FEED_URL` kosong memakai `panel`. Secara lokal, nilai kosong memakai `archive` agar uji biasa tidak mengakses jaringan. Isi `BAPANAS_FEED_URL=panel` sebelum menjalankan server lokal untuk menguji koneksi langsung.
- Aplikasi meminta [Panel Harga Pangan Bapanas](https://panelharga.badanpangan.go.id/harga-produsen) melalui server. [Contoh respons Jawa Timur](https://api-panelhargav2.badanpangan.go.id/api/front/harga-pangan-informasi?province_id=15&level_harga_id=1) memakai kode internal provinsi dan level produsen. [Daftar provinsi](https://api-panelhargav2.badanpangan.go.id/api/provinces?search=) menandai wilayah pemantauan. Untuk [harga nasional](https://api-panelhargav2.badanpangan.go.id/api/front/harga-pangan-informasi?level_harga_id=1), hanya tingkat harga yang dikirim. Data panen dan akun tidak dikirim ke Panel. Endpoint publik ini dapat berubah.
- Rute `GET /api/panen?view=price&batch=cabai` memeriksa sesi dan mengambil wilayah dari panen milik akun. Batas waktu jaringan empat detik, cache database enam jam per wilayah dengan entri nasional terpisah. Jika sumber tidak dapat dijangkau atau seluruh harga kosong, server menunggu lima menit sebelum mencoba lagi.
- Server mencocokkan komoditas, kode, tingkat harga, wilayah, satuan dan tanggal WIB. Bila angka hari ini kosong atau nol, angka kemarin hanya dipakai bila tanggal pada baris dan metadata cocok. Harga penggilingan ditandai terpisah. Panel tidak menyatakan mutu dan biaya spesifik petani. Oleh sebab itu, selisih harga awal tidak digunakan untuk memberi vonis kewajaran bersih atau mengubah peringkat penawaran.
- Prioritasnya harga provinsi yang sesuai, arsip provinsi berumur maksimal dua hari, lalu harga nasional harian. Saat jaringan gagal, server memeriksa cache nasional tanpa menunggu koneksi kedua. Bila semuanya kosong, aplikasi dapat menampilkan arsip provinsi yang lebih lama atau arsip nasional. Label **Dari sumber** berarti respons API langsung, **Tersimpan** berarti cache, dan **Historis** berarti arsip bertanggal. Data nasional tidak menentukan peringkat maupun selisih terhadap tawaran lokal.
- `src/lib/panel-snapshot.json` memuat direktori 25 provinsi produsen, 100 observasi di 24 provinsi dan 7 harga nasional bertanggal 30–31 Desember 2026. Jalankan `npm run prices:snapshot` untuk memeriksa cakupan dan `npm run prices:snapshot -- --write` untuk memperbarui direktori serta arsip dari API. Tinjau perubahan sebelum menerbitkan ulang. Isi menu arsip mengikuti versi aplikasi, terpisah dari cache enam jam.
- Pande menampilkan harga minimum, hasil simulasi terhadap target dan alternatif ongkir. Edit harga dalam draf untuk memeriksa selisih bersih sebelum menyetujui. Draf menyimpan sumber yang diperiksa saat penyusunan.
- Untuk menguji mode panel di Chrome pada server lokal aktif, jalankan `$env:PD_PRICE_TEST='local'` lalu `npm.cmd run e2e -- tests/price.spec.ts --output test-results/panel` di PowerShell. Nilai `vercel` menjalankan pemeriksaan serupa di domain publik dengan sesi demo yang dikeluarkan setelah uji. Hapus variabel tersebut setelah selesai. Uji ini melaporkan sumber sebenarnya termasuk jika beralih ke arsip.

Aplikasi menyertakan harga nasional tujuh komoditas dari [publikasi Bapanas bulan Agustus 2026, halaman 21](https://data.badanpangan.go.id/nfs_storage/public/publication/documents/1796616639.pdf#page=21). Contohnya, cabai merah keriting Rp26.496/kg. Arsip hanya memberi konteks historis. Harga gabah kering giling pada tabel tersebut berada di tingkat penggilingan.

#### Sinkronisasi manual sebelum demo

Fungsi Vercel menggunakan satu region Singapura (`sin1`) dekat basis data Supabase. Jika Panel Harga tidak dapat diakses dari server, sinkronkan dari komputer Windows yang memiliki profil PanenDeal. Pastikan layanan Bapanas bisa diakses dari komputer tersebut.

```powershell
# Lihat status saat ini, tanpa menulis ke Supabase atau menghubungi Bapanas
npm.cmd run prices:status
# Sinkronkan harga nasional dan wilayah produsen
npm.cmd run prices:sync
# Atau batasi cakupan
npm.cmd run prices:sync -- "Nasional" "Jawa Timur" "Jawa Barat"
# Pilihan satu kali untuk menyegarkan cache sekaligus menyiapkan arsip versi baru
npm.cmd run prices:sync -- --refresh-archive
```

Tanpa argumen, perintah memeriksa harga nasional dan semua provinsi produsen yang terdaftar di arsip aplikasi. Perintah mengambil data publik langsung dari Panel Harga, memvalidasinya, menyimpan hasil ke cache `pd_prices` melalui fungsi Edge, lalu membaca ulang hasilnya. Wilayah tanpa harga valid dilewati. Cache aktif yang lebih baru atau lebih lengkap dipertahankan. Tidak ada perubahan pada akun, transaksi, dan hak akses pengguna. Kunci server hanya digunakan pada koneksi ke Supabase.

Cache berlaku paling lama enam jam sejak pengambilan. Tanggal observasi dihitung dengan kalender WIB. Kartu harga menampilkan waktu pemeriksaan berikutnya. Bila halaman masih terbuka setelah batas enam jam atau tanggal observasi melewati dua hari, nilai berganti menjadi **Historis** dan selisih terhadap tawaran disembunyikan. Tidak ada tugas terjadwal. Gunakan **Cek ulang** untuk meminta harga lagi. Server mempertahankan jeda lima menit ketika Panel gagal merespons atau seluruh harga kosong. Pembaruan parsial mempertahankan harga terakhir dengan waktu pengambilan aslinya.

**Laporan untuk tim.** Perintah penuh membuat laporan HTML dan JSON di `.panen/status-harga.*` atau `.panen/sinkronisasi-harga.*`. Pemeriksaan beberapa wilayah menambahkan akhiran `-pilihan`. Buka HTML secara lokal untuk menyaring wilayah aktif, historis, gagal, atau di luar pantauan produsen. Setiap harga memiliki tanggal observasi. Nilai aktif juga menampilkan batas cek ulang. Angka pada laporan berlaku saat pengambilan dan tidak diperbarui otomatis. Laporan membedakan kegagalan sumber harga, pembacaan cache, penulisan dan verifikasi. Harga nasional berdiri sendiri.

**Arsip bawaan.** Pilihan `--refresh-archive` hanya berlaku untuk sinkronisasi semua wilayah. Skrip memastikan direktori cocok dan hasil yang disimpan dapat dibaca kembali. Arsip lama dipertahankan jika ada kegagalan, harga nasional tidak lengkap, atau pasangan provinsi dan komoditas yang sudah ada hilang atau mundur tanggalnya. Tinjau perubahan `src/lib/panel-snapshot.json` sebelum deployment. Sinkronisasi biasa tidak menyunting berkas tersebut.

Kartu menandai harga lama sebagai **Historis** dan menyertakan tanggalnya. Data itu tidak menghasilkan selisih harga tawaran terhadap pasar, penilaian kewajaran, atau rekomendasi berbasis acuan. Jika belum ada observasi tersimpan, aplikasi tetap dapat menggunakan arsip bawaan. Cakupan arsip statis tidak berubah saat cache diperbarui.

#### Alternatif penyedia dengan format khusus

Jika `BAPANAS_FEED_URL` berupa URL HTTPS, server memanggil penyedia tersebut dengan parameter `crop`, `province` dan `level=PRODUCER`. Penyedia berizin perlu memetakan responsnya ke bentuk berikut. Contoh ini data uji.

```json
{
  "crop": "Cabai Merah Keriting",
  "province": "Jawa Timur",
  "date": "2026-12-30",
  "price": 30000,
  "unit": "Rp/kg",
  "level": "PRODUCER",
  "grade": "Grade A",
  "basis": "NET_INITIAL_KG"
}
```

Batas waktu empat detik dan masa simpan enam jam. Untuk penilaian pasar, tanggal data maksimal dua hari kalender yang lalu (WIB), komoditas, provinsi serta mutu harus cocok, dan basis harus bersih per kg awal. Gunakan `GROSS` atau `UNSPECIFIED` bila sesuai sumber. Jangan melabeli harga kotor sebagai bersih. Patokan pasar memakai ambang usulan PRD. Simulasi berdasarkan target bersih dan perbandingan penawaran petani tetap berjalan ketika acuan tidak cocok.

### Persetujuan, webhook dan PDF

Setelah persetujuan pertama, server menyimpan status pemrosesan sebelum mengirim POST JSON `counter_offer.sent`. Penerima bawaan `/api/webhook-sandbox` memeriksa bukti permintaan dan mempertahankan maksimal 50 tanda terima per akun. Inspektor menampilkan hingga 50 pengiriman terakhir. Perincian aktivitas tetap berada di catatan panen. Tujuan eksternal hanya aktif untuk akun terdaftar yang memilihnya di pengaturan. Gunakan hanya endpoint HTTPS publik yang dikuasai atau dipercaya, dengan pengaturan jaringan keluar yang membatasi akses ke jaringan privat.

Saat mengirim ke tujuan eksternal, [server](src/lib/webhook.ts) memeriksa nama HTTPS, menolak hasil DNS kosong atau campuran dengan alamat terlarang, dan membatasi koneksi ke satu alamat hasil pemeriksaan. Nama domain asli tetap dipakai untuk pemeriksaan sertifikat TLS. Setiap percobaan memiliki batas waktu lima detik termasuk pemeriksaan DNS. Server tidak mengikuti pengalihan. Bila tujuan diblokir, cek konfigurasi DNS bersama pengelola sebelum mencoba kembali. Jangan menempelkan URL berisi kredensial di tangkapan layar atau log.

Daftar alamat khusus mengacu pada registri [IPv4](https://www.iana.org/assignments/iana-ipv4-special-registry/iana-ipv4-special-registry.xhtml) dan [IPv6](https://www.iana.org/assignments/iana-ipv6-special-registry/iana-ipv6-special-registry.xhtml) IANA. PanenDeal memilih aturan konservatif, termasuk menolak alamat IPv6 di luar rentang unicast global `2000::/3`. [Tes webhook](tests/webhook.test.ts) memakai DNS dan transportasi tiruan.

Penerima memeriksa `X-PanenDeal-Signature` berupa HMAC-SHA256 heksadesimal atas byte JSON mentah. Simpan `Idempotency-Key` untuk menghindari pemrosesan ganda. Waktu tunggu lima detik. Respons non-2xx atau putus koneksi ditandai sebagai belum terkonfirmasi. Cek dahulu di penerima, kemudian gunakan **Kirim ulang webhook** bila perlu. Percobaan ulang menggunakan ID yang sama. HTTP 200 di sistem uji berarti penerimaan internal, tanpa pengiriman WhatsApp.

Setelah persetujuan akhir, petani dapat mengunduh nota dari `/api/nota/[id]`. Parameter `?quote=[id log]` dipakai untuk ringkasan tawar balik. Server memeriksa pemilik setiap kali berkas diminta. Jika Storage privat belum tersedia, PDF dapat dibuat saat diunduh. Arsip yang sebelumnya sudah tersimpan di layanan eksternal memerlukan kebijakan retensi tersendiri.

### Alternatif PostgreSQL langsung dan hosting

1. Pilih proyek Supabase khusus untuk pengujian. Gunakan URL proyek, publishable key dan string koneksi database dari proyek yang sama. Jangan beralih penyedia login pada basis data yang sudah berisi akun tanpa migrasi.
2. Isi variabel Storage di server dan gunakan bucket privat khusus PDF. Bila belum ada, `npm run cloud:storage` membaca `.env.local` dan membuat satu bucket privat khusus PDF dengan batas 2 MiB per berkas jika layanan mengembalikan 404. Perintah ini tidak mengubah bucket publik. Lihat [acuan pembuatan bucket Supabase](https://supabase.com/docs/reference/javascript/file-buckets-createbucket).
3. Jalankan server dengan koneksi PostgreSQL 14+ khusus PanenDeal. Pada akses pertama, `src/lib/postgres.ts` menyiapkan tabel `pd_users`, `pd_sessions`, `pd_prices`, `pd_receipts` dan `pd_deals` dalam satu transaksi. Peran server memerlukan hak membuat skema dan kepemilikan tabel. RLS diaktifkan dan akses langsung dari peran API dicabut. Sesi di server menentukan pemilik setiap operasi. Lihat [panduan hak akses Supabase](https://supabase.com/docs/guides/api/securing-your-api).
4. Akses `/api/health`, lalu jalankan `npm run cloud:check`. Pemeriksaan membaca metadata RLS, hak akses, pemicu PostgreSQL dan konfigurasi bucket tanpa mencetak rahasia. Status LOKAL menyatakan layanan belum dipilih. Pemeriksaan kunci login hanya memeriksa keberadaannya. Buka **Pengaturan**. Daftarkan akun uji, ikuti konfirmasi email jika diaktifkan dan unduh dua jenis PDF. Periksa objek di bucket dan pastikan akun lain tidak dapat mengunduhnya. Status konfigurasi di aplikasi hanya menandakan variabel telah terisi.
5. Untuk produksi jalankan `npm run build` lalu `npm start`. Pastikan origin webhook dapat dijangkau server dan HTTPS aktif. Siapkan pembatasan permintaan terpusat, pencadangan, hak akses serta retensi sebelum membuka layanan untuk umum.

## Kebijakan skrip dan prioritas

[Daftar prioritas](PRIORITAS-PanenDeal.md) memuat kriteria pengujian sebelum demonstrasi dan pendaftaran publik. [Proxy Next.js](src/proxy.ts) memberi nonce baru pada halaman login, daftar, dasbor, panen, riwayat, dan pengaturan. Kebijakan ini bergantung pada [render dinamis Next.js](https://nextjs.org/docs/app/guides/content-security-policy). Saat menambah halaman interaktif, sertakan rutenya dalam pencocokan proxy dan [uji Chrome](tests/security.spec.ts).

Beranda tetap statis. Kebijakan beranda mengizinkan skrip inline untuk menjalankan Next.js dan membatasi sumber skrip eksternal ke origin aplikasi. Atribut gaya tetap diizinkan untuk komponen gambar. Kamera dan geolokasi dinonaktifkan. Mikrofon dibatasi ke origin aplikasi dan tetap memerlukan izin pengguna.

## Verifikasi dan batas pengujian

- `npm run check` memeriksa TypeScript. `npm test` menguji kalkulasi, harga, kegagalan layanan, PDF dan pemanggilan alat dengan model uji AI SDK.
- `npm test` juga mencakup pengiriman operasi Edge, pemeriksaan konfigurasi dan pembuatan bucket privat melalui server tiruan lokal. Untuk menguji kedua bagian ini saja, gunakan `node --test tests/plan.test.mjs tests/storage.test.mjs`.
- `npm run e2e -- tests/guide.spec.ts` memeriksa panduan mandiri di Chrome pada tiga ukuran layar tanpa server aplikasi.
- `npm run test:postgres` memerlukan `PD_TEST_DATABASE_URL` untuk database PostgreSQL lokal khusus uji. Pengujian memasang skema, memeriksa isolasi dan penguncian kesepakatan, lalu membersihkan dua akun uji sementara.
- `npm run e2e` menguji aplikasi yang sudah berjalan di port 3140 menggunakan Chrome. Ubah `TEST_URL` untuk port berbeda dan `PW_CHANNEL` bila menggunakan kanal peramban lain. Gunakan server lokal terisolasi dan kosongkan kunci layanan eksternal.
- Untuk skenario akun lokal, jalankan server dengan `PD_TEST_DB=1` dan Playwright dengan `PD_ACCOUNT_TEST=local`. Jika `DATABASE_URL` terisi, pengujian menulis ke PostgreSQL tersebut. Gunakan hanya basis data uji. Jika kosong, server memakai `.panen/test.sqlite`.
- Pengujian lokal mencakup SQLite, PostgreSQL, dan penerima HTTP internal. Hasil uji dengan model tiruan dan data harga contoh tidak membuktikan konektivitas layanan eksternal. Lihat [hasil uji Vercel](Audit-PRD-PanenDeal.md#uji-vercel) untuk cakupan layanan yang sudah diuji di domain publik.
- PostgreSQL menyimpan satu baris per kesepakatan dalam `pd_deals`, dengan kunci utama gabungan pemilik dan ID panen. Pemicu menolak pengeditan atau penghapusan panen terkunci dari dokumen petani terdaftar. Perubahan dokumen dan riwayat berhasil atau dibatalkan bersama. SQLite tetap menggunakan dokumen JSON dan validasi pada server. Detail tawaran dan aktivitas masih berupa JSON per akun dan skema Drizzle lengkap belum diterapkan. Fitur penjualan parsial, konfirmasi bilateral dan transfer dana berada di luar versi ini. Belum ada pengukuran dampak lapangan.

## Lisensi dan atribusi

Logo dan ilustrasi Pande berasal dari aset pengguna di `pande_mascot`. Latar sawah dibuat menggunakan OpenAI Imagegen. Kode dan dokumentasi disusun dengan bantuan OpenAI Codex. Tim perlu meninjau dan mendeklarasikan bantuan AI sesuai ketentuan lomba. Belum ada lisensi redistribusi proyek yang ditetapkan oleh pemilik. Pustaka pihak ketiga mengikuti lisensi masing-masing, termasuk Lucide (ISC), Nunito dan Plus Jakarta Sans (SIL OFL).
