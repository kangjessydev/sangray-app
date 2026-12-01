# Laporan Konsolidasi Audit Gelombang 1 — Fase 1C (`payments` & `promotions` Modules)

- **Tanggal:** 2026-12-01
- **Fase / Cakupan:** Gelombang 1 — Fase 1C (`src/modules/payments/*`, `src/modules/promotions/*`, skema DB terkait, kontrak `api-specs.md`, & integrasi Frontend)
- **Tim Audit:** `role-inspektur`, `role-bug-hunter`, `role-security` (dikonsolidasikan oleh `role-asisten`)
- **Mode:** **Audit-Only (Strict Read-Only)** — tidak ada perubahan kode pada `src/` maupun `frontend/`.
- **Handoff Brief:** [122-asisten-to-audit-team-gelombang1-fase1c-payments-promotions.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/122-asisten-to-audit-team-gelombang1-fase1c-payments-promotions.md)

---

## 1. Ringkasan Eksekutif

Audit Fase 1C menemukan **2 Blocker P0**, **10 Temuan Kritis P1** (setelah deduplikasi lintas peran), serta **14 Temuan P2/P3**:

- **Blocker Produksi (P0):**
  1. **`[BUG-1C-01]`:** Promo `payment_method` / `exit_intent` dengan `discountType = 'free_delivery'` dihitung terhadap **`subtotal`** (bukan `deliveryFee`) dan memotong harga produk hingga **Rp 0 (100% gratis)**.
  2. **`[INS-1C-01]`:** `buildAdminPromoPayload` & `buildAdminPromoPatchPayload` (`promoStorage.ts`) menimpa kode kurir dinamis ADR-013 selain `cafe_courier`/`gosend_estimate` menjadi `'all'` secara diam-diam.
- **Sorotan Kritis (P1):**
  - Eskalasi hak akses `staff` pada `POST/PATCH/DELETE /admin/promotions` & push broadcast (`[SEC-1C-01]`/`[INS-1C-09]`).
  - Hard `DELETE /admin/promotions/:id` memicu PG `23503` (HTTP 500) karena `order_discounts.promotion_id` memakai `ON DELETE RESTRICT` (`[BUG-1C-02]`/`[INS-1C-02]`).
  - Race condition `assertAtLeastOneOtherActive` memungkinkan 0 metode pembayaran aktif (`[BUG-1C-03]`), serta state machine `confirmPayment` bermasalah pada `totalAmount = 0n`, status `refunded`, & row `processing` (`[BUG-1C-04]`).
  - Kebocoran voucher privat/metrik internal (`[SEC-1C-02]`), ketiadaan `@Throttle` (`[SEC-1C-03]`), dan nihilnya audit trail `adminUserId` (`[SEC-1C-04]`).
  - Schema mirroring gap 8 kolom di `AdminPromoFormSheet.vue` + koersi `free_delivery -> fixed` (`[INS-1C-03]`), divergensi kalkulasi promo FE vs BE (`[INS-1C-04]`), serta drift kontrak `api-specs.md` (`[INS-1C-05]`).

---

## 2. Kontrol Positif yang Sudah Berjalan Baik (`role-security`)

1. **Integritas Nominal Pembayaran (`payments.module.ts:341-460`, `payments.dto.ts:25-30`):** `confirmPayment` tidak menerima `amount` dari klien; nominal diambil langsung dari `order.totalAmount` di DB di dalam transaksi dengan `SELECT ... FOR UPDATE` dan perlindungan `payments_order_paid_uq`.
2. **Mitigasi XSS pada URL Gambar (`operations.dto.ts:25-93`):** `isValidSafeImageUrl` menolak `javascript:`, `data:text/html`, `data:image/svg+xml`, `http://`, protocol-relative `//`, serta memverifikasi *magic bytes* biner PNG/JPEG/WebP.
3. **Mitigasi SQL Injection:** Seluruh query Drizzle termasuk `sql\`...\`` di `payment-methods.service.ts:133-141, 278` dan `promotions.service.ts` menggunakan *bound parameters*.
4. **Proteksi Role `courier` & `AdminPaymentMethodsController`:** Role `courier` ditolak oleh `RolesGuard` pada seluruh endpoint admin di `payments` dan `promotions`; mutasi `AdminPaymentMethodsController` & `PUT /admin/payments/settings` dibatasi ke `owner`/`manager`.
5. **Sanitasi Error DB Global (`common/http.common.ts:101-202`):** `GlobalExceptionFilter` tidak membocorkan nama tabel, nama constraint, atau stack trace PostgreSQL ke klien.
6. **Tidak Ada Endpoint Reject/Refund Tanpa Otorisasi:** `payments.module.ts` hanya mengekspos `POST /admin/payments/:orderId/confirm`.

---

## 3. Temuan Blocker (P0)

### P0 #1 — `[BUG-1C-01]` Promo `payment_method` / `exit_intent` bertipe `free_delivery` Menggratiskan Produk 100%
- **Bukti:** `promotions.helper.ts:244-252, 266-277, 285-296, 304-333, 112-115, 383-398`.
- **Detail:** `pickBestPromo` mengirim `subtotal` sebagai `baseAmount` untuk `eligiblePaymentPromos` dan `eligibleExitPromos`. Ketika `discountType === 'free_delivery'` dengan `maximumDeliverySubsidy: null`, `computePromoRawDiscount` mengembalikan seluruh `subtotal` lalu mengurangkannya ke `productDiscountTotal`, membuat harga produk menjadi Rp 0 (bahkan pada order `pickup` atau `deliveryFee = 0`).
- **Rekomendasi:** Bedakan perlakuan `discountType === 'free_delivery'` agar memotong `deliveryFee` (`deliveryDiscount`) dan mewajibkan `deliveryFee > 0n`, atau larang `free_delivery` pada `promoType` selain `delivery`/`voucher`.

### P0 #2 — `[INS-1C-01]` `buildAdminPromoPayload` & `buildAdminPromoPatchPayload` Menimpa Kurir Dinamis ADR-013 Menjadi `'all'`
- **Bukti:** `frontend/src/utils/promoStorage.ts:1241-1245, 1303-1308` vs `AdminPromoFormSheet.vue:99-119`, `promoStorage.ts:365-370`, `promotions.dto.ts:62`.
- **Detail:** Kedua builder payload secara diam-diam meng-hardcode `input.targetDeliveryType === 'cafe_courier' || input.targetDeliveryType === 'gosend_estimate' ? input.targetDeliveryType : 'all'`. Promo ongkir untuk kurir dinamis baru (mis. `grab_express`) berubah menjadi `'all'` saat disimpan ke backend, memicu kebocoran subsidi ongkir lintas kurir.

---

## 4. Temuan Kritis & Menengah (P1) — Terdeduplikasi

| ID Gabungan | Judul & Dampak | Bukti (`file:baris`) |
| :--- | :--- | :--- |
| **`[SEC-1C-01]` / `[INS-1C-09]`** | **Eskalasi Hak Akses `staff` pada CRUD Promosi & Push Broadcast:** `@Roles('owner', 'manager', 'staff')` di level kelas `AdminPromotionsController` mengizinkan `staff` memanggil `POST/PATCH/DELETE /admin/promotions` dan mengirim broadcast push ke semua pelanggan. | `promotions.controller.ts:65-96`; `promotions.dto.ts:85`; `promotions.service.ts:40-65, 208, 326` |
| **`[BUG-1C-02]` / `[INS-1C-02]`** | **Unhandled PG `23503` (HTTP 500) saat `DELETE /admin/promotions/:id`:** `order_discounts.promotion_id` berelasi `ON DELETE RESTRICT`, tetapi `deletePromotion()` langsung menjalankan `DELETE` tanpa cek penggunaan atau arsip aman (`ADR-016`). | `schema.ts:327-329`; `promotions.service.ts:330-342` |
| **`[BUG-1C-03]`** | **Race Condition `assertAtLeastOneOtherActive`:** Pemeriksaan jumlah metode bayar aktif dilakukan di luar transaksi tanpa lock, sehingga dua mutasi paralel dapat meninggalkan 0 metode bayar aktif. | `payment-methods.service.ts:177-179, 189-217, 233-235, 274-285` |
| **`[BUG-1C-04]`** | **State Machine & DB Constraint Bugs di `confirmPayment`:** Tidak ada guard `order.totalAmount <= 0n` (PG `23514`), status `refunded`/`partially_refunded` lolos guard awal, dan baris `payments.status = 'processing'` diabaikan. | `payments.module.ts:359-421, 450-460`; `schema.ts:197, 242-243, 247` |
| **`[BUG-1C-05]`** | **Unhandled PG `23514` saat `usageLimit < usageCount` di `updatePromotion`:** Menurunkan `usageLimit` di bawah `usageCount` memicu `promotions_usage_ck` (HTTP 500). | `schema.ts:321`; `promotions.service.ts:270-328` |
| **`[SEC-1C-02]`** | **Kebocoran Voucher Privat & Metrik Internal di Endpoint Publik:** `GET /promotions/active` dan endpoint evaluasi mengembalikan baris DB mentah (termasuk kode `voucher` manual/VIP, `exit_intent`, `usageCount`, `usageLimit`, `maxUsesPerCustomer`). | `promotions.service.ts:67-82, 153-161, 256-264`; `promotions.helper.ts:451` |
| **`[SEC-1C-03]`** | **Ketiadaan `@Throttle` Khusus + Enumeration Oracle + Full-Table Scan:** `POST /promotions/validate`, `/evaluate`, `/auto-applicable`, dan `GET /payments/instructions/:orderNumber` hanya memakai limit global `120/menit`, pesan error voucher sangat detail, dan `evaluatePromotions` melakukan `SELECT * FROM promotions` tanpa `WHERE isActive`. | `promotions.controller.ts:39-62`; `promotions.service.ts:84-91, 109-140`; `payments.module.ts:488-497` |
| **`[SEC-1C-04]`** | **Nihil Audit Trail Mutasi Keuangan & Promosi:** `PUT /admin/payments/settings`, CRUD `payment_methods`, dan CRUD `promotions` tidak meneruskan/mencatat `adminUserId`; `confirmPayment` masih *fail-open* ke `'admin'` jika `adminUserId` kosong. | `payments.module.ts:183-227, 341, 405, 511-585`; `promotions.controller.ts:76-95`; `promotions.service.ts:55` |
| **`[INS-1C-03]`** | **Schema Mirroring Gap (8 Kolom) & Korupsi `free_delivery` di Admin UI:** `AdminPromoFormSheet.vue` & `promoStorage.ts` tidak memetakan `usageLimit`, `usageCount`, `maxUsesPerCustomer`, `startsAt`, `endsAt`, `poBatchId`, `maximumDeliverySubsidy`, dan `mapApiPromoToV2Rule` memaksa konversi `free_delivery -> fixed`. | `promoStorage.ts:14, 1173, 1188-1191`; `AdminPromoFormSheet.vue`; `schema.ts:292-312` |
| **`[INS-1C-04]`** | **Duplikasi & 4 Divergensi `evaluateCheckoutPromos` (FE) vs `evaluatePromotionsStacking` (BE):** Pembulatan `Math.round` vs BigInt truncate, voucher `free_delivery` memotong subtotal di FE, serta FE melewati cek `usageLimit`/`maxUsesPerCustomer`/`startsAt`/`endsAt`/`poBatchId`/kurir. | `promoStorage.ts:535-549, 851-1077`; `promotions.helper.ts:106-136, 176-454` |
| **`[INS-1C-05]`** | **Contract Drift `docs/contract/api-specs.md`:** Seluruh modul `Promotions` & `GET /payments/channels` belum terdokumentasi lengkap, dan contoh JSON `payments/instructions` tertinggal field ADR-013. | `docs/contract/api-specs.md:350-380, 400, 452`; `payments.module.ts:255-295, 483-486` |

---

## 5. Temuan P2 & P3

- **`[SEC-1C-05]` (P2):** `GET /payments/channels` tetap membocorkan nomor rekening/QRIS saat `enabled: false`, dan `PaymentMethodsService.listPublic()` mengembalikan `SELECT *` beserta `config` internal (`requireCashConfirmationOnComplete`).
- **`[SEC-1C-06]` / `[BUG-1C-09]` (P2):** `nonNegativeBigInt` & `nullableNonNegativeBigInt` (`promotions.dto.ts:4-11`, `payment-methods.dto.ts:6-16`) tanpa batas panjang/max `int8` memicu DoS BigInt & unhandled PG `22003` -> `500`; `qrImageUrl`/`logoUrl` di `payment-methods.dto.ts:18-38` belum punya `.max(...)`.
- **`[SEC-1C-07]` (P2):** `basePromotionSchema` belum memakai `.strict()` dan `updatePromotion()` menyebar `...updateFields` langsung ke `.set()`.
- **`[SEC-1C-08]` (P2):** Token akses tamu hanya dikirim lewat query string `?token=` pada `GET /payments/instructions/:orderNumber`.
- **`[BUG-1C-06]` / `[INS-1C-08]` (P2):** `PaymentsService.updateSettings` diam-diam membuang `bankTransfer.instruction`, `gopayQris.merchantName`, dan `gopayQris.instruction`; endpoint legacy `GET /payments/channels` dan `POST /promotions/auto-applicable` berstatus orphan tanpa pemanggil FE.
- **`[BUG-1C-07]` (P2):** Celah TOCTOU `23503`/`23505` di `removeOrArchive`, `create`, `createPromotion`, `updatePromotion` (termasuk false self-conflict saat ubah casing `code` tanpa `ne(promotions.id, id)`), dan `PaymentsService.onModuleInit` tanpa `.onConflictDoNothing()`.
- **`[BUG-1C-08]` (P2):** `validatePromotion` & `findAutoApplicablePromotion` tidak konsisten dengan `evaluatePromotionsStacking` (`promoType`, `targetPaymentMethod`, urutan `discount_value DESC` mengalahkan `percentage`/`free_delivery`).
- **`[INS-1C-06]` (P2):** Sisa hardcode label `'GoSend'` (`promotions.helper.ts:224`, `promotions.service.ts:131`), target label (`useAdminPromos.ts:83-94`), `PaymentView.vue:534`, `AdminOrderPaymentVerifySheet.vue:113`, `AdminPromoFormSheet.vue`, dan `useCheckoutPromosAndExitIntent.ts:247-249`.
- **`[INS-1C-07]` & `[INS-1C-10]` (P2):** ~450+ baris dead localStorage CRUD & dummy seeds (`DEFAULT_V2_PROMOS`/`DEFAULT_V2_HOME_BANNERS`) di `promoStorage.ts`, serta fallback `loadDeliveryOperations().cafeCourierFee` di `useAdminPromos.ts`.
- **`[SEC-1C-09]` (P3):** `isValidSafeImageUrl` mengizinkan sembarang host `https://` & path relatif `/...`.
- **`[BUG-1C-10]` (P3):** Missing emit SSE saat lazy expiration di `confirmPayment` (`payments.module.ts:370-379`), hardcode label `'GoSend'`, dan `validUntil` meloloskan `'2026-02-31'`.
- **`[INS-1C-11]` & `[INS-1C-12]` (P3):** Field opsional `provider` & `transactionReference` belum terekspos di UI admin; tipe mati `TargetPaymentMethodV2`/`ApplicableCourierV2` dan kolom `promotions.deliveryScope` tidak pernah dievaluasi.

---

## 6. Matriks Sinkronisasi 19 Endpoint (FE ↔ BE ↔ `docs/contract/api-specs.md`)

| # | Method & Path | Backend (`file:baris`) | Frontend Caller | `docs/contract/api-specs.md` | Status |
|---|---|---|---|---|---|
| 1 | `GET /api/v1/payments/channels` | `payments.module.ts:483` | Tidak ada (Orphan) | **HILANG** | **MISMATCH (`P2`)** |
| 2 | `GET /api/v1/payments/instructions/:orderNumber` | `payments.module.ts:488` | `PaymentView.vue:378` | Ada (`:346-380, :431`) | **DRIFT (`P1`)** |
| 3 | `GET /api/v1/admin/payments/settings` | `payments.module.ts:506` | Tidak ada (Deprecated) | Ada (`:384, :397`) | **LEGACY** |
| 4 | `PUT /api/v1/admin/payments/settings` | `payments.module.ts:511` | Tidak ada (Deprecated) | Ada (`:385, :397`) | **LEGACY BUG (`P2`)** |
| 5 | `POST /api/v1/admin/payments/:orderId/confirm` | `payments.module.ts:519` | `useAdminOrderDetail.ts:327`, `useAdminOrders.ts:510` | Ada (`:386-389`) | **SINKRON** |
| 6 | `GET /api/v1/payment-methods` | `payments.module.ts:534` | `shippingPaymentApi.ts:217` | Ada (`:420-421`) | **SINKRON** |
| 7 | `GET /api/v1/admin/payment-methods` | `payments.module.ts:549` | `shippingPaymentApi.ts:221` | Ada (`:422`) | **SINKRON** |
| 8 | `POST /api/v1/admin/payment-methods` | `payments.module.ts:555` | `shippingPaymentApi.ts:227` | Ada (`:423`) | **SINKRON** |
| 9 | `PATCH /api/v1/admin/payment-methods/reorder` | `payments.module.ts:565` | `shippingPaymentApi.ts:247` | Ada (`:424`) | **SINKRON** |
| 10 | `PATCH /api/v1/admin/payment-methods/:id` | `payments.module.ts:573` | `shippingPaymentApi.ts:237` | Ada (`:425`) | **SINKRON** |
| 11 | `DELETE /api/v1/admin/payment-methods/:id` | `payments.module.ts:582` | `shippingPaymentApi.ts:263` | Ada (`:426`) | **SINKRON** |
| 12 | `GET /api/v1/promotions/active` | `promotions.controller.ts:34` | `promoStorage.ts:1480` | **HILANG** | **DRIFT (`P1`)** |
| 13 | `POST /api/v1/promotions/evaluate` | `promotions.controller.ts:47` | `promoStorage.ts:1566` | **PARSIAL** (`:400`) | **DRIFT (`P1`)** |
| 14 | `POST /api/v1/promotions/validate` | `promotions.controller.ts:39` | Tidak ada (Deprecated) | Ada (`:400`) | **LEGACY** |
| 15 | `POST /api/v1/promotions/auto-applicable` | `promotions.controller.ts:55` | Tidak ada (Orphan) | Ada (`:400`) | **ORPHAN (`P2`)** |
| 16 | `GET /api/v1/admin/promotions` | `promotions.controller.ts:71` | `promoStorage.ts:1387` | **HILANG** | **DRIFT (`P1`)** |
| 17 | `POST /api/v1/admin/promotions` | `promotions.controller.ts:76` | `promoStorage.ts:1395` | **PARSIAL** (`:452`) | **BUG (`P0`/`P1`)** |
| 18 | `PATCH /api/v1/admin/promotions/:id` | `promotions.controller.ts:84` | `promoStorage.ts:1411` | **PARSIAL** (`:452`) | **BUG (`P0`/`P1`)** |
| 19 | `DELETE /api/v1/admin/promotions/:id` | `promotions.controller.ts:92` | `promoStorage.ts:1424` | **HILANG** | **BUG (`P1`)** |

---

## 7. Tabel Keputusan yang Menunggu Persetujuan User (`K1`–`K4`)

| Kode | Topik | Opsi A (Rekomendasi) | Opsi B (Alternatif) |
| :--- | :--- | :--- | :--- |
| **K1** | `free_delivery` pada `payment_method` / `exit_intent` (`[BUG-1C-01]`) | Hitung `free_delivery` **selalu terhadap `deliveryFee`** (`deliveryDiscount`) & wajibkan `deliveryFee > 0n` untuk semua `promoType`. | Larang `free_delivery` pada `payment_method` & `exit_intent` di DTO + DB check. |
| **K2** | RBAC `AdminPromotionsController` (`[SEC-1C-01]`) | Batasi `POST`/`PATCH`/`DELETE /admin/promotions` ke `@Roles('owner', 'manager')` (sisakan `staff` read-only di `GET`, selaras dengan `AdminPaymentMethodsController`). | Biarkan `staff` tetap boleh tulis promo tanpa izin `sendNotification`. |
| **K3** | Hapus promo terpakai di `order_discounts` (`[BUG-1C-02]`) | Gunakan pola ADR-016 `removeOrArchive`: arsipkan `isActive = false` jika dirujuk `order_discounts`, hapus permanen jika belum pernah dipakai. | Kembalikan `409 Conflict` saat promo masih dirujuk `order_discounts`. |
| **K4** | Urutan eksekusi berikutnya | Perbaiki temuan P0 & P1 kritis Fase 1C via Strict Red-First TDD (batch kecil `<= 3` file) agar **Gelombang 1** tuntas 100% sebelum **Gelombang 2** (`operations`, `pricing`, `preorder`). | Lanjut audit **Gelombang 2** terlebih dahulu sebelum memperbaiki Fase 1C. |
