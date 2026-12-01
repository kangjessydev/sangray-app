# Laporan Konsolidasi Audit Gelombang 1 — Fase 1B (`orders` Module)

- **Tanggal:** 2026-11-30
- **Fase / Cakupan:** Gelombang 1 — Fase 1B (`orders` backend, integrasi FE Admin/Kurir/Customer, kontrak API, & test suite)
- **Tim Audit:** `role-inspektur`, `role-bug-hunter`, `role-security`, `role-research` (dikonsolidasikan oleh `role-asisten`)
- **Mode:** **Audit-Only (Strict Read-Only)** — tidak ada perubahan kode pada `src/` maupun `frontend/`.
- **Handoff Brief:** [121-asisten-to-audit-team-gelombang1-fase1b-orders.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/121-asisten-to-audit-team-gelombang1-fase1b-orders.md)

---

## 1. Ringkasan Eksekutif

Audit Fase 1B menemukan **6 Blocker P0**, **11 Temuan Kritis P1** (termasuk temuan gabungan lintas peran), serta **11 Temuan P2/P3** pada modul `orders` dan integrasinya dengan frontend & database:

- **Blocker Produksi (P0):**
  1. Transisi `placed -> preparing` dari Admin FE ditolak backend dengan `409 Conflict` (`[INS-1B-03]`).
  2. Sinkronisasi ADR-013 rusak di Admin & Kurir FE karena hardcode `'cash'` dan `'gosend'`/`'cafe_courier'` (`[INS-1B-04]`).
  3. Promo *auto-apply* dengan `maxUsesPerCustomer` memblokir checkout pelanggan berulang dengan `409 ConflictException` alih-alih melewati promo tersebut (`[BUG-1B-01]`).
  4. Order diskon 100% (`totalAmount = 0n`) macet permanen karena melanggar constraint DB `payments_paid_amount_positive_ck` (`23514`) (`[BUG-1B-02]`/`[SEC-1B-12]`).
  5. Celah **BOLA/IDOR & kebocoran PII/bukti bayar massal** pada role `courier` (`[SEC-1B-01]`).
  6. Akar masalah **10 integration spec backend yang gagal** akibat mismatch seed user, kode metode DB live, dan schema `store_operations` (`[INS-1B-01]`/`[INS-1B-02]`).
- **Risiko Operasional Tinggi (P1):**
  - `DISABLE_AUTO_SEED=true` (aktif di `.env:5`) membuat `OrdersRepository.onModuleInit()` berhenti lebih awal sehingga **mematikan sweeper `payment_expired` sepenuhnya** (`[BUG-1B-03]`).
  - Idempotent replay mengembalikan `rawAccessToken: null` dan `trackingUrl` tanpa token sehingga memicu error di FE & `401` bagi pelanggan (`[BUG-1B-04]`/`[INS-1B-05]`).

---

## 2. Kontrol Positif yang Sudah Berjalan Baik

1. **Idempotency & Concurrency Lock Dasar:** Transaksi pembuatan order sudah mengunci kuota promo dengan `FOR UPDATE` (`orders.repository.ts`) dan mengembalikan kuota promo via `restoreOrderPromoQuotasInTx` saat order kedaluwarsa/dibatalkan (hasil perbaikan Fase 1A Batch P1-C).
2. **Checkout Schema Bounds Awal:** `checkoutSchema` (`orders.dto.ts:60-76`) sudah membatasi panjang `deliveryType` (`.max(40)`) dan `paymentMethodCode` (`.max(40)`).
3. **Database Constraint Perlindungan Pembayaran:** Constraint `payments_paid_amount_positive_ck` (`status <> 'paid' OR amount > 0`, `schema.ts:246-247`) berhasil mencegah catatan pembayaran `paid` bernilai nol masuk ke DB secara diam-diam (meski mengungkap bug P0 #4 pada alur diskon 100%).

---

## 3. Temuan Blocker (P0)

### P0 #1 — `[INS-1B-03]` State Machine FE↔BE Putus (`placed -> preparing` mengembalikan `409 Conflict`)
- **Bukti:**
  - Backend `orders.dto.ts:180-189, 272-279`: `ORDER_ALLOWED_TRANSITIONS.placed` hanya mengizinkan `['confirmed', 'cancelled']`.
  - Frontend `useAdminOrders.ts:564-575, 712-714`, `AdminOrderDetailActionBar.vue:39-48`, dan `useAdminOrderDetail.ts:234-242` langsung mengirim `{ status: 'preparing' }` pada order berstatus `placed` (mis. `cash` / `cash_pickup`).
- **Dampak:** Admin/Kasir tidak dapat memproses pesanan tunai/pickup langsung ke tahap `preparing` dan selalu terkena `409 Conflict`.

### P0 #2 — `[INS-1B-04]` Sinkronisasi ADR-013 Rusak di Admin & Kurir FE
- **Bukti:**
  - `AdminOrderDetailActionBar.vue:27`: hardcode `paymentMethodCodeSnapshot !== 'cash'`, menjebak metode `cash_pickup` / `pay_on_fulfillment` pada langkah konfirmasi pembayaran.
  - `useCourierDashboard.ts:280-282, 295-297`: hardcode `'cash'`.
  - `adminOrderHelpers.ts:80-87` (`getOrderDeliveryType`): hanya mengecek `gosend*` dan melakukan fallback untuk semua lainnya menjadi `'cafe_courier'` alih-alih membaca `pricingRuleSnapshot.fulfillmentKind`.
- **Dampak:** Kurir eksternal kustom gagal diproses atau memicu `403` pada aksi kurir, dan metode bayar non-`'cash'` berbasis *pay on fulfillment* terjebak di UI Admin.

### P0 #3 — `[BUG-1B-01]` Promo Auto-Apply + `maxUsesPerCustomer` Memblokir Checkout Pelanggan Berulang
- **Bukti:**
  - `orders.repository.ts:921-938, 1060-1109`
  - `promotions.helper.ts:30, 175-444`
- **Detail:** `evaluatePromotionsStacking()` tidak menerima `customerPhone`, sehingga promo *auto-apply* tetap dimasukkan ke `appliedPromos`. Di dalam transaksi, validasi `maxUsesPerCustomer` melempar `409 ConflictException` alih-alih melewati promo yang sudah mencapai batas pemakaian pelanggan tersebut.
- **Dampak:** Pelanggan yang pernah memakai promo *auto-apply* tidak bisa melakukan checkout sama sekali selama promo aktif.

### P0 #4 — `[BUG-1B-02]` / `[SEC-1B-12]` Order Diskon 100% (`totalAmount = 0n`) Rusak Permanen
- **Bukti:**
  - `orders.repository.ts:947-950, 1209-1220, 1500-1542`
  - `payments.module.ts:398-421`
  - `schema.ts:246-247` (`payments_paid_amount_positive_ck`: `status <> 'paid' OR amount > 0`)
- **Detail:** Checkout tetap menyisipkan baris `payments` dengan `amount=0n, status='pending'`. Saat pembayaran dikonfirmasi atau diselesaikan via COD menjadi `status='paid', amount=0n`, PostgreSQL menolak dengan error `23514` (`payments_paid_amount_positive_ck`).
- **Dampak:** Order gratis (diskon 100%) tidak dapat dikonfirmasi maupun diselesaikan.

### P0 #5 — `[SEC-1B-01]` BOLA/IDOR & Kebocoran Massal PII/Bukti Bayar pada Role `courier`
- **Bukti:**
  - `orders.module.ts:156-160, 184-192`
  - `orders.repository.ts:1316-1471, 1970-1985`
- **Detail:** Akun dengan role `courier` dapat melihat daftar dan detail **seluruh order** (termasuk `pickup`, `gosend`, dan riwayat historis) lengkap dengan PII pelanggan serta Base64 `paymentProofUrl`. Selain itu, `updateOrderStatus` tidak memeriksa atau mengikat `deliveries.courierId` (`couriers.admin_user_id`), serta tidak membatasi field sensitif seperti `prepEstimateMinutes`, `completionNotes`, maupun `gosendDriverNote`.
- **Dampak:** Pelanggaran kontrol akses horizontal & vertikal (BOLA/IDOR) yang mengekspos data pribadi pelanggan dan memungkinkan manipulasi status/catatan order milik pihak lain.

### P0 #6 — `[INS-1B-01]` / `[INS-1B-02]` Akar Masalah 10 Integration Spec Backend yang Gagal
- **Bukti:**
  - 9 spec (`orders.spec.ts:190-198`, `catalog.spec.ts:69-74`, `payments.spec.ts:26-31`, `preorder.spec.ts:36-41`, `promotions.spec.ts:26-31`, `notifications.spec.ts:34-35`, `banners.spec.ts:34-39`, `operations.spec.ts:25-30`, `pricing.spec.ts:165-170`) melakukan hardcode login `owner@sangray.id`, padahal `auth.module.ts:169-196` hanya melakukan seed akun tersebut saat `count(*) === 0` dan DB live `admin_users` hanya berisi `admin@sangraykopi.store` -> gagal `401`.
  - `orders.spec.ts:166-183, 440-460, 628-659` juga hardcode `cafe_courier`/`gosend_estimate` (DB live memakai `kurir_kafe`/`gosend`), mengirim `pickup`+`cash` sambil mengharapkan `/50\.000/`, serta memakai slot same-day `23:00`.
  - `adr013-dynamic-checkout.spec.ts:92-101, 195-214` gagal karena `payment_methods` `cash` di DB live memiliki `allowed_order_types=["delivery","pickup"]` & `max_order_amount=NULL`, dan blok `before()` menulis key schema `store_operations` yang salah (`isTemporaryClosed`, `dayOfWeek` alih-alih `isOpen`, `day` sesuai `operations.dto.ts:152-181`) sehingga fallback ke `business_hours` (gagal setelah 21:00/22:00 WIB).

---

## 4. Temuan Kritis & Menengah (P1)

| ID | Sumber | Deskripsi & Dampak | Bukti (`file:baris`) |
| :--- | :--- | :--- | :--- |
| **P1-01** | `[BUG-1B-03]` | `OrdersRepository.onModuleInit()` langsung `return` saat `DISABLE_AUTO_SEED=true` (aktif di `.env:5`), sehingga **mematikan sweeper `payment_expired` sepenuhnya**. Order kadaluarsa tidak pernah dibersihkan otomatis. | `orders.repository.ts:141-143, 238-241`; `.env:5` |
| **P1-02** | `[BUG-1B-04]` / `[INS-1B-05]` | Idempotent replay mengembalikan `rawAccessToken: null` dan `trackingUrl` tanpa token. FE `useCheckoutSubmit.ts` melempar error, pelanggan terkena `401` pada tracking/pembayaran; tabel `idempotency_keys` juga belum punya sweeper berkala. | `orders.module.ts:76-85`; `orders.repository.ts:506-512`; `useCheckoutSubmit.ts:527-533` |
| **P1-03** | `[BUG-1B-05]` / `[SEC-1B-07]` | `POST /orders/:orderNumber/payment-proof` menerima `{}` atau `{ paymentProofUrl: null }`, tetap mengisi `paymentSubmittedAt: now` dan membekukan `isOrderPaymentExpired()` secara permanen. Tidak ada `@Throttle`, memicu spam notifikasi admin, dan limit body `3mb` dipasang global. | `orders.dto.ts:418-433`; `orders.repository.ts:1725-1745`; `main.ts:48-49` |
| **P1-04** | `[BUG-1B-06]` | Multi-entity TOCTOU di `createGuestOrder`: pembacaan di luar TX (`536-986`) vs eksekusi di dalam TX (`994-1255`). Di dalam TX, `promotions` hanya dicek ulang untuk `isActive`/`usageLimit`/`maxUsesPerCustomer` (bukan `discountValue`/`endsAt`/`minimumSubtotal`/dll.), dan `products`/`variants`/`addons`/`paymentMethods`/`storeStatus` tidak divalidasi ulang di TX. | `orders.repository.ts:536-986, 994-1255` |
| **P1-05** | `[BUG-1B-07]` | Pre-order delivery mengirim `scheduledSlotStart: undefined` ke `calculateQuote()`, menyebabkan order pre-order yang dibuat malam hari di luar jam operasional kurir ditolak. | `orders.repository.ts:905-906` |
| **P1-06** | `[BUG-1B-08]` | Pembatalan order oleh Admin membiarkan `payments.status` tertahan di `'pending'` (atau `'paid'` tanpa pelacakan refund). | `orders.repository.ts:1544-1611` |
| **P1-07** | `[SEC-1B-02]` / `[BUG-1B-13]` | `codCashConfirmed` bersifat fail-open (dicek dengan `=== false`, fallback diam-diam `?? true`), default `actorRole = 'admin'`, dan role `staff` dapat membatalkan order berstatus `paid`. | `orders.repository.ts:1419, 1477, 1524`; `orders.module.ts:194-205` |
| **P1-08** | `[SEC-1B-03]` | `accessToken` tamu dikirim lewat URL `?token=` (bocor ke access log & header `Referer`), tidak memiliki TTL kadaluarsa, dan `findOrderByNumberWithToken` memakai ulang `enrichOrderDetails` milik admin sehingga membocorkan `adminUserId`, `courierId`, `pricingRuleSnapshot`, `gosendDriverNote`, serta bukti bayar Base64 2 MB. | `orders.repository.ts:1941-1985` |
| **P1-09** | `[SEC-1B-04]` | Tidak ada konfigurasi `trust proxy` di `main.ts` di balik Cloudflare, sehingga `ThrottlerGuard` membatasi seluruh pengguna di bawah satu IP proxy yang sama. | `main.ts:41-88` |
| **P1-10** | `[SEC-1B-05]` / `[BUG-1B-14]` | SSE (`orders.events.ts`) tidak membatasi koneksi konkuren, tidak memiliki durasi maksimal, tidak menutup otomatis saat order mencapai status terminal (`completed`/`cancelled`), tidak mengimplementasikan `OnModuleDestroy`, serta melewatkan emit SSE saat lazy expiration dan update `paymentStatus` saat COD selesai. | `orders.events.ts:18-68`; `orders.repository.ts:1436-1439, 1665-1667, 1702-1705` |
| **P1-11** | `[SEC-1B-06]` / `[BUG-1B-11]` | Klien dapat selalu mengirim `exitIntentClaimed: true`, melewati jam tutup kurir/peak-hour lewat `SLOT_PAST_TOLERANCE_MS` (5 menit), memesan untuk tahun `2099` (tanpa cek `advanceBookingDays`), dan `allowedShippingCodes`/promo memakai raw `dto.deliveryType` alih-alih `resolvedDeliveryType`. | `orders.repository.ts` / `orders.dto.ts` |

*(Catatan arsitektural tambahan P1: `[INS-1B-06]`/`[INS-1B-07]` — God-Repository `orders.repository.ts` sepanjang `1.987` baris menangani 10 tanggung jawab tanpa service layer; 5 endpoint publik belum tercatat di `api-specs.md`; terdapat 2 endpoint review admin orphan `GET /admin/orders/reviews` & `DELETE /admin/orders/:id/review`; dan `v2-order-syntax-contract.md` sangat kedaluwarsa.)*

---

## 5. Temuan P2 & P3

- **`[BUG-1B-09]` (P2):** `sweepExpiredOrders` berpotensi tumpang tindih antar interval dan menggagalkan satu batch penuh saat terjadi error pada satu baris.
- **`[BUG-1B-10]` (P2):** `deliveries.status` tidak pernah disinkronkan ke `'assigned'`/`'ready_for_pickup'` sehingga kalkulasi batching ETA `inCafeBatchCount` menjadi kode mati.
- **`[BUG-1B-12]` (P2):** Produk yang seluruh variannya memiliki `isAvailable=false` masih dapat dipesan tanpa menyertakan `variantId`.
- **`[BUG-1B-15]` (P2):** `phoneRegex` masih menerima format `6208...` / `008...`, memungkinkan bypass batas `maxUsesPerCustomer`.
- **`[SEC-1B-08]` (P2):** `cash_pickup` belum memiliki batas wajar kuantitas/nominal order (risiko abuse order fiktif besar).
- **`[SEC-1B-09]` (P2):** `GET /admin/orders` tidak memiliki paginasi/batas aman (`unbounded`) dan melakukan filter addon dengan kompleksitas $O(N \times M)$.
- **`[SEC-1B-10]` (P2):** Unggahan bukti bayar tidak melakukan strip EXIF maupun re-encode gambar.
- **`[SEC-1B-11]` (P3):** Perbedaan respons `404` vs `401` menjadi *order enumeration oracle*.
- **`[INS-1B-08]` (P2):** Duplikasi logika pembayaran antara `orders.repository.ts` dan `payments.module.ts`.
- **`[INS-1B-09]` (P3):** Fungsi mati `findOrderByNumber` (`orders.repository.ts:434-441`).
- **`[INS-1B-10]` (P3):** Penamaan `V2` serta hardcoding `gosend`/`cafe_courier` yang tersisa di modul order.
- **`[INS-1B-11]` (P3):** Ketidakcocokan path tracking (`/orders/:num` di BE vs `/tracking/:id` di FE).

---

## 6. Matriks Sinkronisasi 13 Endpoint (FE ↔ BE ↔ `api-specs.md`)

| No | Endpoint Backend | Konsumsi FE | Status di `api-specs.md` | Status Sinkronisasi |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `POST /orders` (checkout) | `useCheckoutSubmit.ts` | Tercatat (perlu update replay/ADR-013) | **Bermasalah** (`rawAccessToken: null` saat replay, promo auto-apply `409`, diskon 100%) |
| 2 | `GET /orders/:orderNumber` | Halaman tracking (`/tracking/:id`) | Tercatat | **Bermasalah** (`?token=` di URL, bocor field admin, path FE berbeda) |
| 3 | `GET /orders/:orderNumber/events` (SSE) | Tracking realtime | Belum lengkap / perlu spec SSE | **Bermasalah** (`?token=`, tanpa cap/TTL/auto-close/emit lazy expiry) |
| 4 | `POST /orders/:orderNumber/payment-proof` | Upload bukti bayar tamu | Tercatat | **Bermasalah** (menerima `{}`/`null`, freeze expiry permanen, tanpa throttle) |
| 5 | `POST /orders/:orderNumber/review` | Review pelanggan | **Belum tercatat** (bagian dari 5 endpoint publik hilang) | Perlu sinkronisasi kontrak |
| 6 | `GET /orders/:orderNumber/receipt` (atau detail publik) | Struk / publik | **Belum tercatat** | Perlu sinkronisasi kontrak |
| 7 | `GET /orders/track` / endpoint publik tracking tambahan | Tracking/checkout helper | **Belum tercatat** | Perlu sinkronisasi kontrak |
| 8 | `GET /orders/quote` / endpoint publik pendukung | Kalkulasi checkout | **Belum tercatat** | Perlu sinkronisasi kontrak |
| 9 | `POST /orders/:orderNumber/cancel` (publik jika ada) | Pembatalan/publik | **Belum tercatat** | Perlu sinkronisasi kontrak |
| 10 | `GET /admin/orders` | `useAdminOrders.ts`, `useCourierDashboard.ts` | Tercatat | **Bermasalah** (`courier` lihat semua order + PII, unbounded query) |
| 11 | `GET /admin/orders/:id` | `useAdminOrderDetail.ts` | Tercatat | **Bermasalah** (`courier` bisa akses semua order tanpa binding `courierId`) |
| 12 | `PATCH /admin/orders/:id/status` | `AdminOrderDetailActionBar.vue`, `useAdminOrders.ts`, `useCourierDashboard.ts` | Tercatat | **Putus (P0)** (`placed -> preparing` 409, `courier` tanpa cek `courierId`, hardcode ADR-013) |
| 13 | `GET /admin/orders/reviews` & `DELETE /admin/orders/:id/review` | Tidak dipakai FE (**Orphan**) | Perlu audit pembersihan | **Orphan** |

*(Catatan: 5 endpoint publik baru dan 2 endpoint review admin orphan ditemukan oleh `role-inspektur`; detail kontrak masing-masing perlu diselaraskan ke `docs/contract/api-specs.md` dan `v2-order-syntax-contract.md` setelah keputusan perbaikan disetujui.)*

---

## 7. Ringkasan Riset Eksternal (`role-research`, Terverifikasi 2026-11-30)

1. **Idempotency Key (`IETF draft-ietf-httpapi-idempotency-key-header` & pola Stripe):**
   - State standar yang direkomendasikan:
     - `absent` -> buat lock `in_flight` sebelum eksekusi bisnis.
     - `in_flight` (request konkuren dengan key sama masih berjalan) -> kembalikan **`409 Conflict`**.
     - `completed` -> kembalikan replay response yang aman (untuk guest token, pastikan klien tetap mendapatkan akses sah atau token tersimpan tanpa mengekspos celah reuse lintas pihak).
     - Hash payload berbeda untuk `Idempotency-Key` yang sama -> kembalikan **`422 Unprocessable Entity`**.
   - Memerlukan TTL & sweeper berkala untuk membersihkan `idempotency_keys`.
2. **Keamanan Autentikasi SSE (Panduan OWASP SSE Authentication):**
   - Menaruh token rahasia di query string (`?token=...`) pada `EventSource` berisiko bocor ke log HTTP server/proxy, riwayat browser, dan header `Referer`.
   - Mitigasi yang direkomendasikan secara bertahap:
     1. *Short-lived single-use ticket* (tukar token/sesi menjadi tiket sekali pakai ber-TTL sangat singkat sebelum membuka `EventSource`), atau
     2. *HttpOnly Cookie* (SameSite=Lax/Strict), atau
     3. Migrasi dari native `EventSource` ke `@microsoft/fetch-event-source` yang mendukung header `Authorization` standar.

---

## 8. Tabel Keputusan yang Menunggu Persetujuan User (`K1`–`K5`)

| Kode | Topik | Opsi A (Rekomendasi / Praktis) | Opsi B (Alternatif) |
| :--- | :--- | :--- | :--- |
| **K1** | Transisi `placed -> preparing` (`[INS-1B-03]`) | Izinkan `placed -> preparing` di backend (`ORDER_ALLOWED_TRANSITIONS.placed`) dan auto-set `confirmedAt`. | Pertahankan state machine backend, ubah FE Admin menjadi 2 langkah (`placed -> confirmed -> preparing`). |
| **K2** | Order diskon 100% (`totalAmount = 0n`) (`[BUG-1B-02]`) | Tangani checkout Rp 0 langsung sebagai `paymentStatus = 'paid'` + status `confirmed`/`placed` tanpa baris `payments` bernilai `0` (atau longgarkan check DB khusus promo 100%). | Wajibkan minimal nominal bayar Rp 1.000 pada checkout. |
| **K3** | Auto-apply promo kena `maxUsesPerCustomer` (`[BUG-1B-01]`) | Lewati promo *auto-apply* yang sudah mencapai batas pelanggan agar checkout tetap sukses normal tanpa promo tersebut. | Tolak checkout dengan `409 Conflict`. |
| **K4** | Guest Token & SSE `?token=` (`[SEC-1B-03]`, `[SEC-1B-05]`) | Migrasi penuh ke *short-lived SSE ticket* / *HttpOnly cookie* + TTL token (7 hari pasca-terminal) + DTO guest terpisah. | Tahap bertahap: terapkan TTL token + DTO guest terpisah terlebih dahulu (minim perubahan FE), lalu migrasi SSE ticket/cookie. |
| **K5** | Urutan Eksekusi Berikutnya | Perbaiki seluruh P0 & P1 kritis Fase 1B sekarang via Strict Red-First TDD (`role-tester` Mode A) sebelum lanjut audit Fase 1C (`payments` & `promotions`). | Selesaikan audit Fase 1C terlebih dahulu sebelum memulai perbaikan Fase 1B. |
