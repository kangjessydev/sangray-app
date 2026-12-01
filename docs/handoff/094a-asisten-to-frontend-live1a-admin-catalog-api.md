---
id: 094a-asisten-to-frontend-live1a-admin-catalog-api
from: role-asisten
to: role-frontend
status: open
date: 2026-11-22
---

# Handoff 094a: Fase Live-1A — Koneksi 100% PostgreSQL API untuk Admin Katalog (`v2CatalogApi.ts`, `AdminMenuV2View.vue`, `AdminProductFormV2View.vue`)

## Konteks
Berdasarkan Audit Storage vs DB (`docs/reports/2026-11-22-inspektur-storage-vs-db-and-testing-audit.md`), Katalog saat ini masih 100% `localStorage` dan menghasilkan ID palsu `prod-...` (non-UUID), sehingga `POST /checkout` ditolak PostgreSQL.
Pada Fase Live-1A ini, kita buat adapter API Katalog PostgreSQL (`frontend/src/utils/v2CatalogApi.ts`) dan sambungkan penuh sisi Admin (`AdminMenuV2View.vue` & `AdminProductFormV2View.vue`) ke endpoint backend nyata (tanpa *silent fallback* ke `localStorage`!).

## Endpoint Backend Aktual (`src/modules/catalog/catalog.module.ts` & `catalog.dto.ts`)
Baca `src/modules/catalog/catalog.dto.ts` dan `src/modules/catalog/catalog.module.ts` terlebih dahulu agar payload & response 100% cocok (termasuk Zod `.strict()`!).
- **Public:** `GET /catalog`, `GET /catalog/:slug`
- **Admin (`credentials: 'include'` via `request()` di `@/api/client`):**
  - `GET /admin/catalog/categories`, `POST /admin/catalog/categories`, `PATCH /admin/catalog/categories/:id`, `DELETE /admin/catalog/categories/:id`
  - `GET /admin/catalog/products`, `GET /admin/catalog/products/:id`, `POST /admin/catalog/products`, `PATCH /admin/catalog/products/:id`, `PATCH /admin/catalog/products/:id/availability`, `DELETE /admin/catalog/products/:id`
  - `POST /admin/catalog/products/:id/variants`, `PATCH /admin/catalog/variants/:id`, `DELETE /admin/catalog/variants/:id`
  - `POST /admin/catalog/products/:id/addon-groups`, `PATCH /admin/catalog/addon-groups/:id`, `DELETE /admin/catalog/addon-groups/:id`
  - `POST /admin/catalog/addon-groups/:id/options`, `PATCH /admin/catalog/addon-options/:id`, `DELETE /admin/catalog/addon-options/:id`

## Ruang Lingkup Fase Live-1A (3 File)

### 1. Buat `frontend/src/utils/v2CatalogApi.ts` (Baru)
- Gunakan `request()` dari `@/api/client` (sudah `credentials: 'include'`).
- Sediakan mapper bersih antara bentuk respons PostgreSQL backend (uang `bigint` string, UUID asli) ↔ interface `V2Category` / `V2Product` (`v2CatalogStorage.ts`), menjaga seluruh field V2 (`badge`, `tag`, `prepTime`, `nutritionNote`, `icon`, `displayType`, `visibleVariantIds`, `description`, `promoPrice`, `isAvailable`, `isPreorder`, `sortOrder`, `variants`, `addonGroups`).
- Sediakan fungsi async:
  - **Public (dipakai juga di Fase Live-1B):** `fetchPublicCatalog()`, `fetchPublicProductBySlug(slug)`
  - **Admin:** `fetchAdminCategories()`, `createAdminCategory()`, `updateAdminCategory()`, `deleteAdminCategory()`, `fetchAdminProducts()`, `fetchAdminProductById(id)`, `saveAdminProductFull(input, existingProduct?)` (create/patch product + sync create/patch/delete variants, addonGroups, & options ke PostgreSQL dengan UUID asli!), `toggleAdminProductAvailability(id, isAvailable)`, `deleteAdminProduct(id)`.
- **Aturan Wajib:** **TIDAK ADA silent fallback ke `localStorage` bila API error** — lempar error agar UI menampilkan pesan error jujur ke Admin! (Favorit guest `sangray_v2_favorite_products` tetap di `localStorage` karena data non-sensitif guest).

### 2. Sambungkan `frontend/src/views/AdminMenuV2View.vue` ke PostgreSQL API
- Ganti `loadV2Categories()` & `loadV2Products()` dari `localStorage` menjadi `await fetchAdminCategories()` & `await fetchAdminProducts()` (dengan loading state & error state jujur + tombol *Coba Lagi*).
- Seluruh aksi CRUD kategori (tambah/edit/hapus), toggle ketersediaan produk (`PATCH /admin/catalog/products/:id/availability`), hapus produk (`DELETE /admin/catalog/products/:id`), dan reorder (`PATCH /admin/catalog/products/:id` `sortOrder`) wajib menembak API PostgreSQL dan me-refresh daftar dari DB.

### 3. Sambungkan `frontend/src/views/AdminProductFormV2View.vue` ke PostgreSQL API
- Saat mount: muat kategori dari `fetchAdminCategories()` dan (jika mode edit) muat produk dari `fetchAdminProductById(id)`.
- Saat submit simpan: panggil `await saveAdminProductFull(...)` ke PostgreSQL API (termasuk varian, grup addon, dan opsi addon — periksa `catalog.dto.ts` agar tidak ada field tak dikenal yang ditolak Zod `.strict()`!).
- Jika API menolak/gagal, tampilkan toast error spesifik dari server (jangan simpan diam-diam ke `localStorage`!).

## Verifikasi Fase Live-1A
- Jalankan `cd frontend && npm run build` (`vue-tsc -b && vite build`) dan pastikan **exit code 0**.
- Perbarui `CHANGELOG.md` di `[Unreleased]` dan tulis laporan ke `docs/reports/2026-11-22-frontend-live1a-admin-catalog-api.md`.
