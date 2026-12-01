# Laporan: role-database — Penambahan 3 B-Tree Index pada Foreign Key (`0001_add_fk_indexes.sql`)

- **Tanggal:** 2026-11-11
- **Brief/handoff terkait:** `docs/handoff/006-inspektur-to-database-fk-indexes.md` (status: done)
- **Mode:** normal

## Ringkasan
Tiga B-Tree index pada kolom Foreign Key yang terdeteksi belum terindeks oleh `role-inspektur` telah ditambahkan ke `src/database/schema.ts`, digenerate sebagai migrasi maju idempoten `src/database/migrations/0001_add_fk_indexes.sql`, dan diterapkan ke database PostgreSQL lokal `cafe_ordering`.

## Yang dikerjakan
1. **Pembaruan [`src/database/schema.ts`](file:///home/kangjessy/Documents/projects/sangray-app/src/database/schema.ts):**
   - Baris 43: `index('product_addon_groups_product_idx').on(t.productId)`
   - Baris 50: `index('product_addon_options_group_idx').on(t.groupId)`
   - Baris 91: `index('order_item_addons_order_item_idx').on(t.orderItemId)`
2. **Pembuatan & Penerapan Migrasi Maju [`src/database/migrations/0001_add_fk_indexes.sql`](file:///home/kangjessy/Documents/projects/sangray-app/src/database/migrations/0001_add_fk_indexes.sql):**
   - Menggunakan klausa idempoten `CREATE INDEX IF NOT EXISTS`.
   - Bukti `pg_indexes`:
     ```text
           tablename       |            indexname             |                                               indexdef                                                
     -----------------------+----------------------------------+-------------------------------------------------------------------------------------------------------
      order_item_addons     | order_item_addons_order_item_idx | CREATE INDEX order_item_addons_order_item_idx ON public.order_item_addons USING btree (order_item_id)
      product_addon_groups  | product_addon_groups_product_idx | CREATE INDEX product_addon_groups_product_idx ON public.product_addon_groups USING btree (product_id)
      product_addon_options | product_addon_options_group_idx  | CREATE INDEX product_addon_options_group_idx ON public.product_addon_options USING btree (group_id)
     ```
   - Bukti `npx drizzle-kit check`: `Everything's fine 🐶🔥`
   - Bukti `npm test`: `pass 6, fail 0`.

## Checklist SOP (peran penulis kode)
- [x] Zero Data Loss: Migrasi maju non-destruktif (`CREATE INDEX IF NOT EXISTS`), tidak menyentuh `0000_initial.sql`.
- [x] Kewajiban Indexing FK: Seluruh FK terkait kini memiliki B-Tree index.
- [x] Sinkronisasi Kontrak: `docs/contract/database-schema.md` diperbarui.

## Perubahan
- File diubah/baru:
  - `src/database/schema.ts` (+3/-3 baris)
  - `src/database/migrations/0001_add_fk_indexes.sql` (baru, 3 baris)
  - `src/database/migrations/meta/0001_snapshot.json` & `_journal.json`
  - `docs/contract/database-schema.md` (+3 baris)
  - `docs/handoff/006-inspektur-to-database-fk-indexes.md` (`done`)
  - `CHANGELOG.md`

## Belum terverifikasi
- Modul Auth Admin & Operations (Handoff 007 — dijadwalkan untuk `role-backend`).

## Log Penyimpangan
| Langkah/pertanyaan tambahan | Alasan | Disetujui user? |
|---|---|---|
| Tidak ada penyimpangan | - | - |

## Handoff yang dibuat
- Handoff `006` selesai (`done`). Tiket aktif berikutnya adalah [007-inspektur-to-backend-auth-operations.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/007-inspektur-to-backend-auth-operations.md) untuk `role-backend`.

## Rangkuman sesi
Seluruh index Foreign Key telah aktif di PostgreSQL lokal dan lulus seluruh pengujian otomatis.
