# Laporan Frontend: Sub-Fase 1C-1 ADR-013 — Panel Admin CRUD Metode Pengiriman (+ Live Simulator) & Metode Pembayaran 3 *Archetype*

- **Peran:** `role-frontend`
- **Tanggal:** `2026-11-25`
- **Handoff Sumber:** [101-backend-to-frontend-adr013-admin-and-checkout.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/101-backend-to-frontend-adr013-admin-and-checkout.md) (Bagian Sub-Fase 1C-1)
- **Profil Risiko:** `ketat`

---

## Ringkasan Perubahan
1. **API Client Terpusat:**
   - [shippingPaymentApi.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/utils/shippingPaymentApi.ts): klien API nyata berbasis `request()` (`frontend/src/api/client.ts`) untuk `/shipping-methods`, `/admin/shipping-methods` (+ `/simulate`), `/payment-methods`, dan `/admin/payment-methods`.
2. **CRUD Metode Pengiriman + *Structured Pricing Builder* + *Live Simulator*:**
   - [AccountShippingMethodsSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/admin/account/AccountShippingMethodsSheet.vue): daftar semua metode pengiriman, toggle aktif/nonaktif cepat, tombol tambah, edit, & hapus/arsip aman.
   - [ShippingMethodFormSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/admin/account/ShippingMethodFormSheet.vue): **Schema Mirroring 100%** (`code` terkunci saat edit, `name`, `description`, `fulfillmentKind`, `pricingMode` `free`/`flat`/`distance_base_per_km`/`tiered_zones` + tambah/hapus zona, `peakHour` WIB, `operatingHours`, `maxDistanceM`, `sortOrder`, `isActive`) dilengkapi **Live Simulator** uji jarak server-side (`0.4 km` – `5 km` + jarak custom, tarif normal vs jam sibuk).
3. **CRUD Metode Pembayaran Berbasis 3 *Archetype*:**
   - [AccountPaymentMethodsSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/admin/account/AccountPaymentMethodsSheet.vue): daftar semua metode pembayaran dengan badge *archetype*, batas nominal, jenis pesanan, toggle aktif, edit, & hapus/arsip aman.
   - [PaymentMethodFormSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/admin/account/PaymentMethodFormSheet.vue): **Schema Mirroring 100%** (`code` terkunci saat edit, `name`, `description`, `archetype`: `qr_image` + kompresi WebP <= 450 KB via `imageWebp.ts` / `account_transfer` / `pay_on_fulfillment`, `allowedOrderTypes`, `allowedShippingCodes`, `minOrderAmount`, `maxOrderAmount`, `requiresProof`, `sortOrder`, `isActive`).
4. **Integrasi di [AdminAccountView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminAccountView.vue):**
   - Memuat ringkasan real-time dari `/admin/shipping-methods` & `/admin/payment-methods` di `onMounted` serta membuka kedua sheet CRUD baru.
   - Memperbarui [project-map.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/project-map.md) & [CHANGELOG.md](file:///home/kangjessy/Documents/projects/sangray-app/CHANGELOG.md).

---

## Checklist Anti-AI Slop & Verifikasi
- [x] Persetujuan eksplisit user diterima sebelum menulis kode.
- [x] **Schema Mirroring 100%** untuk `shipping_methods` dan `payment_methods`.
- [x] Memakai `<BottomSheet>` (`vaul-vue`), tombol `<button type="button">` semantik dengan `:focus-visible`, angka rupiah & jarak `tabular-nums`, dan `0` kemunculan `transition-all`.
- [x] Gambar pratinjau QRIS memiliki atribut `width="120" height="120"` (Zero CLS) dan kompresi raster WebP aman (menolak SVG).
- [x] `npm run verify:fe` (`vue-tsc --noEmit`, `vitest run`, `vite build`) → **exit code `0`**.

## Langkah Berikutnya
Handoff [101-backend-to-frontend-adr013-admin-and-checkout.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/101-backend-to-frontend-adr013-admin-and-checkout.md) tetap `open` untuk **Sub-Fase 1C-2** (Checkout & Payment Pelanggan Dinamis).
