---
id: 094b-asisten-to-frontend-live1b-customer-catalog-api
from: role-asisten
to: role-frontend
status: open
date: 2026-11-22
---

# Handoff 094b: Fase Live-1B — Koneksi 100% PostgreSQL API untuk Customer Katalog (`GET /catalog` & `GET /catalog/:slug`)

## Konteks
Fase Live-1A (`094a`) telah membuat `frontend/src/utils/v2CatalogApi.ts` dan menyambungkan Admin Katalog ke PostgreSQL.
Pada Fase Live-1B ini, sambungkan seluruh halaman Customer yang menampilkan produk/kategori ke `fetchPublicCatalog()` & `fetchPublicProductBySlug()` dari `v2CatalogApi.ts` (0 ketergantungan pada `loadV2Products()` / `loadV2Categories()` dari `localStorage`!).

## Aturan Wajib UUID untuk Checkout PostgreSQL
- Saat memanggil `cartStore.addItem(...)` di halaman mana pun (`HomeV2View`, `MenuV2View`, `ProductDetailV2View`, `PreorderV2View`, `CheckoutCartUpsellSection`, `PromoV2View`, `PromoDetailV2View`, `OrdersV2View`), pastikan:
  - `productId` = **`product.id` (UUID asli PostgreSQL)** (JANGAN pakai `product.slug` sebagai `productId`, karena `POST /checkout` di backend memvalidasi `productId` sebagai UUID!).
  - `variantId` = **`variant.id` (UUID asli PostgreSQL)** bila produk punya varian.
  - `selectedAddons[].optionId` = **`option.id` (UUID asli PostgreSQL)**.
  - Navigasi ke halaman detail produk tetap menggunakan `product.slug` (`/menu/${product.slug}`).
- Favorit guest (`sangray_v2_favorite_products` di `v2CatalogStorage.ts`) tetap di `localStorage` (aman, data preferensi non-sensitif guest).

## Ruang Lingkup Fase Live-1B

### 1. Customer Core Catalog Views
- **`frontend/src/views/HomeV2View.vue`:** Ganti `loadV2Categories()` & `loadV2Products()` dengan `await fetchPublicCatalog()` (loading state + error state jujur + tombol *Coba Lagi*, tanpa fallback ke `localStorage` produk). Pastikan quick-add mengirim `product.id` (UUID).
- **`frontend/src/views/MenuV2View.vue`:** Ganti `loadV2Categories()` & `loadV2Products()` dengan `await fetchPublicCatalog()` (loading state + error state jujur + tombol *Coba Lagi*). Pastikan quick-add mengirim `product.id` (UUID) dan `variantId` (UUID varian default).
- **`frontend/src/views/ProductDetailV2View.vue`:** Ganti `loadV2Products()` dengan `await fetchPublicProductBySlug(slug)` (loading state + not-found/error state jujur). Pastikan `addToCart` mengirim `product.id` (UUID), `variantId` (UUID), & `addonOptionIds` (UUID).
- **`frontend/src/views/PreorderV2View.vue`:** Ganti `loadV2Products()` dengan `await fetchPublicCatalog()` (filter `isPreorder && isActive && isAvailable`), pastikan `addModalToCart` mengirim `product.id` (UUID).

### 2. Customer Transaksi & Promo Lookup Katalog
- **`frontend/src/components/v2/checkout/CheckoutCartUpsellSection.vue`:** Ganti `loadV2Products()` dengan `await fetchPublicCatalog()` (sembunyi rapi bila kosong/error), pastikan tambah upsell mengirim `product.id` (UUID) + default `variantId` (UUID).
- **`frontend/src/views/PromoV2View.vue` & `frontend/src/views/PromoDetailV2View.vue`:** Ganti `loadV2Products()` / `loadV2Categories()` untuk paket kombo / menu promo dengan `await fetchPublicCatalog()`, pastikan add-to-cart mengirim `product.id` (UUID).
- **`frontend/src/views/OrdersV2View.vue` & `frontend/src/views/TrackingV2View.vue`:** Pada `handleReorder` / `handleReorderCancelled`, ambil katalog aktual dari `await fetchPublicCatalog()` (bukan `loadV2Products()` `localStorage`) dan kirim `product.id` (UUID) ke `cartStore.addItem()`.

## Verifikasi Fase Live-1B
- Jalankan `cd frontend && npm run build` (`vue-tsc -b && vite build`) dan pastikan **exit code 0**.
- Jalankan `grep -rnE "loadV2Products|loadV2Categories" frontend/src/views/ frontend/src/components/` — pastikan **0 kecocokan** tersisa di seluruh views & components (kecuali `AdminV2View` bila belum dipindah di Live-2).
- Perbarui `CHANGELOG.md` di `[Unreleased]` dan tulis laporan ke `docs/reports/2026-11-22-frontend-live1b-customer-catalog-api.md`.
