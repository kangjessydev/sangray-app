# Laporan Eksekusi `Fix-1` (`role-database`) — Fondasi Database, Rantai Migrasi Drizzle, Constraint, Kuota & Index

- **Tanggal:** 2026-11-24
- **Peran:** `role-database`
- **Fase:** `Fix-1` (Gelombang P0 — Database Hardening)
- **Status:** **SELESAI & TERVERIFIKASI**
- **Protokol Zero Data Loss:** **PATUH 100%** (tanpa `DROP TABLE`, `TRUNCATE`, atau `DELETE` data pada DB aktif; `admin_users` tetap `2` baris)

---

## 1. Temuan Audit yang Ditutup (`11 Temuan`)

| ID Temuan | Ringkasan Perbaikan di `Fix-1` | Lokasi Bukti |
| :--- | :--- | :--- |
| **`F-C14`** | Sinkronisasi `_journal.json` (`idx: 6` → `0006_fluffy_iron_man`, tambah `idx: 8` → `0008_audit_hardening`) + jaminan idempoten kolom/constraint dari file yatim `0007_promotions_po_courier.sql` di dalam `0008_audit_hardening.sql` | `_journal.json:47-69`, `0008_audit_hardening.sql:4-28` |
| **`F-H03`** | `DROP CONSTRAINT IF EXISTS admin_users_role_check` & penegakan `admin_users_role_ck` untuk `('owner','manager','staff','courier')` | `0008_audit_hardening.sql:30-35` |
| **`F-C06` *(DB)*** | Tambah `promotions.usage_limit`, `promotions.usage_count` (`NOT NULL DEFAULT 0`), `promotions.max_uses_per_customer`, check `promotions_usage_ck`, serta `orders.po_batch_id` (FK `ON DELETE SET NULL` ke `po_batches`) | `0008_audit_hardening.sql:37-67`, `schema.ts:119, 240-242` |
| **`F-H16` *(DB)*** | Tambah check constraint idempoten `po_batches_max_quota_ck` (`max_quota IS NULL OR max_quota > 0`) | `0008_audit_hardening.sql:69-78`, `schema.ts:39` |
| **`F-C11` *(DB)*** | Tambah partial unique index `payments_order_paid_uq ON payments (order_id) WHERE status = 'paid'` | `0008_audit_hardening.sql:80-83`, `schema.ts:183` |
| **`F-H12` *(DB)*** | Tambah `orders.payment_expires_at TIMESTAMPTZ` + partial index `orders_payment_expires_idx` (`WHERE status = 'awaiting_payment' AND payment_expires_at IS NOT NULL`) | `0008_audit_hardening.sql:85-90`, `schema.ts:118, 138` |
| **`F-M14`** | Tambah composite primary key idempoten `banner_products_pkey (banner_id, product_id)` dan `banner_promotions_pkey (banner_id, promotion_id)` | `0008_audit_hardening.sql:92-112`, `schema.ts:346, 357` |
| **`F-M15`** | Tambah index FK & filter panas (`orders_status_created_desc_idx`, `orders_po_batch_idx`, `orders_payment_method_idx`, `order_items_order_idx`/`product_idx`/`variant_idx`, `order_item_addons_addon_option_idx`, `order_discounts_promotion_idx`, `order_status_histories_order_created_idx`, `payments_order_idx`, `deliveries_courier_idx`, `promotions_po_batch_idx`, `promotions_active_window_idx`, `products_category_active_idx`, `product_variants_product_idx`, `product_addon_groups_product_idx`, `product_addon_options_group_idx`) | `0008_audit_hardening.sql:114-149`, `schema.ts` |
| **`F-M16` *(DB)*** | Tambah functional unique index `product_variants_product_lower_name_uq ON product_variants (product_id, lower(name))` | `0008_audit_hardening.sql:151-153`, `schema.ts:72` |
| **`F-L07`** | Pertahankan `payment_webhook_events` & `couriers` sebagai *reserved schema* dan dokumentasikan secara resmi di `ADR-012` & `project-map.md` | `docs/decisions.md`, `docs/project-map.md` |
| **`F-L10`** | Tambah guard keras menolak eksekusi `src/database/seed.ts` saat `NODE_ENV=production` sebelum koneksi DB & `TRUNCATE CASCADE` | `src/database/seed.ts:7-20` |

---

## 2. Daftar File Diubah / Dibuat

| File | Aksi | Delta Baris |
| :--- | :--- | :---: |
| [src/database/migrations/meta/_journal.json](file:///home/kangjessy/Documents/projects/sangray-app/src/database/migrations/meta/_journal.json) | Diubah | `+8 / -1` |
| [src/database/migrations/0008_audit_hardening.sql](file:///home/kangjessy/Documents/projects/sangray-app/src/database/migrations/0008_audit_hardening.sql) | Dibuat baru | `+153` |
| [src/database/schema.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/database/schema.ts) | Diubah | `+53 / -7` |
| [src/database/seed.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/database/seed.ts) | Diubah | `+14 / -0` |
| [docs/decisions.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/decisions.md) | Diubah (ADR-012) | `+8 / -0` |
| [docs/project-map.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/project-map.md) | Diubah | `+9 / -3` |
| [CHANGELOG.md](file:///home/kangjessy/Documents/projects/sangray-app/CHANGELOG.md) | Diubah (`[Unreleased]`) | `+5 / -0` |

*(Catatan: 0 file di `src/modules/*` dan `frontend/*` diubah — patuh 100% Phase-Gating.)*

---

## 3. Bukti Verifikasi Konkret

### A. Status `drizzle.__drizzle_migrations` & Pra-Pemeriksaan Duplikat Data
- Query `SELECT id, hash, created_at FROM drizzle.__drizzle_migrations ORDER BY id;` → `0 rows` (migrasi sebelumnya dijalankan langsung via `psql`).
- Pengecekan duplikat pra-migrasi sebelum penambahan constraint unik:
  - `banner_products_dup`: `0`
  - `banner_promotions_dup`: `0`
  - `product_variants_lower_dup`: `0`
  - `payments_paid_dup`: `0`
  - `po_batches_bad_quota`: `0`

### B. Eksekusi `0008_audit_hardening.sql` 2x Berturut-Turut (Uji Idempotensi)
- **Run 1:** `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f src/database/migrations/0008_audit_hardening.sql` → **Exit code `0`** (semua kolom, constraint, PK komposit, dan index berhasil dibuat).
- **Run 2:** `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f src/database/migrations/0008_audit_hardening.sql` → **Exit code `0`** (semua `IF NOT EXISTS` / `DO $$ ... END $$` melewati objek yang sudah ada dengan `NOTICE: ... already exists, skipping`, 0 error).

### C. Verifikasi Skema Aktual via `psql`
- **Constraint (`8/8` terpasang, `admin_users_role_check` tidak ada):**
  - `admin_users_role_ck`: `CHECK (role IN ('owner','manager','staff','courier'))`
  - `orders_po_batch_id_po_batches_id_fk`: `FOREIGN KEY (po_batch_id) REFERENCES po_batches(id) ON DELETE SET NULL`
  - `promotions_courier_ck`, `promotions_po_batch_id_po_batches_id_fk`, `promotions_usage_ck`
  - `po_batches_max_quota_ck`: `CHECK (max_quota IS NULL OR max_quota > 0)`
  - `banner_products_pkey (banner_id, product_id)` & `banner_promotions_pkey (banner_id, promotion_id)`
- **Kolom Baru (`8/8` terverifikasi di `information_schema.columns`):**
  - `orders.po_batch_id` (`uuid`, nullable), `orders.payment_expires_at` (`timestamp with time zone`, nullable)
  - `promotions.usage_limit` (`integer`, nullable), `promotions.usage_count` (`integer`, `NOT NULL DEFAULT 0`), `promotions.max_uses_per_customer` (`integer`, nullable), serta `po_batch_id`, `applicable_courier`, `is_auto_apply`.
- **Index (`20/20` terverifikasi di `pg_indexes`):** termasuk `payments_order_paid_uq`, `orders_payment_expires_idx`, `orders_status_created_desc_idx`, `product_variants_product_lower_name_uq`, serta seluruh index FK/filter panas.
- **Zero Data Loss Check:** `SELECT count(*) AS admin_users_count FROM admin_users;` → `2` (identik sebelum & sesudah migrasi).

### D. Verifikasi Rantai `_journal.json`, Build Backend, & Guard `seed.ts`
- Seluruh `9` entri `_journal.json` (`0..8`) terverifikasi ada di `src/database/migrations/*.sql` (`0000_initial` s/d `0008_audit_hardening` → `OK`).
- `npm run build` (`nest build`): **Exit code `0`**, 0 error TypeScript (100% backward-compatible dengan seluruh `src/modules/*`).
- Uji guard `seed.ts`: `NODE_ENV=production node dist/database/seed.js` → mencetak pesan fatal & berhenti dengan **`EXIT_CODE=1`** sebelum menyentuh PostgreSQL.

---

## 4. Catatan untuk Fase Berikutnya (`Fix-2` s/d `Fix-8` — `role-backend`)
- Nama kolom status pada tabel `orders` adalah `status` (bukan `order_status`), tabel riwayat status adalah `order_status_histories`, dan FK pada `product_addon_options` adalah `group_id`. Semua index di `0008_audit_hardening.sql` telah disesuaikan dengan nama aktual tersebut.
- Kolom siap pakai untuk `Fix-5` & `Fix-6`: `promotions.usageLimit`/`usageCount`/`maxUsesPerCustomer`, `orders.poBatchId`, `orders.paymentExpiresAt`, serta unique index `payments_order_paid_uq` (error PostgreSQL `23505` bila terjadi race condition double-confirm pembayaran).
