# Handoff 003: inspektur → database (Perbaikan Sinkronisasi Skema Drizzle & SQL)

- **Dari:** role-inspektur   **Untuk:** role-database
- **Tanggal:** 2026-11-11
- **Status:** done
- **Prioritas:** tinggi

## Masalah / Kebutuhan
Berdasarkan hasil audit `docs/reports/2026-11-11-inspektur-audit-blueprint.md`, ditemukan ketidaksinkronan antara `src/database/schema.ts` dengan migrasi SQL `src/database/migrations/0000_initial.sql`. Drizzle schema kehilangan indeks parsial unik dan beberapa check constraints penting.

## Bukti
- `src/database/schema.ts:159` telah ditambahkan `uniqueIndex('pickup_slot_rules_one_active_uq').on(t.isActive).where(sql`${t.isActive}`)`.
- `src/database/schema.ts:181` telah ditambahkan `index('idempotency_keys_expires_idx').on(t.expiresAt)`.
- Check constraints jarak pada `orders` (`orders_distances_ck`), `max_distance_m` pada `delivery_pricing_rules`, serta `maximum_discount` & `maximum_delivery_subsidy` pada `promotions` telah disinkronkan di `src/database/schema.ts`.
- Migrasi `0000_initial.sql` berhasil diterapkan ke database PostgreSQL lokal `cafe_ordering` (25 tabel + ekstensi `btree_gist` & `pgcrypto`).
- Metadata baseline Drizzle Kit (`src/database/migrations/meta/_journal.json` & `0000_snapshot.json`) telah diinisialisasi (`npx drizzle-kit check` -> `Everything's fine`).

## Kriteria Selesai
- `src/database/schema.ts` mencerminkan 100% indeks dan constraints dari `0000_initial.sql`. (Selesai)
- Kontrak `docs/contract/database-schema.md` telah dibuat. (Selesai)
- Migrasi awal berhasil diaplikasikan ke database PostgreSQL lokal tanpa error. (Selesai)

## Disetujui User
ya (2026-11-11)
