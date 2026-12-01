# Laporan Fase 2: Staff/Admin V2 — Kelola Orderan & Detail Pesanan

- **Tanggal:** 2026-11-16
- **Peran:** Frontend (`role-frontend`)
- **Status:** Selesai & Terverifikasi Build

## Ringkasan Pekerjaan

1. **Helper Bersama Status & Format Order** (`frontend/src/utils/adminOrderHelpers.ts`)
   - Menyediakan `getAdminOrderStatusText`, `getAdminOrderStatusBadgeClass`, `getAdminPaymentMethodText`, `formatElapsedTime`, `getElapsedTimeBadgeClass`, dan `formatDeliveryTiming` yang dipakai bersama oleh daftar dan detail orderan V2.

2. **Halaman Daftar Orderan Admin V2** (`frontend/src/views/AdminOrdersV2View.vue`)
   - Route: `/v2/admin/pesanan` (`name: 'admin-orders-v2'`).
   - Tab `Diproses` vs `Riwayat` dengan jumlah orderan `tabular-nums`.
   - Pencarian berdasarkan `#order`, nama, atau nomor HP pelanggan.
   - Filter status spesifik melalui `vaul-vue` BottomSheet.
   - Kartu orderan menampilkan nomor order, pelanggan, layanan (`Antar` / `Pickup`), jadwal pengantaran, pratinjau item, status bayar (`LUNAS` / `BELUM BAYAR`), dan total tagihan `tabular-nums`.

3. **Halaman Detail Orderan Admin V2** (`frontend/src/views/AdminOrderDetailV2View.vue`)
   - Route: `/v2/admin/orders/:id` (`name: 'admin-order-detail-v2'`).
   - Menampilkan info pelanggan + tombol cepat WhatsApp, info layanan & Google Maps + pintasan ke `/v2/kurir`, rincian menu (varian, addons, PO badge, catatan pelanggan), rincian tagihan, dan timeline riwayat status.
   - Menggunakan `vaul-vue` BottomSheet untuk konfirmasi pembayaran lunas (`POST /admin/payments/:id/confirm`) dan pembatalan pesanan (`PATCH /admin/orders/:id/status`).
   - Sticky Bottom Action Bar untuk progres alur dapur (`placed` → `confirmed` → `preparing` → `ready` → `completed`).

4. **Penyesuaian Beranda Admin V2 & Router**
   - `frontend/src/views/AdminV2View.vue`: Menyelaraskan pencocokan status ringkasan dengan nilai status backend (`awaiting_payment`, `placed`, `confirmed`, `preparing`, `ready`, `delivering`, `completed`).
   - `frontend/src/router/index.ts`: Mendaftarkan route `/v2/admin/pesanan` (`admin-orders-v2`) dan `/v2/admin/orders/:id` (`admin-order-detail-v2`).

## Verifikasi

- Perintah: `npm --prefix frontend run build` (`vue-tsc -b && vite build`)
- Hasil: **Exit code 0** (`✓ 2336 modules transformed.`, `✓ built in 14.33s`), menghasilkan chunk `AdminOrdersV2View-DvapHyyd.js` (10.64 kB), `AdminOrderDetailV2View-D584KK4E.js` (19.25 kB), dan `adminOrderHelpers-Bl237br6.js` (2.23 kB).

## Catatan Fase Berikutnya

- Fase 3 akan membangun tab **Menu** (`/v2/admin/menu`) dan **Akun Staf** (`/v2/admin/akun`).
