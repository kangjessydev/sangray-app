# Brief: Perbaikan 4 Blocker P0 Gelombang 1 — Fase 1A (Database & Backend)

- **Untuk:** `role-database`, `role-backend`
- **Dari:** `role-asisten`
- **Tanggal:** `2026-11-30`
- **Disetujui user:** ya
- **Status:** `done`

## Tujuan
Menutup 4 Blocker `P0` hasil audit Fase 1A (`2026-11-30-gelombang1-fase1a-db-audit.md`) secara bertahap (`Batch P0-1` dan `Batch P0-2`) agar bootstrap metode bayar pada fresh deploy, panjang `varchar` lintas tabel/DTO, keamanan `seed.ts`, dan proteksi dump DB di `.gitignore` aman.

## Konteks
- Laporan audit: `docs/reports/2026-11-30-gelombang1-fase1a-db-audit.md` (`[BUG-01]`/`[INS-01]`, `[INS-02]`, `[SEC-01]`, `[SEC-02]`).
- Keputusan arsitektur lanjutan dicatat pada `ADR-016` di `docs/decisions.md`.

## Yang dikerjakan
1. **Batch P0-1 (`role-database`):**
   - `src/database/migrations/0013_fix_p0_payment_bootstrap_and_varchar.sql` + `meta/_journal.json`: bootstrap idempoten `gopay_qris`, `bank_transfer`, `cash`, `cash_pickup` (`ON CONFLICT DO NOTHING`) dan perlebar `deliveries.delivery_type` & `promotions.applicable_courier` menjadi `varchar(40)`.
   - `src/database/schema.ts`: sinkronkan `deliveries.deliveryType` & `promotions.applicableCourier` ke `length: 40`.
   - `src/database/seed.ts`: guard *fail-closed* (allowlist `development`/`test` + cek host lokal), validasi prasyarat sebelum `TRUNCATE`, bungkus transaksi penuh, dan sanitasi log error.
2. **Batch P0-2 (`role-backend` + higiene repo & kontrak):**
   - `src/modules/orders/orders.repository.ts`: ubah `onModuleInit()` menjadi `INSERT ... ON CONFLICT DO NOTHING` lengkap kolom ADR-013.
   - `src/modules/promotions/promotions.dto.ts`: samakan `.max(40)` untuk `applicableCourier` & `targetPaymentMethod`.
   - `.gitignore`: blokir `backups/`, `*.sql`, `*.dump` dengan pengecualian `!src/database/migrations/*.sql` (tanpa menghapus `backups/backup-full-2026-11-21.sql`).
   - Mutakhirkan `docs/contract/database-schema.md`, `docs/decisions.md` (`ADR-016`), dan `CHANGELOG.md`.

## Di luar cakupan
- Paket perbaikan `P1`–`P3` Fase 1A (akan ditangani pada batch berikutnya atau setelah audit Fase 1B/1C sesuai arahan user).
- Menghapus/memindahkan file `backups/backup-full-2026-11-21.sql` (dibiarkan di disk sesuai pilihan user).

## Kriteria selesai
- Migrasi `0013` teruji idempoten 2x di DB lokal.
- `npm run lint && npm run build` exit `0`, unit test terkait lulus, dan `NODE_ENV="" node dist/database/seed.js` ditolak *fail-closed* tanpa menyentuh DB.
