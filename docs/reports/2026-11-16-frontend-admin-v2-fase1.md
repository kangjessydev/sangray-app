# Laporan Fase 1: Staff/Admin V2 — Bottom Nav Staf & Beranda Admin

- **Tanggal:** 2026-11-16
- **Peran:** Frontend (`role-frontend`)
- **Status:** Selesai & Terverifikasi Build

## Ringkasan Pekerjaan

1. **`V2StaffBottomNav.vue`** (`frontend/src/components/v2/V2StaffBottomNav.vue`)
   - Menyediakan navigasi bawah khusus staf/admin dengan 5 tab:
     - `Beranda` (`/v2/admin`)
     - `Orderan` (`/v2/admin/pesanan`)
     - `Menu` (`/v2/admin/menu`)
     - `Kurir` (`/v2/kurir`)
     - `Akun` (`/v2/admin/akun`)
   - Menggunakan token desain V2 (latar putih, pil aktif `#0F3822/10`, normalisasi trailing slash pada `isTabActive`).

2. **Integrasi Shell & Layout**
   - `frontend/src/App.vue`: Menambahkan `V2_STAFF_TAB_NAMES`, `showV2StaffBottomNav`, merender `<V2StaffBottomNav v-if="showV2StaffBottomNav" />`, serta memasukkan `/v2/admin/orders/` dan `/v2/admin/products/` ke `isV2SubPage()`.
   - `frontend/src/views/CourierV2View.vue`: Mengubah padding bawah `pb-16` menjadi `pb-24` agar konten daftar pengantaran tidak tertutup `V2StaffBottomNav`.

3. **Halaman Beranda Admin V2 & Login Staf** (`frontend/src/views/AdminV2View.vue`)
   - **Layar Login Staf** (ketika `!authStore.isAuthenticated`): Form email dan kata sandi ke `POST /admin/auth/login`, menyimpan token via `authStore.setAuth()`, dan umpan balik via `useToastStore()`.
   - **Beranda Admin** (ketika `authStore.isAuthenticated`):
     - Header sticky dengan status toko (`Toko Buka` / `Toko Tutup`) yang membuka `vaul-vue` BottomSheet untuk toggle tutup darurat (`POST /admin/operations/toggle-emergency`).
     - Kartu ringkasan orderan (`Perlu Diproses`, `Siap / Diantar`, `Order Selesai`, `Omzet Selesai`) dengan angka `tabular-nums` dari `GET /admin/orders`.
     - Navigasi cepat ke `Kelola Orderan`, `Kelola Menu`, `Mode Kurir`, dan `Akun Staf`.
     - Pengaturan toko yang memakai ulang modal V1 (`AdminPaymentSettingsModal`, `AdminPromotionsModal`, `AdminBannersModal`).

4. **Registrasi Route** (`frontend/src/router/index.ts`)
   - Menambahkan route `/v2/admin` (`name: 'admin-v2'`) yang memuat `AdminV2View.vue`.

## Verifikasi

- Perintah: `npm --prefix frontend run build` (`vue-tsc -b && vite build`)
- Hasil: **Exit code 0** (`✓ 2331 modules transformed.`, `✓ built in 14.38s`), menghasilkan chunk `dist/assets/AdminV2View-BPn9bkYp.js` (15.73 kB).

## Catatan Fase Berikutnya

- Tab `Orderan` (`/v2/admin/pesanan`), `Menu` (`/v2/admin/menu`), dan `Akun` (`/v2/admin/akun`) pada `V2StaffBottomNav` belum memiliki halaman/route sampai Fase 2–3 dikerjakan.
