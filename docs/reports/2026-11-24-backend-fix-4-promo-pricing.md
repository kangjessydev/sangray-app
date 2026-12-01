# Laporan Fase `Fix-4` — Backend Integritas Promo & Pricing DTO/Helper

- **Tanggal:** 2026-11-24
- **Peran:** `role-backend`
- **Gelombang / Prioritas:** Gelombang 3 — **P0 (Wajib Rilis)**
- **Referensi Roadmap:** [2026-11-24-master-fix-roadmap.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/reports/2026-11-24-master-fix-roadmap.md#L260-L275)

---

## 1. Status Temuan yang Ditutup (4 Temuan — Sisi Backend)

| ID | Severity | Status Sisi BE | Ringkasan Perbaikan |
| :--- | :---: | :---: | :--- |
| **`F-C05`** | `CRITICAL` | **SELESAI (Helper BE)** | `evaluatePromotionsStacking` di `promotions.helper.ts` dilengkapi normalisasi `.toUpperCase()` (`normalizePromoCode`), pengecekan kuota (`isPromoQuotaAvailable`), validasi `validUntil`, `promoType`, `targetPaymentMethod`, `poBatchId`, `applicableCourier`, dan penolakan `free_delivery` pada `pickup` sehingga siap dipakai sebagai sumber tunggal oleh checkout di `Fix-5`. |
| **`F-H08`** | `HIGH` | **SELESAI (Sisi BE)** | Promo `exit_intent` kini mematuhi `isStackable`: diblokir saat voucher non-stackable aktif, tidak di-stack bila `exit_intent.isStackable === false` bersama voucher stackable, dan berkompetisi adil melawan kombinasi stackable saat tanpa voucher. *(Sinkronisasi sisi FE `v2PromoStorage.ts` diserahkan ke `Fix-12`.)* |
| **`F-M03`** | `MEDIUM` | **SELESAI** | `deliveryQuoteSchema.subtotal` di `pricing.dto.ts` menggunakan `nonNegativeBigInt` (`finite`, regex `^\d+$`) dan `POST /promotions/auto-applicable` dilindungi `ZodValidationPipe(autoApplicablePromotionSchema)` sehingga input invalid (`"abc"`, `"-500"`, `"12.5"`, `NaN`) mengembalikan **`400 Bad Request`** (bukan `500`). |
| **`F-M06`** | `MEDIUM` | **SELESAI** | `.superRefine()` pada `createPromotionSchema` & `updatePromotionSchema` (serta validasi efektif di `PromotionsService.updatePromotion`) menegakkan `percentage` di rentang `1..100`, `validUntil >= startsAt`, `endsAt > startsAt`, dan `usageLimit`/`maxUsesPerCustomer > 0`. `findAutoApplicablePromotion()` kini memfilter `validUntil >= today (WIB)`, `usageLimit`/`usageCount`, serta menolak `free_delivery` pada `pickup`. |

---

## 2. Ringkasan Perubahan per File & Jumlah Baris

| File | Lokasi Utama (`file:baris`) | Perubahan Baris | Ringkasan |
| :--- | :--- | :---: | :--- |
| [promotions.helper.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/promotions/promotions.helper.ts) | `L8-L46`, `L68-L105`, `L156-L360` | `+125 / -38` | Tambah `poBatchId`/`usageLimit`/`usageCount`/`maxUsesPerCustomer`, `normalizePromoCode()`, `isPromoQuotaAvailable()`, validasi `free_delivery` vs `pickup`, `poBatchId`, `targetPaymentMethod`, `applicableCourier`, serta perbaikan aturan `isStackable` untuk `exit_intent`. |
| [promotions.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/promotions/promotions.dto.ts) | `L1-L141` | `+84 / -29` | Perketat `nonNegativeBigInt`, tambah `autoApplicablePromotionSchema`, `poBatchId` di `evaluatePromotionsSchema`, `usageLimit`/`maxUsesPerCustomer` di `basePromotionSchema`, dan `.superRefine(validatePromotionCrossFields)`. |
| [promotions.service.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/promotions/promotions.service.ts) | `L11-L29`, `L58-L295` | `+71 / -33` | Pakai `normalizePromoCode`, `isPromoQuotaAvailable`, `computePromoRawDiscount`; filter `validUntil` & kuota di `findAutoApplicablePromotion()`; simpan `usageLimit`/`maxUsesPerCustomer` di `createPromotion()`; validasi cross-field efektif pada partial `updatePromotion()`. |
| [promotions.controller.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/promotions/promotions.controller.ts) | `L1-L96` | `+9 / -10` | Pasang `ZodValidationPipe(autoApplicablePromotionSchema)` pada `POST /promotions/auto-applicable` dan `ParseUUIDPipe` pada `PATCH`/`DELETE /admin/promotions/:id`. |
| [pricing.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/pricing/pricing.dto.ts) | `L3-L20`, `L61-L64` | `+9 / -3` | Perketat `nonNegativeBigInt` (`finite`, `trim`, `^\d+$`) dan terapkan pada `deliveryQuoteSchema.subtotal`. |
| [promotions-evaluate.spec.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/promotions/promotions-evaluate.spec.ts) | `L1-L16`, `L270-L580` | `+318 / -1` | Tambah 5 unit test baru untuk `F-H08`, `F-C05`, `F-M06`, dan `F-M03`. |

---

## 3. Bukti Verifikasi Nyata

### A. Build (`npm run build`)
```text
> cafe-ordering-api@0.1.0 build
> nest build
(exit 0)
```

### B. Unit Test Promo Stacking & DTO (`node --test dist/modules/promotions/promotions-evaluate.spec.js`)
```text
▶ Promotions Stacking V2 (Pure Logic)
  ✔ menggabungkan voucher stackable + payment_method + delivery + exit_intent (4.85ms)
  ✔ voucher non-stackable (eksklusif) memblokir promo otomatis payment_method & delivery (1.43ms)
  ✔ menolak promo kedaluwarsa (validUntil < today WIB) (2.09ms)
  ✔ memastikan total diskon produk tidak melebihi subtotal dan diskon ongkir tidak melebihi ongkir (0.56ms)
  ✔ memvalidasi DTO V2 createPromotionSchema dan evaluatePromotionsSchema (16.78ms)
  ✔ [Fix-4 / F-H08] exit_intent tidak boleh menembus voucher non-stackable (isStackable: false) (1.25ms)
  ✔ [Fix-4 / F-H08] exit_intent non-stackable tidak di-stack dengan voucher stackable & berkompetisi adil tanpa voucher (1.83ms)
  ✔ [Fix-4 / F-C05] menolak free_delivery pada pickup, validasi poBatchId, targetPaymentMethod, dan kuota habis (0.83ms)
  ✔ [Fix-4 / F-M06] menolak percentage > 100 atau <= 0, validUntil < startsAt, dan usageLimit <= 0 (4.31ms)
  ✔ [Fix-4 / F-M03] menolak subtotal BigInt invalid pada deliveryQuoteSchema & autoApplicablePromotionSchema (3.91ms)
ℹ tests 10 | pass 10 | fail 0
```

### C. Full Test Suite (`npm test` — perbandingan terhadap baseline 90/98)
```text
ℹ tests 103
ℹ suites 32
ℹ pass 95
ℹ fail 8
```
*(+5 pass baru dari unit test `Fix-4`; 8 fail identik dengan baseline legacy di `orders`/`preorder`/`pricing` — **0 regresi baru**.)*

### D. Live HTTP Smoke Test (`PORT=3197`, proses server dihentikan setelah uji)
1. `POST /api/v1/pricing/delivery-quote` (`subtotal: "abc"`):
   - Status: **`400 Bad Request`**
   - Body: `{"statusCode":400,"error":"BAD_REQUEST","message":"Validasi input gagal: subtotal: Harus berupa angka bulat non-negatif",...}`
2. `POST /api/v1/pricing/delivery-quote` (`subtotal: "-500"`):
   - Status: **`400 Bad Request`**
   - Body: `{"statusCode":400,"error":"BAD_REQUEST","message":"Validasi input gagal: subtotal: Harus berupa angka bulat non-negatif",...}`
3. `POST /api/v1/promotions/auto-applicable` (`subtotal: "abc"`):
   - Status: **`400 Bad Request`**
   - Body: `{"statusCode":400,"error":"BAD_REQUEST","message":"Validasi input gagal: subtotal: Harus berupa angka bulat non-negatif",...}`
4. `POST /api/v1/promotions/auto-applicable` (payload valid `subtotal: "50000", deliveryFee: "5000", deliveryType: "cafe_courier"`):
   - Status: **`200 OK`**
   - Body: `{"hasAutoPromo":false,"promotion":null,"discount":null}`
5. Login `owner@sangray.id` (`POST /api/v1/admin/auth/login`) ➔ **`200 OK`** ➔ `POST /api/v1/admin/promotions` (`discountType: "percentage", discountValue: 150`):
   - Status: **`400 Bad Request`**
   - Body: `{"statusCode":400,"error":"BAD_REQUEST","message":"Validasi input gagal: discountValue: Diskon persentase harus berada di rentang 1 sampai 100",...}`

---

## 4. Catatan Handoff Singkat

- **Untuk `Fix-5` (`role-backend` — Checkout Core):**
  - Gunakan langsung `evaluatePromotionsStacking(input, allPromos, now)` dari [promotions.helper.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/promotions/promotions.helper.ts) di `OrdersRepository.createGuestOrder` dengan mengirim `subtotal`, `deliveryFee`, `orderType`, `deliveryType`, `paymentMethodCode`, `voucherCode`, `poBatchId`, dan `exitIntentClaimed`.
  - Pastikan increment `promotions.usage_count` dilakukan secara atomik (`WHERE usage_limit IS NULL OR usage_count < usage_limit`) untuk setiap item di `result.appliedPromos` di dalam transaksi checkout.
- **Untuk `Fix-12` (`role-frontend` — Checkout & `v2PromoStorage.ts`):**
  - Sinkronkan aturan `isStackable` pada `exit_intent` di `frontend/src/utils/v2PromoStorage.ts` agar identik dengan `evaluatePromotionsStacking` backend (menutup sisa sisi FE dari `F-H08`).
