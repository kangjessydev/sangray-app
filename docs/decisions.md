# Catatan Keputusan Arsitektur (ADR)

Dokumen ini mencatat keputusan arsitektur, pilihan stack, dan trade-off yang disepakati bersama User.

---

## ADR-001: Stack dan arsitektur awal (2026-11-11) - disepakati user
- NestJS + TypeScript + PostgreSQL + Drizzle ORM, REST, modular monolith; Vue 3 + Vite PWA nanti; deploy VPS.
- Admin, kurir, dan pelanggan **satu aplikasi Vue** yang sama.
- Sumber: `prompt.md`, jawaban user 2026-11-11.

## ADR-002: Pendekatan UI (2026-11-11) - disepakati user
- Mobile-first murni, desktop hanya mengikuti. Gaya mengacu pola UX Gojek (tanpa aset atau merek aslinya).

## ADR-003: Cara kerja tim (2026-11-11) - disepakati user
- Profil risiko **ketat**. Peran pembangun **wajib meminta izin user** di setiap langkah (tanpa delegasi berkelanjutan).
- ZIP blueprint boleh diekstrak ke root `sangray-app`.

## ADR-004: Versi stack (2026-11-11) - disepakati user
- Pakai versi di blueprint (NestJS ^11, TypeScript ^5.8, drizzle-orm ^0.44). Alasan: menghindari ketidaksesuaian pengetahuan AI dengan versi terbaru.
- Upgrade ke NestJS 12 / TS 7 adalah tugas terpisah setelah fondasi stabil.

## ADR-005: Arah desain (2026-11-11) - disepakati user
- Hijau daun tua, aset gratis, nada teks santai ramah. Font dan motion diserahkan ke asisten (usulan di project-brief.md).

## ADR-006: Lokasi Kafe & Aturan Kurir Tunggal (2026-11-12) - disepakati user
- Lokasi kafe ditetapkan di Soreang Bandung (`-7.0278929, 107.5453638`).
- Batas kurir kafe ditetapkan 3.000m (menjangkau Katapang).
- Operasional kurir internal dijalankan oleh kurir tunggal (owner sendiri).
- Perhitungan estimasi waktu pengiriman (*ETA*) wajib memperhitungkan pesanan kurir kafe yang sedang aktif/berjalan (waktu bolak-balik pengantaran).

## ADR-007: Kebijakan 3 Opsi Pengiriman, Batas COD Rp 50.000, & Kupon Dinamis (2026-11-12) - disepakati user
- **3 Opsi Pemenuhan Pesanan (Fulfillment Comparison):**
  - Setiap perhitungan checkout menyediakan 3 opsi: `pickup` (ambil sendiri), `cafe_courier` (kurir kafe hemat), dan `gosend_estimate` (kurir instan cepat).
  - Jarak $> 3.000$ m: Kurir kafe nonaktif (*disabled* dengan keterangan melebihi radius 3 km).
  - Kurir kafe sedang di jalan (`onRoadCount > 0`): Kurir kafe tetap bisa dipilih namun diberi penanda waktu antrean bolak-balik (+20 mnt/trip) dan banner peringatan menyarankan GoSend sebagai opsi instan.
- **Kupon Diskon & Subsidi Ongkir (Admin Configurable):**
  - Admin/Owner bebas membuat aturan kupon potongan ongkir (misal: subsidi Rp 5.000 dengan syarat minimal belanja tertentu) via tabel `promotions`.
  - Kupon mendukung input kode voucher maupun *auto-apply* jika syarat terpenuhi.
- **Aturan Pembayaran & Batas COD Rp 50.000:**
  - Total nilai order (Subtotal + Ongkir - Diskon) $\le$ Rp 50.000: Pembayaran **COD / Tunai** aktif.
  - Total nilai order $>$ Rp 50.000: Pembayaran COD dinonaktifkan (wajib transfer non-tunai demi keamanan kafe dari pembeli fiktif).
  - Pilihan transfer non-tunai terdiri dari: **Transfer Rekening Bank Pribadi** dan **GoPay / QRIS Merchant**.
  - **Nominal Uang COD & 3 Rekomendasi Pecahan Kembalian:** Pada opsi COD, sistem menyediakan 3 tombol rekomendasi pecahan uang (Uang Pas, pembulatan pecahan terdekat, dan pecahan Rp 50.000) beserta kalkulasi kembalian otomatis yang dicatat ke pesanan sehingga kurir/kasir dapat menyiapkan uang kembalian sebelum berangkat.

## ADR-008: Sistem Pengantaran Terjadwal Model Alfagift (2026-11-14) - disepakati user
- Pengantaran mendukung model terjadwal (slot 1 jam dinamis, 09:00 - 21:00 WIB) dengan buffer persiapan 45 menit.
- Pelanggan dapat melakukan pemesanan di luar jam buka operasional kafe (misal subuh jam 06:00) dengan memilih jadwal pengantaran mulai jam 09:00 pagi.
- Dasbor admin dan kurir menampilkan badge jam target pengantaran (`[ ⏰ Slot: XX:XX - YY:YY ]`).

## ADR-009: Sistem Pre-Order Batch Global Berbasis Tanggal & Pemisahan Keranjang (2026-11-14) - disepakati user
- **Pemisahan Keranjang (Cart Segregation):** Keranjang belanja dipisah secara tegas antara menu reguler (siap saji) dan menu Pre-Order (PO). Sistem menolak pencampuran kedua kategori dan menampilkan modal konfirmasi untuk mengosongkan keranjang jika pelanggan berpindah kategori.
- **Model Batch Pre-Order Berbasis Tanggal:** Pre-Order diatur oleh Admin dalam bentuk Event Batch Global (bukan rolling H-X). Admin menentukan tanggal buka PO, tanggal batas akhir (*cut-off*), dan tanggal pengantaran serentak.
- **Fleksibilitas Jam Antar PO:** Jam pengantaran pesanan PO tidak kaku per jam di checkout; pelanggan diinfokan bahwa pengantaran dilakukan pada tanggal serentak dan jam pastinya dikoordinasikan via WhatsApp serta halaman pelacakan.
- **Pemisahan Ruang Menu PO:** Menu Pre-Order ditempatkan pada halaman/tab tersendiri (misal `/preorder`) agar katalog beranda reguler tetap bersih.

## ADR-011: Kebijakan Logistik Presisi, Ongkir Berjenjang Otomatis, Voucher PO, & Invoice Cetak (2026-11-14) - disepakati user
- **Logistik & Ongkir Berjenjang Otomatis (GoFood-Model Automatic Delivery Discounts):**
  - Tarif dasar Kurir Kafe ditetapkan Rp 8.000 dengan diskon ongkir otomatis berbasis nilai belanja (threshold minimal Rp 25.000).
  - **Zona 1 (< 500m / Tetangga Walking Distance):**
    - Belanja >= Rp 25.000: Ongkir Rp 0 (Gratis Penuh).
    - Belanja < Rp 25.000: Ongkir Rp 3.000.
  - **Zona 2 (500m s/d 3 km / Area Kurir Kafe):**
    - Belanja >= Rp 25.000: Ongkir Rp 5.000 flat (diskon otomatis Rp 3.000).
    - Belanja < Rp 25.000: Ongkir Rp 8.000 flat (tarif dasar untuk menutup biaya kurir 1 cup).
  - **Zona 3 (> 3 km):** Otomatis dialihkan ke GoSend Instan / GrabExpress (Rp 12.000+); Kurir Kafe dinonaktifkan secara tegas.
  - **Smart Auto-Select Kurir Termurah:** Sistem secara otomatis memilihkan opsi pengiriman dengan biaya paling hemat sebagai default di checkout dan menandainya dengan badge *"Paling Hemat"*.
  - **Pesan Penyemangat Keranjang (Progressive Upsell):** Menampilkan sisa nilai belanja menuju diskon ongkir berikutnya (misal: *"Tambah Rp 10.000 lagi untuk nikmati diskon ongkir!"*).
- **Jam Operasional Kurir Kafe & Grace Period:**
  - Kurir Kafe aktif pukul 09:00 - 18:00 WIB. Setelah 18:00 WIB, pengantaran dialihkan ke GoSend atau Pickup mandiri.
  - Server memberikan toleransi (*grace period*) 10 menit jika pelanggan membuka checkout sebelum jam 18:00 WIB. Jika submit melebihi toleransi, pesanan dialihkan secara ramah ke GoSend tanpa mereset form.
- **Voucher Ongkir Khusus Pre-Order (PO) & Kurir Target:**
  - Skema promosi mendukung relasi ke batch PO (`po_batch_id`) dan kurir yang memenuhi syarat (`applicable_courier`: `all` / `cafe_courier` / `gosend_estimate`).
  - Voucher PO otomatis aktif (*auto-applied*) saat checkout produk PO.
  - Di checkout PO, banner tawaran tambah menu disembunyikan agar pelanggan tidak kembali ke menu reguler.
- **Halaman Sukses, Invoice Cetak Browser, & WhatsApp Direct Link:**
  - Halaman sukses menyediakan tombol Cetak / Unduh Struk Invoice (menggunakan styling print struk kasir termal/A4 gratis via browser).
  - Tombol 1-tap WhatsApp Direct Link (`wa.me`) gratis ke admin kafe dengan template pesan konfirmasi nomor pesanan terformat otomatis.

## ADR-012: Mempertahankan Tabel `payment_webhook_events` & `couriers` sebagai Reserved Schema (2026-11-24) - Fase `Fix-1`
- **Keputusan:** Tabel `payment_webhook_events` dan `couriers` di `src/database/schema.ts` **tetap dipertahankan** (tidak di-drop) sebagai *reserved schema* untuk integrasi tahap berikutnya (menutup temuan audit `F-L07`).
- **Alasan:**
  - `payment_webhook_events` menyiapkan fondasi idempotensi webhook saat migrasi dari konfirmasi transfer/QRIS manual ke payment gateway otomatis (Midtrans/Xendit) tanpa memerlukan perubahan destruktif.
  - `couriers` sudah direferensikan oleh `deliveries.courier_id` (`ON DELETE SET NULL`) dan disiapkan untuk ekspansi dari kurir tunggal (ADR-006) ke manajemen multi-kurir internal.
- **Konsekuensi:** Keduanya didokumentasikan secara eksplisit sebagai *reserved schema* di `docs/project-map.md` agar tidak disalahartikan sebagai tabel yatim (*dead schema*) pada audit mendatang.

## ADR-013: Mesin Tarif Pengiriman Terstruktur & CRUD Dinamis Metode Pengiriman/Pembayaran (2026-11-25) - disepakati user
- **Sumber Riset:** [2026-11-25-research-pricing-shipping-payment.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/reports/2026-11-25-research-pricing-shipping-payment.md) (`role-research`, acuan: WooCommerce Distance/Table Rate, Shopify, GoSend/GrabExpress/Lalamove, MedusaJS v2).
- **Keputusan:**
  1. **Mesin Tarif Ongkir:** Menggunakan **Structured Pricing Builder** (pilihan mode per metode: `flat`, `base_plus_per_km`, `tiered_zones`, dengan dukungan `peak_hour` jam normal vs jam sibuk di semua kurir + *Live Simulator* uji jarak di panel Admin). *Alternatif ditolak:* Visual Puzzle / Free-Text Formula Builder (risiko `NaN`/negatif/over-engineering pada `BIGINT` rupiah untuk profil risiko ketat).
  2. **Pembulatan Mode `base_plus_per_km`:** Dihitung proporsional terhadap kelebihan jarak di atas *free base km*, lalu dibulatkan ke atas ke kelipatan `Rp 1.000`. *Alternatif ditolak:* `Math.ceil` per-km penuh.
  3. **CRUD Dinamis Metode Pengiriman:** Dikelola dari Admin berbasis 3 `fulfillment_kind` kanonis (`pickup`, `internal_courier`, `external_courier`) agar RBAC Kurir (`/kurir`) dan alur link tracking eksternal tetap aman tanpa hardcode nama kurir.
  4. **CRUD Dinamis Metode Pembayaran:** Dikelola dari Admin berbasis 3 *archetype* (`qr_image`, `account_transfer`, `pay_on_fulfillment`), dengan pemisahan eksplisit antara **Bayar di Kasir (Pickup)** (tanpa batas Rp 50rb) dan **COD Kurir (Delivery)** (batas nominal maksimal diatur Admin).
  5. **Gratis / Subsidi Ongkir:** Tetap dikelola terpusat melalui modul `Promotions`/Voucher yang sudah ada untuk mencegah tumpang tindih diskon ongkir otomatis.
- **Konsekuensi:** Migrasi dilakukan secara maju (*zero data loss*) dengan tetap mempertahankan snapshot pesanan historis (`orders.payment_method_code_snapshot`, `deliveries.pricing_rule_snapshot`).

## ADR-014: Sistem Notifikasi In-App & Web Push PWA Mandiri (VAPID) (2026-11-25) - disepakati user
- **Konteks:** Ikon lonceng `/notifikasi` sebelumnya disembunyikan sementara pada Fase `Fix-13` karena belum memiliki sumber event backend. User menyepakati desain notifikasi In-App & Web Push PWA untuk Pelanggan (Guest), Admin, dan Kurir.
- **Keputusan:**
  1. **Notifikasi Pelanggan (Guest tanpa akun):**
     - Ikon lonceng aktif kembali dengan **2 tab ala Alfagift**: **Promo** (mendukung banner + link promo/halaman tujuan) & **Info** (info aplikasi & update status transaksi pesanan guest di perangkat tersebut).
     - **Filter `firstSeenAt`:** Hanya menampilkan notifikasi broadcast sejak `firstSeenAt` pengguna (kecuali yang di-**Pin** oleh Admin), sehingga pengunjung baru tidak kebanjiran notifikasi lama.
  2. **Infrastruktur Web Push PWA (VAPID Mandiri):**
     - Menggunakan protokol **Web Push VAPID mandiri** (library `web-push` di NestJS + Service Worker PWA, 100% gratis tanpa layanan pihak ketiga/FCM, data subscription disimpan di PostgreSQL `push_subscriptions`).
     - Memakai **tombol opt-in ramah** (bukan pop-up langsung saat load) untuk memenuhi syarat klik eksplisit **iOS 16.4+ PWA & Android** agar promo/info penting tetap masuk meski web ditutup.
  3. **Cara Pengiriman Broadcast Promo & Info (Hybrid):**
     - Centang opsional **"Kirim Notifikasi"** pada form Admin Promo & Banner (mencegah spam saat admin sekadar mengedit typo), **ditambah** menu **Broadcast Notifikasi Manual** khusus Admin (kategori Promo/Info, dengan opsi **Pin**).
  4. **Notifikasi Admin & Kurir:**
     - In-App + Web Push **khusus transaksi saja** (pesanan baru, bukti pembayaran masuk, penugasan/update kurir), tanpa broadcast promo.
  5. **Urutan Eksekusi:**
     - **ADR-013** (Mesin Tarif Pengiriman Terstruktur & CRUD Dinamis Metode Pengiriman/Pembayaran) diselesaikan terlebih dahulu hingga stabil & teraudit, baru dilanjutkan dengan **ADR-014**.
- **Konsekuensi:** Pemasangan paket `web-push` (+ `@types/web-push`) di backend dan konfigurasi VAPID key di `.env` akan diverifikasi versinya secara *real-time* saat memasuki fase ADR-014.

## ADR-015: Perombakan Beranda Admin Menjadi Dashboard Laporan & Overview Bisnis (2026-11-26) - disepakati user
- **Konteks:** Beranda Admin (`AdminView.vue`) sebelumnya didominasi kartu shortcut besar dan metrik harian terbatas. User menginginkan Beranda Admin berfungsi sebagai pusat pemantauan bisnis (*Overview & Laporan*) dengan grafik, diagram, dan tabel, sementara shortcut dipadatkan menjadi strip ikon aplikasi di paling atas.
- **Keputusan:**
  1. **Baris Ikon Menu Ringkas (Top App Strip):** 4 ikon sejajar bergaya GoBiz / GrabMerchant (**Pesanan**, **Menu**, **Promo**, **Broadcast**) di bagian paling atas Beranda Admin, langsung diikuti laporan overview.
  2. **Rentang Waktu & Komponen Laporan Lengkap:**
     - Filter periode: **Hari Ini (`today`)**, **7 Hari (`7d`)**, & **30 Hari (`30d`)** (zona waktu `Asia/Jakarta` / WIB).
     - **4 Kartu KPI:** Total Omzet (`completed`), Total Pesanan (+ breakdown diproses/selesai/batal), Rata-rata Nilai Order (*AOV*), & Rating Kafe.
     - **Grafik Tren Omzet:** Grafik batang/area interaktif per jam (untuk `today`) atau per hari (untuk `7d`/`30d`), dengan tooltip & `tabular-nums`.
     - **Diagram Donut Komposisi:** Perbandingan **Metode Pembayaran** & **Tipe Pemenuhan (Delivery vs Pickup)**.
     - **Tabel Ringkas:** **Menu Terlaris (Top 5)** & **Aktivitas Pesanan Terbaru** (dengan empty state jujur saat DB masih kosong `0` baris).
  3. **Agregasi Server-Side (`BIGINT` & WIB):** Dibangun endpoint khusus `GET /api/v1/admin/analytics/overview?range=today|7d|30d` (RBAC `owner`/`manager`/`staff`) agar kalkulasi moneter 100% akurat `BIGINT` di PostgreSQL, cepat tanpa N+1, dan skala produksi.
  4. **Phase-Gating:**
     - **Fase 1 (`role-backend`):** Modul `AnalyticsModule` (`GET /api/v1/admin/analytics/overview`) + unit/integration test + update `api-specs.md`.
     - **Fase 2 (`role-frontend`):** Perombakan `AdminView.vue` menjadi *orchestrator* ringkas + sub-komponen domain `frontend/src/components/admin/dashboard/` (Top Icon Strip, KPI Grid, Revenue Trend Chart, Composition Donut Charts, Top Products & Recent Activity Tables) + `verify:fe`.
     - **Fase 3 (`role-inspektur`):** Audit E2E & Anti-AI Slop (*Audit-Only Mode*).

## ADR-016: Keputusan Arsitektur Hasil Audit Gelombang 1 — Fase 1A (2026-11-30) - disepakati user
- **Konteks:** Audit mendalam Fase 1A (`docs/reports/2026-11-30-gelombang1-fase1a-db-audit.md`) menemukan 4 Blocker `P0` dan beberapa celah `P1`–`P2` terkait tabel legacy, kuota promo, strategi migrasi Drizzle, dan proteksi hapus master data transaksi.
- **Keputusan (disetujui user 2026-11-30):**
  1. **Tabel Legacy `delivery_zones` & `delivery_pricing_rules` (K2 — Opsi A):** Nonaktifkan auto-seed usang dan tutup endpoint mutasi `/admin/pricing/*` pada paket perbaikan `P1`; tabel dipertahankan sementara sebagai arsip *deprecated* tanpa destruksi data lama.
  2. **Pengembalian Kuota Promo (`promotions.usage_count`) (K3):** Kembalikan kuota (`usage_count - 1`) secara otomatis saat pesanan berstatus `cancelled` maupun `payment_expired` agar kebal terhadap *Quota Exhaustion DoS*.
  3. **Strategi Migrasi Drizzle (K4 — Opsi B):** Teruskan pola migrasi SQL manual yang rapi & terdaftar di `meta/_journal.json`, hapus file yatim `0007_promotions_po_courier.sql` pada paket `P1`, tambahkan uji CI *fresh DB migrate*, dan tidak mengandalkan `drizzle-kit generate` otomatis.
  4. **Proteksi Hapus `po_batches` & Master Data Transaksi (K5 — Opsi A):** Terapkan `ON DELETE RESTRICT` pada relasi transaksi serta wajibkan alur *archive/nonaktif* (`is_active = false`) di service/UI agar histori pembukuan dan cakupan promo PO tidak pernah rusak/bocor.
  5. **Aturan Baku Pengujian Red-First TDD (`role-tester` Mode A):** Mulai paket P1 Fase 1A dan seluruh fitur/perbaikan berikutnya, `role-tester` wajib menulis tes & membuktikan gagal (RED) terlebih dahulu sebelum peran pembangun menulis kode implementasi hingga GREEN.
- **Alternatif yang ditolak:** Menghapus langsung tabel `delivery_zones`/`delivery_pricing_rules`, mengembalikan kuota promo hanya pada `payment_expired`, regenerasi snapshot `drizzle-kit` otomatis, serta membiarkan `ON DELETE SET NULL` tanpa pembatasan.

## ADR-017: Kebijakan Full Cashless (QRIS & Transfer), Gate Kurir Tunggal, & Upload Bukti QRIS Opsional (2026-12-03) - disepakati user
- **Konteks & Riset:** Berdasarkan evaluasi operasional kafe (kurir tunggal/owner) dan riset pembanding aplikasi F&B single-brand (**Fore Coffee**, **Kopi Kenangan**, **Tomoro Coffee**, diverifikasi `2026-12-03`) serta pedoman UX konfirmasi pembayaran (**Baymard Institute** & **Nielsen Norman Group Heuristic #1**), disepakati penyederhanaan metode pembayaran dan penutupan celah sinkronisasi kurir.
- **Keputusan (disetujui user 2026-12-03):**
  1. **Full Cashless di Web App (Supersede sebagian ADR-007 & ADR-013 terkait COD/Tunai):** Pembayaran web hanya menyediakan **QRIS** (`gopay_qris`) dan **Transfer Bank** (`bank_transfer`) untuk seluruh metode pengiriman (`kurir_kafe`, `gosend`, `pickup`). Metode `cash` dan `cash_pickup` dinonaktifkan (`is_active = false`, *zero data loss* — tidak dihapus agar histori pesanan lama tetap utuh dan masih dapat diaktifkan kembali dari Admin bila suatu saat diperlukan). Tidak ada fitur *split payment*.
  2. **Gate 3 Lapis Kurir Tunggal (Menunda Relasi Multi-Kurir):** Karena operasional kurir masih dijalankan oleh owner sendiri, penambahan relasi `couriers.shipping_method_id` ditunda agar tidak *over-engineering*. Status `isCourierOnline` + alasan `courierOfflineReason` disimpan pada konfigurasi `store_operations` (`app_settings` JSONB, tanpa migrasi DDL) dan dihubungkan ke `pricing.service.ts` dengan gate 3 lapis (`shipping_methods.is_active` → `operating_hours` → `isCourierOnline`). Saat kurir offline, metode `internal_courier` diblokir untuk seluruh pesanan (ASAP & terjadwal) dengan menampilkan alasannya di checkout sampai diaktifkan kembali oleh Kurir atau Owner.
  3. **UX Bukti Pembayaran QRIS Opsional:** `gopay_qris` menggunakan `requires_proof = false` (tombol utama *"Saya Sudah Bayar"* tetap aktif tanpa wajib unggah bukti), tetapi area unggah bukti tetap ditampilkan secara eksplisit berlabel **`(Opsional)`** disertai microcopy penenang & estimasi verifikasi kasir, serta tetap dapat disusulkan dari halaman pelacakan selama status masih menunggu verifikasi.
- **Alternatif yang ditolak:** Mempertahankan COD/Tunai maks Rp 50.000, membangun *split payment* COD + QRIS, dan melakukan migrasi skema multi-kurir sebelum armada > 1 kurir dibutuhkan.

## ADR-018: Cut-Line MVP v1.0 Sangray Kopi & Culture & Topik `/role-asisten mvp` (2026-12-05) - disepakati user
- **Konteks:** Setelah audit 4 gelombang dan perbaikan P0/P1/P2/P3 selesai, dilakukan sesi penentuan batas rilis pertama (*MVP Cut-Line*) dengan prinsip *"GoFood versi simpel untuk Sangray Kopi & Culture — stabil, bebas error saat dipakai, bebas data ngaco, dan tampilan User vs Admin 100% sinkron"*.
- **Keputusan (disepakati user 2026-12-05):**
  1. **Topik Khusus `/role-asisten mvp`:** Pembahasan MVP dijadikan Mode/Topik Khusus pada `role-asisten` (`.agents/skills/role-asisten/SKILL.md`), bukan peran baru di `roster.md`, karena sifatnya diskusi *scope guardian* bersama user.
  2. **Fitur Wajib ON di MVP v1.0:**
     - **Alur Pesan & Pengantaran Inti:** Katalog menu & varian/addon, Guest Checkout (Delivery Kurir Internal / GoSend & Ambil Sendiri), Full Cashless (QRIS & Transfer Bank + Upload Bukti), Lacak Pesanan real-time & Invoice PDF, Dashboard & Order Admin + Alarm Kasir, serta Kurir Kafe + Delivery Pass.
     - **Promo & Voucher:** Tetap ON (termasuk filter cashless & validasi tanggal WIB).
     - **Banner Kampanye Beranda:** Tetap ON (dinamis dari Admin).
     - **Broadcast & Web Push Notifikasi:** Wajib ON (dengan konfirmasi kirim & konfigurasi VAPID produksi aktif).
     - **Dashboard Analytics:** Tetap ON (read-only ringkasan omzet, tren, & top menu).
  3. **Non-Goals / Dibekukan (OFF) di MVP v1.0:** Pre-Order (PO), Pesanan Terjadwal (default OFF), dan COD / Pembayaran Tunai (ADR-017).
  4. **Guardrail Pra-Go-Live:** Wajib membersihkan data testing, mengisi data master riil outlet (menu, QRIS, rekening, koordinat, ongkir, jam buka, VAPID), dan melakukan *Dry-Run* 4 skenario nyata di HP Pelanggan + Admin + Kurir sebelum dibuka ke pelanggan.
- **Alternatif yang ditolak:** Membuat peran terpisah `role-mvp` di roster atau menunda Promo/Voucher, Banner, Broadcast/Push, dan Analytics keluar dari v1.0.

## ADR-019: Standar Penanganan Gangguan Mobile & Error UI Seragam (2026-12-06) - disepakati user
- **Konteks & Riset:** Berdasarkan audit pola error di 15+ halaman serta riset **Material Design 3**, **Apple HIG**, dan **Nielsen Norman Group (NN/g)**, disepakati standar tunggal penanganan gangguan jaringan/server/sesi di mobile agar tidak memblokir layar dengan modal, tidak membiarkan *infinite loading*, dan tidak memakai jargon teknis.
- **Keputusan (disetujui user 2026-12-06):**
  1. **5 Pola Baku Gangguan Mobile:**
     - **Offline (`navigator.onLine === false` / `statusCode === 0`):** `GlobalOfflineBanner` persisten di `App.vue`, data lama tetap tampil, hilang otomatis saat online.
     - **Gagal Refresh (data lama sudah tampil):** `InlineErrorBanner` non-destruktif (`role="alert"`) + tombol `Coba Lagi`, **dilarang** menghapus data yang sudah tampil.
     - **Gagal Muat Awal (layar kosong, 5xx / timeout 15 dtk):** Skeleton otomatis diganti `ErrorStateCard` (`role="alert"`) + 1 tombol primer `Coba Lagi` (`min-h-[44px]`).
     - **Gagal Aksi Tombol / Form:** Cukup 1 Toast atau 1 Inline Error di dekat form (**dilarang double error**), input user tetap terjaga.
     - **Sesi Berakhir (`401`) & Terminal (`404`/`410`):** `401` redirect ke `/login` + 1 Toast *"Sesi Anda berakhir, silakan masuk kembali"*; `404`/`410` tampilkan `ErrorStateCard` tanpa tombol `Coba Lagi`. Error `500`/offline saat cek sesi **tidak boleh** me-logout paksa staf (*anti false-logout*).
  2. **Ikon & Bahasa Non-Teknis:** Gunakan ikon ringkas (`WifiOff`, `CloudOff`, `SearchX`) dengan bahasa sehari-hari; dilarang menampilkan jargon teknis (*Error 500*, *Failed to fetch*, dsb.) ke pengguna.
- **Alternatif yang ditolak:** Menggunakan modal dialog untuk error jaringan, membiarkan *skeleton* berputar tanpa batas waktu, atau membiarkan tiap halaman membuat komponen error ad-hoc.








