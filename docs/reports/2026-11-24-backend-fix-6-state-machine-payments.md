# Laporan Fase `Fix-6` — Backend State Machine Order, Payment Confirm, Expiry & Token Guard

- **Tanggal:** 2026-11-24
- **Peran:** `role-backend`
- **Gelombang / Prioritas:** Gelombang 4 — **P0 (Wajib Rilis)**
- **Referensi Roadmap:** [2026-11-24-master-fix-roadmap.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/reports/2026-11-24-master-fix-roadmap.md#L293-L307)

---

## 1. Status Temuan yang Ditutup (12 Temuan — Sisi Backend)

| ID | Severity | Status Sisi BE | Ringkasan Perbaikan |
| :--- | :---: | :---: | :--- |
| **`F-C01`** | `CRITICAL` | **SELESAI** | `verifyOptionalAccessToken` diganti menjadi `verifyRequiredAccessToken` (`safeTimingEqual`) pada `submitPaymentProof`, `createOrderReview`, `getOrderReview`, serta `findOrderByNumberWithToken` (`GET /orders/:orderNumber`, `GET /payments/instructions/:orderNumber`). Token kosong atau tidak cocok selalu ditolak `401 Unauthorized`. |
| **`F-C10`** | `CRITICAL` | **SELESAI** | State machine eksplisit (`ORDER_ALLOWED_TRANSITIONS` & `validateOrderStatusTransition`) diterapkan pada `updateOrderStatus`: memblokir mutasi dari state terminal (`completed`/`cancelled` ➔ `409`), memblokir loncat status (`409`), melarang pemrosesan pesanan non-COD sebelum `paymentStatus === 'paid'` (`409`), dan melarang status `delivering` untuk pesanan `pickup` (`400`). |
| **`F-C11`** | `CRITICAL` | **SELESAI** | `PaymentsService.confirmPayment` dibungkus transaksi DB dengan row-level lock `SELECT ... FOR UPDATE` pada `orders`, menolak pesanan `cancelled` (`409`), menolak pesanan yang sudah `paid` atau sudah memiliki baris `payments` lunas (`409`), serta menangkap PG `23505` pada partial unique index `payments_order_paid_uq` menjadi `409 Conflict`. |
| **`F-C13`** | `CRITICAL` | **SELESAI (BE Bukti Bayar)** | `submitPaymentProofSchema` kini menggunakan `isValidBase64RasterImage()`: menolak URL eksternal (`http://`, `https://`), relative path bebas (`/`, `//`), `javascript:`, SVG, HTML, dan magic bytes palsu; hanya mengizinkan Data URI Base64 raster (`image/png`, `image/jpeg`, `image/webp`) yang lolos pemeriksaan magic bytes hasil decode & ukuran `<= 2 MB`. |
| **`F-H02`** | `HIGH` | **SELESAI** | `AdminOrdersController.updateStatus` meneruskan `{ id, role }` staf ke `updateOrderStatus`. Role `courier` dibatasi ketat HANYA untuk transisi `ready -> delivering` dan `delivering -> completed` pada `orderType === 'delivery'` dengan `deliveryType === 'cafe_courier'` (selain itu `403 Forbidden`), serta mencatat `actorType: 'courier'` pada `order_status_histories` & `delivery_status_histories`. |
| **`F-H11`** | `HIGH` | **SELESAI** | `updateOrderStatus` dan `submitPaymentProof` kini mengeksekusi `SELECT ... FOR UPDATE` di dalam transaksi DB sehingga mutasi status paralel tidak mengalami TOCTOU race condition. |
| **`F-H12`** | `HIGH` | **SELESAI** | Implementasi **lazy expiration** atomik (`expireOrderInTx` / `expireOrderIfOverdueById`) pada `findOrderById`, `findOrderByNumber`, `findOrderByNumberWithToken`, `updateOrderStatus`, `submitPaymentProof`, dan `confirmPayment`, plus **periodic sweeper** ringan 60 detik (`.unref()`, dibersihkan di `onModuleDestroy`) yang membatalkan pesanan `awaiting_payment` lewat `payment_expires_at` (`cancellationReason: 'payment_expired'`, `actorType: 'system'`, serta sinkronisasi `deliveries.status = 'cancelled'`). |
| **`F-H13`** | `HIGH` | **SELESAI (Sisi BE)** | Pelunasan COD pada transisi ke `completed` kini mendukung flag eksplisit `codCashConfirmed` (menolak `false` dengan `400`), mencatat baris `payments` (`status: 'paid'`, `transactionReference: 'COD-<orderNumber>'`, `paidAt: now`, `gatewayResponse.method: 'cod'`) secara idempoten, dan memperbarui `orders.paymentStatus = 'paid'` dalam satu transaksi atomik. *(Sisi FE diserahkan ke `Fix-10`.)* |
| **`F-H14`** | `HIGH` | **SELESAI (Sisi BE)** | `submitPaymentProof` dibatasi ketat HANYA untuk pesanan berstatus `awaiting_payment` non-COD (`cash` ditolak `400`, `paid` atau status lain ditolak `409`, kedaluwarsa memicu lazy expiration ➔ `409`). *(Sisi FE diserahkan ke `Fix-11`.)* |
| **`F-H23`** | `HIGH` | **SELESAI (`accessTokenHash` & List Bloat)** | `accessTokenHash` dibuang total dari `enrichOrderDetails()` maupun `listAdminOrders()`. Selain itu, list `GET /admin/orders` mengganti Base64 `paymentProofUrl` (`^data:image/`) dengan `null` + menambahkan `hasPaymentProof: true` agar payload list tetap ringan (`F-C12`), sementara detail tunggal tetap mengembalikan `paymentProofUrl` utuh. |
| **`F-M09`** | `MEDIUM` | **SELESAI (Sisi BE)** | `updateOrderStatus` mengisi `orders.confirmedAt` saat transisi ke `confirmed` serta menyinkronkan timestamp `deliveries` (`assignedAt`/`pickedUpAt` saat `delivering`, `deliveredAt` saat `completed`, `cancelled` saat batal). *(Sisi FE alasan batal diserahkan ke `Fix-10`.)* |
| **`F-M13`** | `MEDIUM` | **SELESAI** | Memasang `.strict()` pada `updateOrderStatusSchema`, `createOrderReviewSchema`, `submitPaymentProofSchema`, `confirmPaymentSchema`, dan `updatePaymentSettingsSchema`, serta memasang `ParseUUIDPipe` pada `:id` / `:orderId` di `AdminOrdersController` & `AdminPaymentsController` (UUID invalid ➔ `400 Bad Request`). |

---

## 2. Ringkasan Perubahan per File & Jumlah Baris

| File | Lokasi Utama (`file:baris`) | Perubahan Baris | Ringkasan |
| :--- | :--- | :---: | :--- |
| [orders.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders.dto.ts) | `L153-L412` | `+259 / -72` | State machine `ORDER_ALLOWED_TRANSITIONS` & `validateOrderStatusTransition()`, `isValidBase64RasterImage()` (magic bytes PNG/JPEG/WebP <= 2 MB), `codCashConfirmed`, dan `.strict()` pada seluruh DTO order. |
| [payments.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/payments/payments.dto.ts) | `L1-L32` | `+25 / -17` | `.strict()` pada `updatePaymentSettingsSchema` (termasuk objek nested `bankTransfer`/`gopayQris`) dan `confirmPaymentSchema`. |
| [orders.repository.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders.repository.ts) | `L1-L260`, `L1050-L1570` | `+374 / -82` | `OnModuleDestroy` + sweeper 60s `.unref()`; lazy expiration atomik `expireOrderInTx`/`expireOrderIfOverdueById`; `verifyRequiredAccessToken` & `findOrderByNumberWithToken`; strip `accessTokenHash` & Base64 list guard; `updateOrderStatus` dengan `FOR UPDATE`, state machine, RBAC kurir, delivery timestamps, & COD `payments` row; hardening `submitPaymentProof`. |
| [orders.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders.module.ts) | `L1-L30`, `L113-L165` | `+10 / -22` | `ParseUUIDPipe` pada `AdminOrdersController` (`:id`), penerusan `{ id, role }` ke `updateOrderStatus`, dan delegasi `trackOrder` ke `findOrderByNumberWithToken`. |
| [payments.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/payments/payments.module.ts) | `L1-L35`, `L212-L380` | `+110 / -67` | Delegasi `getInstructions` ke `findOrderByNumberWithToken`; `confirmPayment` transaksional `FOR UPDATE` + tolak `cancelled`/`paid`/expired + catch PG `23505`; `ParseUUIDPipe` pada `:orderId`. |
| [orders-state-machine.spec.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders-state-machine.spec.ts) | `L1-L237` | `+237 / -0` | 7 unit test baru untuk state machine, RBAC kurir, magic bytes Base64 <= 2 MB, dan `.strict()` DTO. |
| [order-rating.spec.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/order-rating.spec.ts) & [payments.spec.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/payments/payments.spec.ts) | `L172-L180`, `L233-L242` | `+4 / -4` | Menyelaraskan ekspektasi uji `F-C13` (tolak URL eksternal pada `submitPaymentProofSchema`) dan `F-C11` (`409 Conflict` pada double-confirm). |

---

## 3. Bukti Verifikasi Nyata

### A. Build (`npm run build`)
```text
> cafe-ordering-api@0.1.0 build
> nest build
(exit 0)
```

### B. Unit Test Baru (`node --test dist/modules/orders/orders-state-machine.spec.js dist/modules/orders/order-rating.spec.js`)
```text
▶ Order State Machine & Courier RBAC (Fix-6)
  ✔ [F-C10] mengizinkan alur transisi normal untuk non-COD lunas dan COD
  ✔ [F-C10] memblokir loncat status, resurrection state terminal, dan proses non-COD belum lunas (409)
  ✔ [F-C10] melarang status delivering untuk pesanan pickup (400)
  ✔ [F-H02] membatasi RBAC courier hanya ready->delivering & delivering->completed pada cafe_courier (403)
▶ Payment Proof Magic Bytes & Strict DTO Validation (Fix-6)
  ✔ [F-C13] menerima PNG/JPEG/WebP Base64 valid dan menolak URL eksternal, relative path, SVG, dan magic bytes palsu
  ✔ [F-C13] menolak gambar Base64 melebihi batas 2 MB decoded
  ✔ [F-M13] menolak unknown field (.strict()) pada DTO Order & Payment
ℹ tests 18 | pass 18 | fail 0
```

### C. Full Test Suite (`npm test` — perbandingan terhadap baseline 100/108)
```text
ℹ tests 115
ℹ suites 35
ℹ pass 107
ℹ fail 8
```
*(+7 PASS baru dari unit test `Fix-6`; 8 fail identik dengan baseline V1 legacy di `orders`/`preorder`/`pricing` — **0 regresi baru**.)*

### D. Live HTTP Smoke Test (`PORT=3195`, server dimatikan & seluruh baris uji sementara dibersihkan)
1. `POST /orders/:orderNumber/payment-proof`, `POST /orders/:orderNumber/review`, `GET /orders/:orderNumber/review` tanpa token ➔ **`401 Unauthorized`**.
2. `POST /orders/:orderNumber/payment-proof?token=...` dengan URL eksternal & SVG Base64 ➔ **`400 Bad Request`**; dengan PNG Base64 valid ➔ **`200 OK`** (tanpa `accessTokenHash`).
3. `GET /admin/orders` ➔ tidak mengandung `accessTokenHash`, `paymentProofUrl: null`, `hasPaymentProof: true`; sedangkan `GET /admin/orders/:id` mengembalikan `paymentProofUrl` utuh dan tanpa `accessTokenHash`.
4. `PATCH /admin/orders/:id/status` loncat `awaiting_payment -> completed` ➔ **`409 Conflict`**; non-COD belum lunas `awaiting_payment -> confirmed` ➔ **`409 Conflict`**; `pickup` ke `delivering` ➔ **`400 Bad Request`**.
5. `POST /admin/payments/:orderId/confirm` 2 request paralel sekaligus ➔ hasil **`[200, 409]`** dan tepat **1 baris `payments`** tercipta di PostgreSQL.
6. `PATCH /admin/orders/:id/status` sebagai `courier`: `cancel` ➔ **`403 Forbidden`**, order `pickup` ➔ **`403 Forbidden`**; order `delivery` (`cafe_courier`) `ready -> delivering -> completed` (`codCashConfirmed: true`) ➔ **`200 OK`**, `actorType === 'courier'`, `deliveries.pickedUpAt` & `deliveries.deliveredAt` terisi, dan 1 baris `payments` (`status: 'paid'`) tercatat.
7. `POST /admin/payments/:orderId/confirm` pada order `cancelled` ➔ **`409 Conflict`**.
8. Lazy expiration pada order `awaiting_payment` dengan `payment_expires_at < now` ➔ `GET /orders/:orderNumber?token=...` otomatis mengembalikan `status: 'cancelled'`, `cancellationReason: 'payment_expired'`, dan entri history `actorType: 'system'`.
9. UUID invalid pada `GET /admin/orders/not-a-uuid`, `PATCH /admin/orders/not-a-uuid/status`, & `POST /admin/payments/not-a-uuid/confirm` ➔ **`400 Bad Request`**.

---

## 4. Catatan Handoff untuk Fase Selanjutnya
- **Untuk `Fix-10` (`role-frontend` — Admin Order Detail, KDS & Kurir):**
  - `GET /admin/orders` kini mengembalikan `paymentProofUrl: null` untuk bukti bayar Base64 dan menambahkan field boolean `hasPaymentProof: true`. Gunakan `hasPaymentProof` untuk badge indikator pada daftar pesanan, lalu baca `paymentProofUrl` utuh dari `GET /admin/orders/:id` saat membuka detail/verifikasi pembayaran.
  - Saat kurir atau kasir menyelesaikan pesanan COD (`status: 'completed'`), kirim `codCashConfirmed: true` pada payload `PATCH /admin/orders/:id/status` setelah konfirmasi penerimaan uang tunai, dan gunakan status `paymentStatus` dari respons server (bukan hardcode lokal).
  - Saat membatalkan pesanan dari `AdminOrderDetailV2View`, sertakan `cancellationReason` agar tercatat konsisten di `orders.cancellation_reason`.
- **Untuk `Fix-11` (`role-frontend` — Upload Bukti Bayar & Review):**
  - Endpoint `POST /orders/:orderNumber/payment-proof`, `POST /orders/:orderNumber/review`, dan `GET /orders/:orderNumber/review` kini **wajib menyertakan `token`** (via query `?token=...` atau field `accessToken` di body untuk `POST`).
  - `submitPaymentProof` hanya menerima Base64 raster PNG/JPEG/WebP valid (`<= 2 MB` decoded) dan hanya berlaku untuk pesanan berstatus `awaiting_payment` non-COD. Tolak file SVG di `<input accept="image/png,image/jpeg,image/webp">` dan pastikan pesanan COD (`placed`) tidak menampilkan alur unggah bukti bayar atau label "Terverifikasi".
