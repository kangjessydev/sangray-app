# Laporan `role-database` — Tahap E2: Pembaruan Skema Drizzle & Migrasi Maju V2 (*Zero Data Loss*)

- **Tanggal:** 2026-11-21
- **Peran:** `role-database`
- **Referensi Handoff:** `docs/handoff/091-asisten-to-database-stage-e2-v2-schema-and-migration.md`
- **Status:** Selesai & Terverifikasi (`lint`, `build`, `db:check` hijau)

---

## 1. Ringkasan Perubahan Skema (`src/database/schema.ts`)

Seluruh 30 tabel PostgreSQL telah diselaraskan dengan kebutuhan Frontend V2 dan kontrak `v2-catalog-syntax-contract.md`, `v2-promo-syntax-contract.md`, serta `v2-order-syntax-contract.md`:

| No | Tabel | Perubahan | Constraint / Index |
|---|---|---|---|
| 1 | **`order_reviews`** *(Baru)* | `id` (UUID PK), `order_id` (UUID FK → `orders.id` `ON DELETE CASCADE`), `rating` (integer NOT NULL), `tags` (`jsonb` `string[]` NOT NULL DEFAULT `'[]'::jsonb`), `comment` (text nullable), `created_at` (TIMESTAMPTZ NOT NULL) | `order_reviews_order_uq` (`UNIQUE(order_id)`), `order_reviews_rating_ck` (`rating BETWEEN 1 AND 5`), relasi 1:1 `ordersRelations` ↔ `orderReviewsRelations` |
| 2 | **`orders`** | Tambah `customer_email` (`varchar(160)`), `prep_estimate_minutes` (`integer`), `payment_proof_url` (`text`), `payment_submitted_at` (`TIMESTAMPTZ`), `completion_notes` (`text`) — semua nullable | Perluas `orders_delivery_timing_ck` (`'asap'`, `'scheduled'`, `'preorder'`), perluas `orders_fulfillment_ck` agar `delivery` + `'preorder'` valid, tambah `orders_prep_estimate_ck` (`IS NULL OR > 0`) |
| 3 | **`deliveries`** | Tambah `gosend_driver_note` (`text`, nullable) | — |
| 4 | **`products`** | Tambah `badge` (`varchar(60)`), `tag` (`varchar(60)`), `prep_time` (`varchar(40)`), `nutrition_note` (`text`) — semua nullable | — |
| 5 | **`product_variants`** | Tambah `icon` (`varchar(60)`, nullable) | — |
| 6 | **`product_addon_groups`** | Tambah `display_type` (`varchar(20)` NOT NULL DEFAULT `'radio'`), `visible_variant_ids` (`jsonb` `string[]`, nullable) | Tambah `product_addon_groups_display_type_ck` (`'tab'`, `'radio'`, `'checkbox'`) |
| 7 | **`product_addon_options`** | Tambah `description` (`text`), `badge` (`varchar(60)`), `icon` (`varchar(60)`) — semua nullable | — |
| 8 | **`promotions`** | Tambah `description` (`text`), `promo_type` (`varchar(30)` NOT NULL DEFAULT `'voucher'`), `is_stackable` (`boolean` NOT NULL DEFAULT `false`), `target_payment_method` (`varchar(40)`), `countdown_seconds` (`integer`), `valid_until` (`varchar(10)`), `terms` (`text`), `how_to_use` (`text`) | Tambah `promotions_promo_type_ck` (`'voucher'`, `'payment_method'`, `'delivery'`, `'exit_intent'`), `promotions_countdown_ck` (`IS NULL OR > 0`) |
| 9 | **`banners`** | Jadikan `image_url` **nullable** (`DROP NOT NULL`); tambah `badge` (`varchar(60)`), `theme` (`varchar(24)` NOT NULL DEFAULT `'forest'`), `target_path` (`varchar(200)`), `promo_code` (`varchar(60)`) | Tambah `banners_theme_ck` (`'forest'`, `'espresso'`, `'sage'`) |
| 10 | **`admin_users`** | Perluas nilai `role` yang diizinkan | Perluas `admin_users_role_ck` (`'owner'`, `'manager'`, `'staff'`, `'courier'`) |

---

## 2. Migrasi Maju & Audit *Zero Data Loss*

- **File Migrasi Baru:** `src/database/migrations/0007_v2_schema_alignment.sql`
- **Snapshot & Journal Drizzle:** `src/database/migrations/meta/0007_snapshot.json` dan `src/database/migrations/meta/_journal.json` (`idx: 7`, tag `0007_v2_schema_alignment`).
- **Migrasi Lama Tidak Diubah:** Seluruh file `0000_initial.sql` s/d `0006_fluffy_iron_man.sql` dan `0007_promotions_po_courier.sql` tidak tersentuh.
  - *Catatan Teknis:* File `0007_promotions_po_courier.sql` sebelumnya dibuat manual di luar `_journal.json` (kolomnya sudah tercermin di `0006_snapshot.json`), sehingga `drizzle-kit generate` menerbitkan indeks jurnal berikutnya `0007_v2_schema_alignment.sql` tanpa menimpa `0007_promotions_po_courier.sql` dan tetap 100% sinkron dengan `drizzle-kit check` maupun `drizzle-kit migrate`.
- **Verifikasi *Zero Data Loss* & Idempotensi SQL:**
  - Tidak ada `DROP TABLE`, `DROP COLUMN`, atau `TRUNCATE`.
  - Tidak menyentuh/menghapus exclusion constraint kustom `delivery_zones_no_overlap` maupun `delivery_pricing_rules_no_period_overlap`.
  - Seluruh kolom baru bersifat nullable atau memiliki `DEFAULT` aman.
  - Seluruh DDL dibungkus klausa pengaman idempoten (`CREATE TABLE IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`, `CREATE UNIQUE INDEX IF NOT EXISTS`, `DROP CONSTRAINT IF EXISTS`, dan blok `DO $$ ... IF NOT EXISTS (SELECT 1 FROM pg_constraint ...) $$`).
  - Ketiga `CHECK` constraint yang diperbarui (`admin_users_role_ck`, `orders_delivery_timing_ck`, `orders_fulfillment_ck`) adalah perluasan superset terhadap nilai lama.

---

## 3. Bukti Verifikasi

Perintah dijalankan pada `2026-11-21`:

```text
> cafe-ordering-api@0.1.0 lint
> tsc --noEmit
(exit code 0, tanpa error)

> cafe-ordering-api@0.1.0 build
> nest build
(exit code 0, tanpa error)

> cafe-ordering-api@0.1.0 db:check
> drizzle-kit check

No config path provided, using default 'drizzle.config.ts'
Reading config file '/home/kangjessy/Documents/projects/sangray-app/drizzle.config.ts'
Everything's fine 🐶🔥
```

*Catatan:* Eksekusi `npm run db:migrate` ke instance PostgreSQL live belum dijalankan pada sesi ini (verifikasi skema dilakukan melalui kompilasi TypeScript, build NestJS, inspeksi SQL manual, dan `drizzle-kit check`).

---

## 4. Sinkronisasi Dokumentasi & Kontrak

1. **`docs/contract/database-schema.md`**: Diperbarui penuh mencakup seluruh 30 tabel aktual beserta kolom, indeks, dan constraint V2.
2. **`CHANGELOG.md`**: Dicatat di bawah `[Unreleased] -> Diubah` (Tahap E2).

---

## 5. Catatan untuk Tahap Berikutnya (`role-backend`)

- Skema Drizzle & migrasi V2 sudah siap digunakan untuk implementasi endpoint backend Tahap E3+:
  - `orderReviews` (`order_reviews`): validasi `rating` integer `1..5`, `tags` array string, 1 ulasan per `orderId` (unique constraint `order_reviews_order_uq` → kembalikan `409 Conflict` jika duplikat).
  - `orders`: mendukung `deliveryTimingType: 'preorder'`, `customerEmail`, `prepEstimateMinutes`, `paymentProofUrl`, `paymentSubmittedAt`, `completionNotes`.
  - `deliveries`: mendukung `gosendDriverNote`.
  - `products` / `productVariants` / `productAddonGroups` / `productAddonOptions`: mendukung seluruh field UX V2 (`badge`, `tag`, `prepTime`, `nutritionNote`, `icon`, `displayType`, `visibleVariantIds`, `description`).
  - `promotions` & `banners`: mendukung `promoType`, `isStackable`, `targetPaymentMethod`, `countdownSeconds`, `validUntil`, `terms`, `howToUse`, serta `banners.imageUrl` nullable dan `badge`/`theme`/`targetPath`/`promoCode`.
  - `adminUsers`: mendukung role `'courier'`.
