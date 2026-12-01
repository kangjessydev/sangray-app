# Laporan Sesi — `role-backend` (`Fix-8`: Backend Pre-Order Validation & Banner Hardening)

- **Tanggal:** 2026-11-24
- **Peran:** `role-backend`
- **Fase Roadmap:** `Fix-8` (Gelombang 4 — P0)
- **Temuan Ditutup:** `F-C13` *(banners URL)*, `F-C15` *(BE PO)*, `F-H16`, `F-M19`, `F-L14`

---

## 1. Ringkasan Perubahan & Bukti `file:baris`

### A. Modul Pre-Order (`F-C15`, `F-H16`)
1. **[preorder.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/preorder/preorder.dto.ts)**
   - Menambahkan helper murni `isValidCalendarDate` (`L9-L18`) untuk menolak tanggal mustahil seperti `"2026-02-31"` atau `"2026-04-31"`.
   - Menambahkan helper `isDeliveryDateOnOrAfterClose` (`L25-L34`) berbasis batas akhir hari WIB (`23:59:59.999+07:00`) untuk menjamin `deliveryDate >= orderClosesAt`.
   - Menambahkan `.strict()` dan `.superRefine(...)` pada `createPoBatchSchema` (`L43-L71`) dan `updatePoBatchSchema` (`L86-L110`), serta mempertahankan `maxQuota` integer positif (`>= 1`).
2. **[preorder.controller.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/preorder/preorder.controller.ts)**
   - Memasang `new ParseUUIDPipe()` pada parameter `:id` endpoint `PATCH /admin/preorder/batches/:id` (`L57`) dan `DELETE /admin/preorder/batches/:id` (`L66`).
3. **[preorder.service.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/preorder/preorder.service.ts)**
   - Memperbaiki `getActiveBatch()` (`L46-L128`, `L208-L214`):
     - Memprioritaskan batch aktif yang sedang terbuka (`orderOpensAt <= now`) dan belum tutup (`orderClosesAt > now`).
     - Menghitung `bookedCount` akurat dari `coalesce(sum(order_items.quantity), 0)::int` join `orders` dengan `eq(orders.poBatchId, batch.id)` dan `ne(orders.status, 'cancelled')`, serta `remainingQuota = batch.maxQuota !== null ? Math.max(0, batch.maxQuota - bookedCount) : null` (konsisten 100% dengan guard kuota checkout di `OrdersRepository`).
     - Memfilter produk secara eksplisit ke batch aktif: `eq(products.poBatchId, batch.id)`.
   - Memperbaiki `updateBatch()` (`L253-L299`): memuat batch eksisting terlebih dahulu, menggabungkan `orderOpensAt`, `orderClosesAt`, dan `deliveryDate` dengan payload update, dan menolak `400 Bad Request` apabila `orderClosesAt <= orderOpensAt` atau `deliveryDate < orderClosesAt`.
   - Menangkap error PostgreSQL melalui `mapPostgresError` (`rethrowMappedPgError`, `L29-L36`) pada `createBatch`, `updateBatch`, dan `deleteBatch`.

### B. Modul Banners (`F-C13`, `F-M19`, `F-L14`)
4. **[banners.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/banners/banners.dto.ts)**
   - Menambahkan `isValidInternalTargetPath` (`L15-L21`) yang hanya mengizinkan path internal diawali `/` tunggal (menolak `//evil.com`, `javascript:`, `http://`, `https://`, backslash, dan karakter kontrol).
   - Memakai ulang `isValidSafeImageUrl` dari `operations.dto.ts` untuk `imageUrl` (maks `3_000_000` karakter / 2 MB decoded dengan magic bytes PNG/JPEG/WebP, menolak `javascript:`, `data:text/html`, SVG, `//`, `http://`).
   - Menambahkan batas `.max(20_000)` pada `content`, `.max(100)` pada `productIds`/`promotionIds`, `.strict()` pada `createBannerSchema` (`L28-L96`) dan `updateBannerSchema` (`L98-L154`), serta validasi `endsAt >= startsAt`.
5. **[banners.controller.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/banners/banners.controller.ts)**
   - Memasang `new ParseUUIDPipe()` pada parameter `:id` endpoint `PATCH /admin/banners/:id` (`L67`) dan `DELETE /admin/banners/:id` (`L76`).
6. **[banners.service.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/banners/banners.service.ts)**
   - Memperbaiki `getBannerBySlug()` (`L159-L178`): saat `publicMode = true`, menambahkan filter jadwal aktif `(startsAt IS NULL OR startsAt <= now)` dan `(endsAt IS NULL OR endsAt >= now)` konsisten dengan `listPublicBanners()`, sehingga banner belum mulai atau kedaluwarsa mengembalikan `404`.
   - Menambahkan `assertRelationsExist()` (`L367-L398`) + deduplikasi `productIds`/`promotionIds` + `rethrowMappedPgError` (`mapPostgresError`) pada `createBanner()` dan `updateBanner()` agar ID produk/promo yang tidak ada di DB mengembalikan `400 Bad Request` dengan pesan jelas (bukan `500` FK `23503`).
   - Menambahkan validasi lintas-field `effectiveEndsAt >= effectiveStartsAt` terhadap nilai eksisting DB pada `updateBanner()` (`L480-L499`).

### C. Unit Test Baru
7. **[preorder-banners-hardening.spec.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/banners/preorder-banners-hardening.spec.ts)**
   - 8 unit test baru mencakup validasi kalender riil, batas tanggal pengiriman WIB, `.strict()`, `isValidInternalTargetPath`, `isValidSafeImageUrl`, batas konten, dan rentang tanggal `endsAt >= startsAt`.

---

## 2. Bukti Verifikasi

### A. Build & Automated Test Suite
- `npm run build` (`nest build`): **PASS (`exit 0`)**.
- `npm test` (`node --test --test-concurrency=1 "dist/**/*.spec.js"`):
  - Total: **`126/134 PASS`** (naik dari baseline `118/126 PASS` — **+8 unit test `Fix-8` baru 100% PASS**, **0 regresi**, 8 kegagalan tersisa seluruhnya adalah tes V1 legacy pre-existing di `pricing.spec.ts`, `orders.spec.ts`, dan `preorder.spec.ts`).
  - Seluruh suite `Banners Module` (8/8 PASS) dan `Fix-8 — Pre-Order & Banner Hardening Unit Tests` (8/8 PASS) hijau.

### B. Live HTTP Smoke Test (`PORT=3193`, Owner Auth Cookie)
| # | Skenario Uji | Ekspektasi | Hasil Aktual |
| :---: | :--- | :---: | :---: |
| 1 | `PATCH /api/v1/admin/preorder/batches/abc` | `400` | `400` (`Validation failed (uuid is expected)`) |
| 2 | `POST /api/v1/admin/preorder/batches` (`deliveryDate: "2026-02-31"`) | `400` | `400` (`deliveryDate bukan tanggal kalender yang valid`) |
| 3 | `POST /api/v1/admin/preorder/batches` (`orderClosesAt <= orderOpensAt`) | `400` | `400` (`orderClosesAt harus setelah orderOpensAt`) |
| 4a | `POST /api/v1/admin/preorder/batches` (payload valid, `maxQuota: 25`) | `201` | `201` (terbuat & dibersihkan pasca uji) |
| 4b | `PATCH /api/v1/admin/preorder/batches/:id` (`orderClosesAt < existing orderOpensAt`) | `400` | `400` (`orderClosesAt harus setelah orderOpensAt`) |
| 4c | `GET /api/v1/preorder/active-batch` | `200` + kuota | `200` (`bookedCount: 0, remainingQuota: 25, products: [], isOpen: true`) |
| 5 | `POST /api/v1/admin/banners` (`targetPath: "//evil.com"`) | `400` | `400` (`targetPath harus berupa path internal aman...`) |
| 6 | `POST /api/v1/admin/banners` (`imageUrl: "javascript:alert(1)"`) | `400` | `400` (`imageUrl harus berupa path lokal...`) |
| 7a | `POST /api/v1/admin/banners` (`productIds: ["00000000-0000-0000-0000-000000000001"]`) | `400` | `400` (`Invalid UUID`) |
| 7b | `POST /api/v1/admin/banners` (`productIds: ["11111111-1111-4111-8111-111111111111"]`) | `400` | `400` (`productIds tidak ditemukan di katalog: 11111111-...`) |
| 8a | `POST /api/v1/admin/banners` (expired `endsAt: 2020-01-02T00:00:00.000Z`) | `201` | `201` (terbuat & dibersihkan pasca uji) |
| 8b | `GET /api/v1/banners/expired-banner-smoke-fix8` | `404` | `404` (`Banner promosi dengan slug '...' tidak ditemukan`) |
| 9 | `PATCH /api/v1/admin/banners/not-a-uuid` | `400` | `400` (`Validation failed (uuid is expected)`) |
| 10 | Cleanup baris test sementara + matikan server `PORT=3193` | `200` + bersih | `DELETE batch 200`, `DELETE banner 200`, proses server dihentikan |

---

## 3. Pembaruan Dokumentasi & Tracker
- [CHANGELOG.md](file:///home/kangjessy/Documents/projects/sangray-app/CHANGELOG.md): Ditambahkan catatan `Fix-8` di bagian `[Unreleased] -> Diubah`.
- [2026-11-24-master-fix-roadmap.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/reports/2026-11-24-master-fix-roadmap.md): Status baris `Fix-8` diperbarui menjadi `DONE`.
