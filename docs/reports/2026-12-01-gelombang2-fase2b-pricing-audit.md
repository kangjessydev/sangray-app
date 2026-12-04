# Laporan Audit Konsolidasi — Gelombang 2 Fase 2B (`pricing` Module)

- **Tanggal:** 2026-12-01
- **Mode:** Audit-Only (Read-Only, 0 perubahan kode)
- **Tim Auditor:** `role-security`, `role-bug-hunter`, `role-inspektur`
- **Brief:** [124-asisten-to-audit-team-gelombang2-fase2b-pricing.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/124-asisten-to-audit-team-gelombang2-fase2b-pricing.md)
- **Standar Acuan (Open Attribution):** OWASP Top 10:2021, OWASP API Security Top 10:2023, MITRE CWE, ADR-013, ADR-016.
- **Catatan Batas Audit AI:** Audit ini mengidentifikasi celah statis, konkurensi, dan integrasi kontrak berdasarkan pembacaan kode & skema; tidak menggantikan penetration testing manusia sebelum rilis produksi.

---

## 1. Ringkasan Eksekutif

- **Total Temuan Unik / Terkonsolidasi:** `0 P0`, `9 P1`, `6 P2`, `1 P3 (Hygiene)`.
  - `role-security`: 2 P1, 4 P2 (`[SEC-2B-01]`..`[SEC-2B-06]`)
  - `role-bug-hunter`: 5 P1, 3 P2, 1 P3 (`[BUG-2B-01]`..`[BUG-2B-08]`)
  - `role-inspektur`: 4 P1, 2 P2 (`[INS-2B-01]`..`[INS-2B-06]`)
- **Kontrol yang Sudah Baik:**
  - RBAC mutasi `AdminShippingMethodsController` (`POST`, `PATCH /reorder`, `PATCH /:id`, `DELETE /:id`) sudah dibatasi ketat ke `@Roles('owner', 'manager')`; `staff` read-only (`GET`) + `POST /simulate` (`pricing.module.ts:105-158`).
  - Endpoint deprecated `POST /admin/pricing/rules` & `zones` sudah melempar `410 GoneException` (`pricing.module.ts:69-92`).
  - Bebas SSRF/URL input, bebas ReDoS, dan bebas SQL injection (parameterized `sql` Drizzle pada `reorder()`).
  - `PricingService.onModuleInit()` sudah dikosongkan sesuai ADR-013/ADR-016 (`pricing.service.ts:80-83`); kalkulasi BigInt `distance_base_per_km` aman dari float precision overflow (`structured-pricing.helper.ts:156-163`).

---

## 2. Daftar Temuan Lengkap

### A. Keamanan (`role-security`)
| ID | Severity | Ringkasan | Bukti (`file:baris`) | Rekomendasi |
|---|---|---|---|---|
| `[SEC-2B-01]` | **P1** | Silent zeroing ongkir via `z.coerce.number()` (`""`/`null`/`false` -> `0`) & DoS `nonNegativeBigInt` tanpa batas digit / `MAX_PG_BIGINT` + `tieredZoneItemSchema` tanpa `.max(200_000)` + `preferredDeliveryType` tanpa `.max(40)` | `shipping-methods.dto.ts:8-12, 26-27, 60, 109-110, 146-147`; `pricing.dto.ts:3-10, 15-23` | Tolak `""`/`null`/`boolean` via `z.preprocess`; tambah `MAX_PG_BIGINT` & batas digit pada `nonNegativeBigInt`, `.max(200_000)` pada tier, `.max(40)` pada `preferredDeliveryType`. |
| `[SEC-2B-02]` | **P1** | Nihil audit trail (`adminUserId`) pada seluruh mutasi `AdminShippingMethodsController` | `pricing.module.ts:127-157`; `shipping-methods.service.ts:52-216` | Ekstrak `adminUserId` & `role` di controller dan catat structured audit log pada setiap mutasi. |
| `[SEC-2B-03]` | **P2** | Kebocoran raw DB row (`SELECT *` termasuk `pricingConfig`) di `GET /shipping-methods` & intelijen antrean real-time (`onRoadCount`/`inCafeBatchCount`) di `POST /pricing/delivery-quote` | `shipping-methods.service.ts:28-34`; `pricing.module.ts:44-50`; `pricing.service.ts:457-477` | Proyeksikan `toPublicShippingMethodDto()` pada `listPublic()` dan sembunyikan metrik antrean mentah & snapshot internal dari respons publik `POST /pricing/delivery-quote`. |
| `[SEC-2B-04]` | **P2** | Ketiadaan `@Throttle` khusus pada endpoint publik multi-query DB (`POST /pricing/delivery-quote` jalankan 3 query/req) | `pricing.module.ts:40-56, 95-103`; `pricing.service.ts:102-105, 392-410` | Tambah `@Throttle(30/60s)` pada `POST /pricing/delivery-quote` dan `@Throttle(60/60s)` pada `GET` publik; gabungkan 2 query `count(*)` menjadi 1 query `FILTER (WHERE ...)`. |
| `[SEC-2B-05]` | **P2** | Race condition TOCTOU & unhandled PG `23505`/`23503` pada `ShippingMethodsService` | `shipping-methods.service.ts:53-91, 147-166, 171-216, 239-250` | TX + `.for('update')` + tangkap PG `23505` -> `ConflictException` & `23503` -> arsip aman. |
| `[SEC-2B-06]` | **P2** | Fail-open fallback saat `preferredDeliveryType` tidak dikenal di `strict: true` & `isTimeInOperatingRange` gagal lintas tengah malam | `pricing.service.ts:299-317`; `pricing.helper.ts:6-15` | Lempar `BadRequestException` saat `strict: true` dan `preferredDeliveryType` tidak ditemukan; dukung `start > end` di `isTimeInOperatingRange`. |

### B. Bug Logika & Konkurensi (`role-bug-hunter`)
| ID | Severity | Ringkasan | Bukti (`file:baris`) | Rekomendasi |
|---|---|---|---|---|
| `[BUG-2B-01]` | **P1** | Concurrency TOCTOU pada `update()` & `removeOrArchive()` (variant `[BUG-1C-03]`: 2 request paralel bisa menyisakan 0 metode aktif) + unhandled PG `23503` | `shipping-methods.service.ts:126-216, 239-250`; `schema.ts:276` | Bungkus dalam `this.db.transaction` dengan `.for('update')` deterministik; tangkap PG `23503` saat `DELETE` dan fallback ke arsip. |
| `[BUG-2B-02]` | **P1** | TOCTOU duplikasi `code` & unhandled PG `23505` (500 Error) pada `ShippingMethodsService.create()` | `shipping-methods.service.ts:52-94`; `schema.ts:124` | Tangkap PG `23505` saat `INSERT` dan lempar `ConflictException`. |
| `[BUG-2B-03]` | **P1** | `calculateQuote(strict: true)` fail-open: `preferredDeliveryType` tidak dikenal/dihapus diam-diam fallback ke metode termurah saat checkout | `pricing.service.ts:299-317`; `orders.repository.ts:1094-1116` | Tolak dengan `BadRequestException` jika `dto.preferredDeliveryType` diberikan pada `strict: true` namun tidak ditemukan di `evaluatedMethods`. |
| `[BUG-2B-04]` | **P1** | `isTimeInOperatingRange()` gagal pada jam lintas tengah malam (`18:00-02:00`) & `operatingHoursSchema`/`peakHourConfigSchema` lolos input parsial/identik (`00:00-00:00`) | `pricing.helper.ts:6-15`; `shipping-methods.dto.ts:36-46, 86-93` | Dukung `start > end` di `isTimeInOperatingRange()`; validasi berpasangan & `startTime !== endTime` via `.superRefine()`. |
| `[BUG-2B-05]` | **P1** | Sharp Edge `z.coerce.number()` pada DTO tarif & koordinat mengubah `""`/`null`/`false` diam-diam menjadi `0` | `shipping-methods.dto.ts:8-12, 60, 110, 147`; `pricing.dto.ts:15-16` | Ganti dengan `z.preprocess` yang menolak string kosong, `null`, `boolean`, dan array. |
| `[BUG-2B-06]` | **P2** | `calculateQuote()` untuk `orderType === 'pickup'` mengabaikan `operatingHours`, `preferredDeliveryType`, dan kontrak `strict: false` | `pricing.service.ts:116-157` | Evaluasi `operatingHours` terhadap `scheduledSlotStart ?? now`, hormati `preferredDeliveryType`, dan kembalikan `hasAvailableDelivery: false` bila `!strict`. |
| `[BUG-2B-07]` | **P2** | `courierMaxDistanceM` & `gosendMaxDistanceM` memilih metode nonaktif/arsip (`isActive: false`) | `pricing.service.ts:107-114` | Filter `m.isActive` terlebih dahulu sebelum mencari `fulfillmentKind`. |
| `[BUG-2B-08]` | **P2** | Ambiguitas batas `N` pada `tiered_zones` (`1000m` cocok di 2 tier) + `Haversine` tanpa clamping `[0,1]` & `calculateStructuredFee` fail-open `NaN -> 0m` | `shipping-methods.dto.ts:74-83`; `structured-pricing.helper.ts:88-91, 179-182`; `pricing.service.ts:52-57` | Clamp `a` ke `[0,1]` di Haversine; fail-closed pada `!Number.isFinite(distanceM)` di `calculateStructuredFee`; perketat overlap check `<=` dan petakan error path ke indeks asli. |

### C. Integrasi End-to-End, Frontend & Kontrak (`role-inspektur`)
| ID | Severity | Ringkasan | Bukti (`file:baris`) | Rekomendasi |
|---|---|---|---|---|
| `[INS-2B-01]` | **P1** | Hardcode legacy `cafe_courier`/`gosend_estimate` & fallback `localStorage` (`deliveryOps`) di `useCheckoutDeliveryAndSlots.ts` melanggar ADR-013 | `useCheckoutDeliveryAndSlots.ts:245-266, 284-295, 450-463, 711-723` | Jadikan `publicShippingMethods` & `serverDeliveryQuote.availableMethods` berbasis `fulfillmentKind` sebagai sumber kebenaran tunggal. |
| `[INS-2B-02]` | **P1** | `useCheckoutDeliveryAndSlots.ts` tidak menyalin `fulfillmentKind` & `pricingMode` dari respons `POST /pricing/delivery-quote`, dan tidak memasang `{ skipAuthRedirect: true }` | `useCheckoutDeliveryAndSlots.ts:64-81, 388, 500-503, 552-587` | Petakan `fulfillmentKind` & `pricingMode` dari respons server serta tambahkan `{ skipAuthRedirect: true }` pada endpoint publik. |
| `[INS-2B-03]` | **P1** | Celah Schema Mirroring (`operatingHours.activeSlots` tanpa UI), fallback tampilan fiktif `08:00-21:00` saat `operatingHours === null`, & mutasi sebelum API selesai di `handleKeyboardReorder` | `shipping-methods.dto.ts:36-46`; `AdminShippingSettingsView.vue:94, 138, 350-360` | Tampilkan label jujur `"Ikuti jam buka kafe"` saat `operatingHours` `null`; pastikan konsistensi Write-After-Success & kejelasan status `activeSlots`. |
| `[INS-2B-04]` | **P1** | Drift kontrak API signifikan di `docs/contract/api-specs.md` (kontradiksi `delivery_operations` vs `shipping_methods`, endpoint `410 Gone` masih ditulis aktif, skema quote/delete usang) | `docs/contract/api-specs.md:177-246, 395-429` | Sinkronkan Bagian 6A, 6B, 9, dan 10A di `docs/contract/api-specs.md` dengan implementasi aktual. |
| `[INS-2B-05]` | **P2** | Dead code `createPricingRule`/`createDeliveryZone` (`pricing.service.ts:485-503`) + `ZodValidationPipe` berjalan sebelum `410 Gone` (`pricing.module.ts:71-91`) | `pricing.service.ts:485-503`; `pricing.module.ts:71-91` | Hapus 2 method mati dan lepas `ZodValidationPipe` dari endpoint `410 Gone`. |
| `[INS-2B-06]` | **P2** | `AdminShippingSettingsView.vue` memakai `window.confirm` native & tombol Edit tidak di-disable saat `busyId`/`isSavingReorder` | `AdminShippingSettingsView.vue:182, 368, 396-408` | Ganti `window.confirm` dengan dialog in-app & nonaktifkan seluruh tombol aksi saat `busyId || isSavingReorder`. |

---

## 3. Rencana Pembagian Batch Perbaikan (`<= 3` File Produksi per Batch, Strict Red-First TDD)

1. **Batch 2B-1 (DTO & Helper Hardening — 3 file: `pricing.dto.ts`, `shipping-methods.dto.ts`, `pricing.helper.ts`):**
   - Hilangkan `z.coerce.number()` silent zeroing (`[SEC-2B-01]`/`[BUG-2B-05]`), tambah `MAX_PG_BIGINT` & batas panjang digit `nonNegativeBigInt`, `.max(200_000)` di `tieredZoneItemSchema`, `.max(40)` di `preferredDeliveryType`.
   - Perbaiki `isTimeInOperatingRange()` lintas tengah malam (`[BUG-2B-04]`), validasi pasangan & `startTime !== endTime` pada `operatingHoursSchema`/`peakHourConfigSchema`, serta ketatkan overlap `tiered_zones` (`[BUG-2B-08]`).
2. **Batch 2B-2 (Service & Controller Hardening — 3 file: `shipping-methods.service.ts`, `pricing.service.ts`, `pricing.module.ts` + `structured-pricing.helper.ts` jika dipecah):**
   - TX + `.for('update')` deterministik & catch PG `23505`/`23503` (`[BUG-2B-01]`, `[BUG-2B-02]`, `[SEC-2B-05]`).
   - `strict: true` fail-closed untuk `preferredDeliveryType` (`[BUG-2B-03]`), `pickup` evaluasi `operatingHours`/`preferredDeliveryType`/`!strict` (`[BUG-2B-06]`), filter `isActive: true` (`[BUG-2B-07]`), Haversine clamping & `NaN` fail-closed (`[BUG-2B-08]`).
   - `toPublicShippingMethodDto()` & redaksi metrik antrean publik (`[SEC-2B-03]`), `@Throttle` & penggabungan query `deliveries` (`[SEC-2B-04]`), audit log `adminUserId` (`[SEC-2B-02]`), serta hapus dead code + lepas `ZodValidationPipe` sebelum `410 Gone` (`[INS-2B-05]`).
3. **Batch 2B-3 (Frontend & Kontrak — `useCheckoutDeliveryAndSlots.ts`, `AdminShippingSettingsView.vue`, `docs/contract/api-specs.md`):**
   - Pemetaan `fulfillmentKind`/`pricingMode` + `{ skipAuthRedirect: true }` (`[INS-2B-02]`), penghapusan ketergantungan `deliveryOps` legacy (`[INS-2B-01]`), perbaikan tampilan jam fiktif & lock tombol di `AdminShippingSettingsView.vue` (`[INS-2B-03]`, `[INS-2B-06]`), serta pembaruan `docs/contract/api-specs.md` (`[INS-2B-04]`).
