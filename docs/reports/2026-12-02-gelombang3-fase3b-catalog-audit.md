# Laporan Audit-Only: Gelombang 3 — Fase 3B (`catalog` Module)

- **Tanggal:** 2026-12-02
- **Brief Rujukan:** [127-asisten-to-audit-team-gelombang3-fase3b-catalog.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/127-asisten-to-audit-team-gelombang3-fase3b-catalog.md)
- **Tim Auditor (Paralel, Read-Only):** `role-security`, `role-bug-hunter`, `role-inspektur`
- **Status:** Audit Selesai (0 baris kode produksi diubah)

---

## 1. Ringkasan Eksekutif & Tabel Severity

| Severity | Jumlah Unik | Ringkasan Fokus |
| --- | :---: | --- |
| **P0 (Kritis)** | **0** | Tidak ditemukan bypass auth atau SSRF/SQLi langsung. |
| **P1 (Tinggi)** | **4** | Over-permissive RBAC `staff` mutasi/hapus katalog/harga (`[SEC-3B-01]`), FK `23503` 400 misleading saat hapus varian terpakai order (`[BUG-3B-01]`), race condition hapus tanpa `.for('update')` (`[BUG-3B-02]`), dan field `isBestSeller` yatim di UI pelanggan (`[INS-3B-02]`). |
| **P2 (Sedang)** | **11** | Audit log mutasi (`[SEC-3B-02]`), `@Throttle` publik (`[SEC-3B-03]`), batas PG `int`/`bigint` & `page` (`[SEC-3B-04]`/`[BUG-3B-06]`), batas array nested (`[SEC-3B-05]`), TOCTOU mutasi luar TX (`[BUG-3B-03]`), validasi `poBatchId` aktif & sync `isPreorder` (`[BUG-3B-04]`), duplikasi ID `addonGroups`/`options` (`[BUG-3B-05]`), sinkronisasi `api-specs.md` (`[INS-3B-01]`), over-fetching `useProductDetail.ts` (`[INS-3B-03]`) & `AdminProductFormView.vue` (`[INS-3B-05]`), serta silent error swallowing (`[INS-3B-04]`). |
| **P3 (Rendah)** | **3** | Explicit projection query publik (`[SEC-3B-06]`), dead code helper & field yatim (`[INS-3B-06]`), dan validasi slug kategori client-side (`[INS-3B-07]`). |

---

## 2. Matriks Temuan Lengkap (Terdeduplikasi)

### P1 (Tinggi)
1. **`[SEC-3B-01]` Over-permissive RBAC pada `AdminCatalogController`** — [catalog.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/catalog/catalog.module.ts#L410-L551)
   - `@Roles('owner', 'manager', 'staff')` di level kelas mengizinkan `staff` mengubah harga jual, struktur varian/addon, dan menghapus produk/kategori. (OWASP A01:2021, CWE-269/CWE-862).
2. **`[BUG-3B-01]` Hapus Varian yang Direferensikan Order Memicu FK Error `23503` (400 Misleading)** — [catalog.repository.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/catalog/catalog.repository.ts#L415-L419), [catalog.repository.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/catalog/catalog.repository.ts#L710-L715), [schema.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/database/schema.ts#L210)
   - `deleteVariant()` dan `atomicUpdateProduct()` menghapus varian langsung tanpa memeriksa `order_items.variant_id`, sehingga menabrak `onDelete: 'restrict'` (`23503` -> `400 Bad Request`).
3. **`[BUG-3B-02]` Race Condition pada `deleteAddonOption`, `deleteOrArchiveProduct`, dan `deleteCategory` Tanpa `.for('update')`** — [catalog.repository.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/catalog/catalog.repository.ts#L101-L120), [catalog.repository.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/catalog/catalog.repository.ts#L650-L672), [catalog.repository.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/catalog/catalog.repository.ts#L808-L840)
   - Hapus paralel dapat melanggar `minSelections`, memicu `23503` saat checkout bersamaan, atau mengosongkan `categoryId` produk baru.
4. **`[INS-3B-02]` Field `isBestSeller` Aktif di UI Pelanggan, Tidak Ada di DB / DTO / Mapper** — [useMenuCatalog.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/composables/useMenuCatalog.ts#L135), [useMenuCatalog.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/composables/useMenuCatalog.ts#L418), [catalogApi.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/utils/catalogApi.ts#L77-L101)
   - `product.isBestSeller` selalu `undefined` untuk seluruh data live API sehingga filter Best Seller, badge, dan upsell checkout tidak pernah aktif.

### P2 (Sedang)
5. **`[SEC-3B-02]` Tidak Ada Structured `[AUDIT]` Logging Mutasi Admin** — [catalog.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/catalog/catalog.module.ts#L410-L551) (OWASP A09:2021, CWE-778).
6. **`[SEC-3B-03]` `PublicCatalogController` Belum Memiliki `@Throttle` Eksplisit** — [catalog.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/catalog/catalog.module.ts#L395-L408) (OWASP API4:2023, CWE-770).
7. **`[SEC-3B-04]` / `[BUG-3B-06]` Batas Upper-Bound PG `integer`/`bigint` & `page` Offset Overflow** — [catalog.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/catalog/catalog.dto.ts#L7-L14), [catalog.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/catalog/catalog.dto.ts#L56-L58) (CWE-20, CWE-190).
8. **`[SEC-3B-05]` Array Input Nested Tanpa Batas `.max(...)`** — [catalog.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/catalog/catalog.dto.ts#L177-L180), [catalog.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/catalog/catalog.dto.ts#L313-L314), [catalog.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/catalog/catalog.dto.ts#L350-L351) (CWE-400, CWE-770).
9. **`[BUG-3B-03]` TOCTOU Read-Validate-Write di Luar Transaksi & `atomicUpdateProduct` Tanpa `.for('update')`** — [catalog.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/catalog/catalog.module.ts#L141-L178), [catalog.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/catalog/catalog.module.ts#L227-L264), [catalog.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/catalog/catalog.module.ts#L305-L352), [catalog.repository.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/catalog/catalog.repository.ts#L358-L361).
10. **`[BUG-3B-04]` `poBatchId` Tidak Divalidasi Aktif/Periode dan Tidak Disinkronkan dengan `isPreorder`** — [catalog.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/catalog/catalog.module.ts#L130-L188), [catalog.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/catalog/catalog.dto.ts#L241).
11. **`[BUG-3B-05]` `atomicUpdateProductSchema` Tidak Mengecek Duplikasi `id` pada `addonGroups` & `options`** — [catalog.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/catalog/catalog.dto.ts#L218-L237), [catalog.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/catalog/catalog.dto.ts#L346-L366).
12. **`[INS-3B-01]` Ketidaksinkronan `docs/contract/api-specs.md` Bagian 4** — [api-specs.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/contract/api-specs.md#L51-L115) (kurang `PUT /products/:id`, `PATCH /products/reorder`, Cookie Auth, soft-archive `DELETE`, & field lengkap).
13. **`[INS-3B-03]` Over-fetching `fetchPublicCatalog()` di `useProductDetail.ts`** — [useProductDetail.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/composables/useProductDetail.ts#L100-L120).
14. **`[INS-3B-04]` Silent Error Swallowing pada `fetchPoBatchesSafe()` & `loadPromosFromApi()`** — [AdminProductFormView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminProductFormView.vue#L193-L196), [useMenuCatalog.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/composables/useMenuCatalog.ts#L157-L163).
15. **`[INS-3B-05]` Over-fetching Seluruh Produk di `AdminProductFormView.vue` Saat Create** — [AdminProductFormView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminProductFormView.vue#L214-L226).

### P3 (Rendah)
16. **`[SEC-3B-06]` Raw Table Selection (`SELECT *` / `...p`) pada Endpoint Publik** — [catalog.repository.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/catalog/catalog.repository.ts#L163-L283).
17. **`[INS-3B-06]` Dead Code Helper & Field Yatim** — [productFormHelpers.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/admin/product-form/productFormHelpers.ts#L64-L96), [catalogStorage.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/utils/catalogStorage.ts#L70-L75).
18. **`[INS-3B-07]` Validasi Duplikasi `slug` Kategori Client-Side** — [AdminMenuView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminMenuView.vue#L409-L415).

---

## 3. Rencana Pembagian Batch Eksekusi (Menunggu Persetujuan User)
- **Batch 3B-1 (`catalog.dto.ts`):** Batas upper-bound PG `int`/`bigint` & `page`, batas array `.max(...)` (`variants`, `addonGroups`, `options`, `visibleVariantIds`), validasi duplikasi ID pada `addonGroups` & `options`, serta sinkronisasi relasi `isPreorder` vs `poBatchId`.
- **Batch 3B-2 (`catalog.repository.ts`, `catalog.module.ts`):**
  - `.for('update')` row lock pada `deleteAddonOption`, `deleteOrArchiveProduct`, `deleteCategory`, dan `atomicUpdateProduct`.
  - Cek `order_items.variant_id` sebelum hapus varian (`ConflictException 409` atau nonaktifkan).
  - Pindahkan validasi TOCTOU (`updateProduct`, `createVariant`, `updateVariant`, `updateAddonGroup`) ke dalam `db.transaction` dengan lock, validasi `poBatchId` aktif & belum kedaluwarsa.
  - RBAC `@Roles('owner', 'manager')` pada mutasi katalog, `@Throttle` pada endpoint publik, structured `[AUDIT]` log pada mutasi admin, dan explicit projection / `category` ringkas pada response publik.
- **Batch 3B-3 (Frontend & Kontrak — dipecah maks 3 file kode per sub-batch):**
  - **3B-3A:** Resolusi `isBestSeller` (jika disetujui diturunkan di backend dari `badge` / kolom DB atau dihapus) + perbaiki `useProductDetail.ts`, `AdminProductFormView.vue`, `useMenuCatalog.ts`.
  - **3B-3B:** Bersihkan dead code `productFormHelpers.ts` & `catalogStorage.ts`, serta sinkronkan `docs/contract/api-specs.md` Bagian 4.
