---
id: 091-asisten-to-database-stage-e2-v2-schema-and-migration
from: role-asisten
to: role-database
status: open
date: 2026-11-21
---

# Handoff 091: Tahap E2 — Pembaruan Skema Drizzle (`src/database/schema.ts`) & Migrasi Maju V2 (*Zero Data Loss*)

## Konteks
Berdasarkan Audit Gap Tahap E1 (`docs/reports/2026-11-21-inspektur-stage-e1-backend-gap-audit.md`), user telah menyetujui pembaruan skema database dan pembuatan migrasi maju untuk menyelaraskan PostgreSQL + Drizzle ORM dengan seluruh fitur Frontend V2 dan sistem ulasan pelanggan.

## Aturan Wajib (`role-database`)
- **DILARANG** mengedit file migrasi yang sudah ada (`src/database/migrations/0000_*.sql` s/d `0007_*.sql`).
- Buat **migrasi maju** baru (via `drizzle-kit generate` atau file migrasi `0008_*.sql` + journal `_journal.json` jika memakai Drizzle Kit, dan cek SQL hasilnya agar tidak menghapus exclusion constraint kustom!).
- **Zero Data Loss:** Semua kolom baru pada tabel eksisting wajib nullable atau memiliki `DEFAULT` aman.
- Semua kolom wajib tetap mengikuti `docs/conventions.md` (`id` UUID, `created_at`/`updated_at` TIMESTAMPTZ, uang memakai `BIGINT`, FK terindeks).

## Ruang Lingkup Skema (`src/database/schema.ts`)

1. **Tabel Baru `order_reviews`:**
   - `id`: UUID primary key (`defaultRandom()`).
   - `orderId`: UUID `.notNull().unique()` FK → `orders.id` (`onDelete: 'cascade'`) + indeks unik.
   - `rating`: integer `.notNull()` + check constraint `rating BETWEEN 1 AND 5`.
   - `tags`: `jsonb('tags').$type<string[]>().notNull().default([])`.
   - `comment`: `text('comment')` (nullable, opsional).
   - `createdAt`: `timestamp('created_at', { withTimezone: true }).notNull().defaultNow()`.

2. **Pembaruan Tabel `orders`:**
   - Tambahkan kolom:
     - `customerEmail`: `varchar('customer_email', { length: 160 })` (nullable)
     - `prepEstimateMinutes`: `integer('prep_estimate_minutes')` (nullable)
     - `paymentProofUrl`: `text('payment_proof_url')` (nullable)
     - `paymentSubmittedAt`: `timestamp('payment_submitted_at', { withTimezone: true })` (nullable)
     - `completionNotes`: `text('completion_notes')` (nullable)
   - Perbarui check constraint `orders_delivery_timing_ck` agar mencakup `'preorder'` (selain `'asap'`, `'scheduled'`).

3. **Pembaruan Tabel `deliveries`:**
   - Tambahkan kolom `gosendDriverNote`: `text('gosend_driver_note')` (nullable).

4. **Pembaruan Tabel Katalog (`products`, `product_variants`, `product_addon_groups`, `product_addon_options`):**
   - `products`: `badge` (`varchar(60)`), `tag` (`varchar(60)`), `prepTime` (`varchar(40)`), `nutritionNote` (`text`) — semua nullable.
   - `product_variants`: `icon` (`varchar(60)`) — nullable.
   - `product_addon_groups`: `displayType` (`varchar(20)` default `'radio'` / nullable), `visibleVariantIds` (`jsonb.$type<string[]>()`, nullable).
   - `product_addon_options`: `description` (`text`), `badge` (`varchar(60)`), `icon` (`varchar(60)`) — semua nullable.

5. **Pembaruan Tabel `promotions`:**
   - Tambahkan kolom:
     - `description`: `text('description')` (nullable)
     - `promoType`: `varchar('promo_type', { length: 30 }).notNull().default('voucher')` + check constraint `('voucher','payment_method','delivery','exit_intent')`
     - `isStackable`: `boolean('is_stackable').notNull().default(false)`
     - `targetPaymentMethod`: `varchar('target_payment_method', { length: 40 })` (nullable)
     - `countdownSeconds`: `integer('countdown_seconds')` (nullable)
     - `validUntil`: `varchar('valid_until', { length: 10 })` (nullable, format `YYYY-MM-DD`)
     - `terms`: `text('terms')` (nullable)
     - `howToUse`: `text('how_to_use')` (nullable)

6. **Pembaruan Tabel `banners`:**
   - Jadikan `imageUrl` **nullable** (hapus `.notNull()`, karena banner tema V2 `forest`/`espresso`/`sage` tidak wajib gambar).
   - Tambahkan kolom:
     - `badge`: `varchar('badge', { length: 60 })` (nullable)
     - `theme`: `varchar('theme', { length: 24 }).notNull().default('forest')`
     - `targetPath`: `varchar('target_path', { length: 200 })` (nullable)
     - `promoCode`: `varchar('promo_code', { length: 60 })` (nullable)

7. **Pembaruan Tabel `admin_users`:**
   - Perluas check constraint role agar mendukung `'courier'` (`role IN ('owner', 'manager', 'staff', 'courier')`).

8. **Relasi Drizzle (`relations`) & `seed.ts` (jika perlu kompatibilitas tipe):**
   - Tambahkan relasi `orderReviews` ↔ `orders`.
   - Pastikan seluruh kode backend yang ada tetap terkompilasi hijau (`npm run lint` & `npm run build` lulus tanpa error!).

## Verifikasi Tahap E2
- Jalankan `npm run lint` (`tsc --noEmit`), `npm run build` (`nest build`), dan `npm run db:check` (jika tersedia/konfigurasi drizzle-kit cocok).
- Periksa SQL migrasi yang dihasilkan agar **zero data loss** dan tidak menghapus constraint kustom yang sudah ada.
- Perbarui `CHANGELOG.md` di `[Unreleased]` dan tulis laporan ke `docs/reports/2026-11-21-database-stage-e2-v2-schema-migration.md`.
