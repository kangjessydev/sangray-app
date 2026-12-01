# Laporan Pengerjaan — Fase Live-3 (Bagian B: Frontend)

- **Tanggal:** 2026-11-23
- **Peran:** `role-frontend`
- **Rujukan Handoff:** [096-asisten-to-team-live3-outlet-header-schedule-and-polish.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/096-asisten-to-team-live3-outlet-header-schedule-and-polish.md) (Bagian B)
- **Status:** Selesai & Terverifikasi (`vue-tsc -b && vite build` exit code `0`)

---

## Ringkasan Perubahan

1. **`frontend/src/utils/v2OperationalStorage.ts`**
   - Menambahkan field `branchName` & `mapsUrl` pada `BusinessProfileSettings` dan `DEFAULT_BUSINESS_PROFILE` (mengganti default alamat Jakarta ke Soreang: `Jl. Sukaramai No. 111, Cingcin, Soreang, Kab. Bandung, Jawa Barat 40914`, `branchName: 'Outlet Soreang'`, `mapsUrl: 'https://maps.google.com/?q=-7.0252,107.5454'`).
   - Menambahkan helper `normalizeMapsUrl()`, `formatTimeDot()`, `evaluateStoreLiveStatus()`, serta mekanisme pub-sub lintas komponen/tab (`OPERATIONAL_SETTINGS_UPDATED_EVENT`, `notifyOperationalSettingsUpdated()`, `subscribeOperationalSettingsUpdated()`).
   - Memastikan `fetchOperationalSettingsFromApi()` dan `syncOperationalSettingsToApi()` memetakan `branchName` & `mapsUrl` dengan konsisten, serta `syncOperationalSettingsToApi()` mengembalikan `{ ok: false, synced: false, error }` ketika `PUT /admin/operations/settings` gagal.

2. **`frontend/src/components/v2/admin/account/AccountBusinessProfileSheet.vue`**
   - Menambahkan input **Nama Cabang / Outlet (`branchName`)** dan **Link Google Maps (`mapsUrl`)** lengkap dengan validasi opsional `http://`/`https://` serta validasi wajib `storeName`, `outletAddress`, dan `cashierWhatsapp`.
   - Menambahkan padding bawah ekstra (`pb-10`) pada body form agar input `WhatsApp Kasir` lega dan tidak mepet tombol sticky `Simpan Profil Outlet` (menutup Temuan #4).
   - Menambahkan prop `saving?: boolean` untuk feedback simpan asinkron.

3. **`frontend/src/views/AdminAccountV2View.vue`**
   - Mengubah seluruh 8 handler simpan operasional/jadwal/pengiriman/pembayaran/profil (`toggleStoreOpen`, `submitClosedNote`, `handleSaveSchedule`, `toggleDeliveryFlag`, `updateDeliveryOps`, `handleSaveDeliveryCoverage`, `handleSaveBusiness`, `handleSavePayment`) dari *fire-and-forget* menjadi `await syncOperationalSettingsToApi(...)` dengan guard `isSavingOperational`.
   - Saat penyimpanan ke PostgreSQL gagal (`!syncRes.synced`), state & cache lokal di-revert ke nilai sebelumnya dan menampilkan toast error jujur tanpa menutup sheet.
   - Menampilkan `branchName` pada ringkasan kartu `Profil Outlet` dan meneruskan `:saving="isSavingOperational"` ke `AccountBusinessProfileSheet`.

4. **`frontend/src/components/v2/V2Header.vue` & `frontend/src/components/v2/V2OutletDrawer.vue`**
   - Menghapus 100% teks hardcode (`Buka • 16.00 – 22.00`, `Aktif`, alamat & link Google Maps statis).
   - `V2Header.vue` memanggil `fetchOperationalSettingsFromApi()` saat mount, menyegarkan saat window `focus` (throttled 10 detik), mendengarkan `subscribeOperationalSettingsUpdated()`, dan menjalankan ticker 60 detik (dibersihkan di `onUnmounted`).
   - Topbar menampilkan `storeName • branchName` dinamis serta titik & status nyata: hijau (`Buka • HH.mm – HH.mm`), merah (`Tutup • Sementara` / alasan singkat bila `!storeOps.isOpen`), atau amber (`Tutup • ...` bila libur/di luar jam).
   - `V2OutletDrawer.vue` menampilkan `storeName`, `branchName`, `tagline`, `outletAddress`, badge **`Buka`** / **`Tutup`**, banner alasan tutup sementara bila `!storeOps.isOpen`, tautan semantik `<a>` **Buka Maps** ke `mapsUrl` (disembunyikan bila kosong), serta **Jadwal Buka 7 Hari (Senin–Minggu)** dengan highlight hari ini dan penanda `Tutup` pada hari libur.

5. **Polish Temuan #6 (`TrackingV2View.vue` & `V2StaffBottomNav.vue`)**
   - `TrackingV2View.vue`: Menata topbar menjadi 2 baris saat `orderData` tampil (baris 1: tombol kembali + judul utuh `"Lacak Pesanan"` + subjudul outlet dinamis; baris 2: `#orderNumber` `tabular-nums` + badge status utuh) agar judul tidak terpotong pada lebar 360px.
   - `V2StaffBottomNav.vue`: Mengubah label tab ke-2 dari `'Orderan'` menjadi `'Pesanan'` dan mengganti `transition-all` dengan `transition-colors`.

---

## Bukti Verifikasi

1. **Type-check & Production Build (`cd frontend && npm run build`):**
   - Perintah: `vue-tsc -b && vite build`
   - Hasil: **Exit code `0`** (`2407 modules transformed`, `built in 19.29s`).
   - Ukuran chunk utama: `dist/assets/index-BpxEn-WB.js` `236.20 kB` (gzip `82.04 kB`), `V2Header` `11.96 kB` (gzip `4.43 kB`), `v2OperationalStorage` `14.51 kB` (gzip `4.36 kB`).
2. **Audit Bebas Residu Hardcode & Fire-and-Forget:**
   - Perintah: `grep -rn "16\.00\|Kemang\|Orderan\|void syncOperationalSettingsToApi" frontend/src/components/v2/V2Header.vue frontend/src/components/v2/V2OutletDrawer.vue frontend/src/components/v2/V2StaffBottomNav.vue frontend/src/utils/v2OperationalStorage.ts frontend/src/views/AdminAccountV2View.vue`
   - Hasil: `CLEAN: 0 matches`.
3. **Batas Wewenang:**
   - Tidak ada satu pun berkas backend di `src/` yang diubah.

---

## Checklist SOP `role-frontend`

- [x] **Schema Mirroring:** Form `AccountBusinessProfileSheet.vue` mencerminkan seluruh field `BusinessProfileSettings` (`storeName`, `branchName`, `tagline`, `outletAddress`, `mapsUrl`, `cashierWhatsapp`).
- [x] **Semantik HTML & Aksesibilitas:** Tautan eksternal Google Maps memakai `<a href="..." target="_blank" rel="noopener noreferrer">`, tombol memakai `<button type="button">` dengan `:focus-visible` ring kontras.
- [x] **Tipografi `tabular-nums`:** Diterapkan pada jam operasional di header, drawer jadwal 7 hari, nomor WhatsApp kasir, dan nomor pesanan di topbar tracking.
- [x] **Bebas `transition: all` baru & Cleanup Listener:** Seluruh event listener (`focus`, `storage`, custom event, `setInterval`) dibersihkan di `onUnmounted`.
- [x] **CHANGELOG.md diperbarui:** Mencatat perubahan dan daftar item yang dihapus beserta alasannya di bagian `[Unreleased]`.
