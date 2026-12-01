# Laporan: role-backend — Fase 2A: Modul Database, Validasi Env, & Infrastruktur HTTP

- **Tanggal:** 2026-11-11
- **Brief/handoff terkait:** `docs/handoff/004-inspektur-to-backend-foundation.md` (Fase 2A selesai, lanjut Fase 2B)
- **Mode:** normal

## Ringkasan
Fase 2A telah diselesaikan sesuai batas Phase-Gating (maksimal 3 berkas kode). Path output TypeScript (`tsconfig.json`) telah diperbaiki sehingga `dist/main.js` berada tepat di root folder `dist/`. Modul koneksi PostgreSQL + Drizzle ORM (`DatabaseModule`) beserta validasi `.env` berbasis Zod telah dibuat di `src/database/database.module.ts`. Infrastruktur HTTP (`ZodValidationPipe`, `BigIntSerializerInterceptor`, dan `GlobalExceptionFilter`) telah dibuat di `src/common/http.common.ts`.

## Yang dikerjakan
1. **Perbaikan [`tsconfig.json`](file:///home/kangjessy/Documents/projects/sangray-app/tsconfig.json):**
   - Menambahkan `"rootDir": "./src"`, `"include": ["src/**/*"]`, dan `"exclude": ["node_modules", "dist", "drizzle.config.ts"]`.
   - Bukti: `rm -rf dist && npm run build && ls -la dist` menghasilkan `dist/main.js`, `dist/common/`, dan `dist/database/` dengan exit code 0.
2. **Pembuatan [`src/database/database.module.ts`](file:///home/kangjessy/Documents/projects/sangray-app/src/database/database.module.ts) (68 baris):**
   - Validasi `.env` menggunakan `envSchema` (Zod) melalui fungsi `validateEnv()`.
   - Provider global `PG_POOL` (`pg.Pool`) dan `DRIZZLE_DB` (`drizzle(pool, { schema })`).
   - Lifecycle hook `onModuleDestroy()` untuk menutup koneksi pool dengan aman (`pool.end()`).
3. **Pembuatan [`src/common/http.common.ts`](file:///home/kangjessy/Documents/projects/sangray-app/src/common/http.common.ts) (106 baris):**
   - `ZodValidationPipe`: Pipe validasi payload berbasis skema Zod.
   - `BigIntSerializerInterceptor` & `serializeBigInt`: Konversi rekursif `bigint` menjadi string desimal agar `JSON.stringify` tidak melempar `TypeError`.
   - `GlobalExceptionFilter`: Penyeragaman amplop error JSON tanpa membocorkan stack trace / SQL internal ke publik.

## Checklist SOP (peran penulis kode)
- [x] Phase-Gating dipatuhi: Hanya menyentuh 3 berkas kode (`tsconfig.json`, `database.module.ts`, `http.common.ts`), total ~178 baris.
- [x] Uang BIGINT: `serializeBigInt` mengonversi `bigint` ke string tanpa konversi ke float/number.
- [x] Keamanan rahasia: Kredensial database diambil dari `ConfigService` dan divalidasi dengan Zod.

## Perubahan
- File diubah:
  - `tsconfig.json` (+4/-1 baris)
- File baru:
  - `src/database/database.module.ts` (+68 baris)
  - `src/common/http.common.ts` (+106 baris)

## Belum terverifikasi
- Integrasi ke `AppModule`, `main.ts`, serta pengujian runtime `GET /api/v1/health` (akan dieksekusi pada Fase 2B).

## Log Penyimpangan
| Langkah/pertanyaan tambahan | Alasan | Disetujui user? |
|---|---|---|
| Pemecahan Fase 2 menjadi Fase 2A dan 2B | Mematuhi aturan Context Guard (<= 3 file per sesi) | Ya |

## Handoff yang dibuat
- Melanjutkan `docs/handoff/004-inspektur-to-backend-foundation.md` ke Fase 2B.

## Rangkuman sesi
Fase 2A selesai dan kompilasi `npm run build` terverifikasi bersih. Siap masuk ke Fase 2B.
