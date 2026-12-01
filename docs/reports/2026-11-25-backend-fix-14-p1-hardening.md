# Laporan Eksekusi Fix-14 (Gelombang 7 — P1): Backend Hardening (`tokenVersion`, Moderasi Review, Payments/Pricing & Kontrak API)

- **Tanggal:** 2026-11-25
- **Peran:** `role-backend`
- **Fase:** `Fix-14` (Gelombang 7 — P1 Hardening)
- **Temuan Ditutup:** `F-M01`, `F-M05`, `F-M20` *(BE moderasi review)*, `F-M23`
- **Status:** **DONE & TERVERIFIKASI**

---

## 1. Ringkasan Perubahan per Temuan

### 1.1. `F-M01` — Revokasi Sesi Server-Side (`tokenVersion`) & Cookie-Only Auth
- **Migrasi & Skema DB:**
  - Dibuat migrasi idempoten [0009_auth_token_version.sql](file:///home/kangjessy/Documents/projects/sangray-app/src/database/migrations/0009_auth_token_version.sql) (`ALTER TABLE "admin_users" ADD COLUMN IF NOT EXISTS "token_version" integer NOT NULL DEFAULT 0`), didaftarkan di [_journal.json](file:///home/kangjessy/Documents/projects/sangray-app/src/database/migrations/meta/_journal.json#L67-L74), dan disinkronkan di [schema.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/database/schema.ts#L11-L17).
  - Diterapkan ke PostgreSQL lokal menggunakan `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f src/database/migrations/0009_auth_token_version.sql` (`ALTER TABLE` sukses; `\d admin_users` menampilkan kolom `token_version | integer | not null | 0`).
- **Logika Auth ([auth.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/auth/auth.module.ts)):**
  - `AdminTokenPayload` kini menyertakan klaim `tv: number` ([auth.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/auth/auth.module.ts#L78-L84)) yang diisi dari `user.tokenVersion` pada `createToken()` dan divalidasi sebagai integer `>= 0` pada `verifyToken()`.
  - Ditambahkan `AuthService.validateSessionUser(id, expectedTokenVersion)` ([auth.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/auth/auth.module.ts#L298-L327)) yang mencocokkan `payload.tv` dengan `adminUsers.tokenVersion` di DB serta menolak `401 Unauthorized` jika tidak cocok atau akun nonaktif.
  - Ditambahkan `AuthService.revokeSession(userId)` ([auth.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/auth/auth.module.ts#L329-L337)) yang menaikkan `token_version = token_version + 1` saat `POST /admin/auth/logout` dipanggil dengan cookie valid ([auth.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/auth/auth.module.ts#L438-L452)), sehingga cookie lama yang disalin sebelum logout langsung ditolak `401`.
  - `AdminAuthGuard` ([auth.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/auth/auth.module.ts#L341-L361)) kini **murni cookie-only** (`extractStaffSessionCookie` membaca `sangray_staff_session`) dan menolak header `Authorization: Bearer`. `POST /admin/auth/login` juga tidak lagi mengekspos `accessToken`/`tokenType: 'Bearer'` pada response body.
- **Migrasi Integration Specs ke Cookie-Only:** Seluruh 8 integration spec (`orders.spec.ts`, `payments.spec.ts`, `pricing.spec.ts`, `operations.spec.ts`, `catalog.spec.ts`, `banners.spec.ts`, `preorder.spec.ts`, `promotions.spec.ts`) diperbarui untuk mengekstrak cookie `sangray_staff_session` dari `Set-Cookie` dan mengirim header `Cookie`.

### 1.2. `F-M20` (BE) — Moderasi Review Admin dengan RBAC
- Ditambahkan `listAdminReviewsQuerySchema` (`page` default 1, `limit` 1..100 default 20, `.strict()`) pada [orders.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders.dto.ts#L421-L437).
- Ditambahkan query `listAdminReviews()` (join `order_reviews` + `orders`, mengembalikan `id`, `orderId`, `orderCode`, `orderNumber`, `customerName`, `rating`, `tags`, `comment`, `createdAt`, `meta`) dan `deleteOrderReview(id)` (mendukung penghapusan berdasarkan `orderId` atau `reviewId`, melempar `404` bila tidak ditemukan) pada [orders.repository.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders.repository.ts#L1557-L1613).
- Ditambahkan route pada `AdminOrdersController` ([orders.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders.module.ts#L145-L160)):
  - `GET /api/v1/admin/orders/reviews` (ditempatkan sebelum `@Get(':id')`) — `@Roles('owner', 'manager')`.
  - `DELETE /api/v1/admin/orders/:id/review` (`ParseUUIDPipe`) — `@Roles('owner', 'manager')`.
  - Role `staff` dan `courier` otomatis menerima `403 Forbidden`.

### 1.3. `F-M05` — Konsistensi Payments, Koordinat Kafe Tunggal & Rasionalisasi `deliveryPricingRules`
- **Sumber Tunggal Koordinat Kafe:** Dibuat [cafe-location.constant.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/common/cafe-location.constant.ts) (`-7.027892859620936, 107.54536381349256`), dire-export oleh [pricing.service.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/pricing/pricing.service.ts#L22), dan dipakai oleh `DEFAULT_BUSINESS_PROFILE.mapsUrl` di [operations.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/operations/operations.dto.ts#L377) (menghapus koordinat beda `-7.0252,107.5454`).
- **Rasionalisasi `deliveryPricingRules`:** `PricingService.calculateQuote()` ([pricing.service.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/pricing/pricing.service.ts#L166-L176)) tidak lagi menjalankan query semu ke `delivery_pricing_rules` hanya untuk mengambil `distanceMultiplier`; kini memakai `ROAD_DISTANCE_MULTIPLIER` konstan dan mencatat `pricingRuleSnapshot.source = 'app_settings.delivery_operations'` secara eksplisit.
- **Alur Baris Tabel `payments` Saat Checkout:**
  - `OrdersRepository.createGuestOrder()` ([orders.repository.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders.repository.ts#L987-L1000)) menyisipkan baris awal `payments` (`status: 'pending'`, `expiredAt: paymentExpiresAt`) di dalam transaksi checkout (aman terhadap partial unique index `payments_order_paid_uq` yang hanya mengindeks `WHERE status = 'paid'`).
  - `PaymentsService.confirmPayment()` ([payments.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/payments/payments.module.ts#L302-L329)) dan pelunasan COD di `OrdersRepository.updateOrderStatus()` ([orders.repository.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders.repository.ts#L1272-L1301)) memperbarui baris `pending` menjadi `'paid'` (atau menyisipkan baru bila belum ada).
  - `OrdersRepository.expireOrderInTx()` ([orders.repository.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders.repository.ts#L199-L205)) menyinkronkan baris `pending` menjadi `'expired'` saat pesanan kedaluwarsa (`payment_expired`).

### 1.4. `F-M23` — Pembaruan Kontrak API, Skema DB & `CHANGELOG.md`
- Diperbarui [api-specs.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/contract/api-specs.md) (Bagian 3 Auth cookie-only + `tokenVersion`, Bagian 7B moderasi review, Bagian 8B alur `payments`, dan Bagian 9 daftar endpoint deprecated/legacy).
- Diperbarui [database-schema.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/contract/database-schema.md) (kolom `admin_users.token_version` & migrasi `0009_auth_token_version.sql`).
- Diperbarui [CHANGELOG.md](file:///home/kangjessy/Documents/projects/sangray-app/CHANGELOG.md) di `[Unreleased]` (`Dihapus & Alasan` dan `Diubah`).

---

## 2. Bukti Verifikasi

| Pemeriksaan | Perintah | Hasil |
| :--- | :--- | :--- |
| Migrasi DB lokal | `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f src/database/migrations/0009_auth_token_version.sql` | `ALTER TABLE` (`exit 0`), kolom `token_version integer NOT NULL DEFAULT 0` terverifikasi via `\d admin_users` |
| Build TypeScript | `npm run build` | `exit 0` (`nest build` bersih tanpa error) |
| Unit Test Terfokus (Auth, Review Moderation, Orders, Pricing) | `node --test dist/modules/auth/auth.spec.js dist/modules/orders/orders-review-moderation.spec.js dist/modules/orders/order-rating.spec.js dist/modules/orders/orders-state-machine.spec.js dist/modules/orders/orders-checkout-dto.spec.js dist/modules/pricing/pricing-policy.spec.js` | **44/44 PASS (0 fail)** — termasuk uji `Authorization: Bearer -> 401`, revokasi cookie lama pasca-logout (`tokenVersion` mismatch `-> 401`), login ulang `-> 200`, serta RBAC moderasi review `owner`/`manager` (`200`) vs `staff`/`courier` (`403`) |
| Full Backend Test Suite | `npm test` | **128/136 PASS** (`+2` test baru dari baseline Fix-8 `126/134 PASS`; **0 regresi**). 8 kegagalan tersisa adalah kegagalan *pre-existing* identik sebelum Fix-14 (5 assertion legacy radius `3000m`/tarif lama di `pricing.spec.ts`, 2 assertion slot/jam di `orders.spec.ts`, 1 `preorder/active-batch` kosong di DB lokal pada `preorder.spec.ts`). Seluruh modul `auth`, `payments`, `banners`, `catalog`, `operations`, `promotions`, `orders-review-moderation`, `orders-state-machine`, `orders-checkout-dto`, `order-rating`, `pricing-policy` **100% PASS**. |

---

## 3. Checklist SOP
- [x] Migrasi DB bersifat maju & idempoten (`ADD COLUMN IF NOT EXISTS`) dan diterapkan ke DB lokal.
- [x] Tidak ada rahasia/kredensial ditulis ke laporan atau kode.
- [x] Kontrak API (`docs/contract/api-specs.md`, `database-schema.md`), `CHANGELOG.md`, dan roadmap (`Fix-14 = DONE`) diperbarui pada sesi yang sama.
- [x] Seluruh klaim didukung bukti perintah/file:baris terverifikasi.
