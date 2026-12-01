# Master Register Temuan Terdeduplikasi & Roadmap Fase Perbaikan (Phase-Gated) — Sangray App

- **Tanggal Kompilasi:** 2026-11-24
- **Sumber Data:** 6 Laporan Audit Adversarial (`Audit-1` s/d `Audit-6`) dalam Mode Read-Only (**0 file kode aplikasi diubah**)
- **Profil Risiko Proyek:** **Ketat** (`docs/project-brief.md:37` — transaksi uang & pesanan nyata)
- **Status Kelayakan Produksi Saat Ini:** **GO (P0 TERVERIFIKASI — SIAP LIVE SMOKE TEST & CATALOG RESTORE)** — Gelombang **P0 (`Fix-1` s/d `Fix-13`)** lulus Final Re-Audit Gate (`Fix-17`, 2026-11-25) dengan 0 `CRITICAL` & 0 `HIGH` terbuka. Gelombang **P1 (`Fix-14`..`Fix-16`)** dijadwalkan pasca-stabil sesuai Keputusan Desain #4.

---

## 1. Ringkasan Eksekutif & Statistik Deduplikasi

Dari total **121 temuan mentah** yang terkumpul lintas 6 fase audit (`24 CRITICAL / 37 HIGH / 37 MEDIUM / 23 LOW`), proses deduplikasi lintas-domain menggabungkan **30 entri duplikat/irisan** ke dalam **21 klaster temuan**, menghasilkan **91 temuan unik**:

| Tingkat Keparahan | Mentah (Audit-1..6) | Terdeduplikasi (Unik) | Selisih (Digabung) | Prioritas Rilis |
| :--- | :---: | :---: | :---: | :--- |
| **CRITICAL** | 24 | **19** (`F-C01`..`F-C19`) | -5 | **P0 — Wajib Rilis (Blocker Mutlak)** |
| **HIGH** | 37 | **26** (`F-H01`..`F-H26`) | -11 | **P0 — Wajib Rilis (Blocker Operasional/Keamanan)** |
| **MEDIUM** | 37 | **29** (`F-M01`..`F-M29`) | -8 | **P1 — Hardening & Polishing** *(sebagian ikut tutup di P0)* |
| **LOW** | 23 | **17** (`F-L01`..`F-L17`) | -6 | **P1 — Polishing & Cleanup** *(sebagian ikut tutup di P0)* |
| **TOTAL** | **121** | **91** | **-30** | **100% dari 121 temuan mentah terpetakan** |

### Pemetaan Duplikat Lintas-Fase (21 Klaster — 51 Temuan Mentah ➔ 21 ID Unik)

| ID Unik | Severity Akhir | Temuan Mentah yang Digabung | Akar Masalah Bersama |
| :--- | :---: | :--- | :--- |
| **`F-C01`** | `CRITICAL` | `A1-C01` + `A5-C01` | `verifyOptionalAccessToken` melewati validasi saat token kosong (IDOR, review hijacking, PII leak) |
| **`F-C02`** | `CRITICAL` | `A1-C02` + `A3-M04` + `A6-C01` | `AdminOrderDetailV2View` lumpuh total karena cek `!authStore.token` (selalu `''`) & `err?.status` |
| **`F-C04`** | `CRITICAL` | `A1-C04` + `A5-H01` | CORS wildcard reflect (`origin: true`) + `credentials: true` & absennya HTTP security headers (`helmet`) |
| **`F-C09`** | `CRITICAL` | `A2-C05` + `A1-M06` + `A6-C02` | Idempotency checkout pecah (TOCTOU, expired key `23505`, FE key baru tiap klik, replay tanpa `rawAccessToken`) |
| **`F-C12`** | `CRITICAL` | `A3-C03` + `A4-C01` + `A5-H03` | Limit Express JSON `100kb` & `catalog.dto.ts max(500)` mematahkan upload bukti bayar, foto produk, & QRIS |
| **`F-C13`** | `CRITICAL` | `A3-C04` + `A5-H04` | Tanpa validasi skema URL & magic bytes pada `paymentProofUrl`, `banners.imageUrl`/`targetPath`, `qrisImageUrl` |
| **`F-C15`** | `CRITICAL` | `A4-C03` + `A6-H01` | Ekosistem Pre-Order Batch terputus end-to-end (`poBatchId` hilang, 5 endpoint yatim, bypass `isActive`/lintas-batch) |
| **`F-C17`** | `CRITICAL` | `A5-C02` + `A2-H01` | Checkout tidak cek toko tutup/`isPickupEnabled`/toggle kanal bayar + split-brain `app_settings` vs `business_hours` |
| **`F-C18`** | `CRITICAL` | `A3-H05` + `A5-C03` + `A6-C03` | Konflik skema `app_settings.payment_settings` flat (`OperationsModule`) vs nested (`PaymentsModule`) |
| **`F-H02`** | `HIGH` | `A1-H02` + `A3-H03` | `PATCH /admin/orders/:id/status` tidak membatasi mutasi `courier`, `actorType` hardcode `'admin'`, tanpa assignment |
| **`F-H04`** | `HIGH` | `A1-H04` + `A2-H03` + `A5-H02` | Tidak ada rate limiting (`@nestjs/throttler`) pada login/checkout/publik + tanpa `items.max` & `.strict()` checkout |
| **`F-H06`** | `HIGH` | `A1-H06` + `A6-H02` | Tanpa global `401` handler, sesi stale di `authStore`, & silent polling terus menembak API saat `401`/`404` |
| **`F-H09`** | `HIGH` | `A2-H05` + `A5-M01` | Timezone lokal browser vs WIB, batas tutup `<=` vs `<`, & FE tidak memanggil `POST /pricing/delivery-quote` |
| **`F-H20`** | `HIGH` | `A4-H06` + `A5-M04` | Schema Mirroring dua arah rusak: silent drop `ProductReviewSection` (terputus dari `order_reviews`) & kategori hanya `name` |
| **`F-H22`** | `HIGH` | `A5-H06` + `A6-H04` + `A5-L03` | Silent review loss + phantom lock `localStorage` & optimistic write tanpa rollback di `syncOperationalSettingsToApi` |
| **`F-H23`** | `HIGH` | `A5-H07` + `A1-M01` + `A1-M04` | Auto-seed owner default di prod + log password plaintext, `accessTokenHash` bocor di JSON, & `?token=` di log error |
| **`F-H25`** | `HIGH` | `A6-H05` + `A1-M02` + `A5-M07` | `/notifikasi` dead shell & edit profil staf hanya lokal (`sangray_v2_staff_profile`) + bocor lintas-akun saat logout |
| **`F-M24`** | `MEDIUM` | `A6-M02` + `A3-L03` | Sisa rute legacy `/v2/...` di 10+ view & bug `InvoiceV2View.handleHeaderBack()` salah cocokkan `/v2/` |
| **`F-M28`** | `MEDIUM` | `A6-M06` + `A4-L04` | Regresi God-View masif (20 view & 5 komponen > 500 baris, 12 view > 1.000 baris) |
| **`F-M29`** | `MEDIUM` | `A6-M07` + `A1-L01` | `AccountV2View` tidak fetch ops settings dari server & `CourierV2View` kirim `Authorization: Bearer ` kosong |
| **`F-L08`** | `LOW` | `A3-L02` + `A4-L01` + `A6-L04` | Nomor WA hardcode (`6281234567890`) & dead demo code ratusan baris (`v2CatalogStorage.ts`, view order/kurir/invoice) |

*(Catatan: 21 baris klaster di atas merangkum 51 entri mentah menjadi 21 ID unik = -30 entri duplikat.)*

---

## 2. Tracker Status Eksekusi Fase Perbaikan

| Fase | Gelombang | Nama Ringkas | Peran Pembangun | Jumlah Temuan | Prioritas | Status |
| :--- | :---: | :--- | :--- | :---: | :---: | :---: |
| **Fix-1** | G1 — DB | Migrasi Drizzle, Constraint, Kuota & Index | `role-database` | 11 | **P0** | `DONE` |
| **Fix-2** | G2 — BE | Security Baseline: Env, CORS, Helmet, Throttler & PG Error Map | `role-backend` | 7 | **P0** | `DONE` |
| **Fix-3** | G2 — BE | Operasional, Skema `payment_settings` Kanonis & RBAC | `role-backend` | 9 | **P0** | `DONE` |
| **Fix-4** | G3 — BE | Integritas Promo & Pricing DTO/Helper | `role-backend` | 4 | **P0** | `DONE` |
| **Fix-5** | G3 — BE | Checkout Core, Kuota, Add-on, Radius, Toko Buka & Idempotency | `role-backend` | 12 | **P0** | `DONE` |
| **Fix-6** | G4 — BE | State Machine Order, Payment Confirm, Expiry & Token Guard | `role-backend` | 12 | **P0** | `DONE` |
| **Fix-7** | G4 — BE | Katalog Atomik, Harga Varian, Add-on Integrity & Soft-Delete | `role-backend` | 7 | **P0** | `DONE` |
| **Fix-8** | G4 — BE | Pre-Order Validation & Banner Hardening | `role-backend` | 5 | **P0** | `DONE` |
| **Fix-9** | G5 — FE | Auth Store, API Client Timeout/401 & Login Flow | `role-frontend` | 6 | **P0** | `DONE` |
| **Fix-10** | G5 — FE | Admin Order Detail & KDS/Kurir/Tracking Polling Hygiene | `role-frontend` | 7 | **P0** | `DONE` |
| **Fix-11** | G6 — FE | Upload Bukti Bayar, QRIS, Invoice API/QR Lokal & Pesan Lagi | `role-frontend` | 8 | **P0** | `DONE` |
| **Fix-12** | G6 — FE | Checkout Pin/Quote/Slots, WIB, COD Limit & Review Sync | `role-frontend` | 10 | **P0** | `DONE` |
| **Fix-13** | G6 — FE | Admin Katalog Atomik, Media Upload, Schema Mirroring & PO/Notif | `role-frontend` | 7 | **P0** | `DONE` |
| **Fix-14** | G7 — BE | Hardening: Revokasi Sesi, Moderasi Review, Payments/Pricing & Dead API | `role-backend` | 4 | **P1** | `DONE` |
| **Fix-15** | G7 — FE | Hardening: Banner Form, Rute `/v2`, Drawer History/Map & `noopener` | `role-frontend` | 7 | **P1** | `DONE` |
| **Fix-16** | G8 — FE | A11y Keyboard/Focus, `transition-all`, Dead Demo Cleanup (`16A`) & God-Views (`16B`) | `role-simplifier` | 5 | **P1** | `DONE — 2026-11-25` |
| **Fix-17** | Final Gate | Re-Audit End-to-End & Smoke Live (+ Opsional Restore Katalog) | `role-inspektur` | Semua | **Gate** | `DONE (GO)` |

---

## 3. Master Register Temuan Terdeduplikasi (91 Unik = 100% dari 121 Mentah)

### A. CRITICAL (`F-C01` .. `F-C19`)

| ID | Severity | Asal Audit | Ringkasan Masalah | Lokasi Utama (`file:baris`) | Fase Target |
| :--- | :---: | :--- | :--- | :--- | :--- |
| **F-C01** | `CRITICAL` | `A1-C01`, `A5-C01` | `verifyOptionalAccessToken` melewati validasi jika token kosong: IDOR, pemalsuan bukti bayar + PII leak, & review hijacking/bombing | `src/modules/orders/orders.repository.ts:545-557, 752, 791, 808, 858` | `Fix-6` |
| **F-C02** | `CRITICAL` | `A1-C02`, `A3-M04`, `A6-C01` | Halaman Detail Pesanan Admin (`AdminOrderDetailV2View`) 100% rusak karena cek `!authStore.token` (selalu `''`) & `err?.status` | `frontend/src/stores/auth.ts:86`; `frontend/src/views/AdminOrderDetailV2View.vue:173-186, 229, 294, 343` | `Fix-10` |
| **F-C03** | `CRITICAL` | `A1-C03` | `AUTH_SECRET` di file `.env` ter-strip oleh `validateEnv` (Zod) sehingga gagal boot di prod / fallback secret default di dev | `src/database/database.module.ts:12-31`; `src/modules/auth/auth.module.ts:117-130` | `Fix-2` |
| **F-C04** | `CRITICAL` | `A1-C04`, `A5-H01` | CORS wildcard reflect (`origin: true`) + `credentials: true` & absennya HTTP security headers (`helmet`, `x-powered-by`) | `src/main.ts:11-28`; `src/database/database.module.ts:17` | `Fix-2` |
| **F-C05** | `CRITICAL` | `A2-C01` | Diskrepansi promo FE vs BE: `POST /checkout` tak panggil `evaluatePromotionsStacking`, bypass `validUntil`/`promoType`/`targetPaymentMethod`, case-sensitive | `src/modules/orders/orders.repository.ts:361-416`; `src/modules/promotions/promotions.helper.ts:136-357` | `Fix-4`, `Fix-5` |
| **F-C06** | `CRITICAL` | `A2-C02` | Tanpa batas kuota promo (`usage_limit`/`usage_count`) dan tanpa penegakan kuota batch PO (`po_batches.max_quota`) | `src/database/schema.ts:24-39, 197-223`; `src/modules/orders/orders.repository.ts:260-300, 366-416` | `Fix-1`, `Fix-5` |
| **F-C07** | `CRITICAL` | `A2-C03` | Bypass validasi kepemilikan add-on (`productId`), `minSelections`/`maxSelections`, `visibleVariantIds`, duplikat add-on, & varian wajib di checkout | `src/modules/orders/orders.repository.ts:152-248` | `Fix-5` |
| **F-C08** | `CRITICAL` | `A2-C04` | Bypass radius pengiriman via fallback koordinat kafe di FE, bug falsy koordinat `(0, 0)` (PG 500), & hardcode `3000m` bentrok setting dinamis | `frontend/src/views/CheckoutV2View.vue:258-266, 889-896`; `src/modules/orders/orders.repository.ts:351-353, 466-467` | `Fix-5`, `Fix-12` |
| **F-C09** | `CRITICAL` | `A2-C05`, `A1-M06`, `A6-C02` | Race condition & gagal idempotency checkout: TOCTOU, expired key crash `23505`, FE generate key baru tiap klik, & replay tanpa `rawAccessToken` | `src/modules/orders/orders.module.ts:52-68`; `src/modules/orders/orders.repository.ts:100-126, 524-532`; `frontend/src/views/CheckoutV2View.vue:851, 930-934` | `Fix-5`, `Fix-12` |
| **F-C10** | `CRITICAL` | `A3-C01` | Tidak ada validasi transisi state machine di `PATCH /admin/orders/:id/status` (free-jump, bypass bayar non-COD, resurrection `cancelled`/`completed`) | `src/modules/orders/orders.repository.ts:649-736`; `src/modules/orders/orders.dto.ts:98-130` | `Fix-6` |
| **F-C11** | `CRITICAL` | `A3-C02` | `POST /admin/payments/:orderId/confirm` izinkan pelunasan order `cancelled` & rentan race condition double-confirm (duplikat baris `payments`) | `src/modules/payments/payments.module.ts:203-255` | `Fix-1`, `Fix-6` |
| **F-C12** | `CRITICAL` | `A3-C03`, `A4-C01`, `A5-H03` | Express JSON limit `100kb` & `catalog.dto.ts max(500)` mematahkan upload bukti transfer (`413`), foto produk (`400`/`413`), & QRIS (`413`) + `GET /admin/orders` bloat | `src/main.ts:11`; `src/modules/catalog/catalog.dto.ts:42, 116`; `src/modules/orders/orders.dto.ts:168`; `frontend/src/components/v2/payment/PaymentBankTransferCard.vue:45-71` | `Fix-2`, `Fix-7`, `Fix-11`, `Fix-13` |
| **F-C13** | `CRITICAL` | `A3-C04`, `A5-H04` | Tanpa validasi skema URL & magic bytes Base64 pada `paymentProofUrl` (browser SSRF admin), `banners.imageUrl`/`targetPath`, `qrisImageUrl`, & lolos SVG di FE | `src/modules/orders/orders.dto.ts:161-175`; `src/modules/banners/banners.dto.ts:21-29`; `src/modules/operations/operations.dto.ts:165`; `frontend/src/components/v2/payment/PaymentBankTransferCard.vue:51` | `Fix-3`, `Fix-6`, `Fix-8`, `Fix-11` |
| **F-C14** | `CRITICAL` | `A4-C02` | Rantai migrasi Drizzle rusak untuk fresh DB (`ENOENT 0006_overjoyed_rhino.sql`, `0007_promotions_po_courier.sql` yatim, `ADD CONSTRAINT` non-idempoten) | `src/database/migrations/meta/_journal.json:48-60`; `src/database/migrations/0006_fluffy_iron_man.sql`; `0007_promotions_po_courier.sql`; `0007_v2_schema_alignment.sql:49, 60-61` | `Fix-1` |
| **F-C15** | `CRITICAL` | `A4-C03`, `A6-H01` | Ekosistem Pre-Order Batch putus total: `poBatchId` hilang di DTO/UI katalog, 5 endpoint PO yatim, `activeBatch=null`, bypass `isActive` & lintas-batch `.limit(1)` | `src/modules/catalog/catalog.dto.ts:110-137`; `src/modules/preorder/preorder.service.ts:25-159`; `src/modules/orders/orders.repository.ts:270-300`; `frontend/src/views/PreorderV2View.vue:41, 100-125` | `Fix-8`, `Fix-13` |
| **F-C16** | `CRITICAL` | `A4-C04` | Simpan/edit produk + varian + add-on di Admin non-atomik (puluhan HTTP request tanpa transaksi DB → korupsi & hilang varian permanen) | `frontend/src/utils/v2CatalogApi.ts:609-788`; `src/modules/catalog/catalog.module.ts:300-382` | `Fix-7`, `Fix-13` |
| **F-C17** | `CRITICAL` | `A5-C02`, `A2-H01` | Checkout tidak validasi status toko tutup/tutup darurat, `isPickupEnabled`, maupun toggle kanal bayar admin + split-brain `app_settings` vs `business_hours` | `src/modules/operations/operations.module.ts:140-216, 484-525`; `src/modules/orders/orders.repository.ts:128-138, 342-359`; `frontend/src/views/CheckoutV2View.vue:129-190` | `Fix-3`, `Fix-5`, `Fix-12` |
| **F-C18** | `CRITICAL` | `A3-H05`, `A5-C03`, `A6-C03` | Konflik skema `app_settings` (`key='payment_settings'`) flat (`OperationsModule`) vs nested (`PaymentsModule`) merusak `GET /payments/instructions/:orderNumber` | `src/modules/operations/operations.module.ts:497-499`; `src/modules/payments/payments.module.ts:84-91, 140-183` | `Fix-3` |
| **F-C19** | `CRITICAL` | `A6-C04` | Fitur "Kirim Struk ke Email" adalah mock `setTimeout` palsu & `InvoiceV2View` tidak pernah memanggil `GET /orders/:orderNumber` (hanya `localStorage`) | `frontend/src/views/InvoiceV2View.vue:236-257, 306-360`; `frontend/src/components/v2/admin/orders/AdminOrderReceiptSheet.vue:64-77` | `Fix-11` |

---

### B. HIGH (`F-H01` .. `F-H26`)

| ID | Severity | Asal Audit | Ringkasan Masalah | Lokasi Utama (`file:baris`) | Fase Target |
| :--- | :---: | :--- | :--- | :--- | :--- |
| **F-H01** | `HIGH` | `A1-H01` | Privilege escalation RBAC: role `courier` bisa CRUD Admin Pre-Order & Pricing (tanpa `RolesGuard`/`@Roles`) | `src/modules/preorder/preorder.controller.ts:37-65`; `src/modules/pricing/pricing.module.ts:42-70` | `Fix-3` |
| **F-H02** | `HIGH` | `A1-H02`, `A3-H03` | `PATCH /admin/orders/:id/status` tak batasi mutasi `courier`, `actorType` hardcode `'admin'`, & `deliveries.courier_id` tanpa assignment | `src/modules/orders/orders.module.ts:159-167`; `src/modules/orders/orders.repository.ts:649-730` | `Fix-6` |
| **F-H03** | `HIGH` | `A1-H03` | Constraint DB lama `admin_users_role_check` dari `0000_initial.sql` tidak terhapus sehingga menolak `role = 'courier'` | `src/database/migrations/0000_initial.sql:7`; `src/database/migrations/0007_v2_schema_alignment.sql:11, 49` | `Fix-1` |
| **F-H04** | `HIGH` | `A1-H04`, `A2-H03`, `A5-H02` | Tanpa rate limiting (`@nestjs/throttler`) pada login/checkout/review + tanpa `items.max` & `.strict()` di `checkoutSchema` | `src/app.module.ts:43-62`; `src/modules/auth/auth.module.ts:330-359`; `src/modules/orders/orders.dto.ts:5-60` | `Fix-2`, `Fix-5` |
| **F-H05** | `HIGH` | `A1-H05` | Tombol "Masuk Demo Cepat" (`loginDevDemo`) membuat sesi palsu di Pinia tanpa cookie backend (semua API `/admin/*` gagal `401`) | `frontend/src/stores/auth.ts:185-206`; `frontend/src/views/StaffLoginV2View.vue:110-147` | `Fix-9` |
| **F-H06** | `HIGH` | `A1-H06`, `A6-H02` | Tanpa global `401` handler, sesi stale ter-cache di `authStore`, bug `err?.status` vs `statusCode`, & silent polling terus menembak API saat `401`/`404` | `frontend/src/api/client.ts:4, 31-40`; `frontend/src/stores/auth.ts:88-91`; `AdminOrdersV2View.vue:234-239`; `CourierV2View.vue:411-418`; `TrackingV2View.vue:216-229` | `Fix-9`, `Fix-10` |
| **F-H07** | `HIGH` | `A2-H02` | Inkonsistensi aturan COD: BE tak larang COD pada `gosend_estimate`, FE tak cek batas maksimal Rp 50.000 | `src/modules/orders/orders.repository.ts:420-425`; `frontend/src/views/CheckoutV2View.vue:669-671` | `Fix-5`, `Fix-12` |
| **F-H08** | `HIGH` | `A2-H04` | Promo `exit_intent` menembus larangan stacking (`isStackable: false`) di BE dan FE | `src/modules/promotions/promotions.helper.ts:211-268`; `frontend/src/utils/v2PromoStorage.ts:817-874` | `Fix-4` |
| **F-H09** | `HIGH` | `A2-H05`, `A5-M01` | Perbedaan timezone (browser vs WIB) & batas tutup (`<=` vs `<`) pada jam buka/peak hour + FE tak memanggil `POST /pricing/delivery-quote` | `frontend/src/utils/v2OperationalStorage.ts:276-291, 330, 393`; `frontend/src/views/CheckoutV2View.vue:170-191, 697-702` | `Fix-12` |
| **F-H10** | `HIGH` | `A2-H06` | Tidak ada validasi slot jadwal pengantaran di backend (`< now` / di luar jam buka) & daftar slot hardcode di frontend | `src/modules/orders/orders.dto.ts:49-50, 84-92`; `frontend/src/views/CheckoutV2View.vue:206-210, 762-776` | `Fix-5`, `Fix-12` |
| **F-H11** | `HIGH` | `A3-H01` | Race condition (TOCTOU) mutasi status paralel di `updateOrderStatus` (tanpa `SELECT ... FOR UPDATE` / conditional `WHERE`) | `src/modules/orders/orders.repository.ts:649-736` | `Fix-6` |
| **F-H12** | `HIGH` | `A3-H02` | Tidak ada expiry pembayaran otomatis di backend — `payment_expired` hanya simulasi client-side di `PaymentV2View.vue` | `frontend/src/views/PaymentV2View.vue:163-168, 283-294, 387-403`; `src/modules/orders/orders.repository.ts` | `Fix-1`, `Fix-6` |
| **F-H13** | `HIGH` | `A3-H04` | Pelunasan COD otomatis tak dicatat ke tabel `payments`, tanpa konfirmasi tunai di DTO, & FE memaksa `paymentStatus = 'paid'` tanpa cek respons server | `src/modules/orders/orders.repository.ts:670-675`; `frontend/src/views/CourierV2View.vue:546, 1429-1452`; `AdminOrderDetailV2View.vue:248` | `Fix-6`, `Fix-10` |
| **F-H14** | `HIGH` | `A3-H06` | `submitPaymentProof` diizinkan pada order COD (`placed`) & tanpa batas re-upload + `PaymentV2View` melabeli order COD (`placed`) "Terverifikasi" | `src/modules/orders/orders.repository.ts:760-789`; `frontend/src/views/PaymentV2View.vue:129-137` | `Fix-6`, `Fix-11` |
| **F-H15** | `HIGH` | `A4-H01` | Varian dengan `priceAdjustment` negatif berlebih menghasilkan `unitPrice < 0` & crash `HTTP 500` (`23514`) saat checkout | `src/modules/catalog/catalog.module.ts:118-187`; `src/modules/orders/orders.repository.ts:229, 241`; `ProductVariantEditorSheet.vue:70-95` | `Fix-7`, `Fix-13` |
| **F-H16** | `HIGH` | `A4-H02` | Celah validasi `PreorderService`/`preorder.dto.ts`: bypass `orderClosesAt > orderOpensAt`, `deliveryDate` mustahil `HTTP 500`, tanpa `ParseUUIDPipe`, tanpa `CHECK max_quota > 0` | `src/modules/preorder/preorder.dto.ts:3-36`; `src/modules/preorder/preorder.service.ts:180-238`; `src/database/schema.ts:32` | `Fix-1`, `Fix-8` |
| **F-H17** | `HIGH` | `A4-H03` | Integritas add-on group & `visibleVariantIds` rapuh: grup wajib 0 opsi, hapus opsi terakhir, orphan `visibleVariantIds`, `radio`/`tab` `maxSelections > 1` | `src/modules/catalog/catalog.dto.ts:75-108`; `src/modules/catalog/catalog.module.ts:189-238` | `Fix-7` |
| **F-H18** | `HIGH` | `A4-H04` | Split-brain keranjang & "Pesan Lagi" tanpa revalidasi katalog server + bug mapping `a.optionId \|\| a.id` (bukan `a.addonOptionId`) di `PaymentV2View` | `frontend/src/views/PaymentV2View.vue:470-507`; `frontend/src/stores/cart.ts:63-187` | `Fix-11` |
| **F-H19** | `HIGH` | `A4-H05` | Hard-delete kategori & produk tanpa proteksi relasi aktif (produk yatim `category_id=NULL`, histori `order_items.product_id=NULL`, kategori nonaktif tampil di publik) | `src/modules/catalog/catalog.module.ts:102-106, 160-168`; `src/modules/catalog/catalog.repository.ts:61-103` | `Fix-7` |
| **F-H20** | `HIGH` | `A4-H06`, `A5-M04` | Pelanggaran Schema Mirroring dua arah: silent drop `ProductReviewSection` (rating/best-seller terputus dari `order_reviews`) & form kategori admin hanya input `name` | `frontend/src/views/AdminProductFormV2View.vue:76-81, 490-513`; `ProductReviewSection.vue`; `frontend/src/views/AdminMenuV2View.vue:58-63, 244-319` | `Fix-13` |
| **F-H21** | `HIGH` | `A5-H05` | Privilege escalation RBAC: role `staff` dapat mengubah rekening bank, QRIS & profil bisnis lewat `PUT /admin/operations/settings` | `src/modules/operations/operations.module.ts:596-607` | `Fix-3` |
| **F-H22** | `HIGH` | `A5-H06`, `A6-H04`, `A5-L03` | Silent review loss & phantom lock `localStorage` saat API ulasan gagal + optimistic write tanpa rollback di `syncOperationalSettingsToApi` | `frontend/src/utils/v2OrderReviewStorage.ts:382-411`; `V2OrderReviewModal.vue:101-117`; `v2OperationalStorage.ts:919-954` | `Fix-12` |
| **F-H23** | `HIGH` | `A5-H07`, `A1-M01`, `A1-M04` | Kebocoran rahasia: auto-seed password default owner di prod + log plaintext, `accessTokenHash` bocor di JSON order, & `?token=` dicatat `GlobalExceptionFilter` | `src/modules/auth/auth.module.ts:137-160`; `src/modules/orders/orders.repository.ts:921-932`; `src/common/http.common.ts:95-98` | `Fix-2`, `Fix-6` |
| **F-H24** | `HIGH` | `A6-H03` | Overlapping polling & background polling tanpa guard (`isFetching` terpisah, `visibilityState`, `AbortController`) di KDS Admin & Kurir | `frontend/src/views/AdminOrdersV2View.vue:201-207, 503-515`; `frontend/src/views/CourierV2View.vue:385-402, 670-674` | `Fix-10` |
| **F-H25** | `HIGH` | `A6-H05`, `A1-M02`, `A5-M07` | `/notifikasi` dead shell permanen (`addNotification` tak pernah dipanggil) & edit profil staf hanya lokal (`sangray_v2_staff_profile`) + bocor lintas-akun saat logout | `frontend/src/stores/notifications.ts:75`; `frontend/src/components/v2/V2Header.vue:91`; `frontend/src/views/AdminAccountV2View.vue:56, 172-188`; `frontend/src/stores/auth.ts:150-165` | `Fix-9`, `Fix-13` |
| **F-H26** | `HIGH` | `A6-H06` | `api/client.ts` rentan `SyntaxError` pada response JSON kosong/terpotong, tanpa timeout, & tanpa pesan ramah `413`/`429`/offline | `frontend/src/api/client.ts:14-43` | `Fix-9` |

---

### C. MEDIUM (`F-M01` .. `F-M29`)

| ID | Severity | Asal Audit | Ringkasan Masalah | Lokasi Utama (`file:baris`) | Fase Target |
| :--- | :---: | :--- | :--- | :--- | :--- |
| **F-M01** | `MEDIUM` | `A1-M03` | Logout tidak merevokasi token server-side & `AdminAuthGuard` masih menerima header Bearer token | `src/modules/auth/auth.module.ts:270-274, 352-366` | `Fix-14` |
| **F-M02** | `MEDIUM` | `A1-M05` | Staf yang sudah terautentikasi tidak di-redirect otomatis saat membuka `/login` | `frontend/src/router/index.ts:201-204` | `Fix-9` |
| **F-M03** | `MEDIUM` | `A2-M01` | Unhandled `500` error akibat `BigInt()` tanpa validasi ketat di `POST /pricing/delivery-quote` & `POST /promotions/auto-applicable` | `src/modules/pricing/pricing.dto.ts:14`; `src/modules/promotions/promotions.controller.ts:52-63` | `Fix-4` |
| **F-M04** | `MEDIUM` | `A2-M02` | Entropi `orderNumber` rendah (4 digit acak tanpa retry) & memakai tanggal UTC (bukan WIB) | `src/modules/orders/orders.repository.ts:428-430` | `Fix-5` |
| **F-M05** | `MEDIUM` | `A2-M03` | Tabel `payments` tak diisi saat checkout, tarif `deliveryPricingRules` diabaikan, & koordinat kafe hardcode di 3 lokasi berbeda | `src/modules/orders/orders.repository.ts:438-535`; `src/modules/pricing/pricing.service.ts:25-31, 169-191`; `frontend/src/stores/location.ts:5-9` | `Fix-14` |
| **F-M06** | `MEDIUM` | `A2-M04` | `createPromotionSchema` izinkan diskon persentase > 100% & `findAutoApplicablePromotion` abaikan `validUntil` | `src/modules/promotions/promotions.dto.ts:38-39`; `src/modules/promotions/promotions.service.ts:166-220` | `Fix-4` |
| **F-M07** | `MEDIUM` | `A2-M05` | Pelanggaran aturan `Number()` atas BIGINT di `CheckoutV2View`, tanpa batas qty 50 di `cart.ts`, & fallback promo lokal tidak sinkron | `frontend/src/views/CheckoutV2View.vue:303-304, 375-376`; `frontend/src/stores/cart.ts:102-140`; `v2PromoStorage.ts:780-795` | `Fix-12` |
| **F-M08** | `MEDIUM` | `A2-M06` | Header `Idempotency-Key` tanpa validasi panjang maksimal (`varchar(100)` → PG `22001` 500) | `src/modules/orders/orders.module.ts:52-56` | `Fix-5` |
| **F-M09** | `MEDIUM` | `A3-M01` | Timestamp `deliveries` (`assignedAt`/`pickedUpAt`/`deliveredAt`) selalu `NULL`, COD lompati `confirmedAt`, & cancel detail admin tanpa `cancellationReason` | `src/modules/orders/orders.repository.ts:668-732`; `frontend/src/views/AdminOrderDetailV2View.vue:297-301` | `Fix-6`, `Fix-10` |
| **F-M10** | `MEDIUM` | `A3-M02` | QRIS fallback merender matriks QR dummy & NMID palsu hardcoded (`ID1026000123456`) + `placehold.co` | `frontend/src/components/v2/payment/PaymentQrisCard.vue:20-46, 151-191`; `src/modules/payments/payments.module.ts:53` | `Fix-11` |
| **F-M11** | `MEDIUM` | `A3-M03` | Residu fallback `localStorage` bukti bayar (`sangray_v2_payment_proofs`) & rute demo pembayaran publik (`/pembayaran/demo-*`) aktif di produksi | `frontend/src/views/PaymentV2View.vue:63-65, 226-281`; `adminOrderHelpers.ts:307-314`; `v2OrderHelper.ts:193-205` | `Fix-11` |
| **F-M12** | `MEDIUM` | `A3-M05` | `InvoiceV2View.vue` membocorkan `accessToken` pelanggan ke pihak ketiga (`https://api.qrserver.com/v1/create-qr-code/`) | `frontend/src/views/InvoiceV2View.vue:153-160` | `Fix-11` |
| **F-M13** | `MEDIUM` | `A3-M06` | DTO Order/Payment tanpa `.strict()` & parameter `:id`/`:orderId` tanpa `ParseUUIDPipe` (picu PG `22P02` 500) | `src/modules/orders/orders.dto.ts:98-175`; `src/modules/payments/payments.dto.ts:3-24`; `orders.module.ts:149-167`; `payments.module.ts:297-305` | `Fix-6` |
| **F-M14** | `MEDIUM` | `A4-M01` | Tabel junction `banner_products` & `banner_promotions` tanpa Composite PK / Unique Constraint | `src/database/schema.ts:300-318`; `src/database/migrations/0006_fluffy_iron_man.sql:17-29` | `Fix-1` |
| **F-M15** | `MEDIUM` | `A4-M02` | Hilangnya index pada kolom FK & filter panas (`order_items`, `order_item_addons`, `order_discounts`, `promotions`, `deliveries`, `products`, `orders`) | `src/database/schema.ts:128, 145-146, 155, 190, 204, 227` | `Fix-1` |
| **F-M16** | `MEDIUM` | `A4-M03` | Inkonsistensi case-sensitivity nama varian (`product_variants`) & `originalPrice <= price` tidak divalidasi di backend | `src/database/schema.ts:61, 70`; `src/modules/catalog/catalog.module.ts:123-132, 170-187`; `catalog.dto.ts:118` | `Fix-1`, `Fix-7` |
| **F-M17** | `MEDIUM` | `A4-M04` | Reorder produk di `AdminMenuV2View.vue` mengirim N request `PATCH` paralel tanpa batch endpoint/transaksi | `frontend/src/views/AdminMenuV2View.vue:120-147`; `frontend/src/utils/v2CatalogApi.ts:450-459` | `Fix-7`, `Fix-13` |
| **F-M18** | `MEDIUM` | `A4-M05` | Penanganan error DB tidak merata di `CatalogService` & `PreorderService` (`23514` CHECK violation / `22P02` → HTTP 500) | `src/modules/catalog/catalog.module.ts:49-60, 102-238`; `src/modules/preorder/preorder.service.ts:180-238` | `Fix-2` |
| **F-M19** | `MEDIUM` | `A5-M02` | `GET /banners/:slug` abaikan jadwal `startsAt`/`endsAt`, `:id` tanpa UUID validation, & rentang tanggal tak divalidasi (`endsAt >= startsAt`) | `src/modules/banners/banners.service.ts:148-161`; `banners.controller.ts:62-77`; `banners.dto.ts:34-35, 58-59` | `Fix-8` |
| **F-M20** | `MEDIUM` | `A5-M03` | Form admin banner menyunat 6 kolom skema (`imageUrl`, `content`, `startsAt`, `endsAt`, `productIds`, `promotionIds`) & absennya moderasi ulasan admin | `frontend/src/components/v2/admin/promos/AdminBannerManagerSection.vue:80-94, 577-775`; `src/modules/orders/orders.module.ts:132-168` | `Fix-14`, `Fix-15` |
| **F-M21** | `MEDIUM` | `A5-M05` | `getDeliverySlots()` hardcoded 09:00–21:00 & mengabaikan `delivery_operations` serta hari libur | `src/modules/operations/operations.module.ts:325-422` | `Fix-3` |
| **F-M22** | `MEDIUM` | `A5-M06` | `window.open(..., '_blank')` tanpa `'noopener,noreferrer'` di 7 titik frontend (reverse tabnabbing) | `AdminOrderDetailV2View.vue:502`; `CourierV2View.vue:570, 576, 610`; `V2ProfileQuickDrawer.vue:58`; `V2ShareMenuDrawer.vue:82, 88, 94` | `Fix-15` |
| **F-M23** | `MEDIUM` | `A6-M01` | 20+ endpoint backend yatiman (*dead endpoints*) tidak pernah dipanggil frontend (memperbesar attack surface & duplikasi) | `operations.module.ts`, `payments.module.ts`, `pricing.module.ts`, `promotions.controller.ts`, `orders.module.ts`, `preorder.controller.ts` | `Fix-14` |
| **F-M24** | `MEDIUM` | `A6-M02`, `A3-L03` | Sisa rute legacy `/v2/...` di 10+ view & bug `InvoiceV2View.handleHeaderBack()` salah cocokkan prefix `/v2/` | `frontend/src/views/InvoiceV2View.vue:275-289`; `V2Header.vue:91`; 10+ view lainnya | `Fix-15` |
| **F-M25** | `MEDIUM` | `A6-M03` | `OrdersV2View.vue` melakukan burst hingga 25 request paralel pada mount & `window.focus` tanpa feedback error | `frontend/src/views/OrdersV2View.vue:327-373, 420` | `Fix-10` |
| **F-M26** | `MEDIUM` | `A6-M04` | Manipulasi langsung `window.history.pushState` & `history.back()` pada drawer berbenturan dengan Vue Router | `frontend/src/components/v2/V2MenuFilterDrawer.vue:54-70`; `frontend/src/components/v2/V2OutletDrawer.vue:89-103` | `Fix-15` |
| **F-M27** | `MEDIUM` | `A6-M05` | Race condition Nominatim (tanpa `AbortController`), non-OK silent handling, & uncleaned timer `invalidateSize` di `V2AddressMapSheet.vue` | `frontend/src/components/v2/V2AddressMapSheet.vue:86-115, 139-151, 195-197` | `Fix-15` |
| **F-M28** | `MEDIUM` | `A6-M06`, `A4-L04` | Regresi God-View masif: 20 view & 5 komponen > 500 baris (12 view > 1.000 baris, termasuk seluruh layar Katalog & Pre-Order) | `frontend/src/views/*V2View.vue` (20 file); `frontend/src/components/v2/*` (5 file) | `Fix-16` |
| **F-M29** | `MEDIUM` | `A6-M07`, `A1-L01` | `AccountV2View.vue` tak fetch ops settings dari server & `CourierV2View.vue` mengirim header `Authorization: Bearer ` kosong | `frontend/src/views/AccountV2View.vue:50-62`; `frontend/src/views/CourierV2View.vue:405, 518-521` | `Fix-10`, `Fix-15` |

---

### D. LOW (`F-L01` .. `F-L17`)

| ID | Severity | Asal Audit | Ringkasan Masalah | Lokasi Utama (`file:baris`) | Fase Target |
| :--- | :---: | :--- | :--- | :--- | :--- |
| **F-L01** | `LOW` | `A1-L02` | Perbandingan hash token non-constant-time (`!==`) di `PaymentsService.getInstructions` | `src/modules/payments/payments.module.ts:166` | `Fix-3` |
| **F-L02** | `LOW` | `A1-L03` | `AdminAccountV2View.vue` memanggil `GET /admin/promotions` saat login sebagai `COURIER` (`403` noise) | `frontend/src/views/AdminAccountV2View.vue:531-539` | `Fix-9` |
| **F-L03** | `LOW` | `A1-L04` | `.env.example` belum mendokumentasikan `AUTH_SECRET` dan `CORS_ORIGIN` | `.env.example:1-4` | `Fix-2` |
| **F-L04** | `LOW` | `A2-L01` | Promo `free_delivery` dicatat dengan diskon Rp 0 pada pesanan `pickup` | `src/modules/orders/orders.repository.ts:404-406, 514-522` | `Fix-5` |
| **F-L05** | `LOW` | `A2-L02` | Konstanta `MAX_CAFE_COURIER_DISTANCE_M = 3000` di `location.ts` tak sinkron dengan default `1` km | `frontend/src/stores/location.ts:12` | `Fix-12` |
| **F-L06** | `LOW` | `A2-L03` | Tidak ada notifikasi/konfirmasi selisih harga jika harga katalog/promo berubah saat user di halaman checkout | `frontend/src/views/CheckoutV2View.vue:911-984` | `Fix-12` |
| **F-L07** | `LOW` | `A3-L01` | Tabel `payment_webhook_events` dan `couriers` yatim (dead schema) | `src/database/schema.ts:183-186, 269-274` | `Fix-1` |
| **F-L08** | `LOW` | `A3-L02`, `A4-L01`, `A6-L04` | Nomor WA kasir hardcode (`6281234567890`), dead demo code ratusan baris (`v2CatalogStorage.ts`, `OrdersV2View`, `CourierV2View`, `InvoiceV2View`, `AdminOrderDetailV2View`), & favorit berbasis `slug` | `TrackingV2View.vue:96`; `OrdersV2View.vue:124-292, 587`; `CourierV2View.vue:158-375`; `v2CatalogStorage.ts:97-1056`; `InvoiceV2View.vue:65-120` | `Fix-16` |
| **F-L09** | `LOW` | `A3-L04` | Status `refunded` & `partially_refunded` tidak dikenali mapper UI pembayaran (dilabeli `'BELUM BAYAR'`) | `TrackingV2View.vue:508`; `adminOrderHelpers.ts:276`; `AdminOrderReceiptSheet.vue:123` | `Fix-15` |
| **F-L10** | `LOW` | `A4-L02` | `seed.ts` menjalankan `TRUNCATE TABLE ... orders ... CASCADE` tanpa guard `NODE_ENV` | `src/database/seed.ts:20-43` | `Fix-1` |
| **F-L11** | `LOW` | `A4-L03` | Wildcard `%` dan `_` pada pencarian katalog (`ILIKE`) tidak di-escape | `src/modules/catalog/catalog.repository.ts:72-75` | `Fix-7` |
| **F-L12** | `LOW` | `A5-L01` | Validasi `weeklySchedule` tak cegah duplikat `day` & edge case cross-midnight di `isTimeInWindow` | `src/modules/operations/operations.dto.ts:84-90`; `src/modules/operations/operations.module.ts:84-98, 148-205` | `Fix-3` |
| **F-L13** | `LOW` | `A5-L02` | Inkonsistensi data default pembayaran & jam buka antar-file | `src/modules/operations/operations.dto.ts:167-169, 224-232, 268-270`; `operations.module.ts:112-121`; `v2OperationalStorage.ts:162-164` | `Fix-3` |
| **F-L14** | `LOW` | `A5-L04` | Relasi `productIds`/`promotionIds` tidak valid pada CRUD banner memicu HTTP `500` (FK `23503`) | `src/modules/banners/banners.service.ts:381-399, 461-485` | `Fix-8` |
| **F-L15** | `LOW` | `A6-L01` | Pelanggaran aksesibilitas keyboard pada kartu interaktif non-semantik (`<article @click>`) | `frontend/src/views/AdminOrdersV2View.vue:1043, 1330`; `frontend/src/views/NotificationsV2View.vue:175, 263` | `Fix-16` |
| **F-L16** | `LOW` | `A6-L02` | Penghapusan indikator fokus (`outline-none`) tanpa pengganti `focus-visible` pada 3 range slider | `V2MenuFilterDrawer.vue:357`; `AccountDeliveryCoverageSheet.vue:108`; `AccountDeliveryOperationsSheet.vue:346` | `Fix-16` |
| **F-L17** | `LOW` | `A6-L03` | 84 kemunculan `transition-all` di seluruh komponen & view V2 | `V2AddressMapSheet.vue`, `V2BottomNav.vue`, `V2FulfillmentSwitcher.vue`, `V2MenuFilterDrawer.vue`, dll. | `Fix-16` |

---

## 4. Roadmap Fase Perbaikan Bertahap (Phase-Gated)

> [!IMPORTANT]
> **Aturan Phase-Gating & Konteks:**
> 1. Setiap fase dikerjakan oleh **1 peran pembangun** dan menyentuh **maksimal 3–5 file aplikasi**.
> 2. Jalankan **`/compact`** setiap **2 fase selesai** untuk menjaga headroom konteks >= 50%.
> 3. **Gelombang P0 (`Fix-1` s/d `Fix-13`)** menutup 100% temuan `CRITICAL` & `HIGH`. **Gelombang P1 (`Fix-14` s/d `Fix-16`)** menutup seluruh `MEDIUM` & `LOW` tersisa.

---

### GELOMBANG P0 — WAJIB RILIS (`Fix-1` s/d `Fix-13`)

#### `Fix-1` — Fondasi Database, Rantai Migrasi Drizzle & Guard Seed (Gelombang 1 — P0)
- **Peran Pembangun:** `role-database`
- **Temuan Ditutup:** `F-C14`, `F-C06` *(DB)*, `F-C11` *(DB)*, `F-H03`, `F-H12` *(DB)*, `F-H16` *(DB)*, `F-M14`, `F-M15`, `F-M16` *(DB)*, `F-L07`, `F-L10`
- **Target File (5 file):**
  1. `src/database/migrations/meta/_journal.json`
  2. `src/database/migrations/0008_audit_hardening.sql` *(migrasi maju idempoten baru)*
  3. `src/database/schema.ts`
  4. `src/database/seed.ts`
  5. `docs/project-map.md` *(+ catatan `payment_webhook_events`/`couriers` di `docs/decisions.md`)*
- **Ringkasan Perubahan:**
  - Sinkronkan `_journal.json` (selaraskan `0006_fluffy_iron_man` dan pastikan seluruh kolom `0007_promotions_po_courier` terjamin ada secara idempoten).
  - Buat migrasi `0008_audit_hardening.sql` (semua `IF EXISTS`/`IF NOT EXISTS`): drop `admin_users_role_check`, tambah `promotions.usage_limit`/`usage_count`/`max_uses_per_customer`, `orders.po_batch_id`/`payment_expires_at`, partial unique index `payments_order_paid_uq` pada `payments(order_id) WHERE status = 'paid'`, `CHECK (max_quota IS NULL OR max_quota > 0)` di `po_batches`, composite PK pada `banner_products` & `banner_promotions`, index FK/filter panas, dan functional unique index `product_variants(product_id, lower(name))`.
  - Tambahkan guard keras `NODE_ENV === 'production'` di awal `src/database/seed.ts`.
- **Bukti Verifikasi:** Jalankan migrasi pada DB aktif & dry-run fresh DB (atau verifikasi `psql` `\d+` untuk seluruh constraint/index), serta `npm run build` hijau.

#### `Fix-2` — Backend Security Baseline: Env, CORS, Helmet, Rate Limit & PG Error Mapper (Gelombang 2 — P0)
- **Peran Pembangun:** `role-backend`
- **Temuan Ditutup:** `F-C03`, `F-C04`, `F-C12` *(limit body Express)*, `F-H04` *(rate limit)*, `F-H23` *(auto-seed prod & sanitasi log)*, `F-M18`, `F-L03`
- **Target File (5 file aplikasi + `.env.example`):**
  1. `src/main.ts`
  2. `src/app.module.ts`
  3. `src/database/database.module.ts`
  4. `src/modules/auth/auth.module.ts`
  5. `src/common/http.common.ts`
  *(+ `.env.example`, `package.json` untuk `helmet` & `@nestjs/throttler` via live registry ping)*
- **Ringkasan Perubahan:**
  - Tambah `AUTH_SECRET` ke `envSchema` (wajib >= 32 char saat `NODE_ENV=production`) dan dokumentasikan di `.env.example`.
  - Pasang `helmet()`, `disable('x-powered-by')`, larang CORS `*` + `credentials: true` di produksi (wajib whitelist eksplisit), dan setel limit `express.json` terukur (sesuai Keputusan #1).
  - Pasang `@nestjs/throttler` global + batas ketat pada `POST /admin/auth/login`, `POST /checkout`, dan `POST /orders/:orderNumber/review`.
  - Nonaktifkan auto-seed owner hardcoded di `NODE_ENV=production` dan hapus log password plaintext.
  - Sanitasi query `?token=` di `GlobalExceptionFilter` serta sentralisasi mapping error PostgreSQL (`23505` ➔ `409`, `23503`/`23514`/`22P02`/`22008` ➔ `400`).
- **Bukti Verifikasi:** `npm run build`, `npm test`, `curl -I /api/v1/health` (verifikasi header `helmet` & tanpa `X-Powered-By`), uji `429` pada login, dan uji `AUTH_SECRET` terbaca dari `.env`.

> **`[/compact]` — Wajib rekomendasikan `/compact` ke user setelah `Fix-2` selesai (2 fase).**

#### `Fix-3` — Backend Operasional, Skema `payment_settings` Kanonis & RBAC (Gelombang 2 — P0)
- **Peran Pembangun:** `role-backend`
- **Temuan Ditutup:** `F-C18`, `F-C17` *(sumber tunggal ops)*, `F-C13` *(`qrisImageUrl`)*, `F-H01`, `F-H21`, `F-M21`, `F-L01`, `F-L12`, `F-L13`
- **Target File (5 file):**
  1. `src/modules/operations/operations.module.ts`
  2. `src/modules/operations/operations.dto.ts`
  3. `src/modules/payments/payments.module.ts` *(bagian `getSettings`, `getInstructions`, `updateSettings`)*
  4. `src/modules/preorder/preorder.controller.ts` *(tambah `RolesGuard` + `@Roles`)*
  5. `src/modules/pricing/pricing.module.ts` *(tambah `RolesGuard` + `@Roles`)*
- **Ringkasan Perubahan:**
  - Konsolidasikan `app_settings.payment_settings` ke satu skema kanonis (gunakan `normalizePaymentChannelSettings` di `PaymentsService.getSettings` & `getInstructions`), dan gunakan `safeTimingEqual` di `getInstructions`.
  - Satukan sumber kebenaran operasional (`store_operations` & `business_hours`), perbaiki `getDeliverySlots()` agar membaca `delivery_operations` + hari libur, serta perbaiki `closesNextDay` & keunikan `weeklySchedule.day` + seragamkan konstanta default.
  - Tambah validasi whitelist URL untuk `qrisImageUrl`.
  - Tambah `RolesGuard` + `@Roles('owner', 'manager', 'staff')` di `PreorderController` & `AdminPricingController`, dan batasi perubahan `paymentSettings`/`businessProfile`/`deliveryOperations` di `AdminOperationsController` hanya untuk `@Roles('owner', 'manager')`.
- **Bukti Verifikasi:** `npm run build`, `curl` sebagai `courier` ke `/admin/preorder/batches` & `/admin/pricing/rules` (`403`), `curl` sebagai `staff` ubah rekening (`403`), serta uji `PUT /admin/operations/settings` diikuti `GET /payments/instructions/:orderNumber` tetap mengembalikan rekening/QRIS utuh.

#### `Fix-4` — Backend Integritas Promo & Pricing DTO/Helper (Gelombang 3 — P0)
- **Peran Pembangun:** `role-backend`
- **Temuan Ditutup:** `F-C05` *(helper promo bersama)*, `F-H08`, `F-M03`, `F-M06`
- **Target File (5 file):**
  1. `src/modules/promotions/promotions.helper.ts`
  2. `src/modules/promotions/promotions.dto.ts`
  3. `src/modules/promotions/promotions.service.ts`
  4. `src/modules/promotions/promotions.controller.ts`
  5. `src/modules/pricing/pricing.dto.ts`
- **Ringkasan Perubahan:**
  - Perbaiki aturan `isStackable` pada `exit_intent` di `promotions.helper.ts` agar patuh terhadap voucher/promo non-stackable.
  - Tambah `.superRefine` pada `promotions.dto.ts` agar `percentage` berada di rentang `1..100` dan tambah cek `validUntil` pada `findAutoApplicablePromotion`.
  - Pasang `ZodValidationPipe` pada `POST /promotions/auto-applicable` dan gunakan `nonNegativeBigInt` di `pricing.dto.ts` agar input invalid mengembalikan `400` (bukan `500`).
- **Bukti Verifikasi:** `npm run build`, unit test promo stacking (`exit_intent` + non-stackable), dan `curl` payload `subtotal: "abc"` ke `/pricing/delivery-quote` & `/promotions/auto-applicable` (`400 Bad Request`).

> **`[/compact]` — Wajib rekomendasikan `/compact` ke user setelah `Fix-4` selesai (2 fase).**

#### `Fix-5` — Backend Checkout Core, Kuota, Add-on/Radius, Toko Buka & Idempotency (Gelombang 3 — P0)
- **Peran Pembangun:** `role-backend`
- **Temuan Ditutup:** `F-C05`, `F-C06`, `F-C07`, `F-C08` *(BE)*, `F-C09` *(BE)*, `F-C17` *(BE)*, `F-H04` *(`items.max` + `.strict()`)*, `F-H07` *(BE)*, `F-H10` *(BE)*, `F-M04`, `F-M08`, `F-L04`
- **Target File (3 file):**
  1. `src/modules/orders/orders.dto.ts`
  2. `src/modules/orders/orders.module.ts`
  3. `src/modules/orders/orders.repository.ts` *(bagian `createGuestOrder` & `checkIdempotency`)*
- **Ringkasan Perubahan:**
  - Tambah `.strict()`, `items.max(50)`, `addons.max(20)`, tolak koordinat `(0,0)`, validasi `deliverySlotStart > now` & `deliverySlotEnd > deliverySlotStart`, dan validasi panjang `Idempotency-Key <= 100`.
  - Satukan kalkulasi promo checkout dengan `evaluatePromotionsStacking` (validasi `validUntil`, `promoType`, `targetPaymentMethod`, `poBatchId`, `applicableCourier`, `.toUpperCase()`, tolak `free_delivery` pada `pickup`).
  - Lakukan increment atomik `promotions.usage_count` dan pengecekan/lock kuota `po_batches.max_quota` + `isActive = true` + tolak keranjang lintas-batch.
  - Validasi kepemilikan add-on (`productId`), `minSelections`/`maxSelections`, `visibleVariantIds`, duplikat add-on, dan varian wajib.
  - Validasi toko sedang buka (WIB), `isPickupEnabled`, dan toggle `payment_settings`; hapus hardcode `3000m`; blokir COD untuk `gosend_estimate`.
  - Lakukan klaim idempotency atomik di dalam transaksi (tangkap `23505`, hapus expired key), selaraskan kontrak replay `rawAccessToken`, dan ubah `orderNumber` ke tanggal WIB + entropi 6 char `crypto.randomBytes` + retry.
- **Bukti Verifikasi:** `npm run build`, uji `curl` paralel dengan `Idempotency-Key` sama (tidak `500`), uji bypass add-on/radius/COD GoSend/toko tutup/kuota promo (semua ditolak `400`/`409`).

#### `Fix-6` — Backend State Machine Order, Payment Confirm, Expiry & Token Guard (Gelombang 4 — P0)
- **Peran Pembangun:** `role-backend`
- **Temuan Ditutup:** `F-C01`, `F-C10`, `F-C11`, `F-C13` *(BE bukti bayar)*, `F-H02`, `F-H11`, `F-H12`, `F-H13` *(BE)*, `F-H14` *(BE)*, `F-H23` *(`accessTokenHash`)*, `F-M09` *(BE)*, `F-M13`
- **Target File (4 file):**
  1. `src/modules/orders/orders.repository.ts` *(bagian `updateOrderStatus`, `submitPaymentProof`, `createOrderReview`, `getOrderReview`, `enrichOrderDetails`)*
  2. `src/modules/orders/orders.dto.ts` *(bagian `updateOrderStatusSchema`, `submitPaymentProofSchema`)*
  3. `src/modules/payments/payments.module.ts` *(bagian `confirmPayment` & `ParseUUIDPipe`)*
  4. `src/modules/payments/payments.dto.ts`
- **Ringkasan Perubahan:**
  - Ganti `verifyOptionalAccessToken` menjadi **wajib token** (`safeTimingEqual`) pada `submitPaymentProof`, `createOrderReview`, & `getOrderReview`; buang `accessTokenHash` dari `enrichOrderDetails()`; kecualikan `paymentProofUrl` dari list `GET /admin/orders` bila Base64.
  - Terapkan peta transisi state machine eksplisit + `SELECT ... FOR UPDATE` di `updateOrderStatus` (blokir mutasi dari `completed`/`cancelled`, larang proses non-COD belum `paid`, larang `delivering` untuk `pickup`, batasi `courier` hanya `ready -> delivering -> completed` pada `cafe_courier`, catat `actorType: 'courier'`, isi `confirmedAt` & timestamp `deliveries`, catat baris `payments` saat pelunasan COD + flag konfirmasi tunai).
  - Terapkan `SELECT ... FOR UPDATE` + tolak `cancelled` di `PaymentsService.confirmPayment`.
  - Implementasikan `payment_expires_at` (lazy expiration + sweeper berkala `payment_expired`).
  - Batasi `submitPaymentProof` hanya untuk `awaiting_payment` non-COD, tolak URL eksternal/relative path bebas, validasi magic bytes PNG/JPEG/WebP (atau path upload terverifikasi sesuai Keputusan #1), serta tambah `.strict()` & `ParseUUIDPipe`.
- **Bukti Verifikasi:** `npm run build`, `curl` tanpa token ke `/payment-proof` & `/review` (`401`), `curl` loncat status `awaiting_payment -> completed` (`400`), `curl` confirm payment pada order `cancelled` (`409`), dan `curl` double-confirm paralel (hanya 1 baris `payments`).

> **`[/compact]` — Wajib rekomendasikan `/compact` ke user setelah `Fix-6` selesai (2 fase).**

#### `Fix-7` — Backend Katalog Atomik, Harga Varian, Add-on Integrity & Soft-Delete (Gelombang 4 — P0)
- **Peran Pembangun:** `role-backend`
- **Temuan Ditutup:** `F-C12` *(BE catalog media/imagePath)*, `F-C16` *(BE atomik)*, `F-H15`, `F-H17`, `F-H19`, `F-M16` *(BE)*, `F-M17` *(BE)*, `F-L11`
- **Target File (3–4 file):**
  1. `src/modules/catalog/catalog.dto.ts`
  2. `src/modules/catalog/catalog.module.ts`
  3. `src/modules/catalog/catalog.repository.ts`
  *(+ 1 modul upload `src/modules/media/media.module.ts` jika user memilih Opsi B di Keputusan #1)*
- **Ringkasan Perubahan:**
  - Tambah `poBatchId` ke `createProductSchema`/`updateProductSchema`, perbaiki validasi `imagePath` (validasi protokol aman + panjang selaras Keputusan #1), dan validasi `originalPrice > price`.
  - Buat endpoint atomik `PUT /admin/catalog/products/:id` (update produk + varian + grup + opsi dalam 1 `db.transaction()`), dukung mapping `visibleVariantIds` pada `POST /products`, dan buat `PATCH /admin/catalog/products/reorder` (batch transaksi).
  - Validasi `product.price + variant.priceAdjustment >= 0n` & duplikat varian case-insensitive.
  - Jaga integritas add-on group (`options.length >= minSelections`, blokir hapus opsi terakhir grup wajib, `radio`/`tab` `maxSelections = 1`, bersihkan `visibleVariantIds` saat varian dihapus).
  - Proteksi hapus kategori (`409` jika masih ada produk), ubah hapus produk yang punya `order_items` menjadi arsip/soft-delete (`isActive = false`), filter kategori aktif di publik, dan escape `%`/`_`/`\` pada `ILIKE`.
- **Bukti Verifikasi:** `npm run build`, uji `PUT /admin/catalog/products/:id` (tukar nama 2 varian & ubah add-on atomik), uji varian negatif berlebih (`400`), uji hapus kategori berisi produk (`409`).

#### `Fix-8` — Backend Pre-Order & Banner Hardening (Gelombang 4 — P0)
- **Peran Pembangun:** `role-backend`
- **Temuan Ditutup:** `F-C13` *(banners URL)*, `F-C15` *(BE PO)*, `F-H16`, `F-M19`, `F-L14`
- **Target File (5 file):**
  1. `src/modules/preorder/preorder.dto.ts`
  2. `src/modules/preorder/preorder.service.ts`
  3. `src/modules/banners/banners.controller.ts`
  4. `src/modules/banners/banners.dto.ts`
  5. `src/modules/banners/banners.service.ts`
- **Ringkasan Perubahan:**
  - `Preorder`: `.strict()`, validasi kalender riil `deliveryDate >= orderClosesAt`, validasi lintas-field `orderClosesAt > orderOpensAt` di `updateBatch`, `ParseUUIDPipe`, dan perbaiki `getActiveBatch()` agar memfilter `eq(products.poBatchId, batch.id)` serta menghitung `bookedCount`/`remainingQuota` akurat (kecualikan `cancelled`).
  - `Banners`: validasi whitelist URL `imageUrl` & path internal `targetPath` (tolak `//` & `javascript:`), `.max()` pada `imageUrl`/`content`, validasi `endsAt >= startsAt`, filter jadwal `startsAt`/`endsAt` di `getBannerBySlug` publik, `ParseUUIDPipe`, dan validasi/tangkap FK `23503` untuk `productIds`/`promotionIds`.
- **Bukti Verifikasi:** `npm run build`, `curl` `PATCH /admin/preorder/batches/abc` (`400`), `deliveryDate: "2026-02-31"` (`400`), `targetPath: "//evil.com"` (`400`), dan `GET /banners/:expired-slug` (`404`).

> **`[/compact]` — Wajib rekomendasikan `/compact` ke user setelah `Fix-8` selesai (2 fase).**

#### `Fix-9` — Frontend Auth Store, API Client Timeout/401 & Login Flow (Gelombang 5 — P0)
- **Peran Pembangun:** `role-frontend`
- **Temuan Ditutup:** `F-H05`, `F-H06` *(core)*, `F-H25` *(profil staf)*, `F-H26`, `F-M02`, `F-L02`
- **Target File (5 file):**
  1. `frontend/src/api/client.ts`
  2. `frontend/src/stores/auth.ts`
  3. `frontend/src/router/index.ts`
  4. `frontend/src/views/StaffLoginV2View.vue`
  5. `frontend/src/views/AdminAccountV2View.vue`
- **Ringkasan Perubahan:**
  - `client.ts`: bungkus `res.json()` dengan `try/catch`, tambah timeout default (`AbortController`), petakan network error/`413`/`429`/`5xx` ke pesan Indonesia ramah, dan tambah callback global `401` untuk endpoint `/admin/*` (reset `authStore` + redirect `/login?redirect=...`).
  - `auth.ts` & `StaffLoginV2View.vue`: hapus `loginDevDemo` mock tanpa cookie (sambungkan tombol dev demo ke `authStore.login` dengan kredensial dev backend atau sembunyikan di prod), bersihkan `sangray_v2_staff_profile` saat `logout()`.
  - `router/index.ts`: auto-redirect staf terautentikasi yang membuka `/login` ke `/admin` atau `/kurir`.
  - `AdminAccountV2View.vue`: cegah `COURIER` memanggil `fetchAdminPromosFromApi()`, dan terapkan Keputusan #2 untuk edit profil staf.
- **Bukti Verifikasi:** `cd frontend && npm run build`, uji login + hapus cookie di DevTools ➔ aksi admin otomatis redirect `/login`, uji buka `/login` saat aktif ➔ auto-redirect, uji login sebagai `courier` buka `/admin/account` ➔ 0 error `403`.

#### `Fix-10` — Frontend Admin Order Detail & KDS/Kurir/Tracking Polling Hygiene (Gelombang 5 — P0)
- **Peran Pembangun:** `role-frontend`
- **Temuan Ditutup:** `F-C02`, `F-H06` *(polling stop)*, `F-H13` *(FE `paymentStatus`)*, `F-H24`, `F-M09` *(FE `cancellationReason`)*, `F-M25`, `F-M29` *(`CourierV2View` Bearer kosong)*
- **Target File (5 file):**
  1. `frontend/src/views/AdminOrderDetailV2View.vue`
  2. `frontend/src/views/AdminOrdersV2View.vue`
  3. `frontend/src/views/CourierV2View.vue`
  4. `frontend/src/views/TrackingV2View.vue`
  5. `frontend/src/views/OrdersV2View.vue`
- **Ringkasan Perubahan:**
  - `AdminOrderDetailV2View.vue`: hapus seluruh cek `!authStore.token` & header `Authorization: Bearer`, perbaiki `err?.status` ➔ `err instanceof ApiError && err.statusCode === 401`, kirim `cancellationReason: note` saat batal, dan pakai `updated.paymentStatus` dari server.
  - `AdminOrdersV2View.vue` & `CourierV2View.vue`: tambah flag `isFetching` terpisah (mencegah overlap silent polling), `AbortController`, guard `document.visibilityState === 'hidden'`, hentikan polling saat `401`, hapus header `Authorization: Bearer ` kosong di `CourierV2View`, dan kirim flag konfirmasi tunai COD.
  - `TrackingV2View.vue` & `OrdersV2View.vue`: hentikan polling saat `401`/`404`; batasi refresh `OrdersV2View` hanya untuk pesanan non-terminal dengan concurrency limit + indikator error.
- **Bukti Verifikasi:** `cd frontend && npm run build`, uji buka `/admin/orders/:id` & eksekusi verifikasi bayar / ubah status / batal (berhasil tanpa ditendang ke `/admin`), cek Network tab tidak ada header `Bearer ` kosong maupun request paralel tumpang tindih.

> **`[/compact]` — Wajib rekomendasikan `/compact` ke user setelah `Fix-10` selesai (2 fase).**

#### `Fix-11` — Frontend Upload Bukti Bayar, QRIS, Invoice API/QR Lokal & Pesan Lagi (Gelombang 6 — P0)
- **Peran Pembangun:** `role-frontend`
- **Temuan Ditutup:** `F-C12` *(FE bukti bayar)*, `F-C13` *(FE filter SVG)*, `F-C19`, `F-H14` *(FE)*, `F-H18`, `F-M10`, `F-M11`, `F-M12`
- **Target File (5 file):**
  1. `frontend/src/views/PaymentV2View.vue`
  2. `frontend/src/components/v2/payment/PaymentBankTransferCard.vue`
  3. `frontend/src/components/v2/payment/PaymentQrisCard.vue`
  4. `frontend/src/views/InvoiceV2View.vue`
  5. `frontend/src/components/v2/admin/orders/AdminOrderReceiptSheet.vue`
- **Ringkasan Perubahan:**
  - `PaymentBankTransferCard.vue`: gunakan `compressImageToWebpDataUrl` (atau upload multipart sesuai Keputusan #1) & batasi `accept="image/png,image/jpeg,image/webp"` (tolak SVG).
  - `PaymentV2View.vue`: perbaiki `isPaymentConfirmed` murni dari `paymentStatus === 'paid'` (arahkan COD ke `/tracking/:id`), batasi rute `/pembayaran/demo-*` hanya di `DEV`, jadikan respons API sumber kebenaran bukti bayar, perbaiki mapping `a.addonOptionId || a.optionId` + revalidasi `fetchPublicCatalog()` saat "Pesan Lagi", tampilkan error jika `/payments/instructions` gagal.
  - `PaymentQrisCard.vue`: hapus matriks QR dummy & NMID palsu hardcoded; tampilkan state belum terkonfigurasi bila kosong.
  - `InvoiceV2View.vue` & `AdminOrderReceiptSheet.vue`: sambungkan `loadInvoice()` ke `GET /api/v1/orders/:orderNumber?token=...`, generate QR Code secara lokal di browser (hapus `api.qrserver.com`), dan terapkan Keputusan #2 untuk tombol "Kirim Struk ke Email".
- **Bukti Verifikasi:** `cd frontend && npm run build`, uji upload screenshot > 500 KB di `/pembayaran/:id` (sukses `200`), uji buka `/invoice/:id?t=...` di tab incognito (data muncul dari server & 0 request ke `api.qrserver.com`), uji Pesan Lagi produk ber-addon.

#### `Fix-12` — Frontend Checkout Pin/Quote/Slots, WIB, COD Limit & Review/Ops Sync (Gelombang 6 — P0)
- **Peran Pembangun:** `role-frontend`
- **Temuan Ditutup:** `F-C08` *(FE)*, `F-C09` *(FE)*, `F-C17` *(FE)*, `F-H07` *(FE)*, `F-H09`, `F-H10` *(FE)*, `F-H22`, `F-M07`, `F-L05`, `F-L06`
- **Target File (5 file + `v2OrderReviewStorage.ts`):**
  1. `frontend/src/views/CheckoutV2View.vue`
  2. `frontend/src/stores/cart.ts`
  3. `frontend/src/stores/location.ts`
  4. `frontend/src/utils/v2OperationalStorage.ts`
  5. `frontend/src/components/v2/V2OrderReviewModal.vue` *(+ `frontend/src/utils/v2OrderReviewStorage.ts`)*
- **Ringkasan Perubahan:**
  - `CheckoutV2View.vue`: hapus fallback koordinat ke `SANGRAY_CAFE_COORDS` (wajib pin peta untuk delivery), buat `checkoutAttemptKey` persisten (`crypto.randomUUID()`), blokir submit saat toko tutup, tambahkan cek `grandTotal <= 50000n` pada `isCodAllowed`, panggil `POST /pricing/delivery-quote` & `GET /operations/delivery-slots`, kirim string BIGINT (tanpa `Number()`), dan tampilkan toast bila `serverOrder.totalAmount !== grandTotal`.
  - `cart.ts` & `location.ts`: terapkan batas qty `<= 50` dan hapus hardcode `MAX_CAFE_COURIER_DISTANCE_M = 3000`.
  - `v2OperationalStorage.ts`: gunakan `Intl.DateTimeFormat(..., { timeZone: 'Asia/Jakarta', hourCycle: 'h23' })`, samakan batas tutup `< endMinutes`, dan tulis `localStorage` hanya setelah API sukses di `syncOperationalSettingsToApi`.
  - `V2OrderReviewModal.vue` & `v2OrderReviewStorage.ts`: ubah ke server-first (kirim API dulu, cek `result.synced`, tampilkan error jujur tanpa phantom lock jika gagal).
- **Bukti Verifikasi:** `cd frontend && npm run build`, uji checkout delivery tanpa pin (terblokir), uji retry jaringan dengan key sama, uji kirim review saat offline (tidak terkunci palsu).

> **`[/compact]` — Wajib rekomendasikan `/compact` ke user setelah `Fix-12` selesai (2 fase).**

#### `Fix-13` — Frontend Admin Katalog Atomik, Media Upload, Schema Mirroring & PO/Notifikasi (Gelombang 6 — P0)
- **Peran Pembangun:** `role-frontend`
- **Temuan Ditutup:** `F-C12` *(FE foto produk)*, `F-C15` *(FE PO)*, `F-C16` *(FE atomik)*, `F-H15` *(FE)*, `F-H20`, `F-H25` *(notifikasi)*, `F-M17` *(FE)*
- **Target File (5 file inti):**
  1. `frontend/src/utils/v2CatalogApi.ts`
  2. `frontend/src/views/AdminProductFormV2View.vue` *(+ `ProductIdentitySection.vue` & `ProductVariantEditorSheet.vue`)*
  3. `frontend/src/views/AdminMenuV2View.vue`
  4. `frontend/src/views/PreorderV2View.vue` *(+ `HomeV2View.vue` sesuai Keputusan #3)*
  5. `frontend/src/components/v2/V2Header.vue` *(sesuai Keputusan #2 untuk ikon notifikasi)*
- **Ringkasan Perubahan:**
  - `v2CatalogApi.ts`: panggil endpoint atomik `PUT /admin/catalog/products/:id` dan `PATCH /admin/catalog/products/reorder`; sertakan `poBatchId`; simpan `imagePath` di `mapApiCategory`.
  - `AdminProductFormV2View.vue`: sambungkan upload foto sesuai Keputusan #1, hapus `ProductReviewSection` silent drop, tambah pemilih `poBatchId` (sesuai Keputusan #3), dan validasi `price + priceAdjustment >= 0` di `ProductVariantEditorSheet.vue`.
  - `AdminMenuV2View.vue`: lengkapi form kategori sesuai Schema Mirroring (`description`, `imagePath`, `sortOrder`, `isActive`, `slug` terkunci saat edit) dan pakai batch reorder.
  - `PreorderV2View.vue` & `V2Header.vue`: terapkan Keputusan #3 (hubungkan `GET /preorder/active-batch` atau sembunyikan menu PO) dan Keputusan #2 (notifikasi dead shell).
- **Bukti Verifikasi:** `cd frontend && npm run build`, uji buat/edit produk + upload foto + tukar nama varian + simpan kategori lengkap (100% sukses atomik & persisten setelah reload).

---

### GELOMBANG P1 — HARDENING, POLISHING & REFACTORING (`Fix-14` s/d `Fix-16`)

#### `Fix-14` — Backend Hardening: Revokasi Sesi, Moderasi Review, Payments/Pricing & Dead API (Gelombang 7 — P1)
- **Peran Pembangun:** `role-backend`
- **Temuan Ditutup:** `F-M01`, `F-M05`, `F-M20` *(BE moderasi review)*, `F-M23`
- **Target File (5 file):**
  1. `src/modules/auth/auth.module.ts` *(tambah mekanisme revokasi sesi server-side `tokenVersion` & hapus penerimaan Bearer token di `AdminAuthGuard`)*
  2. `src/modules/orders/orders.module.ts` *(tambah `GET /admin/orders/reviews` & `DELETE /admin/orders/:id/review` khusus `owner`/`manager`)*
  3. `src/modules/orders/orders.repository.ts` *(insert baris awal `payments` saat checkout jika disepakati, & query moderasi review)*
  4. `src/modules/pricing/pricing.service.ts` *(sumber tunggal koordinat kafe & rasionalisasi `deliveryPricingRules`)*
  5. `docs/contract/` *(pembaruan kontrak & depresiasi/hapus dead endpoints terverifikasi)*
- **Bukti Verifikasi:** `npm run build`, `npm test`, uji token lama pasca-logout ditolak `401`, uji moderasi review oleh `owner` (`200`) vs `staff` (`403`).

> **`[/compact]` — Wajib rekomendasikan `/compact` ke user setelah `Fix-14` selesai (2 fase).**

#### `Fix-15` — Frontend Hardening: Banner Form, Rute `/v2`, Drawer History/Map, `noopener` & Status Mapper (Gelombang 7 — P1) `[DONE — 2026-11-25]`
- **Laporan Eksekusi:** [2026-11-25-frontend-fix-15-p1-hardening.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/reports/2026-11-25-frontend-fix-15-p1-hardening.md)
- **Peran Pembangun:** `role-frontend`
- **Temuan Ditutup:** `F-M20` *(FE form banner)*, `F-M22`, `F-M24`, `F-M26`, `F-M27`, `F-M29` *(`AccountV2View`)*, `F-L09`
- **Target File (5 file utama + sapuan ringan `/v2/` & `noopener`):**
  1. `frontend/src/components/v2/admin/promos/AdminBannerManagerSection.vue` *(lengkapi `imageUrl`, `content`, `startsAt`, `endsAt`, `productIds`, `promotionIds`)*
  2. `frontend/src/components/v2/V2AddressMapSheet.vue` *(`AbortController`, handle `!res.ok`, cleanup timer `invalidateSize`)*
  3. `frontend/src/components/v2/V2MenuFilterDrawer.vue` & `V2OutletDrawer.vue` *(perbaiki `history.pushState`/`history.back()` agar tidak bentrok Vue Router)*
  4. `frontend/src/views/AccountV2View.vue` *(panggil `fetchOperationalSettingsFromApi()` di `onMounted`)*
  5. `frontend/src/utils/adminOrderHelpers.ts` *(helper `getPaymentStatusLabel` untuk 5 status DB + perbaiki `InvoiceV2View.handleHeaderBack()`, hapus prefix `/v2/` & tambah `'noopener,noreferrer'` pada 7 `window.open`)*
- **Bukti Verifikasi:** `cd frontend && npm run build`, `grep -rn "/v2/" frontend/src/views/` = 0 residu navigasi, `grep -rn "window.open(" frontend/src/` semua menyertakan `noopener,noreferrer`.

#### `Fix-16` — Frontend A11y, Dead Demo Cleanup, `transition-all` & God-View Decomposition (Gelombang 8 — P1) `[DONE — 2026-11-25]`
- **Peran Pembangun:** `role-simplifier`
- **Temuan Ditutup:** `F-L08` *(DONE)*, `F-L15` *(DONE)*, `F-L16` *(DONE)*, `F-L17` *(DONE)*, `F-M28` *(DONE)*
- **Target File:**
  - *Sub-batch 16A (A11y, `transition-all` & Dead Demo) — **[DONE — 2026-11-25]** ([Laporan Fix-16A](file:///home/kangjessy/Documents/projects/sangray-app/docs/reports/2026-11-25-simplifier-fix-16a-cleanup-a11y.md)):* `AccountStaffProfileSheet.vue` & `ProductReviewSection.vue` (dihapus), `v2CatalogStorage.ts`, `adminOrderHelpers.ts`, `v2OperationalStorage.ts`, `OrdersV2View.vue`, `CourierV2View.vue`, `InvoiceV2View.vue`, `AdminOrderDetailV2View.vue`, `TrackingV2View.vue`, `PaymentV2View.vue`, `AdminOrdersV2View.vue`, `NotificationsV2View.vue`, 3 komponen range slider, & 15 file `transition-all` (`-2.013` baris bersih, `transition-all` 78 ➔ 0, `6281234567890` 6 ➔ 0, build `exit 0`).
  - *Sub-batch 16B (God-View Decomposition `F-M28`) — **[DONE — 2026-11-25]**:* Seluruh 9 *God-Views* (`CheckoutV2View`, `AdminOrdersV2View`, `AdminPromosV2View`, `TrackingV2View`, `CourierV2View`, `AdminOrderDetailV2View`, `OrdersV2View`, `ProductDetailV2View`, `MenuV2View`) dipecah menjadi 11 composables & sub-komponen domain terisolasi (`12.088` ➔ `2.938` baris, `-75,7%`, seluruh parent view `<= 523` baris):
    - Batch 1: [2026-11-25-simplifier-fix-16b-batch1.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/reports/2026-11-25-simplifier-fix-16b-batch1.md)
    - Batch 2: [2026-11-25-simplifier-fix-16b-batch2.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/reports/2026-11-25-simplifier-fix-16b-batch2.md)
    - Batch 3 (FINAL): [2026-11-25-simplifier-fix-16b-batch3.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/reports/2026-11-25-simplifier-fix-16b-batch3.md)
- **Bukti Verifikasi:** `cd frontend && npm run build` (`exit 0`, 15.32s, 0 error TypeScript), `grep -rn "transition-all" frontend/src/` = 0, `grep -rn "6281234567890" frontend/src/` = 0, seluruh 9 parent views `< 600` baris.

> **`[/compact]` — Wajib rekomendasikan `/compact` ke user setelah `Fix-16` selesai (2 fase).**

---

### FINAL GATE (`Fix-17`)

#### `Fix-17` — Final Re-Audit End-to-End & Smoke Live (+ Opsional Restore Katalog)
- **Peran:** `role-inspektur` (**MODE AUDIT SAJA / READ-ONLY**)
- **Ruang Lingkup:**
  - Verifikasi silang penutupan seluruh `F-C01..F-C19`, `F-H01..F-H26` (serta `F-M..`/`F-L..` bila P1 dijalankan).
  - Verifikasi build penuh BE & FE (`npm run build`), tes otomatis, dan smoke test adversarial (`curl` + uji alur UI live: login staf ➔ katalog ➔ checkout ➔ pembayaran ➔ verifikasi admin ➔ kurir ➔ ulasan).
  - Pembaruan `CHANGELOG.md` dan kesiapan opsional restore katalog menu produksi Sangray.
- **Bukti Verifikasi:** Laporan final `docs/reports/YYYY-MM-DD-inspektur-final-reaudit.md` berstatus **SIAP RILIS** dengan 0 temuan `CRITICAL` dan 0 `HIGH`.

---

## 5. Keputusan Desain yang Memerlukan Persetujuan User Sebelum Eksekusi

Sebelum `Fix-1` dimulai, ada **4 keputusan produk/arsitektur** yang perlu persetujuan eksplisit user agar peran pembangun tidak menebak:

1. **Strategi Upload Gambar (Bukti Transfer, Foto Produk, & QRIS) — Terkait `F-C12`, `F-C13`:**
   - **Opsi A *(Rekomendasi Cepat & Praktis — Tanpa Infra Baru)*:** Naikkan limit JSON Express ke `3mb`, wajibkan kompresi WebP client-side (`<= 300–500 KB`) di semua form upload, perbesar batas `catalog.dto.ts` & validasi **magic bytes Base64** di backend, serta kecualikan kolom gambar Base64 dari query list `GET /admin/orders`.
   - **Opsi B *(Standar Produksi Jangka Panjang)*:** Bangun endpoint `POST /api/v1/admin/media/upload` & `POST /api/v1/orders/:orderNumber/payment-proof` berbasis `multipart/form-data` (`multer`) ke disk lokal terisolasi (atau S3/GCS/R2) dan simpan hanya URL/path di PostgreSQL.

2. **Fitur Mock / Belum Ada Backend ("Kirim Struk ke Email", Pusat Notifikasi `/notifikasi`, & Edit Profil Staf) — Terkait `F-C19`, `F-H25`:**
   - **Opsi A *(Rekomendasi — Jujur & Cepat Rilis)*:** Sembunyikan/hapus sementara tombol "Kirim Struk ke Email" (mock `setTimeout`) dan ikon lonceng `/notifikasi` (dead shell), serta jadikan profil staf di `/admin/account` **read-only** dari data server (hapus penyimpanan lokal palsu).
   - **Opsi B *(Bangun Penuh Sekarang)*:** Bangun integrasi SMTP email struk, tabel + endpoint notifikasi, dan endpoint `PATCH /admin/auth/profile` di backend sekarang *(menambah 1–2 fase kerja tambahan)*.

3. **Ekosistem Pre-Order Batch (`po_batches`) — Terkait `F-C15`, `F-H16`:**
   - **Opsi A *(Rekomendasi Jika PO Belum Dipakai Saat Launching)*:** Rapikan validasi backend (`isActive`, kuota, DTO, RBAC) di `Fix-3`/`Fix-5`/`Fix-8`, lalu **sembunyikan sementara** tab/menu Pre-Order di navigasi pelanggan hingga UI manajemen batch PO di admin siap dibangun.
   - **Opsi B *(Aktifkan Penuh Saat Launching)*:** Sambungkan `GET /preorder/active-batch` di `PreorderV2View` & `HomeV2View`, tambahkan input `poBatchId` di form produk, dan bangun halaman CRUD Batch PO di panel Admin sekarang.

4. **Cakupan Eksekusi Fase Perbaikan:**
   - **Opsi A *(Rekomendasi Bertahap)*:** Jalankan **Gelombang P0 (`Fix-1` s/d `Fix-13`)** terlebih dahulu (menutup 100% `CRITICAL` & `HIGH`), lalu lakukan **Final Re-Audit (`Fix-17`) + Uji Live + Restore Katalog**. Gelombang **P1 (`Fix-14` s/d `Fix-16`)** dijalankan menyusul pasca-stabil.
   - **Opsi B *(Tuntas Sekaligus)*:** Jalankan seluruh **P0 + P1 (`Fix-1` s/d `Fix-17`)** secara berurutan sebelum uji live & restore katalog.

---

## 6. Keputusan Desain Terkunci (Disetujui User — 2026-11-24)

Seluruh 4 keputusan desain di atas telah **disetujui user dengan Opsi A**:
1. **Upload Gambar:** Opsi A — Naikkan limit JSON Express ke `3mb` + kompresi WebP FE + validasi magic bytes Base64 di BE + eksklusi Base64 pada list `GET /admin/orders`.
2. **Fitur Mock/Lokal:** Opsi A — Sembunyikan sementara tombol "Kirim Struk ke Email" & `/notifikasi`, serta jadikan profil staf di `/admin/account` read-only dari data server.
3. **Pre-Order Batch:** Opsi A — Rapikan validasi BE (`isActive`, kuota, DTO, RBAC) & sembunyikan sementara menu Pre-Order di pelanggan hingga UI admin PO siap.
4. **Cakupan Eksekusi:** Opsi A — Eksekusi **P0 (`Fix-1` s/d `Fix-13`) + `Fix-17`** dulu, lalu uji live & restore katalog. Gelombang P1 (`Fix-14`..`Fix-16`) menyusul pasca-stabil.
