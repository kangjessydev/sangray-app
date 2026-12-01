# Laporan Implementasi Sistem Toast Global V2 (`useToastStore` & `V2ToastContainer.vue`)

- **Tanggal:** 2026-11-15
- **Peran:** `role-frontend` (eksekusi bertahap atas persetujuan user)
- **Status:** Selesai & Terverifikasi Build

## Fase 1: Store & Komponen Toast Global
1. **[toast.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/stores/toast.ts)**
   - Pinia store `useToastStore` dengan 4 varian: `success`, `copy`, `error`, `undo`, batas maksimal 2 toast aktif bersamaan, auto-dismiss sesuai tipe, dan dukungan aksi opsional (`actionLabel` + `onAction`).
2. **[V2ToastContainer.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/V2ToastContainer.vue)** & **[App.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/App.vue)**
   - Dipasang di shell `App.vue` dengan posisi melayang di atas (`top-3`, `pointer-events-none` container agar tidak menghalangi tap di area kosong) dan animasi slide-down halus.
   - Verifikasi build Fase 1 (`npm --prefix frontend run build`): keluar kode `0`, `✓ 2324 modules transformed.`, `✓ built in 16.81s`.

## Fase 2: Integrasi Alur Nyata & Penggantian `alert()`
1. **Penggantian `alert()` & Salin Kode:**
   - [HomeV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/HomeV2View.vue): Pasang voucher memakai `toastStore.success(...)`.
   - [MenuV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/MenuV2View.vue): Klaim kupon memakai `toastStore.success(...)`.
   - [V2ShareMenuDrawer.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/V2ShareMenuDrawer.vue): Salin tautan menu dan Instagram share memakai `toastStore.copied(...)`.
   - [PromoDetailV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/PromoDetailV2View.vue): Salin kode voucher memakai `toastStore.copied(...)`.
   - [PromoV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/PromoV2View.vue): Salin kupon Flash Deal (`NGOPIHEMAT`), salin kode voucher, dan pasang voucher memakai `toastStore.copied(...)` / `toastStore.success(...)`.
   - [InvoiceV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/InvoiceV2View.vue) & [TrackingV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/TrackingV2View.vue): Salin kode pesanan, token akses, dan link lacak memakai `toastStore.copied(...)`.
2. **Undo Hapus Item Keranjang:**
   - Membuat [useCartUndo.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/composables/useCartUndo.ts) dan memasangnya pada tombol hapus / kurangi qty di [V2QuickCartDrawer.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/V2QuickCartDrawer.vue) dan [CheckoutV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CheckoutV2View.vue).
   - Verifikasi build Fase 2 (`npm --prefix frontend run build`): keluar kode `0`, `✓ 2325 modules transformed.`, `✓ built in 16.32s`.
