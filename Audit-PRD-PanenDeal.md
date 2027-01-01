# Audit fitur PanenDeal untuk demo GDGoC IPB

**Keputusan** — Gunakan versi ini untuk latihan alur petani. Gunakan [bukti uji Gemini di Chrome](Bukti-Uji-Gemini.html) untuk mendemonstrasikan perbandingan dan penyusunan draf. Tampilkan asal harga, alat yang dipanggil, dan bukti keputusan petani.

[Daftar 10 prioritas dan kriteria selesai](PRIORITAS-PanenDeal.md) merangkum pekerjaan untuk demo dan uji publik.

## Pemeriksaan 11 bagian MVP pada 31 Desember 2026

Semua bagian §2.1 memiliki implementasi. **Tersedia** berarti alur utamanya dapat digunakan dan diuji. **Sebagian** berarti masih ada langkah utama yang dibatasi konfigurasi, cakupan sumber, atau implementasi. Kesiapan produksi dan kesesuaian teknis rinci dibahas terpisah.

| §2.1 | Fitur | Status | Bukti dan sisa pekerjaan |
|---|---|---|---|
| 1 | Beranda publik | Tersedia | [Halaman utama](src/app/page.tsx) berisi urutan bagian, metadata dan JSON-LD. Belum ada hasil pengukuran perangkat lapangan. |
| 2 | Akun dan demo | Sebagian | [Login dan daftar](src/components/Auth.tsx), sesi dan reset demo tersedia. Konfirmasi email produksi tetap aktif. Uji pengiriman ke pengguna umum belum selesai. |
| 3 | Panen dan perbandingan | Sebagian | [Matriks](src/components/Comparison.tsx) mengurutkan berdasarkan bersih. Tawaran memakai seluruh stok. Penilaian kewajaran dibatasi oleh kesetaraan acuan. |
| 4 | Input formulir dan pesan | Tersedia | [Pande](src/lib/agent.ts) memakai alat yang diizinkan dan menyediakan jalur lokal. Lima pesan sintetis lulus uji ekstraksi dengan Gemini dan pemeriksaan lokal. |
| 5 | Harga Bapanas | Sebagian | [Penyedia harga](src/lib/bapanas.ts) memisahkan kegagalan dari observasi terakhir. [Cache per komoditas](src/lib/panel-cache.ts) mempertahankan tanggal asli saat respons parsial. Akses langsung dari Vercel dan cakupan lokal belum merata. |
| 6 | Kalkulator bersih | Tersedia | [Rumus](src/lib/domain.ts) dan [uji batas angka](tests/domain.test.ts) mencakup pembulatan, susut, lima komponen biaya, dan hasil negatif. |
| 7 | Strategi dan draf | Sebagian | Simulasi menghasilkan batas harga untuk target, alternatif ongkir dan draf. Patokan pasar §7.2 aktif hanya jika acuan terbukti sebanding. |
| 8 | Panel dua lapis | Tersedia | [Progres](src/components/AnalysisProgress.tsx) dan [audit](src/components/Review.tsx) menunjukkan langkah, mode, acuan, perubahan draf dan hasil HTTP yang terkait. Data lama tanpa ID analisis tetap bisa dibaca terpisah. |
| 9 | Dua persetujuan | Tersedia | [Server](src/app/api/panen/route.ts) mengecek sesi, pemilik, revisi dan persetujuan sebelum mengirim atau mengunci. Uji klik ganda dan revisi ada di [alur transaksi](tests/flow.spec.ts). |
| 10 | Pengiriman dan bukti | Tersedia | [HTTP internal](src/lib/delivery.ts), draf WhatsApp, [PDF](src/lib/receipt.ts), dan riwayat tersedia. Pengiriman ke nomor WhatsApp tetap dilakukan pengguna. Webhook eksternal memakai tujuan yang telah ditentukan pengelola. |
| 11 | Pengamanan dan layanan gratis | Sebagian | [Pembatasan](src/lib/limits.ts), pemeriksaan kepemilikan, penolakan instruksi dalam pesan dan RLS aktif. Pemeriksaan DNS dan kebijakan skrip per permintaan diterapkan untuk alur yang relevan. Perlindungan skrip beranda statis, pengujian penerima HTTPS nyata, dan pertumbuhan jurnal masih perlu ditinjau. |

Delapan alamat tampilan pada §3.1 sudah dapat dirutekan. Arsitektur memakai rute aplikasi bersama untuk aksi panen dan sesi. Status dan sebagian besar dokumen masih disimpan per akun. Daftar pekerjaan ini tidak memasukkan fitur di luar lingkup §2.2 seperti pembayaran, dasbor pengepul serta OCR.

### Hasil audit klarifikasi Pande dan kesiapan tim

Enam dari sebelas bagian memiliki alur utama yang tersedia. Lima masih sebagian. Angka ini menghitung bagian MVP dengan bobot sama dan belum mengukur kesiapan produksi.

| Skenario | Dampak sebelum perbaikan | Pemeriksaan saat ini |
|---|---|---|
| Bobot disebut dua kali atau berbeda dari stok | Pembacaan dapat memilih angka pertama dan tetap menampilkan estimasi. | [Pemeriksaan pesan](src/lib/intake.ts) mengenali bobot yang bertentangan. [Formulir](src/components/Trade.tsx) menahan estimasi dan penyimpanan sampai pesan diperbaiki. |
| Harga, susut atau biaya belum jelas | Daftar isian belum menunjukkan pertanyaan berikutnya. | [Klarifikasi Pande](src/components/Clarification.tsx) menampilkan pertanyaan berurutan dan tombol menuju isian. Komponen yang rancu memerlukan isian manual. Tombol nol hanya muncul bila tidak ada peringatan untuk kolom tersebut. |
| Hasil model berbeda dari pembacaan lokal | Angka ongkir dapat lolos sebagai harga jika nilai itu tertulis di pesan. | [Pembaca pesan](src/lib/offer-message.ts) memeriksa satuan dan label tiap kolom. [Uji ekstraksi](tests/extraction.test.ts) juga mencakup kontak rekaan, harga ganda, biaya bertentangan, panggilan alat ganda, HTTP 429 dan waktu tunggu habis. |
| Isian berubah setelah dicentang | Tanda sudah diperiksa dapat bertahan sesudah penyuntingan. | Centang dihapus setiap kali isian diubah. [Skenario Chrome](tests/clarify.spec.ts) memeriksa estimasi, koreksi dan status tombol simpan. |
| Penyiapan lingkungan tim | Berkas pribadi berpotensi ikut disalin saat membagikan konfigurasi. | [Templat](.env.example) telah dipisahkan dari profil pribadi. [Tes konfigurasi](tests/plan.test.mjs) memeriksa 13 nama variabel dan memastikan mode lokal. |

**Batas pemeriksaan.** Pande mendukung pola angka Indonesia dan klarifikasi melalui formulir. Kalimat bebas yang panjang, ejaan angka lengkap, dan beberapa tawaran dalam satu pesan masih memerlukan tinjauan manual. Masukkan satu pengepul per pesan. Pelafalan pada perangkat pengguna masih perlu diuji.

**Perkembangan §9.1.** [Pengiriman eksternal](src/lib/webhook.ts) memeriksa seluruh hasil DNS dan mengikat koneksi HTTPS ke satu alamat yang disetujui. Alamat khusus atau privat menghentikan pengiriman. [Halaman akun dan transaksi](src/proxy.ts) memakai izin skrip per permintaan. [Beranda statis](next.config.ts) mempertahankan skrip inline Next.js dengan pembatasan sumber daya dan penangan kejadian HTML. Verifikasi akses melalui kotak surat nyata dan ukur pertumbuhan jurnal akun sebelum uji lapangan.

**Bukti uji lokal 31 Desember 2026.** Pemeriksaan TypeScript dan build produksi berhasil. Sebanyak 70 tes unit dan integrasi serta 27 skenario Chrome lulus. Uji klarifikasi memakai lebar 360 piksel dan tiga permintaan ekstraksi lokal. Estimasi muncul setelah pengguna memperjelas biaya. Tombol simpan tetap terkunci hingga isian ditinjau. Pada uji harga dari komputer pengembangan, cache panel berisi cabai merah keriting Jawa Timur Rp42.411/kg dan API memberikan acuan nasional Rp60.765/kg untuk panen DKI Jakarta, keduanya bertanggal 31 Desember. Angka ini hanya mencatat hasil uji jaringan saat itu. Arsip bawaan dan cakupan 38 provinsi tetap terpisah.

### Uji ekstraksi Gemini pada 31 Desember 2026

[Uji melalui profil server](scripts/extraction-check.ts) dimulai pukul 19.14 WIB dengan `gemini-3.5-flash-lite`. Kelima [pesan sintetis](scripts/extraction-scenarios.ts) memakai masing-masing satu panggilan. Setiap skenario memeriksa isian akhir, bobot, daftar pertanyaan dan kelayakan estimasi. Kolom yang dilaporkan cocok memiliki nilai sama pada keluaran model dan hasil pemeriksaan lokal. Pande dapat melengkapi isian lain dari data eksplisit di pesan.

| Skenario | Hasil setelah pemeriksaan | Durasi ekstraksi |
|---|---|---:|
| Koperasi Melati | Model mengenali nama yang perlu ditulis manual di mode lokal. Dari 1.200 kg dengan susut 5%, 1.140 kg dibayar Rp28.000/kg. Dikurangi ongkir Rp350.000 dan kemasan Rp100.000, bersih Rp31.470.000. | 4.810 ms |
| Dua harga | Rp28.000 dan Rp29.000 per kg tetap menjadi pilihan yang perlu dikonfirmasi. Kolom harga kosong. | 489 ms |
| Komisi 2% | Susut 3% tetap terbaca. Pande meminta komisi dalam rupiah. | 605 ms |
| Harga dan susut kosong | Ongkir Rp350.000 masuk ke kolomnya. Pande meminta harga dan susut. | 876 ms |
| Bobot bertentangan | Stok 1.200 kg dan 800 kg perlu diluruskan sebelum estimasi. | 1.901 ms |

Tidak ada panggilan model ulang, penyimpanan tawaran, pengiriman atau penguncian. Waktu mengukur fungsi ekstraksi dari komputer pengembangan, termasuk pemeriksaan kuota. Satu pengamatan per pesan belum cukup untuk menyimpulkan kinerja analisis atau persetujuan penuh. Simulasi 429 dan waktu tunggu habis dijalankan lewat model tiruan.

### Waktu respons dan aksesibilitas pada 31 Desember 2026

[Analisis Pande](src/lib/agent.ts) memulai pencarian harga bersama persiapan model. Pencarian dibatasi empat detik termasuk penantian cache. Model memiliki anggaran enam detik untuk seluruh langkah, lebih singkat dari batas atas 15 detik pada PRD §9.3. Ini memberi waktu untuk beralih ke kalkulator, menyimpan hasil dan mengirim respons. Bila pencarian belum selesai, acuan arsip diberi penanda. Satu analisis hanya memakai satu pencarian, termasuk saat beralih ke kalkulator. Pembatasan ini tidak menghentikan penyimpanan transaksi atau pengiriman yang telah disetujui.

[Pengukuran lokal](tests/response-time.spec.ts) memakai build produksi dengan SQLite, kalkulator lokal, cache Bapanas dan penerima internal. Durasi permintaan mencakup respons lengkap. Durasi tampilan memperkirakan waktu sejak klik hingga dialog hasil terlihat. Putaran kedua memakai sesi yang sama.

| Tahap | Permintaan pertama | Permintaan kedua | Tampilan pertama | Tampilan kedua | Target permintaan |
|---|---:|---:|---:|---:|---:|
| Analisis dan draf | 31 ms | 30 ms | 119 ms | 113 ms | < 8.000 ms |
| Persetujuan dan tanda terima HTTP 200 | 58 ms | 60 ms | 123 ms | 124 ms | < 5.000 ms |

**Dua putaran awal di Vercel.** Pada versi `d74d6a3`, analisis memerlukan 6.363 dan 6.228 ms hingga respons lengkap. Dialog terlihat setelah 6.419 dan 6.262 ms. Gemini mencapai batas enam detik setelah dua dan tiga panggilan, sehingga kalkulator lokal menyelesaikan kedua draf. Persetujuan internal memerlukan 802 dan 393 ms dengan dua tanda terima HTTP 200. Hasil muncul setelah 847 dan 430 ms. Kedua putaran memenuhi target durasi, tetapi belum menunjukkan penyelesaian analisis oleh Gemini. Tidak ada penguncian atau pengiriman kepada pengepul.

**Perbaikan sesudah pengukuran.** Model dapat meminta alat yang tersedia dalam satu respons. Server menunggu perhitungan, acuan dan riwayat yang diperlukan sebelum simulasi, lalu menyusun draf jika diminta. [Uji urutan alat](tests/integration.test.ts) mengirim permintaan draf lebih dulu dan mengulangi permintaan pembanding. Setiap alat berjalan satu kali. [Uji draf tanpa pengiriman](tests/response-time.spec.ts) memeriksa waktu respons dan memastikan model menyelesaikan analisis. Satu pengamatan tidak mewakili seluruh kondisi jaringan atau waktu memulai instans baru.

[Audit aksesibilitas](tests/accessibility.spec.ts) pada 360 × 800 piksel mencatat 83 dari 184 kemunculan kontrol berukuran kurang dari 44 × 44 piksel sebelum perbaikan. Setelah perbaikan, seluruh 191 kemunculan yang terukur memenuhi batas, termasuk area label yang dapat ditekan untuk kotak centang. Satu kontrol dapat dihitung di lebih dari satu tampilan. Jumlah berubah mengikuti tautan baru dan kontrol yang sudah tampil saat pengambilan sampel.

Pada 13 tampilan, axe-core menemukan ketidaksesuaian nama tombol pengepul yang aktif. Sesudah perbaikan, tombol menyebut “Dipilih” beserta nama pengepul. Tidak ada pelanggaran yang dilaporkan pada pengulangan dengan aturan WCAG A dan AA yang diuji. Pemeriksaan manual masih diperlukan untuk beberapa kontras dan nama kontrol. Chrome juga menguji tautan lewati navigasi, pengurangan gerak, Tab, Enter, Escape serta fokus setelah dialog ditutup. [Daftar uji perangkat nyata](PRIORITAS-PanenDeal.md) mencakup pembaca layar, dikte dan pelafalan nominal.

### Fitur suara tambahan

PRD §2.2 menempatkan dikte di luar kebutuhan MVP. Atas permintaan pemilik, [kontrol suara Pande](src/components/Voice.tsx) kini menyediakan dikte bahasa Indonesia ke pesan yang bisa diedit dan pembacaan hasil kalkulasi untuk tawaran terpilih. Keduanya opsional. Semua pemeriksaan dan persetujuan masih melalui antarmuka biasa. [Pengujian otomatis](tests/voice.spec.ts) menggunakan simulasi API suara. Akurasi transkripsi dan pelafalan pada perangkat petani masih memerlukan uji lapangan.

### Prioritas sesudah panel Pande

1. **Kesiapan demonstrasi.** Periksa sumber aktual dan tanggal harga setelah cache enam jam habis. Ukur durasi analisis dan persetujuan di jaringan seluler terhadap target §9.3. Hindari menyebut data historis sebagai harga hari ini.
2. **Sebelum menerima pengguna umum.** Uji konfirmasi email pada kotak masuk yang diizinkan, batas percobaan akun, isolasi data dan pemulihan PDF. Uji penerima HTTPS yang dikuasai tim dan tinjau laporan pelanggaran kebijakan skrip sebelum memperluas tujuan webhook.
3. **Ketahanan riwayat.** Ukur ukuran JSON akun setelah banyak analisis, pisahkan rekaman audit dari pemuatan rutin dan bedakan kesalahan percobaan pengiriman satu per satu. Sekarang hanya jumlah percobaan dan hasil terakhir yang tersedia untuk satu pengiriman.
4. **Uji petani.** Amati apakah pengguna membedakan per kg awal, per kg setelah susut, target dan harga acuan. Uji keyboard, pembaca layar dan gawai dengan lebar 360 px.

## Hasil pencocokan dengan PRD

| Bagian PRD | Sudah tersedia dalam aplikasi | Yang masih perlu diselesaikan |
|---|---|---|
| §3 dan §6.3.A • Halaman publik | Bagian masalah, empat solusi, contoh hitung, empat langkah, FAQ, pendaftaran, demo, dan atribusi. Halaman utama dapat dibangun statis, sedangkan menu memeriksa sesi secara terpisah. | Ukur kembali LCP di perangkat sungguhan dan jaringan seluler. Periksa indeks mesin pencari. |
| §4 dan §9.4 • Desain dan aksesibilitas | Navigasi desktop dan ponsel, tombol berlabel, dialog, contoh data, pose Pande dari aset pemilik dan tabel yang bisa digeser. | Belum ada aset khusus Pande membawa papan berhenti. Gerbang persetujuan memakai pose berpikir. Audit pembaca layar, kontras menyeluruh, Safari iOS dan Firefox belum selesai. |
| §6.3.B • Akun | Login lokal, pendaftaran dengan provinsi dan nomor WhatsApp opsional, sesi demo terpisah, reset, pembatasan percobaan masuk. | Login Supabase lulus uji dua akun terkonfirmasi. Site URL dan URL login produksi sudah tersimpan di Supabase. Perjalanan tautan dari kotak masuk nyata perlu diuji. Sesi aplikasi memakai cookie HttpOnly sendiri. Penghitung terpusat membatasi percobaan login gagal per alamat jaringan. |
| §6.2 dan §6.3.C • Panen dan tawaran | 7 komoditas, 1–10 tawaran per panen, hitung bersih, matriks biaya dan susut, penolakan serta pengaktifan kembali. Tawaran ditolak tetap tersimpan dalam batas sepuluh. | Sejumlah status diturunkan dari data tawaran, draf, dan keputusan. Skema enum lengkap pada PRD belum diterapkan. |
| §6.3.D–E • Pande | Formulir atau pesan, konfirmasi isian yang belum jelas, analisis melalui AI SDK, enam alat, riwayat, simulasi, draf dan jejak proses. Pengiriman serta penguncian hanya dapat dijalankan petani. | Kedua skenario analisis telah lulus dengan Gemini 3.5 Flash-Lite. Lima skenario ekstraksi Gemini juga lulus secara terpisah. Pembacaan lokal mengenali pola terbatas, jadi angka tetap perlu diperiksa. Progres dikirim server saat pekerjaan berlangsung. Pada koneksi yang menampung respons, beberapa langkah bisa tiba bersamaan. |
| §6.3.F–G • Persetujuan | Draf tersimpan, persetujuan pengiriman, POST ke penerima uji, draf WhatsApp, dua jenis PDF, penguncian permanen dan pencegahan transaksi ganda. | Webhook eksternal dibatasi ke tujuan HTTPS yang diatur pengelola. DNS divalidasi pada tiap upaya. Tujuan bebas per akun dan event opsional `deal.confirmed` belum ada. Bucket privat Supabase berhasil menyimpan kedua PDF dan aplikasi menolak akses silang. |
| §6.3.H • Riwayat | Sepuluh transaksi per halaman dengan filter komoditas dan hasil negosiasi. Tersedia tautan nota, riwayat aktivitas, dan inspektor pengiriman. | Ringkasan audit dibuka melalui halaman panen. Batas 50 berlaku untuk tanda terima sandbox dan tampilan inspektor. Jurnal panen disimpan terpisah dalam dokumen akun. |
| §7 • Harga dan validasi | Bobot dua desimal, rupiah bulat, biaya penjualan, target penyama, ambang pasar bersyarat dan pembulatan usulan. | Panel Harga Bapanas memakai cache per provinsi. Selisih terhadap harga awal tampil jika tersedia. Mutu dan biaya per petani tidak tercantum di Panel sehingga data ini tidak menentukan kewajaran harga bersih. |
| §8–10 • Basis data dan infrastruktur | SQLite lokal dan PostgreSQL, tabel kesepakatan dengan kunci gabungan, pemeriksaan pemilik, revisi atomik, RLS PostgreSQL, metadata dan pemeriksaan layanan. | Penyimpanan profil, tawaran, persetujuan dan jejak agen masih berbasis JSON per akun. Vercel sudah aktif. Belum ada normalisasi penuh Drizzle, kebijakan per tabel berbasis `auth.uid()` atau kebijakan skrip ketat di beranda statis. Sebagian aksi menggunakan satu rute `/api/panen`. |

## Cakupan Bapanas dan tindak lanjut

Pada 31 Desember 2026 pukul 18.54 WIB, sinkronisasi satu kali memeriksa harga nasional dan 25 wilayah produsen dari 38 provinsi di [direktori Panel Harga](https://api-panelhargav2.badanpangan.go.id/api/provinces?search=). Dua puluh empat provinsi memiliki sedikitnya satu harga untuk komoditas aplikasi. Riau kini memiliki harga cabai merah keriting. Sulawesi Barat belum memiliki observasi valid. Tiga belas provinsi di luar pantauan produsen menggunakan [acuan nasional](https://api-panelhargav2.badanpangan.go.id/api/front/harga-pangan-informasi?level_harga_id=1) jika tersedia.

| Komoditas | Provinsi dengan harga lokal | Provinsi yang memakai referensi nasional dalam arsip |
|---|---:|---:|
| Cabai merah keriting | 16 | 22 |
| Cabai rawit merah | 15 | 23 |
| Gabah kering panen | 18 | 20 |
| Gabah kering giling di penggilingan | 18 | 20 |
| Jagung pipilan kering | 17 | 21 |
| Kedelai biji kering lokal | 3 | 35 |
| Bawang merah | 13 | 25 |
| **Jumlah pasangan** | **100** | **166** |

Sebanyak 100 dari 266 pasangan (37,6%) memiliki observasi lokal. Untuk 31 Desember, cabai merah keriting di [Jawa Timur](https://api-panelhargav2.badanpangan.go.id/api/front/harga-pangan-informasi?province_id=15&level_harga_id=1) tercatat Rp42.411/kg dan nasional Rp60.765/kg. Menganggap harga nasional sebagai harga Jawa Timur akan menghasilkan selisih semu Rp18.354/kg. Harga kabupaten atau kota belum diverifikasi.

Sebelum sinkronisasi, tidak ada baris harga wilayah yang aktif. Sesudahnya, pembacaan ulang Supabase mengonfirmasi 25 baris aktif termasuk nasional. Hasil ini mencakup 100 harga provinsi dan tujuh harga nasional. Ketersediaan API dari server produksi tetap harus diperiksa setelah masa cache habis. [Laporan lokal](scripts/price-report.ts) dapat dibuat kembali melalui `npm run prices:status` menggunakan profil server.

1. **Ketepatan rekomendasi.** UI membedakan nasional, provinsi, sumber, dan tanggal. Pande memisahkan harga minimum berdasarkan biaya dan target dari opsi acuan pasar yang benar-benar sebanding. Draf mempertahankan acuan saat dibuat. Uji kuitansi dan draf dengan petani untuk memastikan beda bobot awal, bobot dibayar dan harga per kg dipahami.
2. **Kesegaran data.** Hasil koneksi langsung dari Vercel belum konsisten. Sinkronisasi manual mengisi cache enam jam. Pantau usia observasi dan cakupan per komoditas sebelum demo. Untuk memperluas data, prioritaskan kedelai dan wilayah kosong. Verifikasi sumber produsen tambahan, satuan, mutu, tanggal, tingkat perdagangan dan izin penggunaan sebelum menyatukan data. Jangan mengganti harga produsen dengan eceran.
3. **Keandalan aplikasi publik.** Penghitung lintas instans untuk Gemini dan autentikasi sudah diterapkan. Berikutnya uji konfirmasi alamat email dari kotak masuk nyata. Catat hasil pengiriman dan waktu pemulihan saat kuota habis. Uji aksesibilitas, jalur kegagalan webhook dan skenario koneksi lambat sebelum membuka uji lapangan.

## Audit lanjutan terhadap §6.3.B, §6.3.D–E dan risiko layanan gratis

Sebelumnya setiap proses server memiliki penghitung sendiri. Satu permintaan Pande bisa menghasilkan hingga lima panggilan model. Kini akun memiliki jatah 10 permintaan Pande per menit. Anggaran model bersama adalah 10 panggilan per menit dan 100 per hari. Setiap pembacaan pesan atau langkah model memesan satu slot. Jika jatah model habis, perhitungan dilanjutkan secara lokal dan keputusan pengiriman tetap milik petani. Batas akun menghasilkan HTTP 429 dan petunjuk untuk mencoba lagi. [Rincian kebijakan](README.md#pengaman-kuota-pande).

- Dua koneksi PostgreSQL lokal menjalankan 24 permintaan pada satu penghitung. Sepuluh diterima dan 14 ditolak. Penghitung login dan pergantian hari diuji dengan waktu terkendali di SQLite.
- Uji model tiruan menghentikan akses setelah dua panggilan. Pande tetap menghasilkan draf Rp29.000/kg dan hasil bersih Rp32.610.000. Uji juga mencakup kegagalan pemeriksaan jatah sebelum panggilan pertama.
- Pengujian ini tidak memakai kuota model nyata. Jatah internal tidak melacak pemakaian di luar aplikasi, batas token atau perubahan paket di Google. Waktu tunggu satu menit sengaja konservatif.
- Progres dan jejak persetujuan kini menggunakan identitas analisis yang sama. Untuk harga, sinkronisasi manual tetap tersedia. Perlu pembuktian bahwa pembaruan otomatis dari layanan hosting dapat diandalkan setelah cache habis.

## Hal yang paling penting sebelum lomba

1. **Tampilkan jejak kedua analisis.** Pada uji sintetis, perbandingan berhenti tanpa draf. Tawar balik menghasilkan draf yang menunggu persetujuan. Gunakan port 3140 untuk memperlihatkan mode lokal tanpa kuota.
2. **Validasi pendaftaran email.** Pastikan email konfirmasi Supabase tiba di kotak masuk tim dan tautannya mengarah ke aplikasi. Login ulang dan pemisahan akses PDF sudah diuji dengan dua akun terkonfirmasi.
3. **Verifikasi data pasar.** Periksa sumber yang tampil di Vercel dan tanggal terakhir sebelum demonstrasi. Uji Jawa Timur terhadap Panel Harga pada 31 Desember 2026 mencatat cabai merah keriting Rp42.411/kg. Arsip provinsi tersedia untuk 100 pasangan komoditas dan provinsi. [Arsip Bapanas Agustus 2026, halaman 21](https://data.badanpangan.go.id/nfs_storage/public/publication/documents/1796616639.pdf#page=21) tetap diberi label historis. Jangan menyebutnya harga hari ini.
4. **Uji di lapangan.** Ukur waktu muat lewat jaringan seluler dan periksa pemulihan saat kuota layanan habis. Pertahankan sistem uji internal sebagai tujuan bawaan demo.
5. **Validasi dengan calon pengguna.** Amati apakah petani memahami selisih perbandingan, arti susut dan keputusan yang akan diambil. Catat waktu dan kesulitan. Angka simulasi belum membuktikan peningkatan pendapatan di lapangan.

## Alur pengecekan singkat

- Buka **Coba Demo Gratis → Cabai Merah Keriting → Bandingkan rincian**. Bu Sari unggul Rp930.000 dibanding tawaran awal Pak Hendra.
- Perhatikan susut 60 kg milik Pak Hendra. Nilainya Rp1.680.000. Sisa bobot 1.140 kg dikalikan harga lalu dikurangi ongkir dan kemasan Rp450.000. Hasilnya Rp31.470.000. Nilai susut sudah tercermin dalam bobot yang dibayar.
- Pilih Pak Hendra. Tanpa perubahan ongkir, harga minimum untuk menyamai Bu Sari adalah Rp28.816/kg. Bila ongkir ditanggung pembeli, angka menjadi Rp28.509/kg.
- Kembali ke syarat awal, siapkan draf Rp29.000/kg dan periksa keputusan persetujuan. Setelah POST uji, catat contoh balasan pengepul secara manual. Konfirmasi kesepakatan akhir hanya setelah syarat benar.
- Pada simulasi ini, Rp32.610.000 berarti Rp1.140.000 di atas tawaran awal Pak Hendra atau Rp210.000 di atas tawaran Bu Sari. Kedua selisih memakai pembanding berbeda.
- Ulangi dengan penolakan satu tawaran dan dengan pesan yang berisi komisi dalam persen. Periksa bahwa draf lama dibatalkan, komisi meminta total rupiah, dan tidak ada pengiriman otomatis.

## Uji Vercel

[PanenDeal di Vercel](https://panen-deal.vercel.app) dapat dibuka tanpa akun Vercel. Untuk penjurian, gunakan **Coba Demo Gratis** dengan data contoh. Pengujian berikut dilakukan pada deployment awal sebelum pembaruan antarmuka konfirmasi.

| Pemeriksaan | Hasil |
|---|---|
| Halaman umum | Beranda, login, pendaftaran dan `/api/health` merespons HTTP 200. URL kanonis dan gambar Open Graph memakai domain produksi. Tampilan 1366 dan 390 piksel tidak meluap secara horizontal. |
| Kinerja beranda | Tiga pengukuran ulang Chrome per lebar layar. LCP desktop 1.948, 3.880 dan 1.424 ms. LCP layar 390 piksel 1.416, 996 dan 844 ms. Satu pengukuran ulang melampaui target 2.500 ms. Ini simulasi ukuran layar di komputer, bukan pengukuran jaringan seluler. |
| Persetujuan | Basis data PostgreSQL aktif. Gemini membuat draf Rp29.000/kg dalam tiga panggilan. Draf belum dikirim saat diperiksa. Penerima internal merespons HTTP 200 sesudah persetujuan. Tidak ada pesan ke pengepul. |
| Bukti transaksi | PDF tawar balik dan nota berhasil dibaca. Nilai bersih Rp32.610.000 bertahan setelah halaman dimuat ulang dan muncul di riwayat. Sesi demo ditutup dan akses tanpa sesi kembali mendapat HTTP 401. |
| Akun | Konfirmasi email aktif. Dashboard menunjukkan Site URL produksi dan satu URL pengalihan ke `/login`. [Layanan email bawaan Supabase](https://supabase.com/docs/guides/auth/auth-smtp) terbatas pada alamat anggota tim. Uji layar konfirmasi, galat dan penanganan fragmen memakai data sintetis. |
| Batas uji | Pengujian awal ini dilakukan sebelum integrasi Panel Harga. Uji ini tidak mencakup pengiriman email sungguhan, webhook eksternal atau penyimpanan PDF akun terdaftar dari Vercel. |

## Bukti uji integrasi Supabase

[Buka pratinjau yang terhubung ke Supabase](http://127.0.0.1:3145/) atau gunakan [panduan peluncuran](Panduan-Cloud-PanenDeal.html#salinan). Pengujian bagian ini menggunakan server web di komputer pemilik. Proyek Supabase Singapura menyediakan database, autentikasi dan arsip privat. Versi SQLite tetap tersedia di port 3140.

| Pemeriksaan | Hasil |
|---|---|
| Build produksi dan TypeScript | Lulus. |
| Pengujian otomatis | 24 lulus, termasuk operasi Edge dan simulasi kegagalan model. |
| Chrome dengan PostgreSQL Supabase | 10 skenario lulus. Satu skenario khusus akun SQLite dilewati. Tiga ukuran layar panduan dan satu uji pemisahan sesi dua server lulus terpisah. |
| Database dan fungsi Edge | Migrasi lima tabel dan pemicu aktif. Akses klien langsung dicabut. Permintaan tanpa kunci server menerima 403. Nama operasi di luar daftar ditolak. Pemeriksaan Supabase mencatat RLS tanpa kebijakan klien sebagai informasi. |
| Auth dan Storage nyata | Dua akun sintetis terkonfirmasi berhasil masuk. Usulan Rp29.000/kg diterima penerima internal. Transaksi terkunci Rp32.610.000 dan dua jenis PDF tersimpan di bucket privat. Akun B menerima 404 untuk kedua dokumen milik A. Nota A tersedia setelah login ulang. |
| Pembersihan uji | Dua akun terkonfirmasi dan dua PDF uji dihapus. Operasi sementara untuk data uji dinonaktifkan dan diverifikasi dengan 404. Sesi demo Chrome memakai kebijakan kedaluwarsa demo biasa. |
| Gemini melalui Chrome | Lulus dalam mode AI_AGENT. Perbandingan memerlukan 2 panggilan model (3.694 ms). Penyusunan draf memerlukan 3 panggilan model (2.751 ms). Tidak ada pengiriman atau penguncian. Durasi merupakan satu pengamatan per skenario. |
| Belum diverifikasi | Pendaftaran melalui kotak masuk nyata dan webhook pihak ketiga. |

## Bukti uji pada audit sebelumnya

| Pemeriksaan | Hasil lokal |
|---|---|
| `npm run check` dan `npm run build` | Lulus. Rute publik utama dibuat statis. |
| `npm test` | 15 lulus. Mencakup perhitungan, klarifikasi, pembatasan instruksi, harga, kegagalan layanan dan pemanggilan alat dengan model tiruan. |
| `npm run e2e` dengan `PD_ACCOUNT_TEST=local` | 11 lulus di Chrome dengan server produksi lokal dan SQLite uji. Mencakup alur 1366 dan 390 piksel, halaman publik 1440 dan 360 piksel, akun, persetujuan, riwayat dan dua dokumen PDF. |
| `node --test tests/storage.test.mjs` | 1 lulus dengan server tiruan lokal. |
| PostgreSQL dan layanan eksternal | PostgreSQL lokal sudah diuji di iterasi sebelumnya. Rangkaian browser terbaru memakai SQLite. Tidak ada pengujian langsung ke Gemini, Supabase cloud, data harga provinsi, webhook eksternal atau Vercel pada iterasi ini. |
