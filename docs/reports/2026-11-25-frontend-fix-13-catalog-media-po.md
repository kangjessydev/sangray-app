# Laporan Eksekusi `Fix-13` — Frontend Admin Katalog Atomik, Media Upload (WebP), Schema Mirroring & Hide PO/Notifikasi

- **Tanggal:** 2026-11-25
- **Peran:** `role-frontend`
- **Gelombang / Prioritas:** Gelombang 6 — **P0 Terakhir (Wajib Rilis)**
- **Temuan Ditutup:** `F-C12` *(FE foto produk & kategori)*, `F-C15` *(FE Pre-Order — Keputusan #3 Opsi A)*, `F-C16` *(FE katalog atomik)*, `F-H15` *(FE validasi varian `>= 0` & soft-delete arsip)*, `F-H20` *(Schema Mirroring produk & kategori, hapus `ProductReviewSection` silent-drop)*, `F-H25` *(FE notifikasi dead shell — Keputusan #2 Opsi A)*, `F-M17` *(FE batch reorder)*

---

## 1. Ringkasan Perubahan per Berkas

| Berkas | Ringkasan Perubahan |
| :--- | :--- |
| [v2CatalogStorage.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/utils/v2CatalogStorage.ts#L12-L85) | Menambahkan `imagePath?: string \| null` pada `V2CatalogCategory` dan `poBatchId?: string \| null` pada `V2CatalogProduct`. |
| [v2CatalogApi.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/utils/v2CatalogApi.ts#L180-L710) | Mempertahankan `imagePath` di `mapApiCategory` dan `poBatchId` di `mapApiProduct`/`buildProductBasePayload`; migrasi `saveAdminProductFull` ke 1 transaksi atomik `POST /admin/catalog/products` (create dengan `clientKey`) dan `PUT /admin/catalog/products/:id` (update atomik produk + varian + grup & opsi add-on + `visibleVariantIds`); menambahkan `reorderAdminProducts` (`PATCH /admin/catalog/products/reorder`); memperbarui `deleteAdminProduct` agar memetakan `{ deleted, archived, id, product }`; menormalisasi `maxSelections = 1` untuk `radio`/`tab`. |
| [ProductIdentitySection.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/product-form/ProductIdentitySection.vue#L15-L130) | Memakai ulang `isAllowedRasterImageFile` + `compressImageToWebpDataUrl` (`maxSizeKb: 450`) dari `imageWebp.ts`, memperketat `accept="image/png,image/jpeg,image/webp"`, dan menolak SVG dengan pesan error jelas. |
| [ProductVariantEditorSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/product-form/ProductVariantEditorSheet.vue#L1-L200) | Menambahkan prop `basePrice`, pratinjau harga efektif `basePrice + priceAdjustment` (`tabular-nums`), dan blokir simpan jika harga efektif `< 0`. |
| [ProductPricingScheduleSection.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/product-form/ProductPricingScheduleSection.vue#L5-L270) | Mengekspos pemilih opsional `poBatchId` di bagian Pre-Order (mempertahankan nilai `poBatchId` tersimpan bila ada, atau `null`). |
| [AdminProductFormV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminProductFormV2View.vue#L1-L780) | Menghapus `ProductReviewSection` (*silent-drop*) beserta state yatimnya; menambahkan `poBatchId` & fetch aman `/admin/preorder/batches`; memvalidasi `price + priceAdjustment >= 0`, `originalPrice > price`, dan `options.length >= minSelections`; meneruskan `:base-price` ke `ProductVariantEditorSheet`; menangani respons soft-delete arsip `{ deleted: false, archived: true }` dengan toast informatif. |
| [AdminMenuV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminMenuV2View.vue#L1-L1150) | Migrasi `saveReorder()` ke batch endpoint `reorderAdminProducts` (`PATCH /admin/catalog/products/reorder`); menangani respons soft-delete arsip `{ deleted: false, archived: true }`; melengkapi Form Kategori sesuai Schema Mirroring (`name`, `slug` terkunci/read-only saat edit, `description`, `imagePath` dengan kompresi WebP via `imageWebp.ts` + tolak SVG, `sortOrder`, `isActive`) serta perlindungan hapus kategori yang masih dipakai produk. |
| [V2Header.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/V2Header.vue#L1-L140) | Menyembunyikan tombol/ikon lonceng `/notifikasi` (*dead shell*) beserta dependensi `useNotificationStore` dan `handleBellClick` sesuai Keputusan Terkunci #2 Opsi A. |
| [HomeV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/HomeV2View.vue#L1-L870) | Menghapus Section 8 (`Pre-Order Batch`) dan seluruh tautan `/preorder` beserta state/helper tak terpakai sesuai Keputusan Terkunci #3 Opsi A. |
| [MenuV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/MenuV2View.vue#L25-L625) | Menghapus tombol pintasan `Jadwalin` yang mengarah ke `/preorder` dari bar fulfillment katalog pelanggan. |
| [PreorderV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/PreorderV2View.vue#L1-L85) | Mengganti tampilan PO yang terputus menjadi state jujur *"Fitur Pre-Order Sedang Disiapkan"* tanpa mock data maupun tombol beli rusak, dengan tombol kembali ke `/menu` dan `/`. |
| [CHANGELOG.md](file:///home/kangjessy/Documents/projects/sangray-app/CHANGELOG.md#L3-L6) | Menambahkan catatan `[Unreleased] -> Dihapus & Alasan` untuk penutupan Fix-13. |
| [2026-11-24-master-fix-roadmap.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/reports/2026-11-24-master-fix-roadmap.md#L68) | Memperbarui status `Fix-13` menjadi `DONE` (seluruh Gelombang P0 `Fix-1..Fix-13` kini selesai). |

---

## 2. Pemetaan Penutupan Temuan

| ID | Status | Bukti Implementasi |
| :--- | :---: | :--- |
| **`F-C12`** *(FE)* | **DITUTUP** | Upload foto produk ([ProductIdentitySection.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/product-form/ProductIdentitySection.vue#L77-L125)) dan foto kategori ([AdminMenuV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminMenuV2View.vue#L280-L300)) menggunakan `isAllowedRasterImageFile` + `compressImageToWebpDataUrl(..., { maxSizeKb: 450 })` dan `accept="image/png,image/jpeg,image/webp"`. |
| **`F-C15`** *(FE)* | **DITUTUP** | Tautan/section `/preorder` di [HomeV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/HomeV2View.vue) dan [MenuV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/MenuV2View.vue) disembunyikan sementara; akses langsung `/preorder` di [PreorderV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/PreorderV2View.vue) menampilkan state jujur *"Fitur Pre-Order Sedang Disiapkan"*. |
| **`F-C16`** *(FE)* | **DITUTUP** | `saveAdminProductFull` di [v2CatalogApi.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/utils/v2CatalogApi.ts#L635-L710) mengirim 1 transaksi atomik (`POST /admin/catalog/products` dan `PUT /admin/catalog/products/:id`) lengkap dengan `clientKey` untuk `visibleVariantIds`. |
| **`F-H15`** *(FE)* | **DITUTUP** | Validasi `price + priceAdjustment >= 0` di [ProductVariantEditorSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/product-form/ProductVariantEditorSheet.vue#L72-L98) & [AdminProductFormV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminProductFormV2View.vue#L413-L418); penanganan respons soft-delete arsip `{ deleted: false, archived: true }` di [AdminMenuV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminMenuV2View.vue#L417-L426) & [AdminProductFormV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminProductFormV2View.vue#L525-L542). |
| **`F-H20`** | **DITUTUP** | `ProductReviewSection` *silent-drop* dihapus dari [AdminProductFormV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminProductFormV2View.vue); `poBatchId` terekspos & terjaga di [ProductPricingScheduleSection.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/product-form/ProductPricingScheduleSection.vue#L243-L267); Form Kategori di [AdminMenuV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminMenuV2View.vue#L965-L1115) mencerminkan 100% kolom skema (`name`, `slug`, `description`, `imagePath`, `sortOrder`, `isActive`); `mapApiCategory` mempertahankan `imagePath`. |
| **`F-H25`** *(FE)* | **DITUTUP** | Tombol `/notifikasi` dihapus dari [V2Header.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/V2Header.vue). |
| **`F-M17`** *(FE)* | **DITUTUP** | `saveReorder` di [AdminMenuV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminMenuV2View.vue#L142-L148) menggunakan 1 panggilan batch `reorderAdminProducts` (`PATCH /admin/catalog/products/reorder`). |

---

## 3. Bukti Verifikasi

### A. Build Produksi Frontend (`vue-tsc -b && vite build`)
```text
$ cd /home/kangjessy/Documents/projects/sangray-app/frontend && npm run build
> sangray-cafe-pwa@0.1.0 build
> vue-tsc -b && vite build
✓ 2451 modules transformed.
✓ built in 15.23s
Command exited with code 0.
```

### B. Verifikasi `grep -rn`
- `grep -rn "/notifikasi" frontend/src/components/ frontend/src/views/` ➔ **NONE** (0 tautan `/notifikasi` di UI pelanggan/header).
- `grep -rn "'/preorder'" frontend/src/views/` ➔ **NONE** (0 tombol/tab `/preorder` di seluruh view pelanggan).
- `grep -rn "compressImageToWebpDataUrl\|isAllowedRasterImageFile" frontend/src/views/AdminMenuV2View.vue frontend/src/components/v2/admin/product-form/ProductIdentitySection.vue` ➔ Terpasang pada kedua form produk & kategori.
- `grep -rnE "method: 'PUT'|/admin/catalog/products/reorder|archived" frontend/src/utils/v2CatalogApi.ts` ➔ Baris 457 (`/admin/catalog/products/reorder`), 472–488 (`archived`), 705 (`method: 'PUT'`).
- `grep -rn "ProductReviewSection" frontend/src/` ➔ **NONE** (0 referensi silent-drop tersisa).

---

## 4. Catatan Handoff untuk `Fix-17` (Final Re-Audit Gate — `role-inspektur`)
- Seluruh **13 fase Gelombang P0 (`Fix-1` s/d `Fix-13`)** telah berstatus **`DONE`**.
- File komponen yatim `frontend/src/components/v2/admin/product-form/ProductReviewSection.vue` (tidak lagi di-import di mana pun) dapat dibersihkan bersamaan di gelombang P1 (`Fix-16` dead code cleanup) agar ruang lingkup Fix-13 tetap minimal.
- Siap masuk ke **Final Gate (`Fix-17`)** untuk re-audit end-to-end & smoke test live (termasuk uji atomik `PUT /admin/catalog/products/:id`, batch reorder, upload WebP kategori/produk, archive-on-delete, serta verifikasi tersembunyinya `/notifikasi` & menu Pre-Order pelanggan).
