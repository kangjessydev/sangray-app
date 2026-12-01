# Brief: Strict Red-First TDD (`role-tester` Mode A) — Batch P1-D Auth/Courier Schema, Least-Privilege CLI Hygiene & Uji Fresh DB

- **Untuk:** `role-tester`
- **Dari:** `role-asisten`
- **Tanggal:** `2026-11-30`
- **Disetujui user:** ya
- **Status:** `done` (bukti RED terverifikasi & perbaikan Batch P1-D telah menjadi GREEN termasuk uji fresh DB `0000`–`0015`)

## Tujuan
Menulis suite pengujian *Strict Red-First TDD* (`Mode A`, ADR-016 #5) untuk Batch P1-D dan membuktikan kegagalan (`RED`) pada kolom lockout & constraint `admin_users`, FK `couriers.admin_user_id`, higiene argumen CLI `package.json` + template role least-privilege, serta uji migrasi *fresh DB* dari `0000`–`0015`.

## Konteks
- Temuan target: `[SEC-08]`, `[SEC-07]`, dan `ADR-016` K4 pada `docs/reports/2026-11-30-gelombang1-fase1a-db-audit.md`.

## Yang diminta
- Buat `src/database/database-security-p1d.spec.ts` menggunakan *Independent Oracle*.
- Jalankan `npm run lint && npm run build && node --test dist/database/database-security-p1d.spec.js` dan tangkap bukti output `RED` verbatim.

## Di luar cakupan
- **DILARANG** membuat migrasi `0015`, mengubah `src/database/schema.ts`, `package.json`, atau membuat `docs/ops/postgres-least-privilege-roles.sql` pada tahap ini.

## Kriteria selesai
- `npm run lint && npm run build` lulus (`exit 0`), sedangkan `node --test dist/database/database-security-p1d.spec.js` gagal (`RED`) pada seluruh target Batch P1-D.
