# Laporan Frontend: Sub-Fase 1C-2 ADR-013 — Checkout & Halaman Pembayaran Pelanggan Dinamis

- **Peran:** `role-frontend`
- **Tanggal:** `2026-11-25`
- **Handoff Sumber:** [101-backend-to-frontend-adr013-admin-and-checkout.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/101-backend-to-frontend-adr013-admin-and-checkout.md) (Bagian Sub-Fase 1C-2 — kini `closed`)
- **Profil Risiko:** `ketat`

---

## Ringkasan Perubahan
1. **Checkout Metode Pembayaran Dinamis:**
   - [CheckoutView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CheckoutView.vue): memuat `fetchPublicPaymentMethods({ orderType, shippingCode })` secara reaktif saat pelanggan mengganti Delivery ↔ Pickup atau mengganti metode pengiriman.
   - [CheckoutPaymentSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/checkout/CheckoutPaymentSheet.vue): merender seluruh metode pembayaran aktif dari server beserta validasi `minOrderAmount`/`maxOrderAmount` terhadap `grandTotal` (`tabular-nums`) dan badge promo.
   - [useCheckoutSubmit.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/composables/useCheckoutSubmit.ts) & [CheckoutPaymentSummarySection.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/checkout/CheckoutPaymentSummarySection.vue): menghapus hardcode enum metode pembayaran, mendukung `isPayOnFulfillmentSelected` untuk `cash` & `cash_pickup` (serta metode tunai baru buatan Admin), auto-switch ke metode valid pertama saat syarat tidak terpenuhi, dan mengarahkan pesanan `pay_on_fulfillment` langsung ke `/tracking`.
2. **Checkout Metode Pengiriman Dinamis:**
   - [useCheckoutDeliveryAndSlots.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/composables/useCheckoutDeliveryAndSlots.ts) & [CheckoutFulfillmentSection.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/checkout/CheckoutFulfillmentSection.vue): membaca `availableMethods[]` dari `POST /api/v1/pricing/delivery-quote` untuk menampilkan seluruh metode pengiriman aktif beserta tarif real-time, badge Jam Sibuk/Hemat/Instan, & status di luar radius.
3. **Halaman Pembayaran Berbasis *Archetype*:**
   - [PaymentView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/PaymentView.vue): membaca `instructions.archetype` (`qr_image` / `account_transfer` / `pay_on_fulfillment`) dan `methodName` dari `paymentMethodSnapshot`, dengan fallback aman untuk order historis.
   - [useCheckoutPromosAndExitIntent.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/composables/useCheckoutPromosAndExitIntent.ts) & [promoStorage.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/utils/promoStorage.ts): memperluas tipe `deliveryType` & `paymentMethodCode` menjadi `string`.

---

## Bukti Verifikasi
- `npm run verify:fe` (`vue-tsc --noEmit`, `vitest run` 18/18, `vite build`) → **exit code `0`**.
- [CHANGELOG.md](file:///home/kangjessy/Documents/projects/sangray-app/CHANGELOG.md) diperbarui pada sesi yang sama.

## Handoff yang Dibuat
- [102-frontend-to-inspektur-adr013-e2e-audit.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/102-frontend-to-inspektur-adr013-e2e-audit.md) → tujuan: `/role-inspektur` (Fase 1D Audit E2E ADR-013).
