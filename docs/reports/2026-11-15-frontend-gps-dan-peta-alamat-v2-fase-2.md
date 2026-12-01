# Laporan Peran Frontend: BottomSheet Izin GPS & Peta Pinpoint Alamat V2 (Fase 2)

- **Tanggal:** 2026-11-15
- **Peran:** `role-frontend`
- **Status:** Selesai & Terverifikasi Build

## 1. Ringkasan Pekerjaan

Fase 2 menambahkan pemilihan titik alamat berbasis GPS HP dan peta interaktif gratis (`Leaflet` + tile CartoDB Voyager + OpenStreetMap Nominatim) dengan pola *Pre-Permission BottomSheet* pada halaman `/v2/akun`.

## 2. Perubahan yang Dilakukan

1. **`frontend/src/stores/guestProfile.ts`**
   - Menambahkan `latitude: number | null` dan `longitude: number | null` pada `GuestProfileData` dan `DEFAULT_PROFILE` agar titik peta tersimpan di `localStorage` (`sangray_guest_profile_v1`).

2. **`frontend/src/components/v2/V2AddressMapSheet.vue`** *(Baru)*
   - **Step 1 (Pre-Permission BottomSheet):** Edukasi singkat sebelum memanggil izin GPS browser dengan tombol **Izinkan & Aktifkan GPS** (`locationStore.detectCurrentLocation()`) dan opsi **Pilih Manual di Peta**.
   - **Step 2 (Peta Pinpoint Interaktif):**
     - Merender `Leaflet` dengan tile **CartoDB Voyager** serta titik referensi outlet **Sangray Soreang**.
     - Overlay pin tengah (`#0F3822`), tombol melayang **GPS Saya**, *debounced* (`600ms`) reverse geocoding Nominatim saat peta digeser (`moveend`), badge jarak Haversine & jangkauan kurir (`<= 3.0 km`), dan textarea alamat hasil pin yang bisa disunting sebelum konfirmasi.
     - Menyinkronkan titik terpilih ke `useLocationStore().setLocation(...)` dan memancarkan event `confirm` ke form profil.

3. **`frontend/src/views/AccountV2View.vue`**
   - Menambahkan tombol **Pilih Titik / GPS** (`Ubah Titik GPS` jika koordinat sudah ada) di form Alamat Antar Utama, indikator koordinat tersimpan, serta badge `GPS` pada baris `Alamat Antar Utama`.

## 3. Verifikasi & Bukti

- **Command:** `npm --prefix frontend run build` (`vue-tsc -b && vite build`)
- **Hasil (`task-8069`):**
  - Exit code: `0`
  - `✓ 2309 modules transformed.`
  - `✓ built in 14.58s`
  - `dist/assets/guestProfile-ODjsYpCY.js` (`1.39 kB`), `dist/assets/AccountV2View-DR9Cp4OX.js` (`36.85 kB`).
