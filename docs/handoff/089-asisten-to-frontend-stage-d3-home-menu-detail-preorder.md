---
id: 089-asisten-to-frontend-stage-d3-home-menu-detail-preorder
from: role-asisten
to: role-frontend
status: open
date: 2026-11-21
---

# Handoff 089: Tahap D3 — Beranda & Menu Dinamis dari Katalog Admin + Bugfix Audit A1 (Prioritas 2)

## Konteks
Berdasarkan Hasil Bedah GoFood (Prioritas 2) dan Audit Tahap A1 (`docs/reports/2026-11-21-inspektur-stage-a1-customer-core.md`), pada Tahap D3 ini kita menghidupkan `HomeV2View.vue`, `MenuV2View.vue`, `ProductDetailV2View.vue`, dan `PreorderV2View.vue` agar 100% dinamis dari `v2CatalogStorage.ts` & `v2PromoStorage.ts`, menutup kebocoran segregasi keranjang (`canAddItem()`), mengaktifkan favorit lokal, dan menyeragamkan seluruh istilah food-delivery (`docs/glossary.md`).

## Ruang Lingkup Tahap D3 (4 View + Helper Favorit di `v2CatalogStorage.ts` jika perlu)

### 1. `frontend/src/views/HomeV2View.vue`
- **Hapus Mock & Dead Controls (Audit A1):**
  - Hapus **Kartu Member & Loyalty palsu** (`"Rian Ramadhan"`, `"1.250 Poin"`, `"Gold Member"`, dead button `"Reward ›"` & `"Ubah"` tanpa `@click`) — ganti dengan kartu lokasi/pengantaran guest yang bersih & aktif (tombol `"Ubah"` benar-benar membuka `V2AddressMapSheet` atau navigasi ke `/akun`!).
  - Hapus **duplikasi banner `Section 5: Spesial Pekan Ini`** (sudah terwakili secara dinamis oleh `<V2HomeBannerCarousel />` dari Admin Promo!).
- **Tambah Search Bar Cepat di Bagian Atas:**
  - Tambah bar pencarian ringkas (klik/submit → mengarah ke `/menu` dengan query `?q=...` atau fokus search).
- **Voucher Tersedia Dinamis (`v2PromoStorage.ts`):**
  - Tarik daftar voucher/promo aktif dari `loadV2Promos()` + `isPromoCurrentlyUsable()` (hapus `diskon-pagi` & `gratis-ongkir` palsu).
  - Klik kartu membuka `<V2VoucherDetailSheet>`; klik tombol `Pakai` menyimpan via `saveSelectedCheckoutVoucherCode()`.
  - Tautan `"Lihat Semua (N)"` menampilkan jumlah aktual dan mengarah ke `/promo`.
- **Menu Hemat / Pilihan Terlaris Dinamis (`v2CatalogStorage.ts`):**
  - Ganti 4 kartu hardcode `Rekomendasi Barista` dengan data dinamis dari `loadV2Products()` & `loadV2Categories()` (pil kategori benar-benar menyaring daftar produk, jumlah `"N Menu"` dinamis!).
  - Tampilkan section **Menu Hemat** (produk yang punya harga promo/diskon) atau **Pilihan Terlaris** (`isFeatured` / `badgeText` / urutan teratas) dengan validasi `cartStore.canAddItem()` (jika bentrok PO vs Reguler, tampilkan `<V2BottomSheet>` segregasi keranjang — jangan bypass!).
  - Gunakan istilah seragam (`Pilihan Terlaris` / `Menu Populer`, `Disiapkan segar`, tanpa `Barista` / `Diracik`).

### 2. `frontend/src/views/MenuV2View.vue`
- **Hapus Kupon Palsu `SANGRAYRASA`:** Ganti *Mini Strip Banner Kupon Harian* menjadi membaca promo aktif dari `v2PromoStorage.ts` (klik → buka `<V2VoucherDetailSheet>` atau `/promo`).
- **Pintasan `Jadwalin` (Pre-Order):** Tambahkan pill/tombol ringkas `Jadwalin` dekat `V2FulfillmentSwitcher` yang mengarah ke `/preorder`.
- **Chip Filter `Favorit`:** Baca daftar produk favorit lokal (`sangray_v2_favorite_products`) sehingga user bisa langsung memfilter menu yang mereka tandai hati (`Heart`) di halaman detail.
- **Query `?q=` & `?search=1`:** Bila datang dari Search Bar Beranda (`/menu?q=...`), otomatis mengisi `searchQuery` (dan fokus input bila `?search=1`).
- **Glossary:** Hapus referensi `'barista'` di `MenuV2View.vue:97`.

### 3. `frontend/src/views/ProductDetailV2View.vue`
- **Tutup Kebocoran Segregasi Keranjang:** Panggil `cartStore.canAddItem(...)` sebelum `cartStore.addItem(...)`! Bila tidak diizinkan (campur `preorder` & `regular`), tampilkan `<V2BottomSheet>` konfirmasi ganti keranjang (sama seperti pola `PromoV2View` / `PreorderV2View`).
- **Aktifkan `isFavorite` Permanen (`localStorage`):** Simpan/hapus slug/id produk pada `sangray_v2_favorite_products` (`try/catch` aman) + toast singkat, tersinkron dengan chip `Favorit` di `MenuV2View.vue`.
- **Fix State Reset & Opsi Radio Opsional & Back Guard:**
  - Di `initializeSelections()`, reset `quantity = 1`, `kitchenNotes = ''`, dan muat ulang `isFavorite` setiap berpindah produk.
  - Pada grup addon opsional (`minSelections === 0 && maxSelections === 1`), izinkan user meng-klik ulang opsi terpilih untuk membatalkan pilihan (*unselect*).
  - Ganti `router.back()` tanpa guard menjadi cek `window.history.length > 1 ? router.back() : router.push('/menu')`.
  - Seragamkan istilah: `'Catatan untuk Barista'` → `'Catatan untuk Dapur'`.

### 4. `frontend/src/views/PreorderV2View.vue`
- **Hidupkan Produk Pre-Order dari Katalog Lokal (`v2CatalogStorage.ts`):** Tampilkan produk aktif yang memiliki `isPreorder: true` (alih-alih memaksa array kosong `[]`).
- **Fix Bug Audit A1:**
  - Ganti seluruh `BigInt(...)` mentah (`:138, 144, 151, 194, 205, 234`) dengan helper angka aman & `formatRupiah()`.
  - Validasi `minSelections` & `isAvailable` di `addModalToCart()`, gunakan `prod.slug` konsisten dengan `MenuV2View`/`ProductDetailV2View`, perbaiki label `activeCartItemDetail` agar tidak hardcode `• Pre-Order` bila isi cart reguler.
  - Seragamkan `'siap diseduh'` → `'siap disiapkan'`.

## Verifikasi Tahap D3
- Jalankan `cd frontend && npm run build` (`vue-tsc -b && vite build`) dan pastikan **exit code 0**.
- Grep `Rian Ramadhan|1.250 Poin|Gold Member|SANGRAYRASA|Rekomendasi Barista|Catatan untuk Barista|siap diseduh` pada 4 file di atas → **0 kecocokan**.
- Perbarui `CHANGELOG.md` di `[Unreleased]` (`Dihapus & Alasan` untuk kartu member palsu & duplikasi banner/kupon palsu, serta `Ditambahkan` / `Diperbaiki`) dan tulis laporan ke `docs/reports/2026-11-21-frontend-stage-d3-home-menu-detail-preorder.md`.
