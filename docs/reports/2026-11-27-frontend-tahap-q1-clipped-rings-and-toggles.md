# Laporan Tahap Q1 — Perbaikan Border Terpotong & Toggle Switch Tailwind v3

- **Peran:** `role-frontend`
- **Tanggal:** 2026-11-27

## Ringkasan Perubahan
1. **Perbaikan Border/Ring Terpotong di BottomSheet:**
   - [BottomSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/BottomSheet.vue#L140): menambahkan `px-1 -mx-1` pada wrapper `overflow-y-auto` agar `focus:ring` dan shadow tidak pernah terpotong di tepi kiri/kanan.
   - Mengganti `ring-1 ring-[#0F3822]` / `ring-2` pada kartu pilihan aktif menjadi `border-2 border-[#0F3822]` (digambar di dalam kotak) pada [ShippingMethodFormSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/admin/account/ShippingMethodFormSheet.vue), [PaymentMethodFormSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/admin/account/PaymentMethodFormSheet.vue), dan [AdminMenuView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminMenuView.vue).
2. **Perbaikan Bulatan Pemicu Toggle Switch & Ikon Header (Kompatibilitas Tailwind CSS v3.4.17):**
   - Mengganti seluruh kelas setengah-langkah Tailwind v4 (`h-4.5`, `w-4.5`, `translate-x-4.5`, `translate-x-5.5`) yang tidak ter-compile di Tailwind v3.4.17 menjadi kelas valid (`h-5 w-5`, `translate-x-5`/`translate-x-0`, `p-0.5` pada track; serta `translate-x-[18px]` pada switch mini `AdminMenuView`).
   - File diperbaiki: `ShippingMethodFormSheet.vue`, `PaymentMethodFormSheet.vue`, `AccountBroadcastNotificationsSheet.vue`, `AdminBannerFormSheet.vue`, `AdminPromoFormSheet.vue`, `AdminMenuView.vue`, `AdminView.vue`, `AdminOrdersView.vue`, `AdminAccountView.vue`, dan `CourierView.vue`.

## Bukti Verifikasi
- `grep` audit di `frontend/src/views/Admin*.vue`, `Courier*.vue`, & `frontend/src/components/admin/`: **`0_MATCHES_CLEAN`** untuk `w-4.5`, `h-4.5`, `translate-x-4.5`, `translate-x-5.5`, dan `ring-1 ring-[`.
- `npm run verify:fe` (`vue-tsc --noEmit`, `vitest run` **18/18**, `vue-tsc -b && vite build`) → **PASS**.
