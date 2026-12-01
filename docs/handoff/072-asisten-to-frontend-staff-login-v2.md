# Brief Handoff: Halaman Login Staf V2 (`StaffLoginV2View.vue` di `/v2/login`)

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-20
- **Status:** `open`
- **Prioritas:** Tinggi (disetujui user)

## Ruang Lingkup Perubahan

### 1. `frontend/src/views/StaffLoginV2View.vue` (Baru)
Buat halaman Login Staf V2 bergaya Sangray V2 (`#F3F7F4`, kartu `rounded-3xl`, inner `#F7FAF8`, `max-w-md mx-auto`, ikon Lucide tanpa emoji, input `h-11 rounded-2xl`, `focus:ring-2 focus:ring-[#0F3822]/15`):
- **Header/Branding Ringkas:** Ikon `<Coffee />` dalam kotak `#0F3822` `rounded-2xl`, judul **`Portal Staf Sangray`**, subteks *"Masuk sebagai Admin, Bar/Dapur, atau Kurir Kafe"*.
- **Form Email & Password (`// [FRONTEND-ONLY MODE]`):**
  - Input Email (`type="email"`) dan Password (`type="password"` / `"text"` dengan tombol toggle `<Eye />` / `<EyeOff />`), validasi ringkas, dan tombol utama **`Masuk`** (`bg-[#0F3822] text-white rounded-full h-11`).
  - Saat submit di mode frontend-only:
    - Jika email mengandung `kurir` (mis. `kurir@sangray.id`), login sebagai **`COURIER`** (`fullName: 'Rizky Pratama'`, `role: 'COURIER'`) lalu `router.replace('/v2/kurir')`.
    - Selain itu, login sebagai **`ADMIN`** (`fullName: 'Admin Sangray'`, `role: 'ADMIN'`) lalu `router.replace('/v2/admin')`.
    - Simpan sesi via `authStore.setAuth(...)` dan perbarui `sangray_v2_staff_profile` di `localStorage` (`fullName`, `email`, `phone`) agar `AdminAccountV2View.vue` langsung sinkron.
- **2 Tombol Akun Demo Cepat (Di Bawah Form):**
  - **`Masuk Demo Admin`** (`role: 'ADMIN'`) → set auth + profil demo Admin, toast sukses, `router.replace('/v2/admin')`.
  - **`Masuk Demo Kurir`** (`role: 'COURIER'`) → set auth + profil demo Kurir, toast sukses, `router.replace('/v2/kurir')`.
- **Footer Ringkas:** tautan kembali ke Katalog Pelanggan (`/v2`).

### 2. `frontend/src/router/index.ts` & `frontend/src/App.vue`
- Daftarkan route `/v2/login` (`name: 'staff-login-v2'`) menuju `StaffLoginV2View.vue`.
- Pastikan bottom nav tidak tampil di `/v2/login` (`isV2SubPage` di `App.vue`).

### 3. `frontend/src/views/AdminAccountV2View.vue`, `AdminV2View.vue`, & `CourierV2View.vue`
- **`AdminAccountV2View.vue`:** pada `confirmLogout()`, arahkan ke `/v2/login` (`router.replace('/v2/login')`).
- **`AdminV2View.vue`:** hapus form login inline `/admin/auth/login` (`v-if="!authStore.isAuthenticated"`); tampilkan Beranda Admin langsung di mode frontend-only (atau tombol pintasan ke `/v2/login` bila ingin ganti akun).
- **`CourierV2View.vue`:** hapus form login inline `/admin/auth/login` (`v-if="!authStore.isAuthenticated"`); tampilkan daftar tugas Kurir langsung di mode frontend-only (`USE_COURIER_DEMO_DATA = true`).

## Batasan
- Jangan sentuh `src/` (backend) maupun file halaman User (`MenuV2View`, `CheckoutV2View`, dll.).

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
