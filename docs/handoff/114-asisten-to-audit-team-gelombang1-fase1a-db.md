# Brief: Audit Mendalam Gelombang 1 — Fase 1A (Database Schema, Migrasi, Koneksi & Seed)

- **Untuk:** `role-inspektur`, `role-bug-hunter`, `role-security`, `role-research`
- **Dari:** `role-asisten`
- **Tanggal:** `2026-11-30`
- **Disetujui user:** ya
- **Status:** `done` (laporan audit Fase 1A diterbitkan di `docs/reports/2026-11-30-gelombang1-fase1a-db-audit.md`; menunggu keputusan user sebelum menerbitkan tiket perbaikan ke `role-database` / `role-backend`)

## Tujuan
Melakukan audit menyeluruh (Mode Audit-Only / READ-ONLY) terhadap lapisan skema database, migrasi SQL, koneksi pool, seeder, dan sinkronisasi kontrak/penamaan sebagai Fase 1A dari Gelombang 1 sebelum masuk ke audit modul `orders` (Fase 1B) serta `payments` & `promotions` (Fase 1C).

## Konteks
- Rujukan utama: `docs/project-brief.md` (profil risiko **ketat**), `docs/conventions.md`, `docs/decisions.md`, `docs/contract/database-schema.md`, `docs/glossary.md`, dan `docs/project-map.md`.
- Baseline sebelum audit: `npm run lint` (`tsc --noEmit`) & `nest build` = 0 error; `npm test` = `160` tes (`99 pass`, `2 fail`, `59 cancelled`); `npm run db:check` = `EXIT=0`.

## Yang diminta (Pembagian Wewenang Tegas per Peran)
1. **`role-inspektur` (READ-ONLY):**
   - Audit sinkronisasi `src/database/schema.ts` vs `src/database/migrations/0000`–`0012` vs `meta/_journal.json` vs `docs/contract/database-schema.md` vs `docs/glossary.md`.
   - Susun Matriks Sinkronisasi 33 Tabel (`schema.ts` vs Migrations vs Contract vs pemakaian di `src/`).
   - Identifikasi file migrasi yatim, kolom/tabel mati, inkonsistensi penamaan (sisa `V2`/hardcode merek), dan index redundan.
2. **`role-bug-hunter` (READ-ONLY):**
   - Berburu bug nyata, jebakan *race condition* / *concurrency* (TOCTOU, kuota promo, `max_uses_per_customer`, multi-pending/partial-refund payment), *FK cascades* berbahaya (`ON DELETE SET NULL` pada data transaksi), celah `CHECK`/`EXCLUDE` constraint, *fresh VPS deploy* vs upgrade DB eksisting, dan bug runtime `pg.Pool` / timezone.
   - Wajib menyertakan bukti `file:baris` dan skenario reproduksi langkah demi langkah.
3. **`role-security` (READ-ONLY):**
   - Audit keamanan DB sesuai profil risiko **ketat**: guard `seed.ts`, dump DB di workspace vs `.gitignore`, penegakan TLS/SSL & timeout koneksi PostgreSQL, least-privilege role DB, kebocoran kredensial CLI, guardrails moneter & kuota promo (defense-in-depth), PII & retensi token/URL, serta validasi `AUTH_SECRET`.
4. **`role-research` (READ-ONLY):**
   - Verifikasi standar resmi via Context7 (`/drizzle-team/drizzle-orm-docs`) dan dokumentasi resmi PostgreSQL (`postgresql.org`) per `2026-11-30` untuk perilaku `drizzle-kit check`, `check()`, partial `uniqueIndex().where()`, `onDelete: 'restrict'`, dan kontrol konkurensi MVCC (`FOR UPDATE`, `ON CONFLICT`).

## Di luar cakupan
- **DILARANG** mengubah satu baris kode pun di `src/`, `frontend/`, migrasi SQL, `.gitignore`, atau `backups/`.
- Audit mendalam `orders.repository.ts`, `orders.module.ts`, `payments.module.ts`, `promotions.service.ts`, dan `promotions.helper.ts` dilaksanakan pada **Fase 1B** dan **Fase 1C** setelah hasil Fase 1A didiskusikan dengan user.

## Kriteria selesai
- Laporan gabungan terverifikasi tersimpan di `docs/reports/2026-11-30-gelombang1-fase1a-db-audit.md` dengan bukti `file:baris`, Matriks 33 Tabel, sitasi riset bertanggal, dan opsi keputusan untuk user.
- Tidak ada berkas kode aplikasi (`src/`, `frontend/`) yang dimodifikasi.

## Pertanyaan terbuka
- Menunggu keputusan user pada 5 poin di akhir laporan `docs/reports/2026-11-30-gelombang1-fase1a-db-audit.md` (urutan eksekusi perbaikan P0 vs lanjut audit Fase 1B/1C, nasib tabel legacy `delivery_zones`/`delivery_pricing_rules`, kebijakan pengembalian kuota promo saat batal/expired, strategi Drizzle snapshot/migrasi, dan kebijakan `ON DELETE RESTRICT` pada `po_batches` & master data).
