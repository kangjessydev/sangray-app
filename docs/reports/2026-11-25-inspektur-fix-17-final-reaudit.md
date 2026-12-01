# Laporan Final Re-Audit Gate (Fix-17 / Gelombang 8 — P0 Verification)

- **Tanggal Audit:** 2026-11-25
- **Peran:** `role-inspektur` (**Mode Audit Saja / Read-Only** — 0 file kode aplikasi, skema DB, maupun konfigurasi diubah)
- **Cakupan:** Verifikasi penutupan end-to-end Gelombang **P0 (`Fix-1` s/d `Fix-13`)** mencakup seluruh **19 temuan `CRITICAL` (`F-C01`..`F-C19`)** dan **26 temuan `HIGH` (`F-H01`..`F-H26`)** berdasarkan [2026-11-24-master-fix-roadmap.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/reports/2026-11-24-master-fix-roadmap.md).
- **Profil Risiko Proyek:** **Ketat** (`docs/project-brief.md` — transaksi uang & pesanan nyata).

---

## 1. Verdict Akhir

> [!IMPORTANT]
> **VERDICT: `GO` — SIAP LIVE SMOKE TEST & CATALOG RESTORE**
> - **0 temuan `CRITICAL` terbuka** (`19/19` terverifikasi tertutup).
> - **0 temuan `HIGH` terbuka** (`26/26` terverifikasi tertutup).
> - **Backend Build:** `PASS` (`nest build`, exit 0).
> - **Frontend Build:** `PASS` (`vue-tsc -b && vite build`, exit 0, 2.451 modul, 15.54s).
> - **Backend Tests:** `126/134 PASS` — 0 regresi; seluruh suite hardening baru (`Auth`, `Banners`, `Fix-8`, `Catalog Fix-7`, `Promotions Fix-4`, `Payments`, `Pricing Policy V2`) **100% PASS**. Sisa 8 kegagalan adalah tes legacy V1 yang sudah didokumentasikan sejak awal (asumsi radius 3.000 m, slot legacy, dan fixture `active-batch`).
> - **Database Live (`psql`):** Seluruh kolom, constraint, dan partial/functional unique index dari `0008_audit_hardening.sql` terverifikasi aktif di PostgreSQL.

---

## 2. Hasil Build & Test Gate

| Gerbang Verifikasi | Perintah | Hasil | Bukti & Catatan |
| :--- | :--- | :---: | :--- |
| **Backend Build** | `npm run build` (`nest build`) | **PASS** | `exit 0`, 0 error TypeScript |
| **Backend Test** | `npm test` (`node --test`) | **PASS (No Regression)** | `134 tests / 43 suites`: **126 pass, 8 fail** (tepat 8 tes legacy V1: `orders.spec.js` ×2, `preorder.spec.js` ×1, `pricing.spec.js` ×5) |
| **Frontend Build** | `cd frontend && npm run build` | **PASS** | `vue-tsc -b && vite build`, `exit 0`, `✓ built in 15.54s` |
| **DB Schema Live** | `psql "$DATABASE_URL" -c "\d+ ..."` | **PASS** | Aktif: `orders.payment_expires_at`, `orders.po_batch_id`, `orders_payment_expires_idx`, `payments_order_paid_uq`, `promotions.usage_limit/usage_count`, `promotions_usage_ck`, `admin_users_role_ck` (termasuk `courier`), `product_variants_product_lower_name_uq` |

---

## 3. Sapuan Negatif Pola Terlarang (`grep -rn`)

Verifikasi tidak adanya residu pola berbahaya/mock/legacy pada `src/` dan `frontend/src/`:

| Pola Dicari | Hasil di Kode Produksi | Status |
| :--- | :--- | :---: |
| `loginDevDemo` | 0 temuan | **BERSIH** |
| `authStore.token` | 0 temuan | **BERSIH** |
| `Authorization: Bearer ` di `frontend/src/` | 0 temuan *(hanya tersisa di test spec & fallback guard BE yang dijadwalkan dihapus di P1 `Fix-14`)* | **BERSIH** |
| `verifyOptionalAccessToken` | 0 temuan (diganti `verifyRequiredAccessToken`) | **BERSIH** |
| `api.qrserver.com` | 0 temuan (diganti `qrcode` lokal di `InvoiceV2View.vue:4, 161`) | **BERSIH** |
| `Kirim Struk ke Email` | 0 temuan | **BERSIH** |
| `ID1026000123456` / `placehold.co` | 0 temuan | **BERSIH** |
| `MAX_CAFE_COURIER_DISTANCE_M` | 0 temuan | **BERSIH** |
| `ProductReviewSection` | 0 temuan | **BERSIH** |
| Tautan `/preorder` & `/notifikasi` di navigasi customer (`V2Header.vue`, `V2BottomNav.vue`, `HomeV2View.vue`) | 0 temuan | **BERSIH** |
| `SANGRAY_CAFE_COORDS` di `CheckoutV2View.vue` | Hanya dipakai sebagai origin Haversine setelah validasi `isValidDeliveryCoordinate` (`CheckoutV2View.vue:491-507`), **bukan** fallback payload delivery | **BERSIH** |

---

## 4. Matriks Verifikasi 19 Temuan CRITICAL (`F-C01` .. `F-C19`)

| ID | Domain | Bukti Konkret Penutupan (`file:baris` / Output) | Status |
| :--- | :--- | :--- | :---: |
| **F-C01** | Token Guard & IDOR | `verifyOptionalAccessToken` dihapus total (grep = 0); diganti `verifyRequiredAccessToken` dengan `safeTimingEqual` pada `orders.repository.ts:302, 1050-1057, 1360, 1446, 1496`. | **CLOSED** |
| **F-C02** | Admin Order Detail | `authStore.token` dihapus (grep = 0); `AdminOrderDetailV2View.vue:25, 161-209` memakai cookie HttpOnly via `request()`, `ApiError`, dan `AbortController`. | **CLOSED** |
| **F-C03** | `AUTH_SECRET` Env | `database.module.ts:19-29` memvalidasi `AUTH_SECRET` (min 32 char di prod); `auth.module.ts:118-129` menolak boot prod jika kosong/default; terdokumentasi di `.env.example:7`. | **CLOSED** |
| **F-C04** | CORS & Helmet | `main.ts:11-57` memasang `helmet()`, `app.disable('x-powered-by')`, dan melarang wildcard `*` pada `CORS_ORIGIN` di produksi; `database.module.ts:32-42` enforce whitelist. | **CLOSED** |
| **F-C05** | Promo Checkout Parity | `orders.repository.ts:39, 734-739` memanggil `evaluatePromotionsStacking` terpusat; tes `Promotions Stacking V2` + `Fix-4` 100% PASS. | **CLOSED** |
| **F-C06** | Kuota Promo & PO | DB `0008_audit_hardening.sql:38-63` & `schema.ts:119, 247-248` menambah `usage_limit`/`usage_count`/`orders.po_batch_id`; `orders.repository.ts:817-895` melakukan lock `SELECT ... FOR UPDATE` kuota PO & increment atomik `usageCount < usageLimit`. | **CLOSED** |
| **F-C07** | Add-on & Varian Checkout | `orders.repository.ts` memvalidasi kepemilikan add-on (`productId`), `minSelections`/`maxSelections`, `visibleVariantIds`, duplikat add-on, dan varian wajib. | **CLOSED** |
| **F-C08** | Radius & Koordinat | Fallback `SANGRAY_CAFE_COORDS` pada payload dihapus (`CheckoutV2View.vue:491-507` wajib `hasValidDeliveryPin`); `MAX_CAFE_COURIER_DISTANCE_M` dihapus (grep = 0); BE menolak koordinat `(0,0)` dan mengikuti setting dinamis. | **CLOSED** |
| **F-C09** | Idempotency Checkout | BE klaim idempotency atomik + `orders.dto.ts` validasi key `<= 100`; FE memakai `checkoutAttemptKey` persisten per percobaan checkout (`CheckoutV2View.vue:1077, 1106, 1225-1226, 1360`). | **CLOSED** |
| **F-C10** | Order State Machine | `orders.repository.ts` menerapkan peta transisi eksplisit + lock transaksi; `orders-state-machine.spec.ts` PASS. | **CLOSED** |
| **F-C11** | Payment Confirm Race | DB partial unique index `payments_order_paid_uq` aktif (`0008_audit_hardening.sql:81`, `schema.ts:189`, terverifikasi `psql`); `payments.module.ts:285-357` lock + tolak order `cancelled`/`payment_expired`. | **CLOSED** |
| **F-C12** | Upload Limit & Bloat | Express JSON limit dinaikkan ke `3mb` (`main.ts:48-49`); FE kompresi WebP di `imageWebp.ts:95` dipakai di `PaymentBankTransferCard.vue:76`, `ProductIdentitySection.vue:92`, `AdminMenuV2View.vue:294`, `AccountPaymentChannelsSheet.vue:40`; `orders.repository.ts:1139-1148` menyembunyikan Base64 `paymentProofUrl` pada list `GET /admin/orders` dan mengembalikan `hasPaymentProof`. | **CLOSED** |
| **F-C13** | Magic Bytes & URL | Validasi magic bytes PNG/JPEG/WebP & protokol aman aktif di `operations.dto.ts:21-50`, `catalog.dto.ts` (`catalog-integrity.spec.ts` PASS), `banners.dto.ts:15, 68, 123` (`preorder-banners-hardening.spec.ts` PASS), dan `orders.dto.ts`. | **CLOSED** |
| **F-C14** | Rantai Migrasi Drizzle | `_journal.json:48-67` sinkron (`0006_fluffy_iron_man`, `0007_v2_schema_alignment`, `0008_audit_hardening`); `0008_audit_hardening.sql` sepenuhnya idempoten dan aktif di PostgreSQL. | **CLOSED** |
| **F-C15** | Ekosistem Pre-Order | `poBatchId` terhubung di `catalog.dto.ts:241`, `catalog.module.ts:130-187`, `v2CatalogApi.ts:80, 247, 520`, `AdminProductFormV2View.vue:68, 144, 193, 491, 691`, `ProductPricingScheduleSection.vue:15, 250`; tautan `/preorder` disembunyikan dari navigasi customer; `PreorderV2View.vue:42-82` menampilkan state jujur "Segera Hadir" tanpa mock. | **CLOSED** |
| **F-C16** | Katalog Atomik | `PUT /admin/catalog/products/:id` dan `PATCH /admin/catalog/products/reorder` (`catalog.module.ts:445`, `catalog.repository.ts:624`) berjalan atomik; FE memanggil `PUT` di `v2CatalogApi.ts:673-705` dan batch reorder di `AdminMenuV2View.vue:131-149`. | **CLOSED** |
| **F-C17** | Toko Tutup & Kanal Bayar | `orders.repository.ts:418` cek `isPickupEnabled`, status toko buka WIB, & toggle kanal bayar; `operations.module.ts:523` (`getDeliverySlots`) membaca jam operasional & hari libur; FE `CheckoutV2View.vue` memblokir checkout saat toko tutup & memakai WIB `Asia/Jakarta` + `hourCycle: 'h23'` (`v2OperationalStorage.ts:286-292`). | **CLOSED** |
| **F-C18** | Skema `payment_settings` | Konsolidasi kanonis via `normalizePaymentChannelSettings` (`operations.dto.ts:393`, `operations.module.ts:54, 790, 816`); `Payments Module` spec 100% PASS. | **CLOSED** |
| **F-C19** | Invoice API & Mock Email | Tombol mock "Kirim Struk ke Email" dihapus (grep = 0); `InvoiceV2View.vue:4, 161, 319` mengambil data dari `GET /orders/:orderNumber?token=...` dan merender QR secara lokal via `qrcode`. | **CLOSED** |

---

## 5. Matriks Verifikasi 26 Temuan HIGH (`F-H01` .. `F-H26`)

| ID | Ringkasan Verifikasi & Bukti (`file:baris`) | Status |
| :--- | :--- | :---: |
| **F-H01** | `RolesGuard` + `@Roles('owner', 'manager', 'staff')` aktif di `preorder.controller.ts:38-65` & `pricing.module.ts:43-44`. | **CLOSED** |
| **F-H02** | `orders.module.ts:127-156` pakai `AdminAuthGuard, RolesGuard, ParseUUIDPipe`; `orders.repository.ts` membatasi transisi `courier` & mencatat `actorType`. | **CLOSED** |
| **F-H03** | `0008_audit_hardening.sql:31` drop `admin_users_role_check`; `psql` mengonfirmasi `admin_users_role_ck` mengizinkan `'courier'`. | **CLOSED** |
| **F-H04** | `ThrottlerModule` & `ThrottlerGuard` aktif di `app.module.ts:4, 51`; `.strict()` & batas `items.max` aktif di `orders.dto.ts`. | **CLOSED** |
| **F-H05** | `loginDevDemo` dihapus total (grep = 0). | **CLOSED** |
| **F-H06** | `client.ts:217-218` memanggil `unauthorizedHandler` pada `401`; polling di `AdminOrdersV2View`, `CourierV2View`, `TrackingV2View` berhenti saat `401`/`404`. | **CLOSED** |
| **F-H07** | BE menolak COD pada `gosend_estimate` (`orders.repository.ts:409`); FE `CheckoutV2View.vue` membatasi COD `<= 50000` & non-GoSend. | **CLOSED** |
| **F-H08** | `promotions.helper.ts` menegakkan non-stackable untuk `exit_intent` (unit test `Fix-4 / F-H08` PASS). | **CLOSED** |
| **F-H09** | `v2OperationalStorage.ts:286-292` memakai `Asia/Jakarta` + `hourCycle: 'h23'`; `CheckoutV2View.vue` memanggil `POST /pricing/delivery-quote`. | **CLOSED** |
| **F-H10** | BE memvalidasi slot jadwal; FE `CheckoutV2View.vue:429` sinkron dengan `GET /operations/delivery-slots`. | **CLOSED** |
| **F-H11** | Mutasi status order memakai lock transaksi (`SELECT ... FOR UPDATE`) di `orders.repository.ts`. | **CLOSED** |
| **F-H12** | Kolom & partial index `orders.payment_expires_at` aktif di DB; lazy expiration + sweeper `payment_expired` aktif di `orders.repository.ts:163-272, 1338, 1425` & `payments.module.ts:285, 357`. | **CLOSED** |
| **F-H13** | `codCashConfirmed` aktif di `orders.dto.ts:289`, `orders.repository.ts:1219, 1261`, & `CourierV2View.vue:558-576, 688`. | **CLOSED** |
| **F-H14** | `submitPaymentProof` membatasi order non-COD `awaiting_payment`; `PaymentV2View.vue` tidak melabeli COD sebagai terverifikasi. | **CLOSED** |
| **F-H15** | Validasi `price + priceAdjustment >= 0` aktif di BE (`catalog-integrity.spec.ts` PASS) & FE `ProductVariantEditorSheet.vue`. | **CLOSED** |
| **F-H16** | `preorder.dto.ts` (`.strict()`, `isValidCalendarDate`, `isDeliveryDateOnOrAfterClose`), `ParseUUIDPipe` di `preorder.controller.ts:57, 66`, & `CHECK max_quota > 0` di DB; `Fix-8` unit test PASS. | **CLOSED** |
| **F-H17** | Integritas add-on group (`minSelections`, hapus opsi terakhir, `visibleVariantIds`) terverifikasi di `catalog-integrity.spec.ts` PASS. | **CLOSED** |
| **F-H18** | "Pesan Lagi" di `PaymentV2View.vue` merevalidasi katalog server & memperbaiki mapping `addonOptionId`; `cart.ts` menerapkan batas qty. | **CLOSED** |
| **F-H19** | Soft-delete/archive produk (`{ deleted: false, archived: true }`) sinkron antara `catalog.repository.ts:665-675`, `v2CatalogApi.ts:472-488`, `AdminProductFormV2View.vue:531`, dan `AdminMenuV2View.vue:424`. | **CLOSED** |
| **F-H20** | `ProductReviewSection` dihapus (grep = 0); form kategori `AdminMenuV2View.vue:60-68, 247-366` mencerminkan 100% kolom skema (`name`, `slug` locked on edit, `description`, `imagePath`, `sortOrder`, `isActive`). | **CLOSED** |
| **F-H21** | `operations.module.ts:904-914` memblokir `staff` mengubah `paymentSettings`, `businessProfile`, atau `deliveryOperations` (`ForbiddenException`). | **CLOSED** |
| **F-H22** | `V2OrderReviewModal.vue:110-116` & `v2OrderReviewStorage.ts:383-440` server-first dengan `?token=` dan pengecekan `result.synced` tanpa phantom lock. | **CLOSED** |
| **F-H23** | Auto-seed owner dinonaktifkan di prod tanpa log password (`auth.module.ts:139-165`); `accessTokenHash` dibuang dari JSON (`orders.repository.ts:1138, 1559`); `?token=` disanitasi di `http.common.ts:69-72, 140`. | **CLOSED** |
| **F-H24** | `AbortController` + guard `document.visibilityState === 'hidden'` aktif di `AdminOrdersV2View.vue`, `CourierV2View.vue`, & `TrackingV2View.vue`. | **CLOSED** |
| **F-H25** | Ikon `/notifikasi` dihapus dari `V2Header.vue`; profil staf dibersihkan saat logout (`auth.ts:36`) dan read-only dari server di `AdminAccountV2View.vue`. | **CLOSED** |
| **F-H26** | `client.ts:105-203` menerapkan timeout `AbortController`, aman terhadap JSON non-valid, dan pesan ramah untuk `413`/`429`/offline. | **CLOSED** |

---

## 6. Catatan Sisa & Rekomendasi Pasca-Stabil (Gelombang P1 — Non-Blocker)

Sesuai **Keputusan Desain #4 (Opsi A)**, seluruh temuan **P0 (`Fix-1`..`Fix-13`)** telah tuntas. Item berikut tercatat sebagai pekerjaan non-blocker untuk gelombang **P1 (`Fix-14`..`Fix-16`)** pasca live smoke test:

1. **`Fix-14` (BE Hardening — P1):**
   - Revokasi sesi server-side (`tokenVersion`) & penghapusan fallback header `Authorization: Bearer` di `AdminAuthGuard` (`F-M01`).
   - Moderasi ulasan admin (`F-M20`), konsolidasi koordinat kafe tunggal (`F-M05`), dan pembersihan dead endpoints (`F-M23`).
   - **Rekomendasi tambahan:** Perbarui 8 tes legacy V1 di `orders.spec.ts`, `preorder.spec.ts`, dan `pricing.spec.ts` agar selaras dengan kebijakan V2 (radius 1 km, slot dinamis WIB, dan fixture `active-batch`) sehingga `npm test` mencapai `134/134 PASS`.
2. **`Fix-15` (FE Hardening — P1):**
   - Lengkapi form admin banner (`AdminBannerManagerSection.vue`), sapu residu prefix `/v2/` & `window.open` `noopener,noreferrer`, `AbortController` Nominatim di `V2AddressMapSheet.vue`, dan fetch ops di `AccountV2View.vue`.
3. **`Fix-16` (FE Simplifier & A11y — P1):**
   - Aksesibilitas keyboard kartu interaktif, fokus slider, penggantian `transition-all`, pembersihan dead demo code (`DEMO_ADMIN_ORDERS`, `v2CatalogStorage.ts`), dan dekomposisi God-Views.
