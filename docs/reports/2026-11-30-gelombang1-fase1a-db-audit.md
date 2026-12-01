# Laporan Audit Mendalam Gelombang 1 — Fase 1A: Database Schema, Migrasi, Koneksi & Seed

- **Tanggal:** `2026-11-30`
- **Profil Risiko:** **KETAT** (`docs/project-brief.md` — PII pelanggan, transaksi uang nyata, pembayaran, admin & kurir)
- **Mode:** **Audit-Only (READ-ONLY)** — tidak ada kode aplikasi (`src/`, `frontend/`), migrasi, `.gitignore`, maupun `backups/` yang diubah.
- **Tim Audit:** `role-inspektur` (sinkronisasi, penamaan, kode mati), `role-bug-hunter` (concurrency, race condition, cascades, fresh deploy/upgrade drift), `role-security` (keamanan OWASP/CWE/PG profil ketat), `role-research` (verifikasi dokumentasi resmi Drizzle ORM & PostgreSQL).
- **Brief Rujukan:** [114-asisten-to-audit-team-gelombang1-fase1a-db.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/114-asisten-to-audit-team-gelombang1-fase1a-db.md)

---

## 1. Ringkasan Eksekutif

- **Status Kelayakan Produksi Lapisan DB:** **PERLU PERBAIKAN KRITIS (4 Blocker `P0` Ditemukan).**
- **Baseline Runtime (diukur `2026-11-30`):**
  - `npm run lint` (`tsc --noEmit`) & `nest build`: **0 error**.
  - `npm test`: **`160` tes → `99 pass`, `2 fail`, `59 cancelled`** (10 suite integrasi gagal/terhenti, banyak di `401 !== 200` pada hook login + assertion `cash_pickup` di `shipping-payment-methods.spec.js` & `adr013-dynamic-checkout.spec.js`).
  - `npm run db:check`: **`EXIT=0`**, namun *false positive* untuk perubahan `0008`–`0012` karena snapshot JSON di `src/database/migrations/meta/` berhenti di `0007_snapshot.json`.

> **Batas Audit AI:** Laporan ini dihasilkan melalui analisis statis kode, skema SQL, konfigurasi, dan eksekusi test suite eksisting. Audit AI bukan pengganti *penetration testing* maupun audit keamanan oleh manusia untuk sistem yang menangani data sensitif dan transaksi uang nyata.

---

## 2. Daftar Temuan Terdeduplikasi (Berdasarkan Bukti `file:baris`)

### A. Blocker Kritis (`P0` — Wajib Diperbaiki Sebelum Produksi / Deploy Baru)

#### 1. `[BUG-01]` / `[INS-01]` Fresh VPS Deploy Kehilangan Seluruh Metode Pembayaran Delivery (`gopay_qris`, `bank_transfer`, `cash`) & `db:seed` Crash
- **Bukti:**
  - `src/database/migrations/0000_initial.sql:50-54` — tabel `payment_methods` dibuat kosong (tidak ada `INSERT` di `0000`–`0009`).
  - `src/database/migrations/0010_adr013_shipping_payment_methods.sql:197-250` — hanya menjalankan `UPDATE "payment_methods" ... WHERE "code" IN ('gopay_qris','bank_transfer','cash')` (0 baris terpengaruh pada DB baru).
  - `src/database/migrations/0010_adr013_shipping_payment_methods.sql:252-274` — hanya menjalankan `INSERT` untuk `'cash_pickup'` (`allowed_order_types = '["pickup"]'`), sehingga total baris menjadi `1`.
  - `src/modules/orders/orders.repository.ts:144-174` — `OrdersRepository.onModuleInit()` hanya auto-seed `cash`, `bank_transfer`, `gopay_qris` jika `if (total === 0)`. Karena `cash_pickup` sudah ada (`total === 1`), auto-seed **tidak pernah berjalan**. Selain itu, insert di baris `150-172` belum menyertakan kolom ADR-013 (`archetype`, `requiresProof`, `maxOrderAmount`, `config`).
  - `src/database/seed.ts:85-94` — langsung melempar `Error: Payment methods not initialized! Please run migrations first.` bila `cash`, `bank_transfer`, atau `gopay_qris` tidak ada.
- **Skenario Reproduksi:** Deploy PostgreSQL kosong → `npm run db:migrate` → hanya ada `cash_pickup` (`pickup`-only) → checkout `delivery` gagal `400 Bad Request` dan `npm run db:seed` crash.

#### 2. `[INS-02]` Ketidakcocokan Panjang `varchar` Lintas-Tabel & DTO (`SQLSTATE 22001` HTTP 500)
- **Bukti:**
  - `src/database/schema.ts:104`, `0010_adr013_shipping_payment_methods.sql:6`, `src/modules/pricing/shipping-methods.dto.ts:120`: `shipping_methods.code` adalah **`varchar(40)`** (DTO `.max(40)`), sedangkan `deliveries.delivery_type` (`src/database/schema.ts:264`, `0000_initial.sql:146`) hanya **`varchar(30)`**.
  - `src/database/schema.ts:287` (`promotions.applicable_courier` **`varchar(30)`**) & `schema.ts:290` (`promotions.target_payment_method` **`varchar(40)`**) vs `src/modules/promotions/promotions.dto.ts:62,65` (mengizinkan **`.max(50)`**).
  - `src/database/schema.ts:280` (`promotions.code` `varchar(50)`) vs `schema.ts:378` (`banners.promo_code` `varchar(60)`).
- **Dampak:** Admin bisa membuat kode pengiriman/promo sah 31–50 karakter (lolos Zod), lalu checkout atau simpan promo meledak `SQLSTATE 22001: value too long` (HTTP 500).

#### 3. `[SEC-01]` Guard `seed.ts` *Fail-Open* + `TRUNCATE CASCADE` Non-Transaksional
- **Referensi:** OWASP A05:2021 · CWE-636 · CWE-404
- **Bukti:** `src/database/seed.ts:1, 7-20, 34-57, 85-94`; `src/database/schema.ts:416, 460`.
- **Risiko:** Guard hanya memblokir jika `NODE_ENV === 'production'`. Jika `NODE_ENV` kosong/staging/prod, `npm run db:seed` langsung mengeksekusi `TRUNCATE ... orders, payments, products, categories, promotions, po_batches ... CASCADE` (ikut menghapus `order_reviews` & `notifications` ber-FK `orders`) sebelum validasi prasyarat di baris 85 dan tanpa `BEGIN`/`COMMIT`.

#### 4. `[SEC-02]` Dump Full Database (303 KB, Berisi `password_hash` & PII Pelanggan) di Workspace Tanpa `.gitignore`
- **Referensi:** OWASP A02:2021 · CWE-312 · CWE-538
- **Bukti:** `backups/backup-full-2026-11-21.sql` memuat `COPY public.admin_users (... password_hash ...)`, `COPY public.orders (... access_token_hash, customer_name, customer_phone, delivery_address ...)`, `payments`, dan `couriers`; sementara `.gitignore:1-36` tidak mencantumkan `backups/` maupun `*.sql`.

---

### B. Temuan Tinggi (`P1`)

1. **`[BUG-02]` Race Condition `promotions.max_uses_per_customer`:**
   - **Bukti:** `src/database/schema.ts:297, 308, 313-322` (tidak ada constraint/tabel redemption per `(promotion_id, customer_phone)`) & `src/modules/orders/orders.repository.ts:967-1014` (`SELECT count(distinct orders.id)` di baris `970-989` dijalankan **sebelum** row lock `UPDATE promotions` di baris `991-1007` pada isolasi `READ COMMITTED`).
   - **Reproduksi:** 2 request paralel dari nomor HP sama dengan `Idempotency-Key` berbeda sama-sama membaca `usedByCustomer = 0 < 1` lalu sama-sama lolos mengklaim promo "1x per pelanggan".

2. **`[BUG-03]` Lethal FK `ON DELETE SET NULL` pada `promotions.po_batch_id` & `orders.po_batch_id`:**
   - **Bukti:** `src/database/schema.ts:286, 163`, `0008_audit_hardening.sql:12-15, 61-64`, `src/modules/preorder/preorder.service.ts:306-325`, `src/modules/promotions/promotions.helper.ts:156-162` (`if (!promo.poBatchId) return true;`).
   - **Reproduksi:** Menghapus `po_batches` membuat `promotions.po_batch_id` menjadi `NULL` → promo khusus PO otomatis berubah menjadi **promo global semua order reguler**, dan histori `orders.po_batch_id` hilang permanen.

3. **`[BUG-04]` / `[SEC-04]` `pg.Pool` Tanpa `pool.on('error')` & Tanpa Query/Lock/Idle-Tx Timeouts:**
   - **Referensi:** OWASP A05:2021 · CWE-400 · CWE-755
   - **Bukti:** `src/database/database.module.ts:68-76` hanya mengatur `max: 10`, `idleTimeoutMillis: 30000`, `connectionTimeoutMillis: 5000`. Restart DB / putus koneksi idle memicu `Unhandled 'error' event` (`ERR_UNHANDLED_ERROR`) yang langsung mematikan proses Node.js; tanpa `statement_timeout`, `query_timeout`, `lock_timeout`, dan `idle_in_transaction_session_timeout`, pool berkapasitas 10 rentan *exhaustion*.

4. **`[BUG-05]` Celah Double / Orphan Payment pada `payments`:**
   - **Bukti:** `src/database/schema.ts:234, 236`, `0008_audit_hardening.sql:81-83`, `src/modules/payments/payments.module.ts:381-420`, `src/modules/orders/orders.repository.ts:1388-1420`.
   - **Masalah:** `payments_order_paid_uq` hanya memfilter `WHERE status = 'paid'`. Tidak ada constraint mencegah >1 baris `'pending'`/`'processing'` per `order_id`, dan jika status berubah ke `'partially_refunded'`, DB kembali mengizinkan insert baris `'paid'` kedua untuk order yang sama.

5. **`[BUG-06]` / `[SEC-06]` Tidak Ada DB `CHECK (usage_count <= usage_limit)`, Persen > 100%, & Quota Exhaustion DoS:**
   - **Referensi:** OWASP A04:2021 · CWE-362 · CWE-20
   - **Bukti:** `src/database/schema.ts:308-309`, `0008_audit_hardening.sql:46-51`, `orders.repository.ts:207-264, 1424-1427`.
   - **Masalah:** DB mengizinkan `usage_count > usage_limit` dan `discount_value > 100` pada `percentage`; selain itu pembatalan/`payment_expired` tidak mengembalikan `promotions.usage_count` sehingga kuota promo terbatas bisa dikuras oleh order yang tidak dibayar.

6. **`[BUG-07]` / `[INS-03]` / `[INS-04]` / `[SEC-12]` Drift Berat `schema.ts` vs `migrations/meta/` vs `0000`–`0012`:**
   - **Bukti:**
     - `src/database/migrations/0007_promotions_po_courier.sql` adalah file yatim tidak terdaftar di `_journal.json` dan memuat enum legacy `promotions_courier_ck`.
     - Snapshot Drizzle di `src/database/migrations/meta/` berhenti di `0007_snapshot.json` (snapshot `0008`–`0012` hilang).
     - `EXCLUDE USING gist` (`delivery_zones_no_overlap`, `delivery_pricing_rules_no_period_overlap` di `0000_initial.sql:2,118-119,133-136`) tidak terwakili di `schema.ts`.
     - **41 nama constraint/unique** di `schema.ts` berbeda dengan nama otomatis PG di `0000_initial.sql` (`*_key`, `*_check`, `orders_check`) — sudah 2x memicu hotfix migrasi (`0008`, `0012`).
     - Re-run `0010_adr013_shipping_payment_methods.sql:197-250` menimpa kolom operasional `payment_methods` (`is_active`, `allowed_order_types`, `requires_proof`) yang telah diubah admin.

7. **`[INS-05]` Tabel Legacy `delivery_zones` & `delivery_pricing_rules` Masih Auto-Seed & Diekspos di API Admin:**
   - **Bukti:** `src/modules/pricing/pricing.service.ts:80-130` (auto-seed `1000m`/`20000m` usang + dead helper `getDeliveryOperationsSettings`), `src/modules/pricing/pricing.module.ts:57-88` (`/admin/pricing/rules` & `/zones` dengan RBAC `@Roles('owner','manager','staff')`), sementara `calculateQuote()` (`pricing.service.ts:132-515`) dan `frontend/src/` memiliki **0 pembacaan** ke tabel/endpoint tersebut.

8. **`[SEC-03]` Tidak Ada Penegakan TLS/SSL Koneksi PostgreSQL Produksi:**
   - **Referensi:** OWASP A02:2021 · CWE-319
   - **Bukti:** `src/database/database.module.ts:16, 25-46, 70-75` & `drizzle.config.ts:8-10` tidak mewajibkan `sslmode=require`/`verify-full` atau opsi `ssl` saat `NODE_ENV === 'production'`.

9. **`[SEC-05]` Celah DB-Level Monetary Guardrails:**
   - **Referensi:** OWASP A04:2021 · CWE-840
   - **Bukti:** `src/database/schema.ts:191, 69, 204, 211, 237`. `orders_amounts_ck` tidak memeriksa `product_discount_total <= subtotal`, `delivery_discount <= delivery_fee`, maupun persamaan `total_amount`; `price_adjustment` dapat negatif ekstrem; `payments` mengizinkan `amount = 0` saat `status = 'paid'`.

10. **`[SEC-07]` Ketiadaan Isolasi Role DB (Least Privilege) & Risiko Password di Argumen CLI:**
    - **Referensi:** OWASP A05:2021 · CWE-250 · CWE-214
    - **Bukti:** `.env.example:3` memakai superuser `postgres`; migrasi `0000`–`0012` tidak memisahkan role runtime non-superuser; `package.json:17` (`psql "$DATABASE_URL"`) mengekspos password ke process list Linux.

11. **`[SEC-08]` Skema `admin_users` & `couriers` Belum Mendukung Brute-Force Lockout & Kepemilikan Kurir:**
    - **Referensi:** OWASP A07:2021 · OWASP A01:2021 · CWE-307 · CWE-639
    - **Bukti:** `src/database/schema.ts:11-17` tidak punya `failed_login_attempts`/`locked_until`/`CHECK (token_version >= 0)`; `couriers` (`schema.ts:255-258`) tidak memiliki FK `admin_user_id` ke `admin_users(id)` sehingga berisiko IDOR pada tugas kurir.

---

### C. Temuan Sedang & Rendah (`P2` & `P3`)

- **`[INS-06]` (`P2`) Kontrak `docs/contract/database-schema.md` Tidak Sinkron:** Melewatkan `0012`, konflik jumlah tabel ("33" vs "31") & penomoran rusak (`16..33`), kehilangan 3 kolom kuota `promotions` (`usage_limit`, `usage_count`, `max_uses_per_customer`), `po_batches_max_quota_ck`, `product_variants_product_lower_name_uq`, composite PK `banner_*`, `payments_order_paid_uq`, 7 index `orders`, serta label reserved/legacy.
- **`[INS-07]` (`P2`) Kolom Yatim & Tumpang Tindih:** Kolom mati: `deliveries.actual_fee` (`schema.ts:266`), `deliveries.delivery_note` (`:267`), `orders.currency` (`:171`), `deliveries.courier_id` (`:262`, reserved), `promotions.delivery_scope` (`:285`, diterima DTO tapi 0 evaluasi). Kolom tumpang tindih: `promotions.valid_until` vs `ends_at`; `orders.scheduled_at` vs `delivery_slot_start`; `orders.payment_expires_at` vs `payments.expired_at`; `products.is_preorder`/`lead_days` vs `po_batches`.
- **`[INS-08]` (`P2`) Penamaan, Sisa `V2`/GoSend, & Drift `glossary.md`:** `docs/glossary.md:7,9-10,19,26` belum memuat role `'courier'`, masih merujuk `delivery_pricing_rules`, label `V2`, dan `sangray_v2_payment_proofs`; `deliveries.gosend_driver_note` (`schema.ts:267`) mengunci merek; `promotions.helper.ts:3-6,214` & `promotions.service.ts:131` masih memakai tipe `*V2` & hardcode `'GoSend'`; inkonsistensi `_path` vs `_url`.
- **`[BUG-08]` (`P2`) FK `ON DELETE SET NULL` Tanpa Snapshot / TOCTOU Delete Master Data:** Hard-delete promo (`promotions.service.ts:330-342`), varian/addon (`catalog.repository.ts:650-840`), dan TOCTOU delete `payment_methods` (`payment-methods.service.ts:222-272`) / `shipping_methods` (`shipping-methods.service.ts:171-216`) merusak histori `order_discounts`, `order_items` (termasuk hilangnya `hasPreorder` order lama), `payments`, dan `deliveries`.
- **`[BUG-09]` (`P2`) Celah Constraint Tambahan:** `promotions_code_uq` case-sensitive (`schema.ts:301`); `promotions.valid_until` `varchar(10)` tanpa format CHECK; `orders_fulfillment_ck` (`schema.ts:194`) meloloskan `pickup` + `scheduled` tanpa `scheduled_at` dan `delivery_discount > 0` pada `pickup`; `products_original_price_ck` mengizinkan `original_price < price`; `banners` tanpa `ends_at > starts_at`; `payment_methods.code` tanpa CHECK format.
- **`[BUG-10]` (`P2`) Pool KeepAlive, `APP_TIMEZONE`, & Bloat `idempotency_keys`:** `APP_TIMEZONE` (`database.module.ts:17`) tidak diterapkan ke session PG; `pg.Pool` tanpa `keepAlive: true`; `idempotency_keys` (`schema.ts:355-359`) belum punya sweeper periodik.
- **`[BUG-11]` (`P2`) Risiko Upgrade DB Eksisting & TOCTOU Stok Reguler:** `0008:92-112, 151-152` berisiko `23505` bila ada duplikat historis banner/varian; `0010:54-72` rawan `22P02` bila JSON bernilai `""`; `products.is_available` (`orders.repository.ts:492-593`) dibaca di luar transaksi tanpa lock di dalam transaksi checkout.
- **`[SEC-09]` (`P2`) Risiko Rahasia Plaintext di `payment_methods.config` & Snapshot Order:** `payment_methods.config` (`schema.ts:129-133`) & `orders.payment_method_snapshot` (`:168`) belum memiliki kontrak pemisahan instruksi publik vs kredensial gateway.
- **`[SEC-10]` (`P2`) Web Push `p256dh`/`auth` Plaintext, `endpoint` Tanpa `^https://`, & `guest_device_id` Nullable:** (`schema.ts:485-488, 500`, `0011:47-60` — risiko SSRF & subscription guest yatim).
- **`[SEC-11]` (`P2`) `orders.access_token_hash` Tanpa Expiry, Retensi PII, & URL Bukti Tanpa Skema Guard:** (`schema.ts:152-160, 172-173, 267, 374, 377`).
- **`[INS-09]` (`P3`) Index Prefix Redundan & Higiene `breakpoints`/`seed.ts`:** 4 index prefix redundan (`product_variants_product_name_uq`/`_product_idx`, `payments_order_idx`, `banner_products_banner_idx`, `banner_promotions_banner_idx`); `promotions_code_uq` case-sensitive tidak dipakai oleh `upper(code)`; `_journal.json` menandai `breakpoints: true` pada file tanpa marker; `seed.ts` tidak mem-truncate `notifications`/`push_subscriptions` non-order.
- **`[SEC-13]` (`P3`) Placeholder `AUTH_SECRET` `.env.example` (47 char) Lolos Validasi Produksi:** `database.module.ts:26-33` hanya mengecek `length >= 32`; `seed.ts:863-865` log error mentah tanpa `finally { await pool.end() }`.
- **`[SEC-14]` (`P3`) Audit Trail (`order_status_histories`, `delivery_status_histories`) Tanpa CHECK `actor_type`/Status & Imutabilitas:** (`schema.ts:343-353`).

---

## 3. Matriks Sinkronisasi 33 Tabel (`schema.ts` vs Migrations vs Contract vs `src/`)

| # | Tabel (`schema.ts:baris`) | Migrasi Terkait (`0000`–`0012`) | Sinkronisasi `database-schema.md` | Pemakaian di `src/` (excl. `schema`/`seed`/`spec`) | Status Audit |
|---|---|---|---|---|---|
| 1 | `admin_users` (`:11`) | `0000`, `0007_v2`, `0008`, `0009` *(no snap)* | Sinkron | 1 file (`auth.module.ts`) | Aktif (drift `glossary.md`) |
| 2 | `categories` (`:19`) | `0000` *(drift `categories_slug_uq`)* | Sinkron | 4 file (`catalog/*`, `banners`, `preorder`) | Aktif (`image_path` vs `_url`) |
| 3 | `po_batches` (`:25`) | `0005`, `0008` *(no snap)* | **Kurang** `po_batches_max_quota_ck` | 3 file (`catalog`, `orders`, `preorder`) | Aktif |
| 4 | `products` (`:43`) | `0000`, `0003`, `0004`, `0005`, `0007_v2`, `0008` | Sinkron | 6 file (`analytics`, `banners`, `catalog/*`, `orders`, `preorder`) | Aktif (overlap H-X vs `po_batch_id`) |
| 5 | `product_variants` (`:67`) | `0000`, `0007_v2`, `0008` | **Kurang** `lower_name_uq` & `product_idx` | 4 file (`banners`, `catalog`, `orders`, `preorder`) | Aktif (2 index redundan) |
| 6 | `product_addon_groups` (`:78`) | `0000`, `0001`, `0007_v2`, `0008` | Sinkron | 4 file (`banners`, `catalog`, `orders`, `preorder`) | Aktif |
| 7 | `product_addon_options` (`:92`) | `0000`, `0001`, `0007_v2`, `0008` | Sinkron | 4 file (`banners`, `catalog`, `orders`, `preorder`) | Aktif |
| 8 | `shipping_methods` (`:102`) | `0010` *(no snap, 0 bp)* | Sinkron | 4 file (`operations`, `orders`, `pricing/*`) | Aktif (`code` varchar 40 > `deliveries` 30) |
| 9 | `payment_methods` (`:125`) | `0000`, `0010` *(no snap)* | Sinkron | 2 file (`orders`, `payment-methods`) | **P0** Fresh-DB bootstrap bug |
| 10 | `orders` (`:151`) | `0000`, `0002`, `0007_v2`, `0008`, `0010`, `0012` | **Kurang** 7 index & `0012` | 10 file (`app`, `analytics`, `notifications/*`, `orders/*`, `payments/*`, `preorder`) | Aktif (`currency` mati; `scheduled_at` overlap) |
| 11 | `order_items` (`:199`) | `0000`, `0008` | Sinkron | 4 file (`analytics`, `catalog`, `orders`, `preorder`) | Aktif |
| 12 | `order_item_addons` (`:214`) | `0000`, `0001`, `0008` | Sinkron | 1 file (`orders.repository.ts`) | Aktif |
| 13 | `payments` (`:225`) | `0000`, `0008` | **Kurang** `payments_order_paid_uq` | 4 file (`app`, `orders`, `payments/*`) | Aktif (`payments_order_idx` redundan) |
| 14 | `delivery_zones` (`:240`) | `0000` *(EXCLUDE tdk di `schema.ts`)* | Ada *(tanpa label legacy)* | 1 file (`pricing.service.ts` CRUD saja; **0 quote, 0 FE**) | **P1 Legacy / Yatim pasca ADR-013** |
| 15 | `delivery_pricing_rules` (`:245`) | `0000` *(EXCLUDE tdk di `schema.ts`)* | Ada *(tanpa label legacy)* | 1 file (`pricing.service.ts` seed+CRUD; **0 quote, 0 FE**) | **P1 Legacy / Yatim pasca ADR-013** |
| 16 | `couriers` (`:255`) | `0000` | Ada *(tanpa label reserved)* | **0 app file** *(hanya `seed.ts`)* | **Reserved (ADR-012)** |
| 17 | `deliveries` (`:260`) | `0000`, `0007_v2`, `0008`, `0010`, `0012` | Sinkron *(minus ref `0012`)* | 3 file (`orders`, `pricing/*`) | **P0** `delivery_type` varchar(30); kolom mati |
| 18 | `promotions` (`:279`) | `0000`, *(yatim `0007_promotions`)*, `0007_v2`, `0008`, `0010` | **Kurang 3 kolom** kuota + check + 2 idx | 7 file (`app`, `analytics`, `banners`, `orders`, `promotions/*`) | **P0** `applicable_courier` varchar(30) vs DTO 50 |
| 19 | `order_discounts` (`:313`) | `0000`, `0008` | Sinkron | 1 file (`orders.repository.ts`) | Aktif |
| 20 | `business_hours` (`:324`) | `0000` | Sinkron | 1 file (`operations.module.ts`) | Aktif |
| 21 | `business_exceptions` (`:329`) | `0000` | Sinkron | 1 file (`operations.module.ts`) | Aktif |
| 22 | `pickup_slot_rules` (`:334`) | `0000` | Sinkron | 1 file (`operations.module.ts`) | Aktif |
| 23 | `app_settings` (`:339`) | `0000` | Sinkron | 4 file (`operations/*`, `payments`, `pricing`) | Aktif (`pricing` helper mati) |
| 24 | `order_status_histories` (`:343`) | `0000`, `0008` | Sinkron | 2 file (`orders`, `payments`) | Aktif |
| 25 | `delivery_status_histories` (`:349`) | `0000` | Sinkron | 1 file (`orders.repository.ts`) | Aktif |
| 26 | `idempotency_keys` (`:355`) | `0000` | Sinkron | 1 file (`orders.repository.ts`) | Aktif |
| 27 | `payment_webhook_events` (`:361`) | `0000` | Ada *(tanpa label reserved)* | **0 app file** *(hanya `seed.ts` TRUNCATE)* | **Reserved (ADR-012)** |
| 28 | `banners` (`:368`) | `0006`, `0007_v2` | Sinkron | 5 file (`app`, `banners/*`, `notifications`) | Aktif (`promo_code` varchar 60 vs 50) |
| 29 | `banner_products` (`:392`) | `0006`, `0008` | **Kurang** `banner_products_pkey` | 1 file (`banners.service.ts`) | Aktif (`banner_idx` redundan) |
| 30 | `banner_promotions` (`:403`) | `0006`, `0008` | **Kurang** `banner_promotions_pkey` | 1 file (`banners.service.ts`) | Aktif (`banner_idx` redundan) |
| 31 | `order_reviews` (`:414`) | `0007_v2` | Sinkron | 1 file (`orders.repository.ts`) | Aktif |
| 32 | `notifications` (`:451`) | `0011` *(no snap)* | Sinkron | 9 file (`app`, `banners/*`, `notifications/*`, `orders/*`, `promotions/*`) | Aktif (ADR-014) |
| 33 | `push_subscriptions` (`:481`) | `0011` *(no snap)* | Sinkron | 1 file (`notifications.service.ts`) | Aktif (ADR-014) |

---

## 4. Hasil Riset Standar Resmi (`role-research`, Diverifikasi `2026-11-30`)

1. **Drizzle ORM & Drizzle Kit** *(Sumber: `/drizzle-team/drizzle-orm-docs` via Context7 MCP, diverifikasi `2026-11-30`)*:
   - `drizzle-kit generate --custom --name=...` digunakan untuk membuat migrasi SQL kustom dalam rantai snapshot; memodifikasi `_journal.json` tanpa snapshot JSON berisiko memicu konflik saat menjalankan `drizzle-kit generate` maupun saat rencana upgrade ke Drizzle v1 (yang mewajibkan rantai snapshot utuh).
   - `drizzle-orm/pg-core` mendukung penuh deklarasi `check('nama', sql\`...\`)`, partial `uniqueIndex('nama').on(...).where(sql\`...\`)`, `.references(..., { onDelete: 'restrict' })`, serta `db.transaction(async (tx) => ..., { isolationLevel: 'read committed' | 'repeatable read' | 'serializable' })`.
2. **PostgreSQL Concurrency & Constraints** *(Sumber: Dokumentasi Resmi PostgreSQL `postgresql.org`, diverifikasi `2026-11-30`)*:
   - Pada isolasi default `READ COMMITTED`, pola *read-then-write* (seperti `SELECT count` kuota per customer sebelum insert) rentan *race condition* karena `SELECT` biasa membaca snapshot sebelum transaksi paralel lain commit. Solusi deterministik membutuhkan kombinasi `SELECT ... FOR UPDATE` / `pg_advisory_xact_lock`, partial `UNIQUE` index (`INSERT ... ON CONFLICT`), dan `CHECK` constraint DB sebagai benteng terakhir.
   - `ON DELETE RESTRICT` mencegah penghapusan parent selama child masih ada, dan mewajibkan index pada kolom FK child agar pengecekan delete parent tetap cepat.

---

## 5. Kontrol Positif yang Sudah Berjalan Baik (Jangan Regresi)
- **Double Review & Duplicate Delivery & Idempotency Key:** `order_reviews_order_uq` (`schema.ts:422`), `deliveries.order_id` unique (`0000:144`), dan `idempotency_keys(scope, key)` (`0000:226`) sudah terpasang.
- **Partial Unique `payments` Awal:** `payments_order_paid_uq` (`WHERE status = 'paid'`) dan `payments_transaction_reference_uq` (`0008:81-83`) + `ON DELETE RESTRICT` `payments.order_id` sudah ada.
- **Token Version & Case-Insensitive Admin Email:** `admin_users.token_version` (`0009`) & `admin_users_email_uq` (`lower(email)`).
- **Presisi Data:** Seluruh `timestamp` memakai `{ withTimezone: true }` (`timestamptz`) dan seluruh nominal uang memakai `bigint({ mode: 'bigint' })` + `BigIntSerializerInterceptor`.
- **Keamanan Dynamic SQL `0012`:** Menggunakan `format('%I', con_name)` dari `pg_constraint` terfilter schema `public` (aman SQLi).

---

## 6. Poin Keputusan untuk User (Opsi + Pro/Kontra — Menunggu Arahan)

| # | Topik Keputusan | Opsi A | Opsi B |
|---|---|---|---|
| **K1** | **Urutan Kerja Selanjutnya** | Selesaikan **Audit Fase 1B (`orders`) & Fase 1C (`payments`/`promotions`)** dulu baru susun paket perbaikan P0–P1 sekaligus agar tidak ada perbaikan tambal sulam. | Langsung buat tiket handoff perbaikan **4 Blocker P0 Fase 1A** sekarang ke `role-database` & `role-backend`, lalu lanjut audit Fase 1B. |
| **K2** | **Tabel Legacy `delivery_zones` & `delivery_pricing_rules` + `/admin/pricing/*`** | Tandai *deprecated*, matikan auto-seed & tutup endpoint mutasi `/admin/pricing/*`, pertahankan tabel untuk arsip. | Drop kedua tabel via migrasi maju (setelah verifikasi tidak ada data penting) + hapus service/controller legacy. |
| **K3** | **Pengembalian Kuota Promo (`promotions.usage_count`)** | Kembalikan kuota (`usage_count - 1`) otomatis saat order `cancelled` maupun `payment_expired` (kebal Quota Exhaustion DoS). | Kembalikan hanya saat `payment_expired` (order belum pernah dibayar), tidak untuk pembatalan manual setelah bayar. |
| **K4** | **Strategi Migrasi Drizzle ke Depan** | Sinkronkan ulang snapshot `meta/` + hapus file yatim `0007_promotions_po_courier.sql` agar `db:generate` & `db:check` akurat. | Tetapkan kebijakan migrasi SQL manual murni + tambah uji CI *fresh DB migrate* + nonaktifkan `db:generate`. |
| **K5** | **Proteksi Hapus `po_batches` & Master Data Transaksi** | Ubah FK terkait transaksi ke `ON DELETE RESTRICT` dan wajibkan alur *archive/nonaktif* (`is_active = false`) di service/UI. | Pertahankan `SET NULL` di DB, tetapi tambahkan blokir keras + lock `FOR UPDATE` di service dan snapshot penuh di `order_items`/`order_discounts`/`payments`. |
