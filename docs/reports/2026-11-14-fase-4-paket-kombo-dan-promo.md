# Laporan Penyelesaian: Fase 4 — Paket Kombo & Promo Pemasaran

**Tanggal:** 2026-11-14  
**Peran:** role-backend & role-frontend (KruAI Team)  
**Status:** Selesai (Completed & Verified)  
**Tautan Dokumen Terkait:**
- Basis Data: [0004_premium_hulk.sql](file:///home/kangjessy/Documents/projects/sangray-app/src/database/migrations/0004_premium_hulk.sql)
- Backend Promotions Engine: [promotions.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/promotions/promotions.module.ts)
- Backend Test Suite: [promotions.spec.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/promotions/promotions.spec.ts)
- Frontend Admin Drawer: [AdminPromotionsModal.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/AdminPromotionsModal.vue)
- Frontend Beranda: [HomeView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/HomeView.vue)
- Frontend Checkout: [CheckoutView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CheckoutView.vue)

---

## 1. Ringkasan Eksekutif

Fase 4 berhasil mengimplementasikan seluruh ekosistem **Paket Kombo & Promo Pemasaran** dari hulu ke hilir (*end-to-end*):
1. **Fitur Harga Coret (Strikethrough Price) & Paket Kombo:** Memberi fleksibilitas bagi pemilik kafe untuk memamerkan diskon menu dan produk bundling hemat (misalnya paket sarapan dan nongkrong) dengan penanda visual hemat yang mencolok di beranda, modal detail, dan formulir admin.
2. **Promotions Engine Komprehensif:** Mendukung tiga variasi promo: potongan tetap (`fixed`), diskon persentase (`percentage`) dengan plafon maksimal diskon, dan bebas ongkos kirim (`free_delivery`) dengan subsidi pengantaran.
3. **Penyemaian Data Riil Kafe Sangray:** 1 Kategori Baru (*Paket Kombo Hemat*), 3 Menu Kombo (*Paket Sarapan Kisahku + Croissant*, *Paket Nongkrong Duo + Fries*, *Paket Ramean 4 Cup Kisahku*), dan 3 Kode Kupon Aktif (`DISKON5RB`, `GRATISONGKIR`, `SANGRAYSERU10`).
4. **Pengalaman Pengguna (Customer UX) Tanpa Gesekan:** Strip kupon promo dengan salin kode satu ketukan di bawah banner beranda, serta Drawer Voucher interaktif di halaman checkout dengan validasi real-time dan pemisahan transparan antara diskon menu dan subsidi pengantaran.
5. **Ergonomi Admin Modern:** Pengelolaan voucher promo lengkap (daftar, buat baru, toggle aktif/nonaktif, dan hapus) menggunakan Bottom Sheet (`AppDrawer` via `vaul-vue`) yang ramah layar sentuh mobile.

---

## 2. Rincian Implementasi per Lapisan

### A. Basis Data & Migrasi (`src/database/`)
- Menambahkan kolom `original_price` (tipe `bigint`, opsional) pada tabel `products` di `schema.ts`.
- Membuat tabel baru `promotions` yang mencakup:
  - `code` (varchar 50, unik kondisional), `discount_type` (`fixed` | `percentage` | `free_delivery`), `discount_value` (`bigint`), `minimum_subtotal` (`bigint`), `maximum_discount` (`bigint`), `maximum_delivery_subsidy` (`bigint`), `delivery_scope` (`varchar`), rentang waktu `starts_at` & `ends_at`, serta flag `is_active`.
- Menjalankan migrasi idempoten `0004_premium_hulk.sql` pada basis data PostgreSQL `cafe_ordering`.

### B. Backend Engine & API (`src/modules/promotions/` & `src/modules/orders/`)
- **DTO Validation (Zod):**
  - Menerapkan arsitektur validasi terpisah untuk menghindari kendala Zod v4 `.partial()` pada skema refinement: `basePromotionSchema` diturunkan ke `createPromotionSchema` dan `updatePromotionSchema`.
- **Public & Admin REST API:**
  - `GET /api/v1/promotions/active`: Mengembalikan kupon promo yang sedang berlaku untuk pelanggan.
  - `POST /api/v1/promotions/validate`: Memvalidasi kode kupon terhadap nominal keranjang belanja & ongkir, mengembalikan breakdown nominal diskon produk dan diskon ongkir.
  - `GET /api/v1/admin/promotions`, `POST`, `PATCH /:id`, `DELETE /:id`: Manajemen CRUD promo penuh terproteksi `AdminAuthGuard`.
- **Integrasi Checkout (`orders.repository.ts`):**
  - Menghitung diskon produk dan diskon ongkir secara terpisah dan akurat sebelum memverifikasi batas COD Rp 50.000 (ADR-007).

### C. Antarmuka Pengguna Admin (`frontend/src/`)
- **Admin Promotions Drawer (`AdminPromotionsModal.vue`):**
  - Menggunakan `AppDrawer` (`vaul-vue`) sesuai kaidah mobile-first.
  - Menyediakan filter cepat, tombol saklar aktif/nonaktif kupon, serta formulir pembuatan voucher lengkap dengan pemilih tipe diskon (Nominal Tetap, Persentase %, atau Bebas Ongkir).
  - Tombol akses cepat berikon `<Tag />` disematkan pada bar navigasi atas di `AdminView.vue`.
- **Formulir Produk & Quick Edit (`AdminProductFormView.vue` & `AdminView.vue`):**
  - Menambahkan kolom input "Harga Coret / Asli (Rp)" di Bagian 4 (Harga & Inventori) dengan pratinjau kalkulasi persentase diskon langsung saat diketik.

### D. Antarmuka Pelanggan & Alur Belanja (`HomeView.vue` & `CheckoutView.vue`):**
- **Etalase Promo Beranda (`HomeView.vue`):**
  - Strip horizontal scroll voucher promo berjarak mikro tepat di bawah banner hero, dilengkapi tombol satu ketukan "Salin Kode" dengan animasi visual "Tersalin!".
  - Kartu produk mode List & Grid menampilkan harga coret abu-abu dan badge diskon hijau kontras `[ Hemat Rp X ]` dengan angka tabular (`tabular-nums`).
- **Drawer Voucher Checkout (`CheckoutView.vue`):**
  - Terhubung ke API real-time `/promotions/active` dan `/promotions/validate`.
  - Indikator keterpenuhan syarat belanja: Menampilkan notifikasi *"Kurang Rp X lagi untuk pakai promo ini"* jika subtotal belum mencapai batas minimum.
  - Rincian Pembayaran Transparan: Menampilkan baris tersendiri untuk *Diskon Menu* dan *Subsidi Ongkir* sehingga pelanggan paham asal potongan tagihan.
  - Sinkronisasi Reaktif Otomatis: Jika pelanggan mengubah item keranjang atau tipe pengantaran dan syarat minimum tidak lagi terpenuhi, sistem secara anggun melepas kupon dan memberi pemberitahuan tanpa membuat alur pemesanan macet.

---

## 3. Bukti Verifikasi Mutu & Pengujian Otomatis

### A. Pengujian Backend (`npm test`)
- Seluruh **47 pengujian otomatis** pada **17 test suite** lulus 100% tanpa kegagalan:
  - `Catalog Module` (Unit, DTO, Transaksi, Availability): 100% Pass
  - `Operations Module` (Store Status, Emergency Toggle, Alfagift Slots): 100% Pass
  - `Orders Module` (Idempotency, COD Limit, Tracking, PO Guard): 100% Pass
  - `Payments Module` (Instructions, QRIS, BCA, Manual Confirm): 100% Pass
  - `Pricing Module` (Haversine Distance, Courier Logistics): 100% Pass
  - `Promotions Module` (Admin CRUD, Duplicate Check, Public Active, Multi-type Calculations): 100% Pass
- **Waktu Eksekusi Tes:** 11.63 detik.

### B. Kompilasi Frontend (`cd frontend && npm run build`)
- `vue-tsc -b && vite build` selesai dalam 14.76 detik dengan status **0 errors**:
  - `dist/index.html` (1.10 kB)
  - `dist/assets/index-ByWRJQaW.css` (66.14 kB)
  - `dist/assets/index-CZ_kr-is.js` (538.11 kB)
  - `dist/assets/AdminProductFormView-Dg2IkNRh.js` (22.41 kB)
  - `dist/assets/AdminOrderDetailView-BO6Gr4sk.js` (26.80 kB)

---

## 4. Log Penyimpangan & Keputusan
- *Tidak ada penyimpangan arsitektur.* Seluruh implementasi mematuhi ADR yang ada (ADR-007 Batas COD, Doktrin Anti-AI-Slop, Mobile-First Bottom Sheet via `vaul-vue`, dan angka `tabular-nums`).
- Perbaikan teknis Zod v4 diterapkan: deklarasi skema dasar tanpa refinement sebelum di-partial untuk pembaruan admin.
- Index partial unik pada kode kupon PostgreSQL diselaraskan dengan klausa `ON CONFLICT (code) WHERE code IS NOT NULL` pada skrip seed.

---

## 5. Kesimpulan & Penutup
Fase 4 (Paket Kombo & Promo Pemasaran) telah selesai seutuhnya dan terverifikasi secara produksi. Ekosistem pemesanan kafe Sangray kini memiliki mesin promosi yang tangguh, etalase paket kombo yang menarik, dan alur checkout yang transparan bagi pelanggan.
