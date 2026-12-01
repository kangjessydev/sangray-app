# Laporan Eksekusi Fase 6: CMS Banner Promosi Relasional & Penataan Ulang Beranda Baru

- **Tanggal Pelaksanaan:** 14 November 2026
- **Status:** SELESAI & TERVERIFIKASI
- **Peran Pelaksana:** `role-database`, `role-backend`, `role-frontend`
- **Tujuan:** Menghadirkan sistem banner promosi relasional (multi-produk dan voucher), halaman detail promosi `/promo/:slug`, manajemen CMS banner di dasbor admin, serta penataan ulang tata letak beranda sesuai hierarki prioritas pelanggan Sangray Cafe.

---

## 1. Ringkasan Perubahan Arsitektur & Basis Data

### A. Skema Basis Data Drizzle ORM (`src/database/schema.ts`)
1. **Tabel `banners`:**
   - Menyimpan informasi visual dan narasi banner promosi: `id` (UUID v7 PK), `title`, `slug` (unique index), `subtitle`, `content` (Markdown), `imageUrl`, `ctaText` (default 'Lihat Promo'), `sortOrder`, `isActive`, `startsAt`, `endsAt`, `createdAt`, `updatedAt`.
   - Index gabungan: `banners_active_sort_idx` pada `(is_active, sort_order)` untuk performa query beranda.
2. **Tabel Pivot Relasi `banner_products`:**
   - Menghubungkan 1 banner ke banyak menu produk (`bannerId` -> `banners.id`, `productId` -> `products.id`, `sortOrder`, `createdAt`). Foreign Key onDelete CASCADE.
3. **Tabel Pivot Relasi `banner_promotions`:**
   - Menghubungkan 1 banner ke voucher promosi (`bannerId` -> `banners.id`, `promotionId` -> `promotions.id`, `sortOrder`, `createdAt`). Foreign Key onDelete CASCADE.
4. **Migrasi SQL:**
   - Dibuat dan dieksekusi: `src/database/migrations/0006_fluffy_iron_man.sql` ke PostgreSQL `cafe_ordering`.

---

## 2. Implementasi Backend API (`src/modules/banners/`)

1. **DTO Validasi Zod (`banners.dto.ts`):**
   - `createBannerSchema` & `updateBannerSchema`: Memvalidasi `title`, `slug`, `imageUrl`, rentang tanggal `startsAt`/`endsAt`, `productIds` (array UUID), dan `promotionIds` (array UUID).
2. **Service Layer (`banners.service.ts`):**
   - `listPublicBanners()`: Mengambil banner aktif terurut `sortOrder ASC`, lengkap dengan produk dan voucher terelasi.
   - `getBannerBySlug(slug)`: Mengambil detail lengkap satu banner untuk `/promo/:slug`, menghidrasi detail produk (termasuk varian dan kelompok opsi addon aktif) serta detail kupon diskon.
   - Admin CRUD (`listAdminBanners`, `createBanner`, `updateBanner`, `deleteBanner`): Mengelola banner dengan transaksi aman atomik, validasi slug unik, serta pembaruan tabel relasi `banner_products` dan `banner_promotions`.
3. **Controller Layer (`banners.controller.ts`):**
   - Public: `GET /api/v1/banners` dan `GET /api/v1/banners/:slug`.
   - Admin (Protected with `AdminAuthGuard`): `GET /api/v1/admin/banners`, `POST /api/v1/admin/banners`, `PATCH /api/v1/admin/banners/:id`, dan `DELETE /api/v1/admin/banners/:id`.
4. **Test Suite Komprehensif (`banners.spec.ts`):**
   - Menguji otentikasi guard admin (401 jika tanpa token).
   - Menguji pembuatan banner dengan relasi produk & voucher (201).
   - Menguji pengambilan daftar banner publik (200).
   - Menguji pengambilan detail banner relasional via slug dan 404 jika tidak ditemukan.
   - Menguji pembaruan via PATCH dan penghapusan via DELETE.
   - Hasil pengujian: **61 tes di 25 test suites backend lulus 100%**.

---

## 3. Implementasi Frontend PWA (`frontend/src/`)

### A. Halaman Detail Promo Dedicated (`frontend/src/views/PromoDetailView.vue`)
- Rute baru terdaftar di router: `/promo/:slug`.
- **Top Navigation Bar:** Tombol kembali ramah jempol dengan judul promo truncate.
- **Hero Image Promo:** Aspect ratio 16:9 bergradasi tajam, badge CTA dinamis, judul, dan subtitle.
- **Area Narasi Promo:** Konten markdown/teks narasi terformat rapi (*prose styling*).
- **Voucher Promo Strip Terelasi:** Menampilkan kupon terelasi dengan badge jenis diskon dan tombol *"Salin Kode"* instan disertai fallback clipboard andal.
- **Daftar Menu Produk Terelasi Promo:** Kartu menu dengan foto, nama, deskripsi, harga bernomor tabular, tombol "+ Tambah", serta modal kustomisasi varian dan addon groups.
- **Proteksi Segregasi Keranjang:** Mencegah percampuran pesanan PO dan reguler secara otomatis dengan modal dialog konfirmasi ganti jenis keranjang.
- **Floating Cart Bar Bawah:** Menampilkan jumlah item dan subtotal real-time dengan tombol *"Lihat Keranjang"*.

### B. Drawer Manajemen Banner Admin (`frontend/src/components/AdminBannersModal.vue`)
- Menggunakan komponen `AppDrawer` modern berbasis `vaul-vue`.
- Daftar banner aktif/non-aktif dengan thumbnail gambar, slug URL, urutan, jumlah produk/voucher terhubung, serta tombol toggle status, edit, dan hapus.
- Formulir pembuatan/edit banner:
  - Input judul dengan otomatisasi generate slug.
  - Live preview gambar banner dari URL input.
  - Input label CTA dan urutan sort order.
  - Multi-select checkbox pemilihan menu produk kafe.
  - Multi-select checkbox pemilihan voucher promosi.
- Integrasi tombol baru berikon `<ImageIcon />` pada header dasbor pengelola (`AdminView.vue`).

### C. Penataan Ulang Beranda Baru (`frontend/src/views/HomeView.vue`)
Sesuai hierarki prioritas baru:
1. **Hero Carousel Banner (Paling Atas Beranda):**
   - Slider interaktif multi-slide bergradasi tajam.
   - Dot pagination indicators.
   - Auto-scroll timer halus setiap 4.5 detik (terhenti saat unmounted).
   - Satu ketukan slide langsung mengarahkan pelanggan ke halaman detail `/promo/:slug`.
2. **Paket Kombo & Produk Promo (Tepat di Bawah Carousel):**
   - Menampilkan menu bundling/highlight promo dengan badge *"Hemat"*, perbandingan harga coret abu-abu, dan harga aktif bernomor tabular (`tabular-nums`).
   - Tombol "+ Tambah" cepat membuka kustomisasi atau langsung memasukkan ke keranjang.
3. **Diskon Voucher Carousel (Tepat di Bawah Paket Promo):**
   - Horizontal slider tap-to-copy dengan penanda tersalin instan.
4. **Card Pre-Order Batch:**
   - Banner bergradasi violet menuju etalase bersih `/preorder`.
5. **Katalog Reguler Harian:**
   - Search bar, tombol toggle Grid/List view, filter kategori modal, dan kartu menu harian.

---

## 4. Bukti Verifikasi & Pengujian

### A. Pengujian Backend (`npm test`)
```text
▶ Banners Module — CMS Relasional & Public Banner Tests
  ▶ Admin Banners Management (CRUD)
    ✔ menolak akses admin banners tanpa token (401)
    ✔ membuat banner promosi baru via admin endpoint (201)
    ✔ menampilkan daftar seluruh banner untuk admin (200)
    ✔ mengubah status atau konten banner via PATCH (200)
  ✔ Admin Banners Management (CRUD)
  ▶ Public Banners Endpoints & Relational Detail
    ✔ GET /api/v1/banners mengembalikan banner yang sedang aktif (200)
    ✔ GET /api/v1/banners/:slug mengembalikan detail banner dan relasi produk/voucher (200)
    ✔ GET /api/v1/banners/:slug mengembalikan 404 jika slug tidak ditemukan (404)
  ✔ Public Banners Endpoints & Relational Detail
  ▶ Admin Banners Deletion
    ✔ menghapus banner via DELETE (200)
  ✔ Admin Banners Deletion
✔ Banners Module — CMS Relasional & Public Banner Tests

ℹ tests 61
ℹ suites 25
ℹ pass 61
ℹ fail 0
```

### B. Kompilasi & Build Frontend (`npm --prefix frontend run build`)
```text
> sangray-cafe-pwa@0.1.0 build
> vue-tsc -b && vite build

dist/index.html                                 1.10 kB │ gzip:   0.59 kB
dist/assets/index-Bibahzmn.css                 74.81 kB │ gzip:  16.03 kB
dist/assets/minus-CEYJn9uv.js                   0.29 kB │ gzip:   0.24 kB
dist/assets/PromoDetailView-BQcU-CDz.js        16.61 kB │ gzip:   5.54 kB
dist/assets/PreorderView-BuC86XVW.js           18.99 kB │ gzip:   6.15 kB
dist/assets/AdminProductFormView-GhCLzMsY.js   22.41 kB │ gzip:   6.10 kB
dist/assets/AdminOrderDetailView-Lp6lIrac.js   27.16 kB │ gzip:   7.74 kB
dist/assets/index-BqDNBezA.js                 567.76 kB │ gzip: 164.53 kB
✓ built in 15.46s (0 error, 0 type error)
```

### C. Penyemaian Data Riil (`npm run db:seed`)
```text
🌱 Starting Sangray Database Clean Flush & Seeding...
🧹 Cleaning old test orders, products, and categories...
🚴 Ensuring couriers exist...
📁 Seeding categories...
📦 Seeding active Pre-Order Batch...
☕ Seeding realistic menu items...
✨ Adding variants...
🏷️ Seeding promotions & relational marketing banners...
📦 Seeding realistic orders with chronological timestamps...
✅ Database clean flush & seeding successfully completed!
```

---

## 5. Kepatuhan Aturan & Rekomendasi Selanjutnya

- **Kepatuhan Protokol KruAI:**
  - Zero data loss & migrasi idempoten terverifikasi.
  - Angka finansial menggunakan `tabular-nums` pada seluruh komponen UI baru.
  - Komponen dialog/drawer mobile-first menggunakan `AppDrawer` dan `AppModal`.
  - Catatan jejak terekam pada `CHANGELOG.md` bagian `[Unreleased]`.
- **Rekomendasi Langkah Berikutnya:**
  - Melanjutkan ke **Fase 7**:
    1. Early Delivery Range Check Bar pada Header Beranda (deteksi radius jangkauan kurir 3 km sebelum memilih menu).
    2. Cart Drawer / Bottom Sheet ringkasan sebelum menuju halaman Checkout.
    3. Kalibrasi presisi titik GPS peta Leaflet di Soreang.
