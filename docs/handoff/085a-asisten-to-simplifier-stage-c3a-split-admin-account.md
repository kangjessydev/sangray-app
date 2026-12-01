---
id: 085a-asisten-to-simplifier-stage-c3a-split-admin-account
from: role-asisten
to: role-simplifier
status: open
date: 2026-11-21
---

# Handoff 085a: Tahap C3A — Pemecahan *God-View* `AdminAccountV2View.vue` (1.966 Baris)

## Konteks
`frontend/src/views/AdminAccountV2View.vue` saat ini memiliki **1.966 baris** (2.8x batas ideal `<= 700` baris di `docs/conventions.md:51`) dan memuat **8 `<DrawerRoot>` (`vaul-vue`)** inline untuk pengaturan jadwal mingguan, pengiriman (Kurir Kafe, GoSend + Peak Hour, Pickup), saluran pembayaran (QRIS, Transfer Bank, COD), profil usaha, notifikasi, serta konfirmasi logout/reset.

Pada Tahap C3A ini, lakukan ***behavior-preserving refactor***: pecah seluruh sheet pengaturan besar ke sub-komponen domain di `frontend/src/components/v2/admin/account/` menggunakan `<V2BottomSheet>` (hasil Tahap C1) tanpa mengubah tampilan maupun perilaku fitur.

## Ruang Lingkup Tahap C3A
1. **Audit Baseline:** Catat jumlah baris (`wc -l`) `AdminAccountV2View.vue` sebelum refactor (`1.966` baris) dan ukuran chunk Vite-nya (`64.38 kB`).
2. **Ekstrak Sub-Komponen Sheet ke `frontend/src/components/v2/admin/account/` (100% memakai `<V2BottomSheet>`):**
   - `AccountWeeklyScheduleSheet.vue` (jadwal buka/tutup mingguan & status toko)
   - `AccountDeliveryOperationsSheet.vue` (akordion Kurir Kafe, GoSend + Jam Sibuk/Peak Hour, Ambil Sendiri)
   - `AccountPaymentChannelsSheet.vue` (QRIS upload/preview, Transfer Bank, COD)
   - `AccountBusinessProfileSheet.vue` (profil usaha: nama toko, alamat outlet, WA kasir, tagline)
   - Sheet/modal pendukung lainnya (misal notifikasi / pratinjau peran / konfirmasi logout) disesuaikan agar `AdminAccountV2View.vue` turun menjadi orchestrator ringkas (**target <= 650–750 baris**, **0 import `vaul-vue`/`DrawerRoot` mentah** tersisa di `AdminAccountV2View.vue`).
3. **Jaga 100% Perilaku & Type Safety:**
   - Seluruh interaksi akordion, upload QRIS, simpan ke `v2OperationalStorage.ts`, toast feedback, dan role-based rendering (`ADMIN` vs `COURIER`) tetap 100% identik.
   - Jangan menambah fitur baru di tahap ini (fokus murni simplifikasi & dekomposisi).

## Verifikasi & Laporan Metrik (Wajib `/role-simplifier`)
- Jalankan `cd frontend && npm run build` (`vue-tsc -b && vite build`) dan pastikan **exit code 0**.
- Pastikan `grep -n "vaul-vue\|DrawerRoot" frontend/src/views/AdminAccountV2View.vue` menghasilkan **0 kecocokan**.
- Perbarui `CHANGELOG.md` di `[Unreleased]` dan tulis laporan metrik Sebelum vs Sesudah ke `docs/reports/2026-11-21-simplifier-stage-c3a-split-admin-account.md`.
