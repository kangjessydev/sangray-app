# Laporan Pengerjaan: Fase 3 — Sistem Produk Pre-Order (PO) & Penandaan Batch Pesanan

**Tanggal:** 14 November 2026  
**Status:** Selesai & Terverifikasi Penuh (38/38 Unit Tests Pass, 0 Frontend Build Error)  
**Target:** Penyelesaian Fase 3 dari Roadmap Kafe Sangray (NestJS + PostgreSQL/Drizzle + Vue 3/Tailwind)

---

## 1. Ringkasan Eksekutif
Sesuai rancangan arsitektur dan visi hybrid kafe-Alfagift, Fase 3 berfokus pada implementasi produk **Pre-Order (PO)**. Produk PO (seperti Kopi Susu Literan 1L atau Artisan Pastry Batch Khusus) membutuhkan waktu persiapan (Lead Time $H \ge 1$) dan tidak dapat disajikan secara instan. Sistem kini secara otomatis mengawal (*guard*) pesanan PO mulai dari katalog, checkout, penjadwalan slot, hingga dasbor dapur dan papan kurir.

---

## 2. Rincian Pekerjaan Per Tahap

### Tahap 3A: Skema Basis Data & Migrasi Drizzle
1. **Pembaruan Skema (`src/database/schema.ts`):**
   - Menambahkan kolom `isPreorder: boolean('is_preorder').notNull().default(false)`
   - Menambahkan kolom `preorderLeadDays: integer('preorder_lead_days').notNull().default(1)`
   - Menambahkan kolom `preorderNote: varchar('preorder_note', { length: 150 })`
   - Menambahkan check constraint PostgreSQL: `check('products_preorder_ck', sql\`\${t.preorderLeadDays} >= 1\`)`.
2. **Migrasi SQL (`src/database/migrations/0003_good_toad_men.sql`):**
   - Dihasilkan via `drizzle-kit generate` dan diaplikasikan langsung ke basis data PostgreSQL `cafe_ordering`.

### Tahap 3B: Backend API & Checkout Guard
1. **Catalog DTO (`src/modules/catalog/catalog.dto.ts`):**
   - Memasukkan validasi Zod untuk atribut PO pada `createProductSchema` dan `updateProductSchema`.
2. **Checkout Guard di `orders.repository.ts`:**
   - Deteksi item PO dalam pesanan pelanggan.
   - **Tolak Instan:** Jika ada produk PO dan pelanggan memilih `deliveryTimingType: 'asap'`, API melempar error 400: *"Pesanan mengandung produk Pre-Order (...). Pengantaran harus dijadwalkan (terjadwal), tidak bisa instan (sekarang)."*
   - **Tolak Slot Terlalu Dini:** Menghitung selisih hari antara jadwal slot yang dipilih dan waktu sekarang di zona `Asia/Jakarta`. Jika selisih hari $< \max(\text{preorderLeadDays})$, API melempar error 400 dengan informasi tanggal paling awal yang valid.
3. **Penyempurnaan Slot Pengantaran (`operations.module.ts`):**
   - Memperluas pembuatan slot dari 2 hari menjadi 4 hari ke depan (*Hari Ini*, *Besok*, *Lusa*, dan hari berikutnya) agar pelanggan produk PO H-1 dan H-2 memiliki banyak opsi slot pengantaran.
4. **Pengayaan Data Pesanan (`enrichOrderDetails` & `AdminOrdersController.listOrders`):**
   - Menyertakan flag `hasPreorder: boolean` pada objek pesanan dan menyematkan `isPreorder`, `preorderLeadDays`, `preorderNote` pada setiap item pesanan.
5. **Penyemaian Menu Riil (`src/database/seed.ts`):**
   - *Kopi Susu Literan Sangray (1 Liter)* - Rp 85.000 (PO H-1)
   - *Artisan Canelé Box of 4* - Rp 75.000 (PO H-2)

### Tahap 3C: Admin Product Form & Quick Edit
1. **Formulir Kelola Menu (`frontend/src/views/AdminProductFormView.vue`):**
   - Menambahkan saklar switch iOS "Produk Pre-Order (PO)".
   - Pilihan cepat durasi waktu persiapan: H-1, H-2, H-3.
   - Input catatan khusus PO untuk pelanggan (maks. 150 karakter).
2. **Modal Quick Edit & Kartu Katalog (`frontend/src/views/AdminView.vue`):**
   - Menyematkan saklar dan input PO pada modal Quick Edit produk.
   - Menyematkan badge violet `[ 📦 PO H-X ]` pada daftar menu admin (Mode List & Mode Grid).

### Tahap 3D: Antarmuka Pelanggan & Papan Kurir
1. **Beranda & Modal Kustomisasi (`frontend/src/views/HomeView.vue`):**
   - Badge `[ 📦 PO H-X ]` pada kartu menu beranda.
   - Banner penjelasan eksklusif Pre-Order di dalam Bottom Sheet kustomisasi produk.
   - Penambahan atribut PO pada `cartStore.addItem`.
2. **Alur Checkout (`frontend/src/views/CheckoutView.vue`):**
   - Deteksi reaktif keranjang PO (`hasPreorderItems`, `maxPreorderLeadDays`).
   - Banner notifikasi ungu di atas pilihan waktu pengantaran.
   - Opsi "Kirim Sekarang (ASAP)" otomatis dinonaktifkan jika keranjang mengandung produk PO.
   - Pada Drawer 5 (Pilihan Jam Pengantaran), tab hari sebelum batas lead time dibuat nonaktif (*disabled*) dengan label `Min H-X`.
3. **Dasbor Barista & Kurir (`AdminView.vue`, `AdminOrderDetailView.vue`, & `CourierView.vue`):**
   - Badge tiket `[ 📦 PO ]` pada antrean pesanan.
   - Label `[ 📦 PO H-X ]` di samping nama item pada rincian menu dan isi tas pengantaran kurir.

---

## 3. Bukti Verifikasi (Evidence)

### Backend Test Suite (`npm test`)
```
ℹ tests 38
ℹ suites 14
ℹ pass 38
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ duration_ms 9030.37
```
Semua 38 pengujian lulus 100%, termasuk 3 pengujian baru alur Pre-Order:
- `menolak checkout produk Pre-Order jika memilih delivery timing asap (400)`
- `menolak checkout produk Pre-Order jika memilih slot hari ini (butuh H-1) (400)`
- `berhasil checkout produk Pre-Order dengan jadwal besok H-1 (201)`

### Frontend Production Build (`cd frontend && npm run build`)
```
vite v6.4.6 building for production...
✓ 2255 modules transformed.
dist/index.html                                 1.10 kB │ gzip:   0.60 kB
dist/assets/index-B4Qn9A_7.css                 64.30 kB │ gzip:  14.70 kB
dist/assets/AdminProductFormView-l1UgA-4j.js   20.86 kB │ gzip:   5.77 kB
dist/assets/AdminOrderDetailView-DLjtr43b.js   26.80 kB │ gzip:   7.68 kB
dist/assets/index-Cq9yC9OB.js                 516.14 kB │ gzip: 152.47 kB
✓ built in 15.24s
```
Vue-tsc lulus tanpa ada kesalahan tipe data.

---

## 4. Log Penyimpangan
- *Tidak ada penyimpangan.* Seluruh implementasi mengikuti arsitektur Drizzle ORM, NestJS controller/service/repository, Zod validation, serta prinsip Mobile-First dengan `AppDrawer` (`vaul-vue`).
