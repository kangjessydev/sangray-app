# Laporan Tahap T2 — Perampingan Halaman Profil Admin & Penghapusan 5 Sheet Lama

- **Peran:** `role-frontend` & `role-simplifier`
- **Tanggal:** 2026-11-27
- **Referensi:** [112-asisten-research-to-frontend-admin-account-ia-redesign.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/112-asisten-research-to-frontend-admin-account-ia-redesign.md)

## Ringkasan Perubahan
1. **Komponen Baru — [AccountNotificationSettingsSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/admin/account/AccountNotificationSettingsSheet.vue):**
   - Merangkum *Notifikasi ke Layar HP* (hapus jargon `"VAPID Terhubung"`), *Suara Dering Pesanan*, *Tes Bunyi Notifikasi*, dan *Aktivitas Terakhir* ke dalam 1 BottomSheet 1-lapis yang bersih.
2. **Perampingan [AdminAccountView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminAccountView.vue) (`943` → `510` baris, `-433` baris):**
   - **Kartu Atas (Inline):** Profil Staf + Switch *Status Toko* 1-tap (Admin) / *Status Siap Antar* (Kurir).
   - **Grup 1 (Pengaturan Outlet):** *Profil & Lokasi Outlet* (BottomSheet) + *Jam Buka & Pesanan Terjadwal* (`/admin/settings/schedule`).
   - **Grup 2 (Layanan & Transaksi):** *Layanan Pengiriman* (`/admin/settings/shipping`) + *Metode Pembayaran* (`/admin/settings/payments`).
   - **Grup 3 (Perangkat & Akun):** *Notifikasi & Suara Perangkat* (BottomSheet) + *Keluar dari Sesi* (BottomSheet).
3. **Penghapusan 5 File Lama (`-1.288` baris):**
   - `AccountDeliveryCoverageSheet.vue` (188 baris — usang), `AccountWeeklyScheduleSheet.vue` (281 baris), `AccountShippingMethodsSheet.vue` (254 baris), `AccountPaymentMethodsSheet.vue` (251 baris), `AccountNotificationSection.vue` (314 baris).

## Bukti Verifikasi
- `npm run verify:fe` (`vue-tsc --noEmit`, `vitest run` **18/18**, `vue-tsc -b && vite build`) → **PASS**.
- Handoff `112` ditutup (`done`) dan `CHANGELOG.md` diperbarui.
