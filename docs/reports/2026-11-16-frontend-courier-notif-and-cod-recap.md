# Laporan Notifikasi Suara Kurir & Rekap Setoran COD (`CourierV2View.vue`)

- **Tanggal:** 2026-11-16
- **Peran:** `role-frontend`
- **Status:** Selesai & Terverifikasi Build

## Ringkasan Perubahan
1. **[CourierV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CourierV2View.vue)**
   - **BottomSheet Izin Notifikasi & Suara (`isNotifSheetOpen`):** Muncul otomatis sekali di awal (atau lewat tombol `Bell` / `BellOff` di header) untuk meminta izin `Notification.requestPermission()` dan meng-*unlock* `AudioContext`.
   - **Deteksi Order `Siap Antar` Baru:** `notifyNewReadyOrders` mendeteksi order `ready` baru pada refresh berikutnya lalu memicu chime 2-nada Web Audio API, `navigator.vibrate`, Browser Notification, dan `useToastStore()`.
   - **Rekap Setoran COD Terkumpul:** Menampilkan total uang tunai COD yang terkumpul dari order selesai di tab `Selesai`.

## Verifikasi Build
- `npm --prefix frontend run build` (`vue-tsc -b && vite build`): keluar kode `0`, `✓ 2327 modules transformed.`, `✓ built in 15.73s` (`CourierV2View-CBV9vpEs.js`).
