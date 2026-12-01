# Laporan Backend: Sub-Fase 1B-1 ADR-013 — Mesin Tarif Terstruktur, Live Simulator & CRUD Metode Pengiriman/Pembayaran

- **Peran:** `role-backend`
- **Tanggal:** `2026-11-25`
- **Handoff Sumber:** [100-database-to-backend-adr013-pricing-shipping-payment.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/100-database-to-backend-adr013-pricing-shipping-payment.md) (Bagian Sub-Fase 1B-1)
- **Profil Risiko:** `ketat`

---

## Ringkasan Perubahan
1. **Mesin Tarif Terstruktur (`BIGINT`-Safe):**
   - [structured-pricing.helper.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/pricing/structured-pricing.helper.ts): implementasi deterministik `calculateStructuredFee()` & `simulateStructuredPricing()` untuk 4 mode (`free`, `flat`, `distance_base_per_km` proporsional + bulat atas kelipatan `Rp 1.000`, `tiered_zones`) dan `peakHour` WIB (termasuk rentang lintas tengah malam).
2. **CRUD Metode Pengiriman + Live Simulator (`shipping_methods`):**
   - [shipping-methods.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/pricing/shipping-methods.dto.ts): validasi Zod ketat per `pricingMode`, anti-overlap `tiers`, & format kode `^[a-z0-9_]+$`.
   - [shipping-methods.service.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/pricing/shipping-methods.service.ts): `listPublic`, `listAdmin`, `create` (`409` duplikat), `update` (proteksi min. 1 metode aktif), `removeOrArchive` (arsip aman bila ada riwayat `deliveries`), & `simulate`.
   - [pricing.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/pricing/pricing.module.ts): `PublicShippingMethodsController` (`/shipping-methods`) & `AdminShippingMethodsController` (`/admin/shipping-methods` + `/simulate`).
3. **CRUD Metode Pembayaran Berbasis 3 *Archetype* (`payment_methods`):**
   - [payment-methods.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/payments/payment-methods.dto.ts): validasi Zod per `archetype` (`qr_image` menggunakan `isValidSafeImageUrl`, `account_transfer`, `pay_on_fulfillment`), `BIGINT` range `minOrderAmount <= maxOrderAmount`.
   - [payment-methods.service.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/payments/payment-methods.service.ts): `listPublic` (filter `orderType` & `shippingCode`), `listAdmin`, `create`, `update`, `removeOrArchive` (arsip aman bila ada riwayat `orders`/`payments`).
   - [payments.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/payments/payments.module.ts): `PublicPaymentMethodsController` (`/payment-methods`) & `AdminPaymentMethodsController` (`/admin/payment-methods`).
4. **Pengujian & Kontrak:**
   - [structured-pricing.spec.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/pricing/structured-pricing.spec.ts) & [shipping-payment-methods.spec.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/pricing/shipping-payment-methods.spec.ts) (dengan cleanup DB `try/finally`).
   - Kontrak diperbarui: [api-specs.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/contract/api-specs.md#L405-L428), [project-map.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/project-map.md), & [CHANGELOG.md](file:///home/kangjessy/Documents/projects/sangray-app/CHANGELOG.md).

---

## Bukti Verifikasi
- `npm run lint` (`tsc --noEmit`) → **exit code `0`**.
- `npm run build` (`nest build`) → **exit code `0`**.
- `npm test` (seluruh suite backend termasuk 7 test baru ADR-013 1B-1) → **`143` tests, `46` suites, `143` pass, `0` fail** (`exit code 0`).

---

## Checklist SOP Backend
- [x] Persetujuan eksplisit user diterima sebelum menulis kode.
- [x] Pemisahan 4 lapis (DTO Zod ketat ➔ Controller tipis ➔ Service bisnis ➔ Drizzle query).
- [x] Seluruh nominal rupiah memakai `bigint` (tanpa float drift / `NaN`).
- [x] Tidak ada dependensi baru yang ditambahkan.
- [x] Kontrak API (`api-specs.md`), `project-map.md`, dan `CHANGELOG.md` diperbarui pada sesi yang sama.

## Langkah Berikutnya
Handoff [100-database-to-backend-adr013-pricing-shipping-payment.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/100-database-to-backend-adr013-pricing-shipping-payment.md) tetap berstatus `open` untuk **Sub-Fase 1B-2** (integrasi `PricingService.calculateQuote()`, `OrdersRepository` checkout, `PaymentsService` instructions, & RBAC Kurir berbasis `fulfillment_kind`).
