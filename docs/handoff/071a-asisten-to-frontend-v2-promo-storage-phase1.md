# Brief Handoff: Fase 1 — Kontrak & Storage Promo V2 + Kalkulator Margin (`v2PromoStorage.ts`)

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-20
- **Status:** `open`
- **Prioritas:** Tinggi (Fase 1 dari 4 fase pembangunan Sistem Promo & Diskon V2)

## Acuan Kontrak
Baca `docs/contract/v2-promo-syntax-contract.md` sebelum membuat file.

## Ruang Lingkup Perubahan (`frontend/src/utils/v2PromoStorage.ts`, Baru)
Buat `frontend/src/utils/v2PromoStorage.ts` berbasis `localStorage` (`sangray_v2_promos`):

1. **Interface & Seed Data Realistis (`DEFAULT_V2_PROMOS`):**
   - Seed minimal 5 promo mencakup ke-4 jenis (`voucher`, `payment_method`, `delivery`, `exit_intent`):
     - `SOREANG5`: `voucher`, `fixed` `Rp 5.000`, `minSubtotal: 0`, `isStackable: true`
     - `NGOPIHEMAT`: `voucher`, `fixed` `Rp 10.000`, `minSubtotal: 50000`, `isStackable: false`
     - `QRIS2RB`: `payment_method`, `targetPaymentMethod: 'gopay_qris'`, `fixed` `Rp 2.000`, `minSubtotal: 25000`, `isStackable: true`
     - `ONGKIR5RB`: `delivery`, `targetDeliveryType: null`, `fixed` `Rp 5.000`, `minSubtotal: 40000`, `isStackable: true`
     - `JADIBELI3RB`: `exit_intent`, `fixed` `Rp 3.000`, `minSubtotal: 20000`, `countdownSeconds: 300`, `isStackable: true`
2. **Helper CRUD:**
   - `loadV2Promos()`, `saveV2Promos()`, `upsertV2Promo()`, `deleteV2Promo()`, `toggleV2PromoActive()`.
3. **Helper Perhitungan Diskon (`evaluateCheckoutPromos`):**
   - Input: `{ subtotal: number; deliveryFee: number; orderType: 'delivery' | 'pickup'; deliveryType: 'cafe_courier' | 'gosend_estimate'; paymentMethodCode: 'cash' | 'bank_transfer' | 'gopay_qris'; voucherCode?: string | null; exitIntentClaimed?: boolean }`.
   - Menghitung secara bersih dan patuh aturan `isStackable` + batas cap (`productDiscountTotal <= subtotal`, `deliveryDiscount <= deliveryFee`), mengembalikan rincian: `voucherDiscount`, `paymentMethodDiscount`, `deliveryDiscount`, `exitIntentDiscount`, `productDiscountTotal`, `appliedPromos[]`, dan pesan `voucherError` bila kode tidak valid/belum memenuhi `minSubtotal`.
4. **Helper Kalkulator Simulasi *Worth It vs Nombok* (`simulatePromoMargin`):**
   - Input: `{ promo: V2PromoRule; allPromos: V2PromoRule[]; sampleSubtotal: number; sampleDeliveryFee: number; marginPercent: number }`.
   - Mensimulasikan skenario potongan terburuk/terbesar yang bisa terjadi bila promo ini aktif (termasuk gabungan dengan promo `isStackable: true` lain yang aktif bila promo ini juga `isStackable: true`), menghitung `grossProfit`, `worstCaseDiscount`, `netProfit`, dan status `'aman' | 'tipis' | 'nombok'`.

## Batasan
- Pada Fase 1 ini **hanya buat `frontend/src/utils/v2PromoStorage.ts`**.
- Jangan sentuh `AdminAccountV2View.vue`, `CheckoutV2View.vue`, maupun `src/`.

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
