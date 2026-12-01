---
id: 096-asisten-to-team-live3-outlet-header-schedule-and-polish
from: role-asisten
to: role-backend, role-frontend
status: open
date: 2026-11-23
---

# Handoff 096: Fase Live-3 — Status Toko Real-Time, Profil Outlet Lengkap, Jadwal 7 Hari di `V2Header`/`V2OutletDrawer`, & Polish Temuan #6

## Konteks
Menutup seluruh Temuan Testing #1, #2, #3, #4, & #6 (`docs/reports/2026-11-22-testing-notes.md`) dan hasil Audit Storage vs DB (`2026-11-22-inspektur-storage-vs-db-and-testing-audit.md`).

## Kontrak Field Baru `BusinessProfileSettings`
Tambahkan 2 field opsional berikut pada `businessProfile` (baik di Backend `operations.dto.ts` maupun Frontend `v2OperationalStorage.ts`):
- `branchName`: `string` (default `'Outlet Soreang'`, maks 80 karakter)
- `mapsUrl`: `string` (default `'https://maps.google.com/?q=-7.0252,107.5454'`, boleh string kosong `''` atau URL diawali `https://` / `http://`)

---

## Bagian A — `role-backend` (`src/modules/operations/`)
1. **`src/modules/operations/operations.dto.ts`:**
   - Tambahkan `branchName` (opsional, string trim max 80) dan `mapsUrl` (opsional, string trim max 500, validasi kosong atau `http://`/`https://`) ke `businessProfileSettingsSchema` (tetap `.strict()`!).
2. **`src/modules/operations/operations.module.ts`:**
   - Tambahkan default `branchName: 'Outlet Soreang'` & `mapsUrl: 'https://maps.google.com/?q=-7.0252,107.5454'` pada default `businessProfile` di `GET /operations/settings`.
3. Verifikasi `npm run lint && npm run build` di root (exit code `0`).

---

## Bagian B — `role-frontend` (`frontend/src/`)
1. **`frontend/src/utils/v2OperationalStorage.ts`:**
   - Tambahkan `branchName` & `mapsUrl` pada `BusinessProfileSettings` & `DEFAULT_BUSINESS_PROFILE` (sekaligus ganti placeholder default Jakarta `'Jl. Kemang Raya...'` menjadi alamat Soreang yang konsisten).
   - Pastikan `fetchOperationalSettingsFromApi()` & `syncOperationalSettingsToApi()` memetakan `branchName` & `mapsUrl` dengan benar.
2. **`frontend/src/components/v2/admin/account/AccountBusinessProfileSheet.vue` & `frontend/src/views/AdminAccountV2View.vue`:**
   - Tambah input **Nama Cabang / Outlet (`branchName`)** & **Link Google Maps (`mapsUrl`)** di `AccountBusinessProfileSheet.vue`.
   - Tambahkan padding bawah ekstra (`pb-8` / `pb-10`) pada body form agar input `WhatsApp Kasir` tidak mepet tombol sticky `Simpan Profil Outlet` (Temuan #4).
   - Di `AdminAccountV2View.vue`: ubah seluruh handler simpan operasional/jadwal/pengiriman/pembayaran/profil dari *fire-and-forget* (`void syncOperationalSettingsToApi`) menjadi **`await syncOperationalSettingsToApi(...)`** dan tampilkan toast error jujur jika penyimpanan ke backend PostgreSQL gagal!
3. **`frontend/src/components/v2/V2Header.vue` & `frontend/src/components/v2/V2OutletDrawer.vue` (Temuan #1, #2, #3):**
   - Hapus 100% teks hardcode (`Buka • 16.00 – 22.00`, `Aktif`, alamat & link Maps statis).
   - Panggil `fetchOperationalSettingsFromApi()` saat mount (reaktif terhadap `focus`, `storage`, & custom event operational update).
   - **Topbar `V2Header.vue`:**
     - Tampilkan `storeName` & `branchName` dinamis.
     - Evaluasi status nyata:
       - Jika `!storeOps.isOpen` (tutup sementara oleh Admin) → titik merah **`Tutup`** (`Tutup • Sementara` atau alasan singkat).
       - Jika hari ini jadwal mingguan `isOpen === false` atau jam saat ini di luar `openTime..closeTime` → titik amber/merah **`Tutup`** + info jam buka berikutnya/hari ini.
       - Jika buka → titik hijau **`Buka • HH.mm – HH.mm`** sesuai jadwal hari ini!
   - **Drawer `V2OutletDrawer.vue`:**
     - Tampilkan `storeName`, `branchName`, `outletAddress`, badge **`Buka`** / **`Tutup`** (+ banner alasan tutup sementara bila `!storeOps.isOpen`), tombol **`Buka Maps`** yang mengarah ke `mapsUrl` (disembunyikan bila kosong), **serta daftar ringkas Jadwal Buka 7 Hari (Senin–Minggu)** dengan highlight hari ini dan penanda `Tutup` pada hari libur!
4. **Polish Temuan #6 (`TrackingV2View.vue` & `V2StaffBottomNav.vue`):**
   - **`TrackingV2View.vue`:** Rapikan layout topbar agar judul `"Lacak Pesanan"` tidak terpotong menjadi `"Lacak Pesa..."` saat badge status panjang (`"Menunggu Verifikasi Kasir"`) tampil — misal taruh badge status di baris ringkas di bawah judul atau di kartu atas baris penuh dengan teks kompak agar judul `"Lacak Pesanan"` selalu terbaca utuh di lebar 360px.
   - **`V2StaffBottomNav.vue`:** Ubah label tab ke-2 dari `'Orderan'` menjadi **`'Pesanan'`**.
5. Verifikasi `cd frontend && npm run build` (`vue-tsc -b && vite build`, exit code `0`), perbarui `CHANGELOG.md`, dan tulis laporan ke `docs/reports/2026-11-23-live3-outlet-header-schedule-and-polish.md`.
