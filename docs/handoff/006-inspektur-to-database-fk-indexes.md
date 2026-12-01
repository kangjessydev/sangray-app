# Handoff 006: inspektur → database (Penambahan B-Tree Index pada 3 Foreign Key)

- **Dari:** role-inspektur   **Untuk:** role-database
- **Tanggal:** 2026-11-11
- **Status:** done
- **Prioritas:** sedang

## Masalah / Kebutuhan
Berdasarkan audit `docs/reports/2026-11-11-inspektur-audit-catalog-dan-fondasi.md` (mengacu pada *Supabase Postgres Best Practices* di `.agents/references/backend-architecture-best-practices.md`), ditemukan 3 kolom Foreign Key dari blueprint awal yang belum memiliki B-Tree index:
1. `product_addon_groups.product_id` (`src/database/schema.ts:39`)
2. `product_addon_options.group_id` (`src/database/schema.ts:46`)
3. `order_item_addons.order_item_id` (`src/database/schema.ts:87`)

## Bukti
- Query `pg_indexes` menunjukkan `product_addon_groups` dan `product_addon_options` hanya memiliki primary key index (`_pkey`), sedangkan `CatalogRepository.hydrateProducts` (`src/modules/catalog/catalog.repository.ts:127, 139`) melakukan `inArray` pada kedua kolom tersebut.

## Tindakan yang Disarankan
1. Tambahkan ketiga definisi `index(...)` ke dalam `src/database/schema.ts`.
2. Buat migrasi maju (*forward migration* `0001_add_fk_indexes.sql`) tanpa mengubah `0000_initial.sql`, lalu terapkan ke database lokal `cafe_ordering`.
3. Perbarui `docs/contract/database-schema.md`.

## Di luar cakupan
- Mengubah kode backend/service.

## Kriteria Selesai
- Ketiga index terdaftar di `pg_indexes` PostgreSQL lokal dan `npx drizzle-kit check` tetap `Everything's fine`.

## Disetujui User
menunggu
