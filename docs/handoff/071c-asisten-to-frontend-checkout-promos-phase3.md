# Brief Handoff: Fase 3 — Integrasi Voucher, Diskon Metode Bayar, & Diskon Ongkir ke `CheckoutV2View.vue`

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-20
- **Status:** `open`
- **Prioritas:** Tinggi (Fase 3 dari 4 fase pembangunan Sistem Promo & Diskon V2)

## Ruang Lingkup Perubahan (`frontend/src/views/CheckoutV2View.vue`)
1. **Ganti `AVAILABLE_PROMOS` Hardcoded dengan `v2PromoStorage.ts`:**
   - Muat daftar promo aktif dari `loadV2Promos()` (serta segarkan pada event `focus` / `storage`).
   - Gunakan `evaluateCheckoutPromos(...)` secara reaktif (`computed`) untuk menghitung `voucherDiscount`, `paymentMethodDiscount`, `deliveryDiscount`, `productDiscountTotal`, `totalDiscount`, `appliedPromos`, dan `voucherError` (`exitIntentClaimed` biarkan `false` pada Fase 3 ini; modal *Exit-Intent* dikerjakan di Fase 4).
2. **BottomSheet Pakai Promo / Voucher (`isPromoSheetOpen`):**
   - Tampilkan seluruh voucher aktif (`promoType === 'voucher'`) dari `v2PromoStorage` lengkap dengan badge **`Boleh Digabung`** vs **`Eksklusif`**, nominal/persen potongan, syarat minimal belanja, dan info sisa kurang belanja bila subtotal belum cukup.
   - Validasi input kode voucher lewat `evaluateCheckoutPromos` (jika tidak valid/kurang minimum, tampilkan `voucherError`).
3. **Indikator Hemat di Opsi Pembayaran & Pengiriman:**
   - Tampilkan pill/tag hemat singkat bila ada promo `payment_method` aktif yang cocok (mis. `Hemat Rp 2.000` di QRIS) atau promo `delivery` aktif di opsi pengantaran.
4. **Rincian Tagihan & Snapshot Order (`v2-order-syntax-contract.md`):**
   - Tampilkan baris terpisah di Rincian Pembayaran untuk `Diskon Voucher`, `Diskon Metode Bayar`, dan `Diskon Ongkir` (masing-masing `v-if > 0`, `tabular-nums`), dan hitung `grandTotal = Math.max(0, subtotal + deliveryFee - totalDiscount)`.
   - Pada `pendingSnapshot` di `handleSubmitCheckout()`, simpan `productDiscountTotal` dan `deliveryDiscount` sesuai kontrak baku agar terbaca di `TrackingV2View.vue` & `InvoiceV2View.vue`.

## Batasan
- Hanya ubah `frontend/src/views/CheckoutV2View.vue`.
- Modal *Exit-Intent* dikerjakan di **Fase 4** (`071d`).
- Jangan sentuh `src/` maupun file lain.

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
