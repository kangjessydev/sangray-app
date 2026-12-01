# Laporan Tahap S3 — Target Promo Dinamis & Poles Mobile-First Sisi Pelanggan

- **Peran:** `role-frontend`
- **Tanggal:** 2026-11-27
- **Referensi:** [2026-11-27-inspektur-deep-audit-admin-customer-gaps.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/reports/2026-11-27-inspektur-deep-audit-admin-customer-gaps.md) (`[B4]`, `[C1]`, `[C2]`)

## Ringkasan Perubahan
1. **`[B4]` Target Kurir & Pembayaran Dinamis di Form Promo Admin:**
   - [promoStorage.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/utils/promoStorage.ts#L15-L16): membuka tipe `V2TargetPaymentMethod` & `V2TargetDeliveryType` agar mendukung kode dinamis buatan Admin.
   - [AdminPromoFormSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/admin/promos/AdminPromoFormSheet.vue#L89-L140): memuat daftar metode pembayaran & pengiriman nyata dari API (`/admin/payment-methods` & `/admin/shipping-methods`) saat form dibuka, sehingga Admin dapat menargetkan promo ke metode baru yang dibuat sendiri.
2. **`[C1]` Perbaikan 23 Ikon `h-4.5 w-4.5` di Sisi Pelanggan (Tailwind v3.4.17):**
   - Mengganti seluruh `h-4.5 w-4.5` → `h-[18px] w-[18px]` pada `AccountView.vue` (10), `ProfileQuickDrawer.vue` (4), `AppHeader.vue` (2), `CheckoutFulfillmentSection.vue` (2), `AddressMapSheet.vue` (2), `VoucherDetailSheet.vue` (1), `ShareMenuDrawer.vue` (1), dan `MenuFilterDrawer.vue` (1).
3. **`[C2]` Penggantian 1 Sisa Input `type="number"` Native di Sisi Pelanggan:**
   - [CheckoutPaymentSummarySection.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/checkout/CheckoutPaymentSummarySection.vue#L148-L158): mengganti input nominal uang tunai COD menjadi komponen `NumericField.vue` (`prefix="Rp"`, titik ribuan otomatis, tanpa panah spinner).

## Bukti Verifikasi
- `grep` audit di seluruh `frontend/src/` (Admin, Kurir, & Pelanggan): **`0_FRONTEND_WIDE_CLEAN`** untuk `w-4.5`, `h-4.5`, `translate-x-4.5`, `translate-x-5.5`, `type="number"`, `type="time"`, `type="date"`, dan `type="datetime-local"`.
- `npm run verify:fe` (`vue-tsc --noEmit`, `vitest run` **18/18**, `vue-tsc -b && vite build`) → **PASS**.
- `CHANGELOG.md` diperbarui.
