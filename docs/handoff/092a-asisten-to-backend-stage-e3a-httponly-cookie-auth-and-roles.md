---
id: 092a-asisten-to-backend-stage-e3a-httponly-cookie-auth-and-roles
from: role-asisten
to: role-backend
status: open
date: 2026-11-21
---

# Handoff 092a: Tahap E3A — Auth `HttpOnly Cookie`, `RolesGuard`, & Security Hardening (`src/modules/auth/` & `src/main.ts`)

## Konteks
Tahap E2 (`role-database`) telah selesai dan role `'courier'` sudah didukung di `admin_users`. User telah **mengizinkan pemasangan dependensi `cookie-parser` & `@types/cookie-parser`**.
Pada Tahap E3A ini, kita migrasikan autentikasi Staf (Admin & Kurir) ke **`HttpOnly Cookie`** yang aman dari XSS, menambahkan `POST /admin/auth/logout` dan `RolesGuard`, serta menutup temuan hardening Audit Tahap E1.

## Ruang Lingkup Tahap E3A

### 1. Live Registry Ping & Install `cookie-parser`
- Jalankan `npm view cookie-parser version` & `npm view @types/cookie-parser version` terlebih dahulu (catat tanggal & versi di laporan).
- Pasang `cookie-parser` ke `dependencies` dan `@types/cookie-parser` ke `devDependencies` di root `package.json`.

### 2. Konfigurasi `src/main.ts`
- Pasang middleware `cookieParser()` pada aplikasi NestJS/Express.
- Pertahankan `credentials: true` pada `enableCors(...)`; pastikan jika `CORS_ORIGIN` berisi daftar origin dipisahkan koma (misal `http://localhost:5173,https://sangray.id`), parse menjadi array origin yang bersih.

### 3. Pembaruan `src/modules/auth/auth.module.ts` & `src/modules/auth/auth.dto.ts`
- **Konstanta Cookie Sesi:** misal `SANGRAY_STAFF_COOKIE = 'sangray_staff_session'`.
- **`POST /admin/auth/login`:**
  - Tetap memvalidasi kredensial (email & password) terhadap `admin_users` (termasuk role `'owner' | 'manager' | 'staff' | 'courier'`).
  - Menyetel cookie pada `res.cookie(SANGRAY_STAFF_COOKIE, token, { httpOnly: true, secure: isProd, sameSite: 'lax', path: '/', maxAge: ... })`.
  - Mengembalikan response JSON bersih `{ user: { id, email, name, role, uiRole }, authenticated: true }` (opsional: tetap sertakan `token` hanya bila non-production / backward compatibility test lama, atau perbarui unit test auth agar menguji cookie `Set-Cookie: HttpOnly`!).
- **`POST /admin/auth/logout`:**
  - Menghapus cookie dengan `res.clearCookie(SANGRAY_STAFF_COOKIE, { httpOnly: true, secure: isProd, sameSite: 'lax', path: '/' })` dan mengembalikan `{ ok: true }`.
- **`GET /admin/auth/me`:**
  - Mengembalikan informasi user staf yang sedang login (termasuk `role` & `uiRole`: `'COURIER'` bila `role === 'courier'`, selain itu `'ADMIN'`).
- **`AdminAuthGuard`:**
  - Membaca token dari **`req.cookies[SANGRAY_STAFF_COOKIE]`** terlebih dahulu, dengan fallback header `Authorization: Bearer ...` (agar tidak mematahkan integrasi/test lama selama masa transisi).
- **`RolesGuard` & `@Roles(...roles)` Decorator:**
  - Buat decorator `@Roles('owner', 'manager', 'staff', 'courier')` dan `RolesGuard` yang membaca `req.adminUser.role` dan melempar `403 Forbidden` jika role tidak diizinkan.
- **Security Hardening (Temuan Audit E1):**
  - Perbaiki `timingSafeEqual` di verifikasi signature/password: wajib cek `a.length === b.length` sebelum memanggil `crypto.timingSafeEqual(a, b)` agar tidak melempar `500 RangeError`.
  - Pada `NODE_ENV === 'production'`, tolak start/lempar error bila `AUTH_SECRET` kosong/default; di development/test, tampilkan warning jelas bila memakai fallback dev.

### 4. Seed & Unit Test (`src/database/seed.ts` jika perlu akun demo kurir, & `auth.spec.ts`)
- Tambahkan/perbarui unit test untuk memverifikasi:
  - Login menyetel cookie `HttpOnly`
  - Guard membaca cookie `HttpOnly`
  - `POST /admin/auth/logout` menghapus cookie
  - `RolesGuard` memblokir `courier` pada endpoint khusus admin (`403`)
  - `timingSafeEqual` aman terhadap panjang buffer berbeda (tidak melempar `RangeError`).

## Verifikasi Tahap E3A
- Jalankan `npm run lint` (`tsc --noEmit`), `npm run build` (`nest build`), dan jalankan test terkait (`node --test ...`).
- Perbarui `CHANGELOG.md` di `[Unreleased]` dan tulis laporan ke `docs/reports/2026-11-21-backend-stage-e3a-httponly-cookie-auth.md`.
