# Laporan Eksekusi `Fix-2` — Backend Security Baseline (`role-backend`)

- **Tanggal:** 2026-11-24
- **Peran:** `role-backend`
- **Fase:** `Fix-2` (Gelombang 2 — P0)
- **Status:** **SELESAI & TERVERIFIKASI**
- **Temuan Ditutup:** `F-C03`, `F-C04`, `F-C12` *(Express body limit 3mb — Keputusan #1 Opsi A)*, `F-H04` *(rate limit `@nestjs/throttler`)*, `F-H23` *(auto-seed prod & sanitasi log)*, `F-M18` *(PG error mapper)*, `F-L03` *(`.env.example`)*

---

## 1. Live Registry Ping (Verifikasi Versi Real-Time — 2026-11-24)

| Paket | Versi Terverifikasi | Peer Compatibility (NestJS 11) |
| :--- | :--- | :--- |
| `helmet` | `8.3.0` (`^8.3.0`) | Standar middleware Express/Connect |
| `@nestjs/throttler` | `6.8.0` (`^6.8.0`) | `@nestjs/core`: `^7..^12`, `@nestjs/common`: `^7..^12`, `reflect-metadata`: `^0.1.13 \|\| ^0.2.0` |

---

## 2. Daftar File Diubah & Ringkasan Baris (+/-)

| File | Perubahan (+/-) | Ringkasan |
| :--- | :---: | :--- |
| [package.json](file:///home/kangjessy/Documents/projects/sangray-app/package.json) (+ `package-lock.json`) | `+2 / -0` | Tambah `helmet@^8.3.0` dan `@nestjs/throttler@^6.8.0`. |
| [database.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/database/database.module.ts) | `+33 / -7` | Tambah `AUTH_SECRET` ke `envSchema`; fail-fast di `NODE_ENV=production` bila `AUTH_SECRET < 32` karakter atau `CORS_ORIGIN` kosong/`*` (`F-C03`, `F-C04`). |
| [main.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/main.ts) | `+58 / -11` | Pasang `helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } })`, `app.disable('x-powered-by')`, whitelist CORS eksplisit via `resolveAllowedCorsOrigins()`, dan limit JSON/URL-encoded `3mb` via `bodyParser: false` + `app.useBodyParser(...)` (`F-C04`, `F-C12`). |
| [app.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/app.module.ts) | `+15 / -1` | Daftarkan `ThrottlerModule.forRoot([{ ttl: 60000, limit: 120 }])` dan `APP_GUARD: ThrottlerGuard` (`F-H04`). |
| [auth.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/auth/auth.module.ts) | `+11 / -4` | Tambah `@Throttle({ default: { ttl: 60000, limit: 10 } })` pada `POST /admin/auth/login`; cek panjang `AUTH_SECRET >= 32` di produksi; nonaktifkan auto-seed owner di produksi & hapus log password plaintext (`F-C03`, `F-H04`, `F-H23`). |
| [orders.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders.module.ts) | `+3 / -0` | Tambah `@Throttle({ default: { ttl: 60000, limit: 15 } })` pada `POST /checkout` dan `@Throttle({ default: { ttl: 60000, limit: 10 } })` pada `POST /orders/:orderNumber/review` (`F-H04`). |
| [http.common.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/common/http.common.ts) | `+79 / -5` | Tambah `sanitizeUrlForLog()` (redaksi `token`/`accessToken`/`password`/`secret`) dan `mapPostgresError()` (`23505`➔`409`, `23503`/`23514`/`22P02`/`22008`/`22007`➔`400`, mendukung `exception.code` & `exception.cause?.code`) di `GlobalExceptionFilter` (`F-H23`, `F-M18`). |
| [.env.example](file:///home/kangjessy/Documents/projects/sangray-app/.env.example) | `+6 / -0` | Dokumentasikan `AUTH_SECRET` dan `CORS_ORIGIN` (`F-L03`). |
| [CHANGELOG.md](file:///home/kangjessy/Documents/projects/sangray-app/CHANGELOG.md) | `+10 / -0` | Catat perubahan dan alasan penghapusan di bagian `[Unreleased]`. |

---

## 3. Bukti Verifikasi

1. **Build TypeScript (`npm run build`):**
   - Hasil: **SUKSES (`exit 0`, 0 error TS)**.
2. **Test Suite (`npm test`):**
   - Hasil: **90/98 pass**, 0 regresi dari `Fix-2`.
   - Seluruh suite terkait (`auth.spec.ts` 13/13, `banners.spec.ts` 8/8, `catalog.spec.ts` 7/7, `operations.spec.ts` 4/4, `order-rating.spec.ts` 11/11, `pricing-policy.spec.ts` 6/6, `promotions-evaluate.spec.ts` 5/5, `promotions.spec.ts` 9/9) **PASS**.
   - 8 kegagalan yang ada adalah test legacy V1 pre-existing pada `pricing.spec.ts` (5 — ekspektasi radius lama `3000m` vs `1000m`), `orders.spec.ts` (2), dan `preorder.spec.ts` (1) yang bukan bagian dari `Fix-2`.
3. **Verifikasi Unit `dist/` (`validateEnv`, `sanitizeUrlForLog`, `mapPostgresError`, `AuthService.onModuleInit`):**
   - `ALL_UNIT_ASSERTIONS_PASSED`:
     - `AUTH_SECRET` tidak lagi ter-strip oleh `validateEnv`.
     - `NODE_ENV=production` gagal boot bila `AUTH_SECRET` kosong / `< 32` karakter atau `CORS_ORIGIN` berisi `*`.
     - `sanitizeUrlForLog` menyensor `?token=...`, `&accessToken=...`, `&password=...` menjadi `[REDACTED]`.
     - `mapPostgresError` memetakan `23505`➔`409` dan `23503`/`23514`/`22P02`/`22008`/`22007`➔`400` untuk error langsung maupun `exception.cause.code` (Drizzle).
     - `AuthService.onModuleInit()` tidak melakukan query/auto-seed saat `NODE_ENV=production`.
4. **Verifikasi Grep Log Password (`grep -rn "AdminSangray2026" src/`):**
   - Tidak ada kemunculan password plaintext di `logger.warn` / `logger.log` (`src/modules/auth/auth.module.ts:151` hanya untuk hash bootstrap non-production).
5. **Smoke Test HTTP Live (`PORT=3199 node dist/main.js`, server dihentikan otomatis pasca-uji):**
   - `GET /api/v1/health`: `HTTP/1.1 200 OK`, header `helmet` aktif (`X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Cross-Origin-Resource-Policy: cross-origin`, `Strict-Transport-Security`, `Content-Security-Policy`), `X-RateLimit-Limit: 120`, dan **tanpa `X-Powered-By`**.
   - `CORS` dengan `Origin: https://evil.example`: ditolak (tanpa `Access-Control-Allow-Origin`).
   - `CORS` dengan `Origin: http://localhost:5173`: diizinkan (`Access-Control-Allow-Origin: http://localhost:5173`, `Access-Control-Allow-Credentials: true`).
   - Body limit `3mb`: payload JSON ~200KB ke `POST /api/v1/admin/auth/login` lolos body parser (`HTTP 400` validasi Zod, bukan `413 Payload Too Large`).
   - Rate limit `POST /api/v1/admin/auth/login`: 10 request pertama diproses (`400`/`401`), request ke-11 dan ke-12 langsung mengembalikan **`HTTP 429`**.

---

## 4. Checklist SOP & Batasan

- [x] Live Registry Ping dijalankan sebelum `npm install` (`helmet@8.3.0`, `@nestjs/throttler@6.8.0`).
- [x] Hanya file dalam ruang lingkup `Fix-2` yang diubah (0 perubahan di `frontend/*` maupun migrasi DB).
- [x] Tidak ada nilai `.env` (secret/password) yang dicetak ke laporan atau `CHANGELOG.md`.
- [x] Server smoke test sementara pada port `3199` sudah dimatikan via `trap EXIT`.
