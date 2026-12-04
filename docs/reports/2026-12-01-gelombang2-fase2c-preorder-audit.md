# Laporan Audit Konsolidasi — Gelombang 2 Fase 2C (`preorder` Module)

- **Tanggal:** 2026-12-01
- **Mode:** Audit-Only (Read-Only, 0 perubahan kode)
- **Tim Auditor:** `role-security`, `role-bug-hunter`, `role-inspektur`
- **Brief:** [125-asisten-to-audit-team-gelombang2-fase2c-preorder.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/125-asisten-to-audit-team-gelombang2-fase2c-preorder.md)
- **Standar Acuan (Open Attribution):** OWASP Top 10:2021, OWASP API Security Top 10:2023, MITRE CWE, ADR-009, ADR-011, ADR-016.
- **Catatan Batas Audit AI:** Audit ini merupakan analisis statis berbasis kode, skema DB, dan kontrak API; tidak menggantikan penetration testing manusia sebelum rilis produksi.

---

## 1. Ringkasan Eksekutif

- **Total Temuan Terkonsolidasi:** `0 P0`, `8 P1` unik, `6 P2` unik.
  - `role-security`: 1 P1, 4 P2 (`[SEC-2C-01]`..`[SEC-2C-05]`)
  - `role-bug-hunter`: 4 P1, 3 P2 (`[BUG-2C-01]`..`[BUG-2C-07]`)
  - `role-inspektur`: 4 P1, 3 P2 (`[INS-2C-01]`..`[INS-2C-07]`)
- **Kontrol yang Sudah Baik:**
  - `.strict()` pada `createPoBatchSchema` & `updatePoBatchSchema`, `isValidCalendarDate`, dan `ParseUUIDPipe` pada param `:id`.
  - `PreorderService.deleteBatch()` (`preorder.service.ts:308-352`) sudah memakai `db.transaction` + `SELECT ... FOR UPDATE`, mengecek referensi `orders` & `promotions` (`409 Conflict`, ADR-016), selaras dengan `ON DELETE RESTRICT` di `schema.ts:170, 299`.
  - `OrdersRepository.createOrder()` (`orders.repository.ts:1257-1295`) sudah mengunci baris `po_batches` (`FOR UPDATE`) dan mengecualikan `status = 'cancelled'` (kuota otomatis kembali saat `payment_expired`).

---

## 2. Matriks Sinkronisasi End-to-End (UI ➔ API ➔ DB)

| Elemen UI / Alur | Endpoint Backend | Tabel & Kolom DB | Status |
| :--- | :--- | :--- | :--- |
| Halaman `/preorder` (`PreorderView.vue`) | `GET /api/v1/preorder/active-batch` | `po_batches`, `products`, `orders`, `order_items` | **PUTUS** — UI masih placeholder statis; endpoint yatim. |
| Dropdown Batch Form Produk (`AdminProductFormView.vue:194`) | `GET /api/v1/admin/preorder/batches` | `po_batches` | **AKTIF PARSIAL** — Bertentangan dengan label *Staged* di `api-specs.md:406`. |
| CRUD Admin Batch PO | `POST/PATCH/DELETE /api/v1/admin/preorder/batches` | `po_batches` | **PUTUS (Tanpa UI)** — Belum ada halaman Admin Batch PO. |
| Form Produk Admin (`ProductPricingScheduleSection.vue`) | `POST/PUT /admin/catalog/products` | `products (is_preorder, preorder_lead_days, po_batch_id)` | **KONFLIK ADR-009** — Mode rolling H-X tanpa batch masih terbuka. |
| Keranjang & Promo (`useMenuCatalog.ts`, `PromoView.vue`, `cart.ts`, `promoStorage.ts`) | `POST /api/v1/promotions/evaluate` | `promotions.po_batch_id` | **DRIFT** — `poBatchId` tidak disalin ke `CartItem` & tidak dikirim ke `evaluate`. |
| Submit Checkout PO (`useCheckoutSubmit.ts`) | `POST /api/v1/checkout` | `orders (delivery_timing_type, po_batch_id, delivery_slot_start)` | **PUTUS (400)** — PO tanpa batch dikirim `preorder` tanpa `deliverySlotStart`. |

---

## 3. Daftar Temuan Lengkap

### A. Keamanan (`role-security`)
| ID | Severity | Ringkasan | Bukti (`file:baris`) | Rekomendasi |
|---|---|---|---|---|
| `[SEC-2C-01]` / `[BUG-2C-05]` / `[INS-2C-05]` | **P1** | RBAC Over-Privilege: `staff` diizinkan `POST`/`PATCH`/`DELETE` batch PO (outlier dibanding modul lain) | `preorder.controller.ts:44-68` | Batasi `POST`/`PATCH`/`DELETE` ke `@Roles('owner', 'manager')`; sisakan `GET` untuk `staff`. |
| `[SEC-2C-02]` | **P2** | Absen `@Throttle` pada `GET /preorder/active-batch` (5–6 query SQL + agregasi `orders`) | `preorder.controller.ts:29-32`; `preorder.service.ts:48-217` | Tambah `@Throttle({ default: { ttl: 60000, limit: 60 } })` pada `getActiveBatch()`. |
| `[SEC-2C-03]` / `[BUG-2C-06]` | **P2** | `maxQuota` tanpa upper-bound (`int4` overflow -> HTTP 500 PG `22003`) & `updatePoBatchSchema` izinkan `{}` | `preorder.dto.ts:51, 81, 85-87`; `schema.ts:40`; `http.common.ts:107-141` | Tambah `.max(100_000)` pada `maxQuota`, tolak `{}` di `updatePoBatchSchema`, dan petakan PG `22003` -> `400` di `mapPostgresError`. |
| `[SEC-2C-04]` | **P2** | `SELECT *` + spread pada 4 tabel (`poBatches`, `variants`, `addonGroups`, `addonOptions`) & eksposur `bookedCount` di publik | `preorder.service.ts:50-52, 87-91, 137-199` | Ganti `SELECT *` dengan proyeksi kolom eksplisit; sembunyikan `bookedCount` dari publik (cukup `remainingQuota`). |
| `[SEC-2C-05]` | **P2** | Absen audit trail (`adminUserId`, `role`) pada mutasi batch PO | `preorder.controller.ts:44-68`; `preorder.service.ts:238-352` | Tambah structured audit log (`Logger`) dengan `adminUserId` & `role` di setiap mutasi. |

### B. Bug Logika & Konkurensi (`role-bug-hunter`)
| ID | Severity | Ringkasan | Bukti (`file:baris`) | Rekomendasi |
|---|---|---|---|---|
| `[BUG-2C-01]` | **P1** | `updateBatch()` tanpa transaksi/`FOR UPDATE`, tidak cek `maxQuota >= bookedCount` (oversold retroaktif), TOCTOU 2 PATCH paralel bypass `deliveryDate`, & silent `200 OK` saat berpacu dengan `deleteBatch` | `preorder.service.ts:260-306`; `schema.ts:32-48` | Bungkus `updateBatch` dalam `db.transaction` + `.for('update')`, cek `maxQuota >= bookedCount` (`ConflictException`), dan guard `!updated -> NotFoundException`. |
| `[BUG-2C-02]` | **P1** | `.datetime()` tanpa `{ offset: true }` menolak timestamp ISO-8601 WIB (`+07:00`) | `preorder.dto.ts:47-48, 77-78` *(variant: `banners.dto.ts:76-77, 132-133`)* | Ubah ke `.datetime({ offset: true, message: '...' })`. |
| `[BUG-2C-03]` | **P1** | `deleteBatch()` me-null-kan `products.poBatchId` sambil membiarkan `isPreorder: true, isAvailable: true` -> produk berubah menjadi *orphan rolling PO* tanpa kuota/jendela batch | `preorder.service.ts:337-340`; `orders.repository.ts:1052-1082` | Tolak `deleteBatch` dengan `409 Conflict` jika masih ada produk tertaut (atau nonaktifkan `isAvailable: false`). |
| `[BUG-2C-04]` | **P1** | Checkout `OrdersRepository` tidak sinkron: PO ber-batch terima `scheduled` bertanggal sembarang, dan produk reguler terima `deliveryTimingType: 'preorder'` | `orders.repository.ts:794-814, 994-1052, 1397-1403` | Tolak `deliveryTimingType === 'preorder'` bila `preorderProducts.length === 0`; wajibkan `deliveryTimingType === 'preorder'` & cocokkan tanggal `deliverySlotStart` jika `matchedPoBatch` ada. |
| `[BUG-2C-07]` | **P2** | Boundary inkonsisten `orderClosesAt > now` vs `now <= orderClosesAt` (1 ms) & `now` di `OrdersRepository` diambil sebelum `FOR UPDATE` | `preorder.service.ts:56, 122`; `orders.repository.ts:1040, 1269` | Samakan boundary (`>=` / `<=`) dan gunakan `new Date()` aktual setelah `FOR UPDATE` di `OrdersRepository`. |

### C. Integrasi End-to-End, Frontend & Kontrak (`role-inspektur`)
| ID | Severity | Ringkasan | Bukti (`file:baris`) | Rekomendasi |
|---|---|---|---|---|
| `[INS-2C-01]` | **P1** | Checkout produk PO tanpa batch (rolling H-X) patah (`400 Bad Request`: `timingMode` default `'asap'`, `deliverySlotStart` kosong) | `ProductPricingScheduleSection.vue:192-269`; `useCheckoutSubmit.ts:466-490`; `orders.repository.ts:1052-1058` | Bekukan toggle PO sementara UI batch belum rilis (atau auto-force scheduled). |
| `[INS-2C-02]` | **P1** | Dualisme konsep PO (rolling H-X vs Event Batch Global ADR-009) & kontradiksi status *Staged* | `docs/decisions.md:51-55`; `AdminProductFormView.vue:193-196`; `PreorderView.vue:42-81` | Selaraskan UI & status kontrak sesuai keputusan produk. |
| `[INS-2C-03]` | **P1** | Kontrak API 5 endpoint `preorder` belum terdokumentasi di `docs/contract/api-specs.md` | `preorder.controller.ts:29-68`; `docs/contract/api-specs.md:406` | Tambahkan seksi spesifikasi lengkap Modul Pre-Order di `docs/contract/api-specs.md`. |
| `[INS-2C-04]` | **P1** | `poBatchId` tidak disalin di `useMenuCatalog.ts` & `PromoView.vue`, tidak divalidasi di `cart.ts`, dan tidak dikirim ke `promotions/evaluate` di `promoStorage.ts` | `useMenuCatalog.ts:600-615`; `PromoView.vue:380-395`; `cart.ts:142-155`; `promoStorage.ts:1548-1565` | Teruskan `poBatchId` ke `CartItem`, blokir campur lintas-batch di `cart.ts`, dan kirim `poBatchId` ke `evaluate`. |
| `[INS-2C-06]` | **P2** | Banner seed & preset admin banner `/preorder` mengarah ke halaman placeholder *"Segera Hadir"* | `promoStorage.ts:260-271`; `AdminBannerFormSheet.vue:306-314`; `PreorderView.vue:53-61` | Arahkan seed banner ke `/menu` sampai `/preorder` aktif. |
| `[INS-2C-07]` | **P2** | `GET /preorder/active-batch` mengembalikan `null` mentah saat kosong & menduplikasi `bookedCount`/`remainingQuota` di 2 level | `preorder.service.ts:65-67, 87-91, 125-131, 210-216` | Kembalikan objek konsisten `{ batch: null, isOpen: false, remainingQuota: null, products: [] }` & satu lokasi kanonis. |

---

## 4. Rencana Pembagian Batch Perbaikan (`<= 3` File Produksi per Batch)
1. **Batch 2C-1 (Backend Preorder Core — `preorder.dto.ts`, `preorder.service.ts`, `preorder.controller.ts`):**
   - `.datetime({ offset: true })`, `maxQuota <= 100_000`, tolak `{}` di `updatePoBatchSchema`; `updateBatch()` dalam `db.transaction` + `.for('update')` + `maxQuota >= bookedCount` + `!updated -> NotFoundException`; `deleteBatch()` proteksi orphan product; proyeksi kolom eksplisit + respons non-null konsisten di `getActiveBatch()`; `@Roles('owner', 'manager')` pada mutasi; `@Throttle` pada `GET /preorder/active-batch`; structured audit log `adminUserId`+`role`.
2. **Batch 2C-2 (Cross-Module Checkout & Kontrak — `orders.repository.ts`, `http.common.ts`, `docs/contract/api-specs.md`):**
   - Sinkronisasi validasi `deliveryTimingType === 'preorder'` & `matchedPoBatch.deliveryDate` vs `deliverySlotStart` + `new Date()` aktual setelah `FOR UPDATE`; mapping PG `22003` -> `400`; dokumentasi 5 endpoint Pre-Order di `docs/contract/api-specs.md`.
3. **Batch 2C-3 (Frontend PO Alignment):**
   - Propagasi `poBatchId` di `useMenuCatalog.ts`, `PromoView.vue`, `cart.ts`, dan `promoStorage.ts`, plus penanganan toggle PO / seed banner `/preorder` sesuai keputusan user.
