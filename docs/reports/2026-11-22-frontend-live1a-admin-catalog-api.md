# Laporan Pekerjaan: `role-frontend` — Fase Live-1A Admin Katalog 100% PostgreSQL API

- **Tanggal:** 2026-11-22
- **Peran:** `role-frontend`
- **Handoff Acuan:** [094a-asisten-to-frontend-live1a-admin-catalog-api.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/094a-asisten-to-frontend-live1a-admin-catalog-api.md)
- **Status:** Selesai & Terverifikasi (`vue-tsc -b && vite build` exit code 0)

---

## Ringkasan Perubahan

Seluruh manajemen katalog di sisi Admin (`AdminMenuV2View.vue` & `AdminProductFormV2View.vue`) kini terhubung **100% ke PostgreSQL Backend API** melalui adapter baru `v2CatalogApi.ts`, sehingga seluruh kategori, produk, varian, grup addon, dan opsi addon menggunakan **UUID asli PostgreSQL** dan memiliki **0 silent fallback ke `localStorage`**.

### 1. [v2CatalogApi.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/utils/v2CatalogApi.ts) *(Baru, 487 baris)*
- Menggunakan `request()` dari [client.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/api/client.ts) (`credentials: 'include'` untuk cookie `HttpOnly` admin).
- Pemetaan respons PostgreSQL ↔ interface `V2CatalogCategory`, `V2CatalogProduct`, `V2ProductVariant`, `V2ProductAddonGroup`, `V2ProductAddonOption`:
  - Uang `bigint` (string JSON) dikonversi aman (`parseMoneyToNumber`, `parseNullableMoneyToNumber`) saat baca dan diserialisasi sebagai string integer (`toNonNegativeMoneyString`, `toSignedMoneyString`) saat kirim.
  - Seluruh kolom V2 tetap dipertahankan (`badge`, `tag`, `prepTime`, `nutritionNote`, `originalPrice`, `isAvailable`, `isActive`, `isPreorder`, `preorderLeadDays`, `preorderNote`, `sortOrder`, `icon`, `displayType`, `visibleVariantIds`, `description`).
- **Kepatuhan Zod `.strict()`** ([catalog.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/catalog/catalog.dto.ts)):
  - Payload `POST`/`PATCH` hanya mengirim field yang diakui DTO backend (tidak mengirim `id`, `rating`, `reviewCount`, `reviewCountNumber`, `isBestSeller`, `categorySubtitle`, `createdAt`, `updatedAt`, maupun `options` saat `PATCH /admin/catalog/addon-groups/:id`).
  - `saveAdminProductFull()`:
    - **Create:** Jika ada grup addon yang merujuk `visibleVariantIds`, produk + varian dibuat lebih dulu untuk mendapatkan UUID asli PostgreSQL, lalu `visibleVariantIds` di-remap dari temp ID UI ke UUID asli sebelum memanggil `POST /admin/catalog/products/:id/addon-groups`. Jika tidak ada referensi `visibleVariantIds`, langsung 1 panggilan atomik `POST /admin/catalog/products`.
    - **Update:** Melakukan `PATCH /admin/catalog/products/:id`, kemudian menyinkronkan varian (delete removed lebih dulu agar bebas bentrok unique `(productId, name)` -> patch existing -> post new), me-remap `visibleVariantIds` ke UUID asli, lalu menyinkronkan grup addon (`DELETE`/`PATCH`/`POST`) dan opsi addon (`DELETE`/`PATCH`/`POST`), lalu me-return hasil segar dari `fetchAdminProductById(id)`.
- Fungsi publik (`fetchPublicCatalog`, `fetchPublicProductBySlug`) ikut disediakan dan mendukung pagination penuh (`limit=100` lintas halaman) untuk dipakai langsung pada Fase Live-1B.
- **0 silent fallback ke `localStorage`:** Semua error API dilempar langsung agar UI menampilkan pesan error jujur.

### 2. [AdminMenuV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminMenuV2View.vue)
- Menghapus ketergantungan pembacaan/penulisan `localStorage` (`loadV2Categories`, `loadV2Products`, `saveV2Products`, `upsertV2Category`, `deleteV2Category`, `toggleV2ProductAvailability`, `deleteV2Product`).
- Menyambungkan seluruh aksi ke PostgreSQL API:
  - Muat awal & refresh: `Promise.all([fetchAdminCategories(), fetchAdminProducts()])` dengan skeleton loading (Zero CLS) dan error state jujur + tombol **Coba Lagi**.
  - CRUD Kategori: `createAdminCategory`, `updateAdminCategory`, `deleteAdminCategory` + refresh dari DB.
  - Toggle ketersediaan produk: `toggleAdminProductAvailability` (`PATCH /admin/catalog/products/:id/availability`) dengan guard anti-double-click per ID.
  - Hapus produk: `deleteAdminProduct` (`DELETE /admin/catalog/products/:id`) dengan indikator loading.
  - Reorder drag-and-drop: `updateAdminProductSortOrder` (`PATCH /admin/catalog/products/:id`) hanya untuk item yang berubah urutannya, diikuti refresh dari DB.
- Memperbarui rute navigasi ke rute kanonis (`/admin/products/new`, `/admin/products/:id/edit`) dan teks UI agar mencerminkan penyimpanan database server.

### 3. [AdminProductFormV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminProductFormV2View.vue)
- Saat mount (`loadFormData()`):
  - Mode edit: memvalidasi UUID (`isUuid`), memuat kategori & produk dari `fetchAdminCategories()` + `fetchAdminProductById(id)`. Respons `404` menampilkan state *Menu Tidak Ditemukan*; error jaringan/server menampilkan error state jujur dengan tombol **Coba Lagi**.
  - Mode tambah: memuat kategori & daftar produk dari DB untuk menetapkan kategori awal dan `sortOrder` berikutnya.
- Saat submit (`handleSubmit()`):
  - Menambahkan validasi klien tambahan untuk slug valid dan duplikasi nama varian dalam satu menu (selaras aturan backend).
  - Memanggil `await saveAdminProductFull(..., existingProduct.value)`. Jika API menolak (mis. Zod 400 / Conflict 409 / 401), menampilkan pesan spesifik server pada banner alert & toast tanpa menyimpan diam-diam ke `localStorage`.
- Saat hapus (`handleConfirmDelete()`): memanggil `await deleteAdminProduct(productId.value)`.

---

## Bukti Verifikasi

1. **Type-check & Production Build (`cd frontend && npm run build`):**
   - Perintah: `vue-tsc -b && vite build`
   - Hasil: **Exit code 0** (`✓ 2407 modules transformed`, `✓ built in 19.26s`).
   - Chunk baru: `dist/assets/v2CatalogApi-D80rEnTO.js` (`9.88 kB │ gzip: 2.77 kB`).
   - Chunk views: `AdminMenuV2View` (`71.80 kB`), `AdminProductFormV2View` (`92.39 kB`).

2. **Audit Grep Zero `localStorage` pada 3 File Fase Live-1A:**
   - Perintah: `grep -nE "localStorage|loadV2Categories|loadV2Products|saveV2Products|upsertV2Category|deleteV2Category|deleteV2Product|toggleV2ProductAvailability|upsertV2ProductSafe|getV2ProductById" frontend/src/utils/v2CatalogApi.ts frontend/src/views/AdminMenuV2View.vue frontend/src/views/AdminProductFormV2View.vue`
   - Hasil: **`CLEAN: 0 matches`**.

3. **Sinkronisasi Dokumen:**
   - [CHANGELOG.md](file:///home/kangjessy/Documents/projects/sangray-app/CHANGELOG.md) diperbarui di bagian `[Unreleased]` -> `Diubah`.

---

## Checklist SOP (`role-frontend`)
- [x] Seluruh payload API 100% mematuhi Zod `.strict()` backend (`catalog.dto.ts`).
- [x] 0 silent fallback ke `localStorage` pada adapter & kedua view Admin Katalog.
- [x] Loading skeleton (Zero CLS) dan error state jujur + tombol *Coba Lagi* tersedia.
- [x] Angka harga & counter tetap menggunakan `tabular-nums`, tombol semantik `<button>` dengan `:focus-visible`, dan `prefers-reduced-motion` terjaga.
- [x] `cd frontend && npm run build` (`vue-tsc -b && vite build`) lulus exit code 0.
- [x] `CHANGELOG.md` dan laporan sesi ditulis lengkap.
