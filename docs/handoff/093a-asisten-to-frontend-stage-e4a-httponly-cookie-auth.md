---
id: 093a-asisten-to-frontend-stage-e4a-httponly-cookie-auth
from: role-asisten
to: role-frontend
status: open
date: 2026-11-21
---

# Handoff 093a: Tahap E4A — Migrasi Auth Frontend V2 ke `HttpOnly Cookie` (`/admin/auth/login`, `/me`, `/logout`)

## Konteks
Tahap E3A (`role-backend`) telah menyediakan autentikasi staf berbasis **`HttpOnly; SameSite=Lax` Cookie** (`sangray_staff_session`) pada endpoint:
- `POST /admin/auth/login` → set cookie `HttpOnly` + return `{ authenticated: true, user: { id, email, fullName, name, role, uiRole } }`
- `GET /admin/auth/me` → return profil staf (`{ id, email, fullName, name, role, uiRole }`) bila cookie valid, atau `401` bila belum login
- `POST /admin/auth/logout` → clear cookie `HttpOnly` + return `{ ok: true }`

Dan `frontend/src/api/client.ts` sudah mengirim `credentials: 'include'` secara default di Tahap B2.
Pada Tahap E4A ini, kita migrasikan autentikasi Frontend V2 agar **tidak lagi menyimpan JWT/token staf di `localStorage`** (tahan terhadap XSS).

## Ruang Lingkup Tahap E4A

### 1. `frontend/src/stores/auth.ts`
- **Hapus Penyimpanan Token di `localStorage`:**
  - Hapus penulisan `sangray_admin_token` ke `localStorage` (dan bersihkan key lama bila masih tersisa saat logout/init agar bebas residu).
  - State utama sesi: `adminUser` (`{ id, email, name, fullName?, role, uiRole: 'ADMIN' | 'COURIER' } | null`), `isHydrated` (`boolean`), `loading` (`boolean`).
  - `isAuthenticated = computed(() => Boolean(adminUser.value))`.
- **Metode API Nyata (`credentials: 'include'` via `request()` di `@/api/client`):**
  - `hydrateSession(force = false): Promise<boolean>`:
    - Memanggil `GET /admin/auth/me` sekali (di-cache dengan `isHydrated`, kecuali `force = true`).
    - Bila `200`, isi `adminUser.value` dari respons server (map `uiRole` ke `'COURIER'` bila `role === 'courier'`, selain itu `'ADMIN'`).
    - Bila `401` / gagal, set `adminUser.value = null`.
  - `login(email: string, password: string): Promise<AdminUser>`:
    - Memanggil `POST /admin/auth/login` dengan `{ email, password }`.
    - Isi `adminUser.value` dari respons `data.user` dan tandai `isHydrated.value = true`.
  - `logout(): Promise<void>`:
    - Memanggil `POST /admin/auth/logout` (dalam `try/finally`), lalu selalu bersihkan `adminUser.value = null`, `isHydrated.value = true`, dan hapus sisa key lama `sangray_admin_token` / `sangray_admin_user` di `localStorage`.
  - **Mode Demo Dev Opsional (Hanya Development):**
    - Jika `import.meta.env.DEV` dan user memakai tombol demo dev saat backend offline, simpan sesi demo **hanya di memori Pinia** (atau `sessionStorage` sementara, BUKAN token di `localStorage`) dan pastikan di production build (`!import.meta.env.DEV`) tombol demo tidak muncul!

### 2. `frontend/src/router/index.ts`
- Pada `router.beforeEach` untuk rute `meta.requiresStaff`:
  - Jalankan `await authStore.hydrateSession()` sebelum memeriksa `authStore.isAuthenticated` (agar refresh halaman di `/admin` atau `/kurir` tetap mempertahankan sesi cookie `HttpOnly` dari backend!).
  - Cek `allowedRoles` menggunakan `authStore.adminUser?.uiRole` (atau mapping role `'courier'` vs `'owner'|'manager'|'staff'`).
  - Bila belum login → redirect ke `/login?redirect=...`.
  - Bila `COURIER` masuk rute khusus `ADMIN` → redirect ke `/kurir`.

### 3. `frontend/src/views/StaffLoginV2View.vue` (dan tombol Logout di `AdminAccountV2View.vue` jika perlu `await authStore.logout()`)
- **`StaffLoginV2View.vue`:**
  - Gunakan `await authStore.login(email, password)` untuk login nyata ke backend `HttpOnly Cookie`.
  - Tampilkan error autentikasi yang jelas bila kredensial salah (`401`) atau server tidak dapat dijangkau.
  - Hapus deteksi role berbasis `email.includes('kurir')` pada alur login nyata — ikuti `user.uiRole` / `user.role` dari server!
  - Bungkus tombol cepat demo ("Masuk Demo Admin / Kurir") dengan `v-if="isDevMode"` (`import.meta.env.DEV`) sehingga tidak muncul di production build.
  - Setelah login berhasil, redirect sesuai `route.query.redirect` (validasi path internal diawali `/`, cegah open redirect `//...`) atau `/admin` untuk `ADMIN` dan `/kurir` untuk `COURIER`.
- **`AdminAccountV2View.vue`:** Pastikan tombol keluar memanggil `await authStore.logout()` sebelum `router.replace('/login')`.

## Verifikasi Tahap E4A
- Jalankan `cd frontend && npm run build` (`vue-tsc -b && vite build`) dan pastikan **exit code 0**.
- Pastikan `grep -rn "sangray_admin_token" frontend/src/` hanya tersisa pada pembersihan (`removeItem`) dan **0 `setItem`** token di `localStorage`.
- Perbarui `CHANGELOG.md` di `[Unreleased]` dan tulis laporan ke `docs/reports/2026-11-21-frontend-stage-e4a-httponly-cookie-auth.md`.
