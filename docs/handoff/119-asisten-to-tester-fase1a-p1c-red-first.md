# Brief: Strict Red-First TDD (`role-tester` Mode A) — Batch P1-C Concurrency, Quota Restore, Legacy Pricing & PO Delete

- **Untuk:** `role-tester`
- **Dari:** `role-asisten`
- **Tanggal:** `2026-11-30`
- **Disetujui user:** ya
- **Status:** `done` (bukti RED terverifikasi & seluruh perbaikan Batch P1-C telah menjadi GREEN)

## Tujuan
Menulis suite pengujian *Strict Red-First TDD* (`Mode A`, ADR-016 #5) untuk Batch P1-C dan membuktikan kegagalan (`RED`) pada celah *race condition* `max_uses_per_customer`, tidak kembalinya `usage_count` saat `cancelled`/`payment_expired`, auto-seed & endpoint mutasi legacy `/admin/pricing/*`, serta penghapusan parsial `PreorderService.deleteBatch()`.

## Konteks
- Temuan target: `[BUG-02]`, `[BUG-06]` / `ADR-016` K3, `[INS-05]` / `ADR-016` K2, dan `[BUG-03]` / `ADR-016` K5 pada `docs/reports/2026-11-30-gelombang1-fase1a-db-audit.md`.

## Yang diminta
- Buat `src/database/backend-concurrency-p1c.spec.ts` menggunakan *Independent Oracle* terhadap PostgreSQL nyata dengan cleanup penuh di `finally`.
- Jalankan `npm run lint && npm run build && node --test dist/database/backend-concurrency-p1c.spec.js` dan tangkap bukti output `RED` verbatim.

## Di luar cakupan
- **DILARANG** mengubah `orders.repository.ts`, `preorder.service.ts`, `pricing.service.ts`, atau `pricing.module.ts` pada tahap ini.

## Kriteria selesai
- `npm run lint && npm run build` lulus (`exit 0`), sedangkan `node --test dist/database/backend-concurrency-p1c.spec.js` gagal (`RED`) pada seluruh target Batch P1-C.
