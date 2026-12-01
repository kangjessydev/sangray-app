# Laporan Penyelesaian: Fase 2 Sistem Pengantaran Terjadwal Model Alfagift

- **Tanggal Pelaksanaan:** 2026-11-14
- **Peran Pelaksana:** `role-asisten`, `role-frontend`, `role-backend`, `role-database`, `role-inspektur`
- **Tujuan:** Mengimplementasikan model pengantaran terjadwal ala Alfagift, memungkinkan pelanggan memesan di luar jam buka fisik kafe (misal: subuh jam 06.00) dengan pengantaran terjadwal mulai jam 09.00 pagi, serta menyediakan pemilihan slot waktu pengantaran di checkout.
- **Status:** **SELESAI (100% Terverifikasi)**

---

## 1. Rincian Implementasi Per Tahap

### Tahap 2A: Skema Database & Constraint Migration
- **Pembaruan Kolom Tabel `orders` ([schema.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/database/schema.ts#L58-L85)):**
  - Kolom `delivery_timing_type`: varchar(20), default `'asap'`, constrained to `('asap', 'scheduled')`.
  - Kolom `delivery_slot_start`: TIMESTAMPTZ (waktu mulai slot antar).
  - Kolom `delivery_slot_end`: TIMESTAMPTZ (waktu selesai slot antar).
  - Indeks performa `orders_scheduled_at_idx` pada kolom `scheduled_at`.
- **Perbaikan Constraint Kritis:**
  - Constraint lama yang membatasi `scheduled_at is null` untuk pesanan delivery telah dicabut dan digantikan dengan aturan baru: pesanan delivery berstatus `scheduled` wajib memiliki `scheduled_at`.
- **File Migrasi Teruji:** [0002_smart_black_crow.sql](file:///home/kangjessy/Documents/projects/sangray-app/src/database/migrations/0002_smart_black_crow.sql) berhasil diterapkan ke database PostgreSQL dengan zero data loss.

### Tahap 2B: Backend API & Service Slot Pengantaran
- **Logika Slot Pengantaran Dinamis ([operations.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/operations/operations.module.ts#L312-L415)):**
  - Jendela operasional online: 09:00 s/d 21:00 WIB (Asia/Jakarta).
  - Slot interval 1 jam: `09:00 - 10:00 WIB`, `10:00 - 11:00 WIB`, dst.
  - Buffer pemesanan minimal 45 menit sebelum slot berakhir untuk pesanan di hari yang sama.
  - Opsi tanggal: "Hari Ini" dan "Besok".
  - Endpoint publik: `GET /api/v1/operations/delivery-slots`.
- **Validasi Checkout Zod ([orders.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders.dto.ts#L30-L75)):**
  - Menambahkan validasi `deliveryTimingType`, `deliverySlotStart`, dan `deliverySlotEnd`.
  - Jika pelanggan memilih pengantaran terjadwal, slot waktu mulai & selesai divalidasi wajib ada.
- **Penyimpanan Transaksional ([orders.repository.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders.repository.ts#L330-L345)):**
  - Menyimpan data slot dan mengaitkannya ke `scheduledAt` secara atomik.

### Tahap 2C: Frontend Checkout & Drawer Waktu Antar Alfagift-Style ([CheckoutView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CheckoutView.vue))
- **Section Waktu Pengantaran Interaktif:**
  - Dwipilihan: ⚡ **Kirim Sekarang (ASAP)** (hanya aktif saat kafe buka di jam operasional) dan ⏰ **Pilih Jam Antar (Terjadwal)**.
- **Drawer Pemilihan Slot Waktu (`AppDrawer` via `vaul-vue`):**
  - Tab ganda "Hari Ini" vs "Besok".
  - Kartu slot interaktif dengan indikator checkmark aktif, status ketersediaan, dan disable otomatis untuk slot yang telah terlewat.
- **Pemesanan Di Luar Jam Buka (Subuh):**
  - Jika kafe sedang tutup fisik, aplikasi secara cerdas mengarahkan ke tab *"Pilih Jam Antar"*, mengizinkan pemesanan, dan mengaktifkan tombol CTA dengan label **"Pesan Terjadwal"**.

### Tahap 2D: Ergonomi Solo-Operator di Dasbor Admin & Papan Kurir
- **Dasbor Admin ([AdminView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminView.vue#L1030-L1055)):**
  - Kartu pesanan Mode List & Mode Grid menampilkan badge indigo kontras `[ ⏰ Slot: 09:00 - 10:00 ]` sehingga barista tidak terburu-buru meracik pesanan subuh yang dijadwalkan siang/sore.
- **Detail Pesanan Admin ([AdminOrderDetailView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminOrderDetailView.vue#L440-L470)):**
  - Kartu ringkasan waktu pengantaran memperjelas target slot pengantaran pelanggan.
- **Papan Kurir ([CourierView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CourierView.vue#L395-L415)):**
  - Kartu kurir menampilkan target jam antar sehingga solo-operator/kurir dapat menyusun rute keberangkatan sesuai jam janji antar.

---

## 2. Bukti Pengujian & Mutu Kode (DoD)

1. **Backend Test Suite (`npm test`):**
   ```
   ✔ Catalog Module — Unit & End-to-End Tests (864.367249ms)
   ✔ Operations Module — Store Hours, Status & Emergency Toggle Tests (702.706494ms)
     ✔ GET /api/v1/operations/delivery-slots mengembalikan slot waktu pengantaran Alfagift-style (21.260937ms)
   ✔ Orders Module — Checkout, Idempotency, COD Limit, & Tracking Tests (1056.873977ms)
     ✔ berhasil membuat pesanan delivery terjadwal (scheduled) dengan slot waktu valid (40.695669ms)
   ✔ Payments Module — Payment Instructions & Admin Confirmation Tests (1359.158849ms)
   ✔ Pricing Module — Delivery Engine & Single Courier Logistics Tests (711.045446ms)
   ℹ tests 35
   ℹ suites 14
   ℹ pass 35
   ℹ fail 0
   ```
   Semua **35 tes lulus 100%**.

2. **Frontend Type Check & Production Build (`npm run build`):**
   ```
   ✓ 2255 modules transformed.
   dist/index.html                                 1.10 kB │ gzip:   0.60 kB
   dist/assets/index-BOBNXY_1.css                 62.54 kB │ gzip:  14.45 kB
   dist/assets/AdminProductFormView-PJg6McB7.js   17.86 kB │ gzip:   5.11 kB
   dist/assets/AdminOrderDetailView-_1ucJoVz.js   25.84 kB │ gzip:   7.38 kB
   dist/assets/index-B3GpQSg2.js                 509.07 kB │ gzip: 150.70 kB
   ✓ built in 13.30s
   ```
   Kompilasi TypeScript (`vue-tsc -b`) dan Vite build **lulus 0 error**.
