# Laporan Eksekusi `Fix-7` — Backend Katalog Atomik, Harga Varian, Add-on Integrity & Soft-Delete

- **Tanggal:** 2026-11-24
- **Peran:** `role-backend`
- **Gelombang / Prioritas:** Gelombang 4 — **P0 (Wajib Rilis)**
- **Temuan Ditutup:** `F-C12` *(BE catalog `imagePath`)*, `F-C16` *(BE atomik)*, `F-H15`, `F-H17`, `F-H19`, `F-M16` *(BE)*, `F-M17` *(BE)*, `F-L11`

---

## 1. Berkas yang Diubah & Ditambah

| Berkas | Jenis | Ringkasan Perubahan |
| :--- | :--- | :--- |
| [catalog.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/catalog/catalog.dto.ts) | Diubah | `safeImagePathSchema` (memakai ulang `isValidSafeImageUrl` dari `operations.dto.ts`), `poBatchId`, validasi `originalPrice > price`, validasi harga efektif varian `>= 0n` & duplikat nama case-insensitive, integritas add-on group (`radio`/`tab` `maxSelections = 1`, `options.length >= minSelections`), `atomicUpdateProductSchema`, `reorderProductsSchema`, `.strict()` pada seluruh DTO mutasi. |
| [catalog.repository.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/catalog/catalog.repository.ts) | Diubah | `escapeIlikePattern`, `resolveVisibleVariantIds`, `atomicUpdateProduct` (1 `db.transaction()` + rename sementara `__swap_<uuid>` untuk tukar nama 2 varian), `reorderProducts` (1 transaksi SQL `CASE`), `deleteCategory` (`409 Conflict` jika masih ada produk), `deleteOrArchiveProduct` (soft-delete `isActive=false` jika ada `order_items`), `deleteVariant` (bersihkan `visibleVariantIds`), `deleteAddonOption` (blokir jika `< minSelections`), filter kategori aktif pada `listProducts`/`findProductBySlug` mode publik, dan `ESCAPE '\\'` pada `ILIKE`. |
| [catalog.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/catalog/catalog.module.ts) | Diubah | Rute `PUT /admin/catalog/products/:id` dan `PATCH /admin/catalog/products/reorder` (dideklarasikan sebelum `products/:id`), validasi lintas-field `updateProduct`/`createVariant`/`updateVariant`/`createAddonGroup`/`updateAddonGroup`, pengecekan `poBatchId`, serta sentralisasi `mapPostgresError` (`rethrowMappedDbError`). |
| [catalog-integrity.spec.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/catalog/catalog-integrity.spec.ts) | Baru | 11 unit test mencakup `F-C12`, `F-C16`, `F-H15`, `F-H17`, `F-M16`, `F-M17`, dan `F-L11`. |

---

## 2. Pemetaan Temuan Ditutup & Bukti Kode

| ID Temuan | Solusi Diterapkan | Bukti `file:baris` |
| :--- | :--- | :--- |
| **`F-C12`** | `safeImagePathSchema` menerima path relatif aman `/...`, `https://`, dan Base64 raster PNG/JPEG/WebP <= 2 MB (`MAX_IMAGE_PATH_LENGTH = 2_900_000`) via `isValidSafeImageUrl`; menolak `javascript:`, `data:text/html`, `data:image/svg+xml`, `//evil.com`, `http://`. | [catalog.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/catalog/catalog.dto.ts#L17-L26) |
| **`F-C16`** | Endpoint atomik `PUT /admin/catalog/products/:id` menjalankan update produk, sinkronisasi varian (dengan temporary swap rename anti-`23505`), dan sinkronisasi grup/opsi add-on + remapping `visibleVariantIds` dalam 1 `db.transaction()`. `POST /admin/catalog/products` juga meresolusi `visibleVariantIds` via `clientKey`/nama varian dalam transaksi yang sama. | [catalog.repository.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/catalog/catalog.repository.ts#L317-L535), [catalog.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/catalog/catalog.module.ts#L397-L403) |
| **`F-H15`** | Validasi `product.price + variant.priceAdjustment >= 0n` pada `createProductSchema`, `atomicUpdateProductSchema`, `CatalogService.updateProduct` (cek varian lama terhadap harga baru), `createVariant`, dan `updateVariant`. | [catalog.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/catalog/catalog.dto.ts#L38-L47), [catalog.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/catalog/catalog.module.ts#L176-L183) |
| **`F-H17`** | Integritas add-on group: `radio`/`tab` menolak `maxSelections > 1`, `options.length >= minSelections` (create & update), blokir `DELETE /admin/catalog/addon-options/:id` bila sisa `< minSelections`, validasi kepemilikan `visibleVariantIds`, dan pembersihan otomatis `visibleVariantIds` saat varian dihapus. | [catalog.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/catalog/catalog.dto.ts#L131-L159), [catalog.repository.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/catalog/catalog.repository.ts#L616-L645), [catalog.repository.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/catalog/catalog.repository.ts#L707-L737) |
| **`F-H19`** | `DELETE /admin/catalog/categories/:id` menolak `409 Conflict` bila masih ada produk terkait; `DELETE /admin/catalog/products/:id` melakukan soft-delete arsip (`isActive=false, isAvailable=false`) bila sudah direferensikan `order_items`; endpoint publik `GET /catalog` & `GET /catalog/:slug` menyaring produk pada kategori nonaktif (`categories.isActive = true`). | [catalog.repository.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/catalog/catalog.repository.ts#L89-L108), [catalog.repository.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/catalog/catalog.repository.ts#L110-L189), [catalog.repository.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/catalog/catalog.repository.ts#L561-L588) |
| **`F-M16`** | Validasi `originalPrice > price` (DTO & lintas-field `updateProduct`/`atomicUpdateProduct`) serta duplikat nama varian case-insensitive. | [catalog.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/catalog/catalog.dto.ts#L28-L36), [catalog.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/catalog/catalog.dto.ts#L244-L280) |
| **`F-M17`** | Endpoint batch `PATCH /admin/catalog/products/reorder` (dideklarasikan sebelum `products/:id`) memperbarui `sortOrder` hingga 500 produk dalam 1 transaksi SQL `CASE`. | [catalog.repository.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/catalog/catalog.repository.ts#L537-L559), [catalog.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/catalog/catalog.module.ts#L383-L387) |
| **`F-L11`** | `escapeIlikePattern()` meng-escape `\`, `%`, dan `_` dengan `ESCAPE '\\'` pada query pencarian `listProducts`. | [catalog.repository.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/catalog/catalog.repository.ts#L32-L34), [catalog.repository.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/catalog/catalog.repository.ts#L125-L133) |

---

## 3. Bukti Verifikasi

### A. Build & Automated Test Suite
- `npm run build` ➔ **EXIT 0** (`nest build` bersih tanpa galat TypeScript).
- `npm test` ➔ **`118/126 PASS`** (naik dari baseline `107/115 PASS`, **+11/11 unit test baru `catalog-integrity.spec.ts` PASS**, **0 regresi**; 8 kegagalan tersisa adalah tes legacy V1 pre-existing di `pricing.spec.ts`, `orders.spec.ts`, dan `preorder.spec.ts`).

### B. Live HTTP Smoke Test (`PORT=3194`, Owner Cookie Jar)
Seluruh 13 skenario lulus (`ALL SMOKE TESTS PASSED!`), seluruh data uji dibersihkan, dan server sementara dimatikan:
1. `POST /admin/auth/login` (owner) ➔ `HTTP 200`
2. `POST /admin/catalog/categories` ➔ `HTTP 201`
3. `POST /admin/catalog/products` (`imagePath: "javascript:alert(1)"`) ➔ `HTTP 400`
4. `POST /admin/catalog/products` (`originalPrice: 20000 <= price: 20000`) ➔ `HTTP 400`
5. `POST /admin/catalog/products` (`price: 15000, priceAdjustment: -20000`) ➔ `HTTP 400`
6. `POST /admin/catalog/products` (2 varian + 1 grup addon + `visibleVariantIds: ["k-lrg"]`) ➔ `HTTP 201` (ter-remap ke UUID asli varian `Large`)
7. `DELETE /admin/catalog/addon-options/:optId` (opsi terakhir grup wajib `minSelections: 1`) ➔ `HTTP 400`
8. `PUT /admin/catalog/products/:id` (tukar nama `Regular <-> Large` secara atomik + update grup & opsi addon) ➔ `HTTP 200` (`Large|Regular|Level Es Baru|2`)
9. `PATCH /admin/catalog/products/reorder` (batch 2 produk) ➔ `HTTP 200`
10. `DELETE /admin/catalog/categories/:id` (masih berisi 2 produk) ➔ `HTTP 409`
11. `PATCH /admin/catalog/categories/:id` (`isActive: false`) lalu `GET /catalog?categoryId=...` ➔ `items.length = 0`
12. `GET /catalog?search=%25` (wildcard `%` ter-escape) ➔ `HTTP 200`, `items.length = 0`
13. Cleanup `DELETE` produk uji & kategori uji ➔ `HTTP 200`

---

## 4. Catatan Handoff untuk `Fix-13` (`role-frontend`)
- **Simpan/Edit Produk Atomik:** Migrasi `saveAdminProductToApi` di `frontend/src/utils/v2CatalogApi.ts` agar menggunakan `PUT /admin/catalog/products/:id` (1 request atomik dengan `variants` + `addonGroups` + `options`, mendukung `clientKey` atau nama varian di `visibleVariantIds`) serta `POST /admin/catalog/products` langsung dengan `clientKey` pada varian untuk produk baru.
- **Batch Reorder:** Migrasi reorder produk di `AdminMenuV2View.vue` ke `PATCH /admin/catalog/products/reorder` dengan payload `{ items: [{ id, sortOrder }, ...] }`.
- **Respons Soft-Delete Produk:** Tangani respons `{ deleted: false, archived: true, id, product }` dari `DELETE /admin/catalog/products/:id` dengan toast informatif bahwa produk diarsipkan karena memiliki riwayat pesanan.
- **Field `poBatchId`:** Tersedia pada `POST/PATCH/PUT /admin/catalog/products` (`string (uuid) | null`).
