# Laporan: role-database — Skema Notifikasi In-App & Web Push VAPID (Fase 2A ADR-014)

- **Tanggal:** 2026-11-25   **Brief/handoff terkait:** [decisions.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/decisions.md) (**ADR-014**)
- **Mode:** normal (*Zero Data Loss Forward Migration*)

## Ringkasan
Merancang dan menerapkan migrasi maju aditif & idempoten `0011_adr014_notifications_push.sql` yang menambahkan 2 tabel baru (`notifications` dan `push_subscriptions`) untuk mendukung sistem notifikasi In-App 2-tab Alfagift (**Promo** & **Info** + transaksi Admin/Kurir) serta Web Push PWA mandiri berbasis VAPID.

## Yang dikerjakan & Bukti
1. **Migrasi SQL Idempoten:** [0011_adr014_notifications_push.sql](file:///home/kangjessy/Documents/projects/sangray-app/src/database/migrations/0011_adr014_notifications_push.sql) & registrasi `idx: 11` di [_journal.json](file:///home/kangjessy/Documents/projects/sangray-app/src/database/migrations/meta/_journal.json).
2. **Sinkronisasi Schema Drizzle:** [schema.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/database/schema.ts#L451-L503) (`+53` baris).
3. **Eksekusi & Bukti Idempoten (2x run berturut-turut):**
   - `RUN 1 OK`
   - `RUN 2 OK (IDEMPOTENT)`
   - `STATS: { orders_cnt: '63', notif_cnt: '0', push_cnt: '0', idx_cnt: '12' }` (*zero data loss*, seluruh 12 indeks termasuk PK & FK B-Tree terbentuk).
4. **Verifikasi Build & Lint Backend:** `npm run lint && npm run build` selesai dengan exit code `0`.
5. **Sinkronisasi Kontrak & Peta Proyek:** [database-schema.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/contract/database-schema.md) (total `33` tabel), [project-map.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/project-map.md), dan `CHANGELOG.md`.

## Checklist SOP
- [x] Migrasi maju murni aditif & idempoten (`IF NOT EXISTS`), tanpa `DROP`/`TRUNCATE`.
- [x] Seluruh kolom FK (`order_id`, `promotion_id`, `banner_id`, `created_by_admin_id`, `admin_user_id`) memiliki B-Tree index.
- [x] Seluruh timestamp menggunakan `TIMESTAMPTZ`.
- [x] Kontrak skema dan peta proyek diperbarui di sesi yang sama.

## Handoff yang dibuat
- [104-database-to-backend-adr014-notifications-push.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/104-database-to-backend-adr014-notifications-push.md) (`open`)

## Rangkuman sesi
Fase 2A ADR-014 (`role-database`) selesai terverifikasi (*idempotent*, *zero data loss*, backend lint/build hijau). Siap dilanjutkan oleh `role-backend` di Fase 2B.
