# Laporan Backend: Sub-Fase 1B-2 ADR-013 — Integrasi Mesin Tarif, Checkout Dinamis, Instruksi Snapshot & RBAC Kurir

- **Peran:** `role-backend`
- **Tanggal:** `2026-11-25`
- **Handoff Sumber:** [100-database-to-backend-adr013-pricing-shipping-payment.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/100-database-to-backend-adr013-pricing-shipping-payment.md) (Bagian Sub-Fase 1B-2 — kini `closed`)
- **Profil Risiko:** `ketat`

---

## Ringkasan Perubahan
1. **Quote Pengiriman dari `shipping_methods`:**
   - [pricing.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/pricing/pricing.dto.ts) & [pricing.service.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/pricing/pricing.service.ts): `calculateQuote()` kini membaca tabel `shipping_methods` sebagai sumber kebenaran utama, menghitung tarif dengan `calculateStructuredFee()` (mendukung 4 mode + `peakHour` WIB), menerima `preferredDeliveryType` dinamis (`^[a-z0-9_]+$`), dan mengembalikan `shippingMethodId`, `fulfillmentKind`, `pricingMode`, serta `availableMethods[]` sambil menjaga *backward-compatibility* field lama.
2. **Checkout Dinamis, Pemisahan `cash_pickup` vs `cash`, & RBAC Kurir:**
   - [orders.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders.dto.ts): `deliveryType` & `paymentMethodCode` menerima kode dinamis (`^[a-z0-9_]+$`); `validateOrderStatusTransition()` mengecek RBAC Kurir berbasis `fulfillmentKind === 'internal_courier'` (fallback `deliveryType === 'cafe_courier'` untuk order lama) serta status pelunasan berbasis `isPayOnFulfillment`.
   - [orders.repository.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders.repository.ts): menghapus hardcode metode & batas COD statis; memvalidasi `allowedOrderTypes`, `allowedShippingCodes`, `minOrderAmount`, & `maxOrderAmount` dari baris aktif `payment_methods`; menyimpan `orders.payment_method_snapshot` dan menautkan `deliveries.shipping_method_id` + `fulfillmentKind` pada `pricing_rule_snapshot`.
   - [promotions.helper.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/promotions/promotions.helper.ts): memperluas tipe `deliveryType` & `paymentMethodCode` agar kompatibel dengan metode dinamis.
3. **Instruksi Pembayaran Berbasis Snapshot *Archetype*:**
   - [payments.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/payments/payments.module.ts): `getInstructions()` membaca langsung dari `orders.payment_method_snapshot` (`qr_image`, `account_transfer`, `pay_on_fulfillment`) dengan fallback aman untuk order historis sebelum ADR-013.
4. **Pengujian & Kontrak:**
   - Menambahkan [adr013-dynamic-checkout.spec.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/adr013-dynamic-checkout.spec.ts) (RBAC `fulfillmentKind`, `cash_pickup` > Rp 50.000 berhasil, penolakan `cash` untuk pickup, checkout metode dinamis baru + verifikasi `getInstructions()`).
   - Menyelaraskan fixture test [orders.spec.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders.spec.ts), [preorder.spec.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/preorder/preorder.spec.ts), & [pricing.spec.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/pricing/pricing.spec.ts) terhadap `cash_pickup` & snapshot `shipping_methods`.
   - Memperbarui [api-specs.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/contract/api-specs.md) & [CHANGELOG.md](file:///home/kangjessy/Documents/projects/sangray-app/CHANGELOG.md).

---

## Bukti Verifikasi
- `npm run lint` (`tsc --noEmit`) → **exit code `0`**.
- `npm test` (`nest build` + seluruh suite test backend) → **147/147 pass, 0 fail** (`48` suites, exit code `0`).

---

## Handoff yang Dibuat
- [101-backend-to-frontend-adr013-admin-and-checkout.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/101-backend-to-frontend-adr013-admin-and-checkout.md) → tujuan: `/role-frontend` (Fase 1C-1 Admin CRUD & Live Simulator, Fase 1C-2 Checkout & Payment Dinamis).
