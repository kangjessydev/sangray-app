# Laporan Sesi — `role-backend`: Tahap E3A (`HttpOnly Cookie` Auth, `RolesGuard`, & Security Hardening)

- **Tanggal:** 2026-11-21
- **Peran:** `role-backend`
- **Handoff Acuan:** [092a-asisten-to-backend-stage-e3a-httponly-cookie-auth-and-roles.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/092a-asisten-to-backend-stage-e3a-httponly-cookie-auth-and-roles.md)
- **Status:** Selesai & Terverifikasi

---

## 1. Verifikasi Dependensi Real-Time (Live Registry Ping)
Diverifikasi langsung pada **2026-11-21** via `npm view`:
- `cookie-parser`: `1.4.7` → dipasang ke `dependencies` (`^1.4.7`) di [package.json](file:///home/kangjessy/Documents/projects/sangray-app/package.json#L24)
- `@types/cookie-parser`: `1.4.10` → dipasang ke `devDependencies` (`^1.4.10`) di [package.json](file:///home/kangjessy/Documents/projects/sangray-app/package.json#L34)

---

## 2. Ringkasan Perubahan & Bukti `file:baris`

1. **Middleware Cookie & CORS (`src/main.ts`):**
   - Memasang `app.use(cookieParser())` pada [main.ts:14](file:///home/kangjessy/Documents/projects/sangray-app/src/main.ts#L14).
   - Merapikan parsing `CORS_ORIGIN` (mendukung multi-origin dipisahkan koma dengan `.trim()` + `.filter(Boolean)`) serta mempertahankan `credentials: true` pada [main.ts:16-28](file:///home/kangjessy/Documents/projects/sangray-app/src/main.ts#L16-L28).

2. **Schema Role Staf (`src/modules/auth/auth.dto.ts`):**
   - Mendefinisikan `STAFF_ROLES = ['owner', 'manager', 'staff', 'courier']`, `StaffRole`, dan `StaffUiRole` (`'ADMIN' | 'COURIER'`) serta memperluas `createAdminSchema.role` pada [auth.dto.ts:3-22](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/auth/auth.dto.ts#L3-L22).

3. **Auth `HttpOnly Cookie`, `Logout`, `RolesGuard`, & Security Hardening (`src/modules/auth/auth.module.ts`):**
   - Konstanta sesi `SANGRAY_STAFF_COOKIE = 'sangray_staff_session'`, `STAFF_SESSION_TTL_SECONDS`, `ROLES_METADATA_KEY`, `mapStaffUiRole()`, dan `buildStaffCookieOptions()` pada [auth.module.ts:34-55](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/auth/auth.module.ts#L34-L55).
   - **Hardening `timingSafeEqual` (Audit E1):** Helper `safeTimingEqual(a, b)` memeriksa `a.length !== b.length` sebelum memanggil `crypto.timingSafeEqual` pada [auth.module.ts:57-60](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/auth/auth.module.ts#L57-L60), digunakan pada `verifyPassword()` ([auth.module.ts:68-74](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/auth/auth.module.ts#L68-L74)) dan `verifyToken()` ([auth.module.ts:166-188](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/auth/auth.module.ts#L166-L188)) sehingga tidak melempar `500 RangeError`.
   - **Hardening `AUTH_SECRET` (Audit E1):** Konstruktor `AuthService` melempar `Error` (menolak boot) jika `NODE_ENV === 'production'` dan `AUTH_SECRET` kosong atau masih memakai nilai default dev; di non-production menampilkan warning jelas ([auth.module.ts:107-125](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/auth/auth.module.ts#L107-L125)).
   - **`POST /admin/auth/login`:** Menyetel `HttpOnly` cookie (`SameSite=Lax`, `Path=/`, `Secure` di produksi) dan mengembalikan `{ authenticated: true, user: { id, email, fullName, name, role, uiRole } }` (di produksi `accessToken` tidak diekspos di body JSON; di non-production tetap disertakan untuk kompatibilitas test integrasi lama) pada [auth.module.ts:311-339](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/auth/auth.module.ts#L311-L339).
   - **`POST /admin/auth/logout`:** Menghapus cookie via `res.clearCookie(...)` dan mengembalikan `{ ok: true }` pada [auth.module.ts:341-346](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/auth/auth.module.ts#L341-L346).
   - **`GET /admin/auth/me`:** Mengembalikan profil staf lengkap termasuk `name`, `role`, dan `uiRole` ([auth.module.ts:224-249](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/auth/auth.module.ts#L224-L249), [auth.module.ts:348-352](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/auth/auth.module.ts#L348-L352)).
   - **`AdminAuthGuard`:** Membaca token dari `req.cookies['sangray_staff_session']` terlebih dahulu dengan fallback `Authorization: Bearer ...`, lalu mengisi `req.user` dan `req.adminUser` ([auth.module.ts:253-279](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/auth/auth.module.ts#L253-L279)).
   - **`@Roles(...)` & `RolesGuard`:** Decorator metadata & guard RBAC yang memvalidasi `req.adminUser.role` dan melempar `403 Forbidden` bila tidak diizinkan; diekspor dari `AuthModule` ([auth.module.ts:98](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/auth/auth.module.ts#L98), [auth.module.ts:281-303](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/auth/auth.module.ts#L281-L303), [auth.module.ts:355-360](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/auth/auth.module.ts#L355-L360)).

4. **Unit & HTTP Test (`src/modules/auth/auth.spec.ts`):**
   - Dibuat [auth.spec.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/auth/auth.spec.ts) mencakup 13 kasus uji (hardening `safeTimingEqual`/`AUTH_SECRET`, login cookie `HttpOnly` untuk `owner` & `courier`, guard cookie & fallback Bearer, `401` tanpa sesi, `RolesGuard` `200`/`403`, dan `POST /admin/auth/logout`).

5. **Jejak Perubahan (`CHANGELOG.md`):**
   - Diperbarui di bagian `[Unreleased]` -> `### Diubah` pada [CHANGELOG.md:35-39](file:///home/kangjessy/Documents/projects/sangray-app/CHANGELOG.md#L35-L39).

---

## 3. Bukti Verifikasi Perintah
```text
$ npm run lint && npm run build && node --test dist/modules/auth/auth.spec.js
> tsc --noEmit (exit 0)
> nest build (exit 0)

ℹ tests 13
ℹ suites 3
ℹ pass 13
ℹ fail 0
```

---

## 4. Checklist SOP & Batas Wewenang
- [x] Live registry ping dilakukan sebelum instalasi dependensi (`cookie-parser@1.4.7`, `@types/cookie-parser@1.4.10`).
- [x] Hanya mengubah berkas backend terkait (`package.json`, `src/main.ts`, `src/modules/auth/*`, `CHANGELOG.md`, laporan); tidak mengubah skema DB maupun kode frontend.
- [x] `npm run lint`, `npm run build`, dan seluruh 13 unit/HTTP test auth hijau (`0` gagal).
- [x] `CHANGELOG.md` diperbarui sesuai disiplin anti-regresi.
