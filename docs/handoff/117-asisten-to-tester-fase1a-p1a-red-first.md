# Brief: Strict Red-First TDD (`role-tester` Mode A) — Batch P1-A Ketahanan Koneksi DB & Keamanan Produksi

- **Untuk:** `role-tester`
- **Dari:** `role-asisten`
- **Tanggal:** `2026-11-30`
- **Disetujui user:** ya
- **Status:** `done` (bukti RED terverifikasi & perbaikan Batch P1-A di `database.module.ts` telah menjadi GREEN)

## Tujuan
Menulis suite pengujian *Strict Red-First TDD* (`Mode A`, ADR-016 #5) untuk Batch P1-A (`src/database/database.module.ts`) dan membuktikan seluruh tes gagal (`RED`) sebelum implementasi ditulis.

## Konteks
- Temuan target: `[BUG-04]`/`[SEC-04]` (pool error listener, timeout, keepAlive, application_name), `[SEC-03]` (validasi URL & penegakan TLS/SSL produksi), dan `[SEC-13]` (penolakan `AUTH_SECRET` placeholder/entropi rendah di produksi) pada `docs/reports/2026-11-30-gelombang1-fase1a-db-audit.md`.
- Referensi teknis terverifikasi (`2026-11-30`): `node-postgres` official docs (`/websites/node-postgres` via Context7).

## Yang diminta
- Buat `src/database/database-hardening.spec.ts` menggunakan *Independent Oracle* (nilai literal) yang menguji `validateEnv` dan factory `PG_POOL` di `DatabaseModule`.
- Jalankan `npm run lint && npm run build && node --test dist/database/database-hardening.spec.js` dan tangkap bukti output `RED` verbatim.

## Di luar cakupan
- **DILARANG** mengubah `src/database/database.module.ts` atau kode produksi apa pun pada tahap ini.

## Kriteria selesai
- `npm run lint && npm run build` lulus (`exit 0`, bebas error TypeScript/import), sedangkan `node --test dist/database/database-hardening.spec.js` gagal (`RED`) pada seluruh perilaku P1-A yang belum diimplementasikan.
