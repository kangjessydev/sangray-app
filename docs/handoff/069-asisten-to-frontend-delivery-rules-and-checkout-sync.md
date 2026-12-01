# Brief Handoff: Tambah Aturan Jam Aktif, Ongkir Flat, Jarak GoSend, Estimasi Pickup, & Sinkronkan ke Checkout

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-20
- **Status:** `open`
- **Prioritas:** Tinggi (disetujui user)

## Ruang Lingkup Perubahan

### 1. `frontend/src/utils/v2OperationalStorage.ts`
- Perluas `DeliveryOperationsSettings` (dengan fallback default aman untuk data lama di `localStorage`):
  - `cafeCourierStartTime`: `'09:00'`
  - `cafeCourierEndTime`: `'19:00'`
  - `cafeCourierFee`: `5000`
  - `gosendFee`: `12000`
  - `gosendMaxDistanceKm`: `5` (clamp `1..25`)
  - `gosendStartTime`: `'08:00'`
  - `gosendEndTime`: `'21:00'`
  - `pickupPrepMinutes`: `15`
- Tambahkan helper `isTimeWithinOperationalWindow(startTime: string, endTime: string, now?: Date): boolean` untuk memeriksa apakah waktu saat ini berada dalam rentang jam aktif.

### 2. `frontend/src/views/AdminAccountV2View.vue`
- Di dalam **BottomSheet Metode Pengiriman** (`isDeliveryMethodsSheetOpen`):
  - **Kurir Kafe** (bila switch ON): tampilkan pengaturan **Jam Aktif** (`<input type="time">` mulai–selesai) dan **Tarif Ongkir Flat** (`type="text" inputmode="numeric"` format ribuan `.`, tanpa spinner).
  - **GoSend / Instant** (bila switch ON): tampilkan pengaturan **Jam Aktif** (`<input type="time">` mulai–selesai), **Batas Jarak Maks GoSend** (`Custom Range Slider` `#0F3822` / `#E5ECE7` `1–20 km`), dan **Tarif Estimasi Flat** (`type="text" inputmode="numeric"` format ribuan `.`).
  - **Pickup / Ambil Sendiri** (bila switch ON): tampilkan pilihan **Estimasi Siap Diambil** memakai **Wrapping Chip Flow** (`10 mnt`, `15 mnt`, `20 mnt`, `30 mnt`).
- Di mode **`COURIER`** (read-only): tampilkan juga jam aktif kurir bersama batas jarak & alamat outlet.

### 3. `frontend/src/views/CheckoutV2View.vue`
- Muat `loadDeliveryOperations()` dan `loadPaymentSettings()` dari `@/utils/v2OperationalStorage`.
- Hitung ketersediaan aktif tiap metode pengiriman (`Kurir Kafe`, `GoSend`, `Pickup`) berdasarkan switch ON/OFF dan `isTimeWithinOperationalWindow(...)`; bila nonaktif atau di luar jam layanan, tampilkan keterangan jam aktif/nonaktif dan jangan biarkan opsi nonaktif terpilih.
- Gunakan `cafeCourierFee` & `gosendFee` dari `deliveryOps` pada `deliveryFee` (menggantikan hardcode `5000n` / `12000n`).
- Tampilkan keterangan estimasi pickup (`±${deliveryOps.pickupPrepMinutes} menit`) pada pilihan Pickup.
- Terapkan juga filter ketersediaan metode pembayaran (`qrisEnabled`, `bankTransferEnabled`, `codEnabled`) dari `loadPaymentSettings()`.

## Batasan
- Hanya ubah `v2OperationalStorage.ts`, `AdminAccountV2View.vue`, dan `CheckoutV2View.vue`.
- Jangan sentuh `src/` (backend).

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
