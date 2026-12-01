# Laporan Uji Adversarial & Falsifiability `role-tester` (Mode B) — 4 Blocker P0 Gelombang 1 Fase 1A

- **Tanggal:** `2026-11-30`
- **Peran:** `role-tester` (Hanya menulis berkas tes; **0 baris kode produksi diubah**)
- **Brief Rujukan:** [116-asisten-to-tester-fase1a-p0-adversarial.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/116-asisten-to-tester-fase1a-p0-adversarial.md)
- **Berkas Tes:** [fase1a-p0-adversarial.spec.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/database/fase1a-p0-adversarial.spec.ts)

---

## 1. Ringkasan Eksekutif

- **Perintah Verifikasi:** `npm run build && node --test dist/database/fase1a-p0-adversarial.spec.js`
- **Skor Hasil:** **`14` tes → `12 PASS`, `2 FAIL (RED nyata)`** (`TEST_EXIT=1`)
- **Kesimpulan `role-tester`:** Perbaikan P0 sebelumnya sudah solid pada lapisan SQL `0013`, `OrdersRepository.onModuleInit`, `seed.ts` *fail-closed*, `.gitignore`, dan `createPromotionSchema`/`updatePromotionSchema`. Namun **uji adversarial lintas-DTO berhasil menangkap 2 celah validasi `RED` nyata** pada DTO yang belum dibatasi `.max(40)`!

---

## 2. Temuan `RED` Nyata yang Tertangkap (Belum Diubah — Menunggu Handoff ke `role-backend`)

### `[RED-01]` `checkoutSchema.deliveryType` Tidak Memiliki Batas `.max(40)`
- **Lokasi Kode Produksi:** `src/modules/orders/orders.dto.ts:63-67`
- **Bukti Kegagalan:**
  - `checkoutSchema.safeParse({ ..., deliveryType: 'a'.repeat(41) }).success` mengembalikan `true` (seharusnya `false`).
  - **Pesan Error Verbatim:** `AssertionError [ERR_ASSERTION]: checkoutSchema.deliveryType sepanjang 41 char wajib ditolak Zod sebelum DB 22001` (`true !== false`).
- **Dampak:** Input `deliveryType` > 40 karakter lolos dari validasi Zod dan berisiko memicu error DB `SQLSTATE 22001` pada `deliveries.delivery_type varchar(40)`.

### `[RED-02]` DTO Promo Publik/Evaluasi & Pricing Masih Memakai `.max(50)` (Melebihi `varchar(40)`)
- **Lokasi Kode Produksi:**
  - `src/modules/promotions/promotions.dto.ts:19` (`validatePromotionSchema.deliveryType`: `.max(50)`)
  - `src/modules/promotions/promotions.dto.ts:28` (`evaluatePromotionsSchema.deliveryType`: `.max(50)`)
  - `src/modules/promotions/promotions.dto.ts:29` (`evaluatePromotionsSchema.paymentMethodCode`: `.max(50)`)
  - `src/modules/promotions/promotions.dto.ts:41` (`autoApplicablePromotionSchema.deliveryType`: `.max(50)`)
  - `src/modules/pricing/pricing.dto.ts:52` (`createPricingRuleSchema.deliveryType`: `.max(50)`)
- **Bukti Kegagalan:**
  - `validatePromotionSchema.safeParse({ code: 'PROMO', subtotal: '10000', deliveryType: 'a'.repeat(41) }).success` mengembalikan `true` (seharusnya `false`).
  - **Pesan Error Verbatim:** `AssertionError [ERR_ASSERTION]: validatePromotionSchema.deliveryType > 40 char wajib ditolak` (`true !== false`).

---

## 3. Rincian Hasil Uji per Kelompok (Bukti Verbatim)

| Kelompok Uji | Hasil | Rincian Terverifikasi |
|---|---|---|
| **P0 #1 — Bootstrap `payment_methods`** | **2/2 PASS** | (1) `TEMP TABLE` (`LIKE public.payment_methods INCLUDING ... INDEXES`) berisi hanya `cash_pickup` + `app_settings` ber-string kosong `""` sukses diisi `gopay_qris`, `bank_transfer`, `cash`, `cash_pickup` tanpa error `22P02` dan tidak menimpa nama/status yang sudah diubah admin. (2) `OrdersRepository.onModuleInit()` terbukti memanggil `insert(...).onConflictDoNothing()` untuk 4 kode ADR-013 tanpa guard `total === 0`. |
| **P0 #2 — Batas `varchar(40)` DB & DTO** | **2 PASS, 2 RED** | DB live `information_schema.columns` (`40` char) & `createPromotionSchema`/`updatePromotionSchema` (`40` lolos, `41` ditolak, `'   '` ditolak) **PASS**. Dua uji lintas-DTO (`checkoutSchema.deliveryType` & `validate/evaluate/autoApplicable/pricing` > 40 char) **RED** (`[RED-01]`, `[RED-02]`). |
| **P0 #3 — Guard *Fail-Closed* `seed.ts`** | **7/7 PASS** | Semua kondisi berbahaya ditolak (`exit != 0`): `NODE_ENV=""`, `NODE_ENV` tidak diset (`DOTENV_CONFIG_PATH=/dev/null`), `"production"`, `"staging"`, `"prod"`, host remote tanpa override, dan `DATABASE_URL` invalid. |
| **P0 #4 — Higiene `.gitignore` & Backup** | **1/1 PASS** | `.gitignore` memuat `backups/`, `*.sql`, `*.dump`, serta `!src/database/migrations/*.sql` setelah `*.sql`; `backups/backup-full-2026-11-21.sql` tetap utuh. |

---

## 4. Rekomendasi Tindak Lanjut
- Delegasikan `role-backend` untuk memperbaiki `[RED-01]` ([orders.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders.dto.ts)) dan `[RED-02]` ([promotions.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/promotions/promotions.dto.ts), [pricing.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/pricing/pricing.dto.ts)) menjadi `.max(40)`, lalu jalankan ulang `fase1a-p0-adversarial.spec.ts` hingga **14/14 PASS (GREEN)** sebelum masuk ke **P1 Fase 1A (Mode A Red-First TDD)**.
