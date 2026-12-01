# Laporan Tahap T1 — Pembuatan 3 Sub-Halaman Penuh Pengaturan Admin

- **Peran:** `role-frontend`
- **Tanggal:** 2026-11-27
- **Referensi:** [112-asisten-research-to-frontend-admin-account-ia-redesign.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/112-asisten-research-to-frontend-admin-account-ia-redesign.md)

## Ringkasan Perubahan
1. **[AdminScheduleSettingsView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminScheduleSettingsView.vue)** (`/admin/settings/schedule`):
   - Sub-halaman penuh untuk **Jam Buka & Pesanan Terjadwal** dengan `StaffPageHeader` + tombol `< Kembali`, panel *Izinkan Pesanan Terjadwal* (On/Off, Batas Hari `0/1/2/3/7`, Interval `30/60 mnt`), daftar 7 hari dengan `TimePickerField` (`:nested="false"` — 0 tumpukan BottomSheet), dan sticky footer simpan.
2. **[AdminShippingSettingsView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminShippingSettingsView.vue)** (`/admin/settings/shipping`):
   - Sub-halaman penuh untuk **Layanan Pengiriman** dengan tombol `+ Tambah` di header, daftar kartu layanan (toggle aktif, edit, hapus), dan `ShippingMethodFormSheet` sebagai 1-lapis BottomSheet.
3. **[AdminPaymentSettingsView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminPaymentSettingsView.vue)** (`/admin/settings/payments`):
   - Sub-halaman penuh untuk **Metode Pembayaran** dengan tombol `+ Tambah` di header, daftar kartu metode (QRIS/Kode QR, Transfer Bank/E-Wallet, Bayar di Tempat/Kasir), dan `PaymentMethodFormSheet` sebagai 1-lapis BottomSheet.
4. **[router/index.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/router/index.ts#L187-L204):**
   - Mendaftarkan ketiga route baru dengan guard `meta: { requiresStaff: true, allowedRoles: ['ADMIN'] }`.

## Bukti Verifikasi
- `npm run verify:fe` (`vue-tsc --noEmit`, `vitest run` **18/18**, `vue-tsc -b && vite build`) → **PASS**.
