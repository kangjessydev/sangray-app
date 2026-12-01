# Handoff 004: inspektur & database → backend (Fondasi Backend NestJS & Perbaikan Runtime)

- **Dari:** role-inspektur & role-database   **Untuk:** role-backend
- **Tanggal:** 2026-11-11
- **Status:** done
- **Prioritas:** tinggi
- **Prasyarat:** Handoff 003 selesai (SUDAH SELESAI — 25 tabel PostgreSQL & Drizzle schema sinkron)

## Masalah / Kebutuhan
Berdasarkan hasil audit `docs/reports/2026-11-11-inspektur-audit-blueprint.md` dan penyelesaian skema oleh `role-database`:
1. NestJS aplikasi crash saat startup karena `ValidationPipe` bawaan mencari `class-validator` yang tidak terpasang.
2. Script `start:prod` gagal karena path output tsconfig (`dist/src/main.js` vs `dist/main.js`).
3. Script `lint` gagal karena `eslint` belum terpasang.
4. Serialisasi `BigInt` (`mode: 'bigint'` di Drizzle) akan melempar `TypeError: Do not know how to serialize a BigInt` jika dikembalikan sebagai JSON tanpa Global Interceptor.
5. `DatabaseModule` belum dibuat dan belum di-import ke `AppModule`.

## Kontrak & Koneksi Database Siap Pakai
- Kontrak skema lengkap: `docs/contract/database-schema.md` (25 tabel).
- Database lokal PostgreSQL `cafe_ordering` sudah aktif dan terisi skema awal (`0000_initial.sql`).
- File `.env` lokal sudah siap digunakan oleh `ConfigModule` dan pool `pg`.

## Tindakan yang Disarankan
1. **Perbaikan Validasi & Error Handling:** Buat `ZodValidationPipe` di `src/common/pipes/` dan global exception filter dengan format respons konsisten, lalu pasang di `src/main.ts` menggantikan `ValidationPipe` bawaan.
2. **Serialisasi BigInt:** Buat `BigIntSerializerInterceptor` di `src/common/interceptors/` untuk mengonversi nilai `bigint` menjadi string desimal sebelum output JSON.
3. **Konfigurasi Build & Scripts:**
   - Atur `tsconfig.json` (mis. pisahkan `tsconfig.build.json` atau `rootDir: "./src"`) agar `node dist/main.js` berjalan lancar.
   - Pasang/konfigurasi ESLint agar `npm run lint` berjalan bersih.
4. **Modul Database:** Buat `DatabaseModule` (`src/database/database.module.ts`) dengan provider koneksi pool PostgreSQL (`pg`) dan client Drizzle ORM (`drizzle(pool, { schema })`), lalu import ke `AppModule` beserta shutdown hook (`pool.end()`).
5. **Konfigurasi Environment & Health Check:**
   - Validasi environment variables (`DATABASE_URL`, `PORT`, `NODE_ENV`, `APP_TIMEZONE`) menggunakan Zod saat bootstrap.
   - Tambahkan endpoint `GET /api/v1/health` (termasuk ping `SELECT 1` ke PostgreSQL).
   - Konfigurasi CORS dan structured logging.

## Di luar cakupan
- Implementasi fitur modul bisnis (Catalog, Orders, Checkout) yang masuk ke Fase 3.

## Kriteria Selesai
- `npm run build` dan `npm run lint` sukses (exit code 0).
- `npm run start:prod` berhasil boot tanpa crash.
- Endpoint `GET /api/v1/health` mengembalikan status `200 OK` beserta status koneksi database.
- Tes respon dengan nilai `bigint` berhasil diserialisasi sebagai string JSON tanpa error.

## Disetujui User
menunggu
