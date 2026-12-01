# Laporan: role-database — Sinkronisasi Skema Drizzle & Penerapan Migrasi Awal PostgreSQL

- **Tanggal:** 2026-11-11
- **Brief/handoff terkait:** `docs/handoff/003-inspektur-to-database-schema-fixes.md` (status: done)
- **Mode:** normal

## Ringkasan
Seluruh ketidaksinkronan antara `src/database/schema.ts` dan `src/database/migrations/0000_initial.sql` yang ditemukan pada audit Fase 1 telah diperbaiki. Migrasi awal telah diterapkan ke database PostgreSQL lokal (`cafe_ordering`) menghasilkan 25 tabel beserta ekstensi `btree_gist` dan `pgcrypto`. Snapshot baseline Drizzle Kit juga telah diinisialisasi sehingga `drizzle-kit check` dan `drizzle-kit generate` mengenali skema awal tanpa konflik.

## Yang dikerjakan
1. **Sinkronisasi `src/database/schema.ts`:**
   - Baris 74 (`orders`): Menambahkan `check('orders_distances_ck', sql`(${t.straightLineDistanceM} is null or ${t.straightLineDistanceM} >= 0) and (${t.estimatedRoadDistanceM} is null or ${t.estimatedRoadDistanceM} >= 0)`)`.
   - Baris 114 (`deliveryPricingRules`): Menambahkan `and (${t.maxDistanceM} is null or ${t.maxDistanceM} > 0)` pada `delivery_pricing_rules_values_ck`.
   - Baris 137 (`promotions`): Menambahkan `and (${t.maximumDiscount} is null or ${t.maximumDiscount} >= 0) and (${t.maximumDeliverySubsidy} is null or ${t.maximumDeliverySubsidy} >= 0)` pada `promotions_values_ck`.
   - Baris 159 (`pickupSlotRules`): Menambahkan `uniqueIndex('pickup_slot_rules_one_active_uq').on(t.isActive).where(sql`${t.isActive}`)`.
   - Baris 181 (`idempotencyKeys`): Menambahkan `index('idempotency_keys_expires_idx').on(t.expiresAt)`.
2. **Penerapan Migrasi Awal PostgreSQL:**
   - Perintah: `npm run db:apply-initial` (`psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f src/database/migrations/0000_initial.sql`)
   - Bukti output: `25 rows` pada `\dt` (`admin_users` s/d `promotions`) dan ekstensi `btree_gist` `1.7` serta `pgcrypto` `1.3` terpasang.
3. **Inisialisasi Baseline Snapshot Drizzle Kit:**
   - Membentuk `src/database/migrations/meta/_journal.json` dan `0000_snapshot.json` dengan tetap mempertahankan `0000_initial.sql` (yang memuat constraint `EXCLUDE USING gist`).
   - Bukti output `npx drizzle-kit check`: `Everything's fine 🐶🔥`
   - Bukti output `npx drizzle-kit generate`: `No schema changes, nothing to migrate 😴`
4. **Kontrak & Dokumentasi:**
   - Membuat `docs/contract/database-schema.md`.
   - Membuat `docs/project-map.md`.
   - Memperbarui `docs/glossary.md` dan `CHANGELOG.md`.

## Checklist SOP (peran penulis kode)
- [x] Zero Data Loss: Tidak ada operasi destruktif pada data.
- [x] Format Uang & Waktu: `BIGINT` (`mode: 'bigint'`) untuk rupiah, `TIMESTAMPTZ` untuk waktu.
- [x] Kontrak & Peta Proyek: `docs/contract/database-schema.md` dan `docs/project-map.md` diperbarui pada sesi yang sama.

## Perubahan
- File kode diubah:
  - `src/database/schema.ts` (+5/-5 baris pada definisi constraints & indexes)
- File migrasi metadata baru:
  - `src/database/migrations/meta/_journal.json`
  - `src/database/migrations/meta/0000_snapshot.json`
- File dokumen baru/diubah:
  - `docs/contract/database-schema.md` (baru)
  - `docs/project-map.md` (baru)
  - `docs/glossary.md` (diperbarui)
  - `docs/handoff/003-inspektur-to-database-schema-fixes.md` (status: done)
  - `docs/handoff/004-inspektur-to-backend-foundation.md` (prasyarat diperbarui)
  - `CHANGELOG.md` (diperbarui)

## Belum terverifikasi
- Koneksi pool dari aplikasi NestJS (`DatabaseModule`) — akan dikerjakan oleh `role-backend` pada Fase 2 (Handoff 004).

## Log Penyimpangan
| Langkah/pertanyaan tambahan | Alasan | Disetujui user? |
|---|---|---|
| Tidak ada penyimpangan | - | - |

## Handoff yang dibuat
- Memperbarui [004-inspektur-to-backend-foundation.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/004-inspektur-to-backend-foundation.md) (status: `open`, siap dieksekusi oleh `role-backend`).

## Rangkuman sesi
Fase 1 (Database & Sinkronisasi Skema) tuntas dan terverifikasi di PostgreSQL lokal. Siap dilanjutkan ke Fase 2 (Fondasi Backend NestJS).
