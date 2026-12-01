# Brief: Strict Red-First TDD (`role-tester` Mode A) — Batch P1-B Integritas DB, Kuota Promo, Pembayaran & Guardrails

- **Untuk:** `role-tester`
- **Dari:** `role-asisten`
- **Tanggal:** `2026-11-30`
- **Disetujui user:** ya
- **Status:** `done` (bukti RED terverifikasi & perbaikan Batch P1-B di `0014`, `schema.ts`, & penghapusan `0007_promotions_po_courier.sql` telah menjadi GREEN)

## Tujuan
Menulis suite pengujian *Strict Red-First TDD* (`Mode A`, ADR-016 #5) untuk Batch P1-B (lapisan integritas PostgreSQL & higiene migrasi) dan membuktikan seluruh 6 kelompok uji gagal (`RED`) sebelum migrasi `0014`, pembaruan `schema.ts`, dan penghapusan file yatim `0007_promotions_po_courier.sql` dijalankan.

## Konteks
- Temuan target: `[BUG-03]`, `[BUG-05]`, `[BUG-06]`, `[BUG-08]`, `[BUG-09]`, `[SEC-05]`, `[SEC-06]`, serta keputusan `ADR-016` (K4 hapus orphan `0007` & K5 `ON DELETE RESTRICT`).

## Yang diminta
- Buat `src/database/database-integrity-p1b.spec.ts` menggunakan *Independent Oracle* dan transaksi rollback (`BEGIN ... SAVEPOINT ... ROLLBACK`) tanpa mengubah data permanen di DB lokal.
- Jalankan `npm run lint && npm run build && node --test dist/database/database-integrity-p1b.spec.js` dan tangkap bukti output `RED` verbatim.

## Di luar cakupan
- **DILARANG** membuat migrasi `0014`, mengubah `src/database/schema.ts`, atau menghapus `0007_promotions_po_courier.sql` pada tahap ini.

## Kriteria selesai
- `npm run lint && npm run build` lulus (`exit 0`), sedangkan `node --test dist/database/database-integrity-p1b.spec.js` gagal (`RED`) pada seluruh 6 kelompok uji P1-B.
