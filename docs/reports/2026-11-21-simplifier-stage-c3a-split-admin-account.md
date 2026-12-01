# Laporan Simplifikasi — Tahap C3A: Pemecahan *God-View* `AdminAccountV2View.vue`

- **Tanggal:** 2026-11-21
- **Peran:** `role-simplifier`
- **Referensi Handoff:** [085a-asisten-to-simplifier-stage-c3a-split-admin-account.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/085a-asisten-to-simplifier-stage-c3a-split-admin-account.md)
- **Jenis Perubahan:** *Behavior-preserving refactor* (tanpa fitur baru, tanpa perubahan kontrak API/storage, 100% perilaku UI & role-based rendering identik)

---

## 1. Ringkasan Eksekusi

`frontend/src/views/AdminAccountV2View.vue` yang sebelumnya merupakan *God-View* berukuran **1.966 baris** dengan **8 `<DrawerRoot>` (`vaul-vue`) mentah** inline telah didekomposisi menjadi orchestrator ringkas (**733 baris**, turun **-62,7%**) dan seluruh sheet dimigrasikan ke wrapper standar `<V2BottomSheet>` (`0` import `vaul-vue` / `DrawerRoot` mentah tersisa di view maupun seluruh sub-komponen domain).

### Sub-Komponen yang Diekstrak (`frontend/src/components/v2/admin/account/`)
1. [AccountWeeklyScheduleSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/account/AccountWeeklyScheduleSheet.vue) (`153` baris) — Jadwal buka/tutup mingguan 7 hari + aksi "Samakan jam hari buka" berbasis `<V2BottomSheet>`.
2. [AccountDeliveryOperationsSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/account/AccountDeliveryOperationsSheet.vue) (`512` baris) — Akordion metode pengiriman (Kurir Kafe, GoSend + Peak Hour + range slider, Pickup / Ambil Sendiri) berbasis `<V2BottomSheet>`.
3. [AccountDeliveryCoverageSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/account/AccountDeliveryCoverageSheet.vue) (`188` baris) — Batas jarak kurir 1–20 km (custom range slider) & wrapping chip slot estimasi antar berbasis `<V2BottomSheet>`.
4. [AccountPaymentChannelsSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/account/AccountPaymentChannelsSheet.vue) (`235` baris) — Pengaturan QRIS (upload + kompresi WebP + pratinjau/hapus), Transfer Bank, dan COD berbasis `<V2BottomSheet>`.
5. [AccountBusinessProfileSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/account/AccountBusinessProfileSheet.vue) (`128` baris) — Form profil outlet (nama toko, tagline, alamat outlet, WhatsApp kasir) berbasis `<V2BottomSheet>`.
6. [AccountStaffProfileSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/account/AccountStaffProfileSheet.vue) (`129` baris) — Form profil staf lokal perangkat berbasis `<V2BottomSheet>`.
7. [AccountNotificationSection.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/account/AccountNotificationSection.vue) (`174` baris) — Kartu pengaturan Push Notifikasi Browser, Suara Dering sesuai peran (`ADMIN` vs `COURIER`), dan Tes Bunyi Notifikasi.

Dua sheet ringkas (`Alasan Tutup Sementara` dan `Konfirmasi Logout`) dipertahankan langsung di [AdminAccountV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminAccountV2View.vue) menggunakan `<V2BottomSheet>` agar terhindar dari over-fragmentasi.

---

## 2. Perbandingan Metrik Sebelum vs Sesudah

| Metrik | Sebelum | Sesudah | Perubahan |
|---|---:|---:|---:|
| Baris `AdminAccountV2View.vue` | `1.966` | `733` | **-1.233 baris (-62,7%)** |
| Import `vaul-vue` / `<DrawerRoot>` mentah di `AdminAccountV2View.vue` | `8` blok | `0` blok | **-100%** |
| Import `vaul-vue` / `<DrawerRoot>` mentah di `components/v2/admin/account/*` | N/A | `0` blok | **100% `<V2BottomSheet>`** |
| Jumlah sub-komponen domain `admin/account/` | `0` | `7` | Terpisah per tanggung jawab |
| Chunk Vite `AdminAccountV2View-*.js` | `65.66 kB` (gzip `12.84 kB`) | `68.57 kB` (gzip `13.82 kB`) | `+2.91 kB` (+`0.98 kB` gzip, overhead deklarasi props/emits 7 komponen SFC) |
| Chunk Vite `index-*.js` (main entry) | `229.22 kB` (gzip `79.53 kB`) | `229.22 kB` (gzip `79.54 kB`) | Stabil (`0.00 kB`) |
| `vue-tsc -b && vite build` | Exit `0` (`13.93s`) | Exit `0` (`14.64s`) | **Hijau** |

### Rincian Ukuran File (`wc -l`)
- `frontend/src/views/AdminAccountV2View.vue`: `733` baris
- `frontend/src/components/v2/admin/account/AccountDeliveryOperationsSheet.vue`: `512` baris
- `frontend/src/components/v2/admin/account/AccountPaymentChannelsSheet.vue`: `235` baris
- `frontend/src/components/v2/admin/account/AccountDeliveryCoverageSheet.vue`: `188` baris
- `frontend/src/components/v2/admin/account/AccountNotificationSection.vue`: `174` baris
- `frontend/src/components/v2/admin/account/AccountWeeklyScheduleSheet.vue`: `153` baris
- `frontend/src/components/v2/admin/account/AccountStaffProfileSheet.vue`: `129` baris
- `frontend/src/components/v2/admin/account/AccountBusinessProfileSheet.vue`: `128` baris

---

## 3. Bukti Verifikasi

1. **Zero raw `vaul-vue` / `DrawerRoot`:**
   ```bash
   grep -n "vaul-vue\|DrawerRoot" frontend/src/views/AdminAccountV2View.vue frontend/src/components/v2/admin/account/*.vue
   # Output: 0 matches
   ```
2. **Typecheck & Production Build (`cd frontend && npm run build`):**
   - `vue-tsc -b && vite build` → **Exit code 0** (`✓ built in 14.64s`, `2366 modules transformed`).
3. **Checklist SOP & Pelestarian Perilaku:**
   - [x] Akordion Kurir Kafe, GoSend + Peak Hour + custom range slider, dan Pickup / Ambil Sendiri tetap identik (`AccountDeliveryOperationsSheet.vue`).
   - [x] Upload & kompresi WebP QRIS (`compressImageToWebpDataUrl`) serta pratinjau/hapus tetap identik (`AccountPaymentChannelsSheet.vue`).
   - [x] Simpan storage terpusat (`v2OperationalStorage.ts` & `sangray_v2_staff_profile`) dan toast feedback tetap identik.
   - [x] Role-based rendering (`ADMIN` vs `COURIER`) dan segmented tab pratinjau peran tetap identik.
   - [x] `CHANGELOG.md` diperbarui pada `[Unreleased]` (`Dihapus & Alasan` dan `Diubah`).
