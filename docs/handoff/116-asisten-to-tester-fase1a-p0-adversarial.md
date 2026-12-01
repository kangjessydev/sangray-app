# Brief: Uji Adversarial & Falsifiability 4 Blocker P0 Gelombang 1 — Fase 1A

- **Untuk:** `role-tester`
- **Dari:** `role-asisten`
- **Tanggal:** `2026-11-30`
- **Disetujui user:** ya
- **Status:** `done` (hasil uji adversarial dicatat di `docs/reports/2026-11-30-tester-fase1a-p0-adversarial.md`)

## Tujuan
Menjalankan audit pengujian adversarial (`Mode B`) terhadap perbaikan 4 Blocker `P0` Fase 1A (`0013` bootstrap `payment_methods` & `OrdersRepository.onModuleInit`, batas `varchar(40)` lintas DB & DTO, guard *fail-closed* `seed.ts`, dan aturan `.gitignore`) untuk memastikan tidak ada celah logika/sintaks tersisa sebelum masuk ke perbaikan `P1` Fase 1A.

## Konteks
- Perbaikan P0 terkait: `docs/handoff/115-asisten-to-database-and-backend-fase1a-p0-fixes.md`.
- Laporan audit asal: `docs/reports/2026-11-30-gelombang1-fase1a-db-audit.md`.
- Prinsip wajib: gunakan *Independent Oracle* (nilai literal), isolasi DB (`CREATE TEMP TABLE` tanpa memodifikasi `public.*`), dan biarkan kegagalan `RED` apa adanya bila ditemukan celah pada kode produksi.

## Yang diminta
- Buat `src/database/fase1a-p0-adversarial.spec.ts` yang menguji 4 kelompok kasus adversarial + lintas-DTO.
- Jalankan `npm run build && node --test dist/database/fase1a-p0-adversarial.spec.js`.
- Terbitkan laporan lengkap ke `docs/reports/2026-11-30-tester-fase1a-p0-adversarial.md` beserta output terminal verbatim.

## Di luar cakupan
- **DILARANG** mengubah kode produksi (`src/` non-spec, migrasi SQL, `.gitignore`) atau melonggarkan assertion bila ditemukan kegagalan `RED`.

## Kriteria selesai
- Suite `src/database/fase1a-p0-adversarial.spec.ts` terkompilasi dan tereksekusi nyata, serta laporan `docs/reports/2026-11-30-tester-fase1a-p0-adversarial.md` memuat bukti verbatim hasil `PASS`/`RED`.
