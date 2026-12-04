# Laporan Audit Konsolidasi — Gelombang 3 Fase 3A (`auth` Module)

- **Tanggal:** 2026-12-01
- **Mode:** Audit-Only (Read-Only, 0 perubahan kode)
- **Tim Auditor:** `role-security`, `role-bug-hunter`, `role-inspektur`
- **Brief:** [126-asisten-to-audit-team-gelombang3-fase3a-auth.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/126-asisten-to-audit-team-gelombang3-fase3a-auth.md)
- **Standar Acuan (Open Attribution):** OWASP Top 10:2021, OWASP ASVS v4.0.3, OWASP Password Storage Cheat Sheet, MITRE CWE.
- **Catatan Batas Audit AI:** Audit ini merupakan analisis statis berbasis kode, skema DB, dan kontrak API; tidak menggantikan penetration testing manusia sebelum rilis produksi.

---

## 1. Ringkasan Eksekutif

- **Total Temuan Terkonsolidasi:** `0 P0`, `7 P1` unik, `7 P2` unik.
  - `role-security`: 3 P1, 4 P2 (`[SEC-3A-01]`..`[SEC-3A-07]`)
  - `role-bug-hunter`: 3 P1, 3 P2 (`[BUG-3A-01]`..`[BUG-3A-06]`)
  - `role-inspektur`: 3 P1, 3 P2 (`[INS-3A-01]`..`[INS-3A-06]`)
- **Kontrol yang Sudah Baik:**
  - HMAC-SHA256 eksplisit + `safeTimingEqual` (aman dari `alg: none` dan `RangeError`).
  - Cookie-only `HttpOnly` (`sangray_staff_session`, `SameSite=Lax`, `Secure` di prod), menolak header `Authorization: Bearer`; FE memakai `credentials: 'include'` & membersihkan key legacy `localStorage`.
  - `validateSessionUser` memeriksa `isActive`, `tokenVersion`, dan membaca `role` terkini dari PostgreSQL di setiap request.
  - Zero `passwordHash`/`tokenVersion`/raw `token` leakage di JSON response.
  - `x-powered-by` nonaktif, `helmet` aktif, `CORS_ORIGIN` produksi wajib whitelist eksplisit, `trust proxy` default `1`.

---

## 2. Matriks Sinkronisasi End-to-End (UI ➔ API ➔ DB ➔ Kontrak)

| Elemen UI / Guard | Endpoint Backend | Tabel & Kolom DB | Status |
| :--- | :--- | :--- | :--- |
| `StaffLoginView.vue` ➔ `authStore.login()` | `POST /api/v1/admin/auth/login` | `admin_users` (`email`, `password_hash`, `is_active`, `failed_login_attempts`, `locked_until`, `token_version`) | **Drift P1** (`locked_until`/`failed_login_attempts` belum ditegakkan) + P2 hardcoded dev login |
| `router.beforeEach` ➔ `hydrateSession()` | `GET /api/v1/admin/auth/me` | `admin_users` | **Perlu Perbaikan P1** (granularitas `uiRole` vs `role` + potensi redirect loop `allowedRoles`) |
| `AdminAccountView` ➔ `logout()` | `POST /api/v1/admin/auth/logout` | `admin_users` (`token_version + 1`) | **Perlu Perbaikan P1** (tidak validasi `tv` sebelum increment) |
| `AdminAccountView` (role `COURIER`) | `GET /admin/shipping-methods`, `payment-methods` | `shipping_methods`, `payment_methods` | **PUTUS / 403 Silent (P1)** untuk kurir |

---

## 3. Daftar Temuan Lengkap

### A. Keamanan (`role-security`)
| ID | Severity | Ringkasan | Bukti (`file:baris`) | Rekomendasi |
|---|---|---|---|---|
| `[SEC-3A-01]` / `[BUG-3A-03]` | **P1** | Account lockout (`lockedUntil` & `failedLoginAttempts`) ada di DB tapi tidak ditegakkan di `login()` | `schema.ts:15-16, 23`; `auth.module.ts:243-276` | Tolak jika `lockedUntil > now`; inkremen gagal atomik; kunci 15 menit setelah 5 gagal; reset saat sukses. |
| `[SEC-3A-02]` | **P1** | Absen audit logging pada seluruh event autentikasi & otorisasi (login gagal/sukses, logout, 401, 403) | `auth.module.ts:243-276, 335-396, 433-448` | Tambah structured `[AUDIT]` log (`adminUserId`, `role`, `ip`, `path`) tanpa mencatat password/cookie. |
| `[SEC-3A-03]` | **P1** | Guard non-production *fail-open* (`nodeEnv === 'production'`): secret hardcoded & auto-seed `owner` aktif di `staging`/`preview` | `auth.module.ts:40, 49, 145-196`; `main.ts:47-58` | Ubah ke *fail-closed*: hanya `development`/`test` yang non-strict. |
| `[SEC-3A-04]` / `[BUG-3A-06]` | **P2** | Timing side-channel user enumeration (`!user`/`!isActive` langsung throw tanpa `scrypt`) & unhandled `lastLoginAt` error | `auth.module.ts:249-262` | Jalankan dummy `scrypt` saat `!user`/`!isActive` dan bungkus update `lastLoginAt` dalam `try/catch`. |
| `[SEC-3A-05]` / `[BUG-3A-02]` / `[INS-3A-03]` | **P2/P1** | Replay token lama pada `POST /admin/auth/logout` memicu Forced-Logout DoS (`revokeSession` tidak cek `payload.tv`) | `auth.module.ts:335-343, 433-448` | Filter `WHERE id = sub AND token_version = expectedTv` pada `revokeSession()`. |
| `[SEC-3A-06]` | **P2** | Ketiadaan proteksi CSRF eksplisit (`SameSite=Lax` + `urlencoded` parser aktif) & TTL sesi 7 hari tanpa idle timeout | `auth.module.ts:38, 46-57`; `main.ts:71, 84-88` | Evaluasi matikan `urlencoded` parser, validasi `Origin` pada mutasi cookie, dan perketat TTL sesi. |
| `[SEC-3A-07]` | **P2** | Parameter `scrypt` default Node.js (`N=16384`) tanpa versi format hash & batas min password `createAdminSchema` 8 karakter | `auth.module.ts:64-76`; `auth.dto.ts:10, 17` | Gunakan format hash berversi (`N=32768`) + lazy re-hash; min 12 karakter untuk admin baru. |

### B. Bug Logika & Konkurensi (`role-bug-hunter`)
| ID | Severity | Ringkasan | Bukti (`file:baris`) | Rekomendasi |
|---|---|---|---|---|
| `[BUG-3A-01]` | **P1** | Startup TOCTOU race pada `AuthService.onModuleInit()` tanpa `.onConflictDoNothing()` (crash `23505` multi-replica non-prod) | `auth.module.ts:169-196`; `schema.ts:21` | Tambah `.onConflictDoNothing()` pada seed insert `adminUsers`. |
| `[BUG-3A-04]` | **P2** | Sharp Edge fail-open pada `mapStaffUiRole()` (default `'ADMIN'`) & `RolesGuard` (tanpa `@Roles` return `true`) | `auth.module.ts:42-44, 381-383`; `router/index.ts:314` | Gunakan allowlist eksplisit di `mapStaffUiRole` dan fail-closed `RolesGuard` bila `@Roles` kosong. |
| `[BUG-3A-05]` | **P2** | `verifyToken()` pakai `exp <` (bukan `<=`), tidak validasi UUID `payload.sub` (`22P02` -> 500), `clearCookie` terlewati saat DB error di `logout()`, & `extractStaffSessionCookie` stop di duplikat kosong | `auth.module.ts:103, 228-237, 441-446` | Ubah ke `exp <=`, validasi UUID `payload.sub`, `clearCookie` di `finally`, dan `continue` di `extractStaffSessionCookie`. |

### C. Integrasi End-to-End, Frontend & Kontrak (`role-inspektur`)
| ID | Severity | Ringkasan | Bukti (`file:baris`) | Rekomendasi |
|---|---|---|---|---|
| `[INS-3A-01]` | **P1** | `router/index.ts` hanya cek `uiRole: 'ADMIN'` sehingga `staff` bisa masuk halaman mutasi `owner`/`manager`, dan `AdminAccountView.vue` memanggil endpoint admin saat `COURIER` login (silent `403`) | `router/index.ts:139-204`; `AdminAccountView.vue:116-121` | Guard `if (loggedInRole.value === 'ADMIN')` di `AdminAccountView.vue` dan dukung `allowedStaffRoles` di router. |
| `[INS-3A-02]` | **P1** | Potensi infinite redirect loop di `router/index.ts:341-349` saat role ditolak `allowedRoles` tanpa `clearSession()` | `router/index.ts:48-54, 305-316, 341-349` | Arahkan `ADMIN -> { name: 'admin' }`, `COURIER -> { name: 'courier' }`, atau `clearSession(true)` jika tak dikenal. |
| `[INS-3A-04]` | **P2** | Kredensial dev hardcoded di top-level `StaffLoginView.vue` | `StaffLoginView.vue:17-19, 77-82` | Pindahkan ke env opsional dalam `if (import.meta.env.DEV)` atau hapus. |
| `[INS-3A-05]` | **P2** | Drift kontrak API Bagian 3 `docs/contract/api-specs.md` (enum 4 role, aturan `uiRole`, error `403`/`429`) | `docs/contract/api-specs.md:28-48` | Lengkapi Bagian 3 `docs/contract/api-specs.md`. |
| `[INS-3A-06]` | **P2** | Dead code (`getAdminProfile`, `createAdminSchema`, dan `token`/`checkAuth`/`setUser` di `stores/auth.ts`) | `auth.module.ts:278-301`; `auth.dto.ts:14-24`; `stores/auth.ts:89, 176-207` | Hapus dead code pada batch perbaikan. |

---

## 4. Rencana Pembagian Batch Perbaikan (`<= 3` File Produksi per Batch)
1. **Batch 3A-1 (Backend Auth Core — `src/modules/auth/auth.module.ts`, `src/modules/auth/auth.dto.ts`):**
   - Lockout `lockedUntil` + `failedLoginAttempts`, conditional `revokeSession(sub, tv)` + `clearCookie` di `finally`, structured `[AUDIT]` log, fail-closed `isNonProd`, `.onConflictDoNothing()` seed, dummy `scrypt`, allowlist `mapStaffUiRole`, fail-closed `RolesGuard`, `exp <=`, UUID `payload.sub`, `continue` cookie parser, dan pembersihan dead code `getAdminProfile`/`createAdminSchema`.
2. **Batch 3A-2 (Frontend Auth & Kontrak — `frontend/src/router/index.ts`, `frontend/src/views/AdminAccountView.vue`, `frontend/src/stores/auth.ts`, `docs/contract/api-specs.md`):**
   - Perbaikan redirect loop `allowedRoles`, allowlist `rawRole`, guard `ADMIN` di `AdminAccountView.vue`, dukungan `allowedStaffRoles`, pembersihan dead code `stores/auth.ts`, dan pembaruan Bagian 3 `docs/contract/api-specs.md`.
