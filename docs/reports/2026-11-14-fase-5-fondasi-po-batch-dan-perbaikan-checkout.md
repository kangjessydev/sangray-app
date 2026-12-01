# Laporan Penyelesaian: Fase 5 — Fondasi Pre-Order Batch, Pemisahan Keranjang, & Perbaikan Checkout

**Tanggal:** 2026-11-14  
**Peran:** role-backend & role-frontend (KruAI Team)  
**Status:** Selesai (Completed & Verified)  
**Tautan Dokumen Terkait:**
- Basis Data: [0005_clever_the_twelve.sql](file:///home/kangjessy/Documents/projects/sangray-app/src/database/migrations/0005_clever_the_twelve.sql)
- Backend Preorder Module: [preorder.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/preorder/preorder.module.ts)
- Backend Test Suite: [preorder.spec.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/preorder/preorder.spec.ts)
- Frontend Store Keranjang: [cart.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/stores/cart.ts)
- Frontend Halaman Pre-Order: [PreorderView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/PreorderView.vue)
- Frontend Beranda: [HomeView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/HomeView.vue)
- Frontend Checkout: [CheckoutView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CheckoutView.vue)

---

## 1. Ringkasan Eksekutif

Fase 5 menyelesaikan seluruh perbaikan mendasar dan arsitektur Pre-Order yang diinstruksikan oleh user:
1. **Pre-Order Berbasis Batch Tanggal Tertentu (Bukan Rolling H-X):**
   - Admin mengatur jadwal batch: tanggal pemesanan dibuka (`orderOpensAt`), batas penutupan/cut-off (`orderClosesAt`), dan tanggal pengantaran serentak (`deliveryDate`).
   - Jam pengantaran tidak lagi dipaksa memilih slot 1 jam; pengantaran dikoordinasikan secara fleksibel dan personal melalui WhatsApp oleh barista/kurir kafe.
2. **Pemisahan Keranjang Belanja (Strict Cart Segregation):**
   - Mencegah percampuran pesanan menu siap saji harian dengan menu batch Pre-Order dalam satu invoice pesanan.
   - Dilindungi di dua lapis: Guard Backend (`orders.repository.ts`, 400 Bad Request) dan Modal Konfirmasi Frontend (`AppModal` di `HomeView.vue` dan `PreorderView.vue`).
3. **Pemisahan Etalase Pre-Order Bersih (`/preorder`):**
   - Memindahkan seluruh menu PO dari katalog harian beranda ke halaman khusus `/preorder` sehingga beranda utama tetap fokus pada menu siap saji harian.
   - Menambahkan banner/chip penunjuk Pre-Order di beranda dan tab navigasi "Pre-Order" berikon `<Calendar />` pada bottom bar pelanggan.
4. **Perbaikan Validasi Form Checkout & Empty Guard:**
   - Menyelesaikan kendala pesan ambigu *"Validasi input gagal"* dengan memformat rincian nama kolom dan pesan validasi spesifik (`ZodValidationPipe` di `http.common.ts`).
   - Melengkapi validasi client-side (nama min. 2 karakter, regex nomor WhatsApp Indonesia, alamat pengantaran).
   - Penanda visual merah (`ring-rose-500`), pesan error per input, dan auto-scroll otomatis ke field bermasalah.
   - Empty Cart Guard: Menampilkan kartu ramah saat keranjang kosong disertai tombol CTA *"Kembali ke Menu Utama"* serta menyembunyikan form dan bar pemesanan bawah.

---

## 2. Rincian Implementasi per Lapisan

### A. Basis Data & Migrasi (`src/database/`)
- Membuat tabel baru `po_batches` dengan kolom `id`, `name`, `description`, `order_opens_at`, `order_closes_at`, `delivery_date`, `is_active`, `created_at`, `updated_at`.
- Menambahkan kolom `po_batch_id` pada tabel `products` yang berelasi foreign key ke `po_batches.id`.
- Menerapkan file migrasi SQL `0005_clever_the_twelve.sql` ke PostgreSQL `cafe_ordering`.
- Menyemai batch aktif *"PO Batch Akhir Pekan Spesial Sangray"* pada `seed.ts` dan menghubungkan produk "Kopi Susu Literan Sangray (1L)" dan "Artisan Canelé Box of 4".

### B. Backend API & Validasi (`src/modules/preorder/` & `src/modules/orders/`)
- **Modul Pre-Order (`preorder/`):**
  - `GET /api/v1/preorder/active-batch`: Mengembalikan batch aktif dan produk yang terasosiasi.
  - `GET`, `POST`, `PATCH`, `DELETE` pada `/api/v1/admin/preorder/batches`: Operasi CRUD batch terproteksi token JWT admin.
- **Guard Segregasi & Validasi Batch (`orders.repository.ts`):**
  - Menolak pencampuran item PO dan reguler dengan pesan penjelas.
  - Memverifikasi jendela waktu pemesanan batch (`now >= orderOpensAt` dan `now <= orderClosesAt`).
  - Mengisi waktu pengantaran terjadwal berdasarkan tanggal batch PO tanpa memaksakan slot 1 jam.
- **Peningkatan Pesan Kesalahan Zod (`http.common.ts`):**
  - Mengonversi format error Zod menjadi string informatif: `Validasi input gagal: [field]: [message]` sehingga frontend dapat mengekstrak nama field yang bermasalah.
- **Pengujian Unit & Integrasi (`npm test`):**
  - Seluruh 53 tes di 21 test suites lulus 100% tanpa error.

### C. Antarmuka Pelanggan & Alur Belanja (`frontend/src/`)
- **Store Keranjang (`stores/cart.ts`):**
  - Menambahkan computed `cartType` ('empty' | 'regular' | 'preorder').
  - Menambahkan fungsi pembatas `canAddItem(newItem)` dan fungsi penggantian `replaceCartWith(newItem)`.
- **Halaman Khusus Pre-Order (`views/PreorderView.vue`):**
  - Menampilkan kartu showcase batch aktif, hitung mundur batas order, tanggal pengantaran serentak, dan catatan koordinasi WhatsApp.
  - Menampilkan katalog menu batch PO dengan kartu eksklusif dan bottom sheet kustomisasi varian/addons.
  - Dilengkapi dialog konfirmasi `AppModal` jika keranjang saat ini berisi menu harian.
  - Sticky cart bar bawah khusus Pre-Order menuju `/checkout`.
- **Pembersihan Beranda (`views/HomeView.vue`):**
  - Menyaring produk PO dari etalase reguler dan counter kategori.
  - Menampilkan Banner Pre-Order Batch bergradasi violet dengan tombol pintas ke `/preorder`.
  - Melindungi keranjang dengan `AppModal` jika pengguna mencoba menambahkan menu reguler saat keranjang berisi PO.
- **Navigasi Utama (`components/BottomNav.vue`):**
  - Menambahkan tab "Pre-Order" berikon `<Calendar />` di navigasi pelanggan.
- **Penyempurnaan Halaman Checkout (`views/CheckoutView.vue`):**
  - Empty State Guard dengan tombol aksi "Kembali ke Menu Utama".
  - Kartu Jadwal Pengantaran PO Batch (menampilkan tanggal pengantaran serentak batch aktif dan informasi koordinasi via WhatsApp).
  - Validasi field form mendalam, highlight visual merah, dan auto-scroll ke field error pertama.

---

## 3. Bukti Verifikasi

1. **Pengujian Backend:**
   ```
   npm test
   ✔ Catalog Module — Unit & End-to-End Tests
   ✔ Operations Module — Store Hours, Status & Emergency Toggle Tests
   ✔ Orders Module — Checkout, Idempotency, COD Limit, & Tracking Tests
   ✔ Payments Module — Payment Instructions & Admin Confirmation Tests
   ✔ Preorder Module & Cart Segregation Tests
   ✔ Pricing Module — Delivery Engine & Single Courier Logistics Tests
   ✔ Promotions Module — Public & Admin Endpoints, Validation & Discount Calculations
   ℹ tests 53 | suites 21 | pass 53 | fail 0 | cancelled 0
   ```
2. **Kompilasi & Build Frontend:**
   ```
   npm --prefix frontend run build
   vite v6.4.6 building for production...
   ✓ 2259 modules transformed.
   dist/index.html                                 1.10 kB │ gzip:   0.60 kB
   dist/assets/index-C3MVwqCE.css                 68.72 kB │ gzip:  15.31 kB
   dist/assets/PreorderView-Ytq3BDRD.js           19.29 kB │ gzip:   6.14 kB
   dist/assets/index-DANcTKGm.js                 546.61 kB │ gzip: 159.46 kB
   ✓ built in 12.77s
   ```
3. **Pencatatan Perubahan:**
   - `CHANGELOG.md` diperbarui di bagian `[Unreleased]`.
   - `docs/decisions.md` telah memuat ADR-009 (PO Batch & Cart Segregation).

---

## 4. Langkah Selanjutnya (Fase 6 & 7)

- **Fase 6:** CMS Banner Promosi Relasional di Admin, Halaman Detail `/promo/:slug`, dan Penataan Ulang Beranda (Carousel Banner -> Paket Kombo -> Voucher Strip -> Menu Reguler).
- **Fase 7:** Cek Lokasi Awal (Early Delivery Range Check Bar pada Header Beranda), Cart Drawer (Bottom Sheet) sebelum Checkout, dan Kalibrasi Presisi GPS Leaflet.
