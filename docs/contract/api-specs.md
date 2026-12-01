# Spesifikasi Kontrak API (`/api/v1`)

_Terakhir diverifikasi: 2026-11-25 (Fase Fix-14 — Cookie-Only Auth + `tokenVersion` Revocation, Moderasi Review Admin, Payments/Pricing & Rasionalisasi Endpoint)_

## 1. Konvensi Global API
- **Base Prefix:** `/api/v1`
- **Serialisasi Moneter (`BigInt`):** Seluruh kolom harga/rupiah (`bigint`) diserialisasi sebagai **string desimal** di dalam JSON (contoh: `"24000"`). Input harga menerima integer atau string angka bulat (menolak desimal/float dan negatif).
- **Format Error Standar (`GlobalExceptionFilter`):**
  ```json
  {
    "statusCode": 400,
    "error": "BAD_REQUEST",
    "message": "Validasi input gagal",
    "details": [{ "field": "slug", "message": "Format slug tidak valid" }],
    "timestamp": "2026-11-11T14:20:29.503Z",
    "path": "/api/v1/..."
  }
  ```

---

## 2. Endpoint Health Check
- **`GET /api/v1/health`** (Publik)
  - Response `200 OK`: `{"status":"ok","database":"connected","timezone":"Asia/Jakarta","timestamp":"..."}`

---

## 3. Endpoint Modul Auth Admin (`src/modules/auth/`)
_Mekanisme Autentikasi (Fix-14 / `F-M01`): **Cookie-Only Auth** menggunakan cookie `HttpOnly; SameSite=Lax` bernama `sangray_staff_session` (dengan flag `Secure` di `NODE_ENV=production`). Header `Authorization: Bearer` **ditolak (`401 Unauthorized`)** oleh `AdminAuthGuard`. Token menyertakan klaim `tv` (`tokenVersion`) yang dicocokkan terhadap kolom `admin_users.token_version` di PostgreSQL._

- **`POST /api/v1/admin/auth/login`** (Publik, Rate-limited `10 req/menit`)
  - Request Body: `{ "email": "owner@sangray.id", "password": "..." }`
  - Response `200 OK` + Header `Set-Cookie: sangray_staff_session=<signed-token>; HttpOnly; SameSite=Lax; Path=/`:
    ```json
    {
      "authenticated": true,
      "expiresIn": 604800,
      "user": { "id": "uuid", "email": "...", "fullName": "...", "name": "...", "role": "owner", "uiRole": "ADMIN" }
    }
    ```
  - Error: `401 Unauthorized` jika email/password salah atau akun tidak aktif.
- **`POST /api/v1/admin/auth/logout`** (Publik/Cookie)
  - Jika cookie `sangray_staff_session` valid, menaikkan `admin_users.token_version = token_version + 1` di DB (merevokasi seluruh sesi lama secara instan di server) lalu mengosongkan cookie sesi.
  - Response `200 OK`: `{ "ok": true }`.
- **`GET /api/v1/admin/auth/me`** (Cookie: `sangray_staff_session`)
  - Response `200 OK`: profil admin aktif (`id`, `email`, `fullName`, `name`, `role`, `uiRole`, `isActive`, `lastLoginAt`, `createdAt`).
  - Error: `401 Unauthorized` jika cookie tidak ada, token rusak/kedaluwarsa, `tv` tidak cocok dengan `admin_users.token_version` (pasca-logout), atau akun tidak aktif.

---

## 4. Endpoint Modul Catalog (`src/modules/catalog/`)

### A. Endpoint Publik (Pelanggan PWA)
1. **`GET /api/v1/catalog`**
   - Query Params: `page` (default 1), `limit` (1..100, default 20), `search` (opsional), `categoryId` (UUID, opsional), `availableOnly` (`true|false`, opsional).
   - Response `200 OK`:
     ```json
     {
       "categories": [{ "id": "uuid", "name": "Coffee", "slug": "coffee", "sortOrder": 1, "isActive": true }],
       "items": [
         {
           "id": "uuid",
           "categoryId": "uuid",
           "name": "Iced Americano",
           "slug": "iced-americano",
           "price": "24000",
           "isAvailable": true,
           "isActive": true,
           "variants": [{ "id": "uuid", "name": "Large", "priceAdjustment": "5000", "isAvailable": true }],
           "addonGroups": [
             {
               "id": "uuid",
               "name": "Extra Shot",
               "minSelections": 0,
               "maxSelections": 2,
               "options": [{ "id": "uuid", "name": "Single Shot", "price": "6000", "isAvailable": true }]
             }
           ]
         }
       ],
       "meta": { "page": 1, "limit": 20, "total": 1, "totalPages": 1 }
     }
     ```
2. **`GET /api/v1/catalog/:slug`**
   - Mengambil detail 1 produk aktif berdasarkan `slug` beserta `variants` dan `addonGroups`.
   - Response: `200 OK` atau `404 Not Found`.

### B. Endpoint Admin (`/api/v1/admin/catalog`)
_Seluruh endpoint di bawah ini diproteksi oleh `AdminAuthGuard`. Wajib menyertakan Header: `Authorization: Bearer <token>`._
1. **Categories:**
   - `GET /api/v1/admin/catalog/categories` — Daftar seluruh kategori (aktif & nonaktif).
   - `POST /api/v1/admin/catalog/categories` — Buat kategori (`name`, `slug`, `description?`, `imagePath?`, `sortOrder?`, `isActive?`). Duplikasi slug menghasilkan `409 Conflict`.
   - `PATCH /api/v1/admin/catalog/categories/:id` — Update kategori.
   - `DELETE /api/v1/admin/catalog/categories/:id` — Hapus kategori (`products.category_id` otomatis `SET NULL`).
2. **Products:**
   - `GET /api/v1/admin/catalog/products` — Daftar produk dengan pagination (`page`, `limit`, `search`, `categoryId`, `availableOnly`, `includeInactive=true|false`).
   - `GET /api/v1/admin/catalog/products/:id` — Detail produk berdasarkan UUID.
   - `POST /api/v1/admin/catalog/products` — Buat produk (mendukung pembuatan atomik beserta array `variants` dan `addonGroups` + `options` dalam 1 transaksi DB).
   - `PATCH /api/v1/admin/catalog/products/:id` — Update data produk.
   - `PATCH /api/v1/admin/catalog/products/:id/availability` — Toggle ketersediaan produk (`{ "isAvailable": true | false }`).
   - `DELETE /api/v1/admin/catalog/products/:id` — Hapus produk.
3. **Product Variants:**
   - `POST /api/v1/admin/catalog/products/:id/variants` — Tambah varian (`name`, `priceAdjustment`, `isAvailable`). Duplikasi nama varian pada produk yang sama menghasilkan `409 Conflict`.
   - `PATCH /api/v1/admin/catalog/variants/:id` — Update varian (termasuk `isAvailable`).
   - `DELETE /api/v1/admin/catalog/variants/:id` — Hapus varian.
4. **Product Addon Groups & Options:**
   - `POST /api/v1/admin/catalog/products/:id/addon-groups` — Tambah grup addon (`name`, `minSelections`, `maxSelections`, `sortOrder`, `isActive`, `options?`). Wajib `maxSelections >= minSelections`.
   - `PATCH /api/v1/admin/catalog/addon-groups/:id` — Update grup addon (memvalidasi `maxSelections >= minSelections` terhadap nilai eksisting di DB).
   - `DELETE /api/v1/admin/catalog/addon-groups/:id` — Hapus grup addon.
   - `POST /api/v1/admin/catalog/addon-groups/:id/options` — Tambah opsi addon (`name`, `price`, `isAvailable`, `sortOrder`).
   - `PATCH /api/v1/admin/catalog/addon-options/:id` — Update opsi addon (termasuk `isAvailable`).
   - `DELETE /api/v1/admin/catalog/addon-options/:id` — Hapus opsi addon.

---

## 5. Endpoint Modul Operations (`src/modules/operations/`)

### A. Endpoint Publik
- **`GET /api/v1/operations/status`** (Publik)
  - Mengecek status buka/tutup kafe secara real-time berdasarkan timezone `Asia/Jakarta`, hari ini (`business_exceptions` override atau `business_hours` reguler), dan aturan pickup slot.
  - Response `200 OK`:
    ```json
    {
      "isOpen": true,
      "message": "Kafe sedang buka",
      "timezone": "Asia/Jakarta",
      "currentLocalTime": "2026-11-11 10:00:00",
      "todaySchedule": {
        "type": "regular",
        "dayOfWeek": 3,
        "isClosed": false,
        "openTime": "08:00:00",
        "closeTime": "22:00:00",
        "closesNextDay": false
      },
      "pickupRules": {
        "id": "uuid",
        "intervalMinutes": 15,
        "preparationBufferMinutes": 20,
        "advanceBookingDays": 3,
        "isActive": true
      }
    }
    ```

### B. Endpoint Admin (`/api/v1/admin/operations`)
_Wajib menyertakan Header: `Authorization: Bearer <token>`._
- **Jam Operasional Reguler:**
  - `GET /api/v1/admin/operations/hours` — Daftar jam operasional 7 hari (Senin=1 s/d Minggu=7).
  - `POST /api/v1/admin/operations/hours` — Tambah/update jam operasional per hari (`dayOfWeek`, `openTime`, `closeTime`, `closesNextDay`, `isClosed`).
- **Pengecualian / Libur:**
  - `GET /api/v1/admin/operations/exceptions` — Daftar hari libur / jam khusus.
  - `POST /api/v1/admin/operations/exceptions` — Tambah libur khusus (`exceptionDate`, `isClosed`, `openTime?`, `closeTime?`, `reason?`).
  - `DELETE /api/v1/admin/operations/exceptions/:id` — Hapus pengecualian libur.
- **Aturan Slot Pickup:**
  - `GET /api/v1/admin/operations/pickup-rules` — Mengambil aturan slot waktu pickup aktif.
  - `PATCH /api/v1/admin/operations/pickup-rules/:id` — Update aturan pickup (`intervalMinutes`, `preparationBufferMinutes`, `advanceBookingDays`, `isActive`).

---

## 6. Endpoint Modul Pricing & Delivery (`src/modules/pricing/`)

### A. Endpoint Publik
1. **`GET /api/v1/pricing/cafe-location`**
   - Mengambil koordinat dan metadata lokasi kafe Sangray (Soreang Cingcin) dan radius kurir kafe.
   - Response `200 OK`:
     ```json
     {
       "name": "Sangray",
       "address": "Jl. Sukaramai no.111 Cingcin, Soreang, Bandung, Jawa Barat 40914 (kmp. cingcin kolot)",
       "latitude": -7.027892859620936,
       "longitude": 107.54536381349256,
       "ownDeliveryRadiusM": 3000
     }
     ```

2. **`POST /api/v1/pricing/delivery-quote`**
   - Menghitung tarif pengantaran, estimasi waktu tempuh, dan antrean kurir tunggal (membedakan status kurir di jalan vs batching pesanan di kafe).
   - Request Body (Pickup):
     ```json
     {
       "orderType": "pickup"
     }
     ```
   - Response `200 OK` (Pickup):
     ```json
     {
       "orderType": "pickup",
       "deliveryType": "pickup",
       "straightLineDistanceM": 0,
       "estimatedRoadDistanceM": 0,
       "deliveryFee": "0",
       "estimatedDurationMinutes": 15,
       "cafeLocation": { ... },
       "pricingRuleSnapshot": null,
       "queueInfo": {
         "activeCourierDeliveries": 0,
         "queueBufferMinutes": 0,
         "note": "Pesanan diambil langsung di kafe (pickup). Estimasi waktu penyiapan 15 menit."
       }
     }
     ```
   - Request Body (Delivery):
     ```json
     {
       "orderType": "delivery",
       "latitude": -7.0141,
       "longitude": 107.5682
     }
     ```
   - Response `200 OK` (Delivery):
     ```json
     {
       "orderType": "delivery",
       "deliveryType": "cafe_courier",
       "straightLineDistanceM": 2948,
       "estimatedRoadDistanceM": 3832,
       "deliveryFee": "8000",
       "estimatedDurationMinutes": 25,
       "cafeLocation": { ... },
       "pricingRuleSnapshot": {
         "id": "uuid",
         "deliveryType": "cafe_courier",
         "baseFee": "5000",
         "pricePerKm": "2000",
         "includedDistanceM": 1000,
         "distanceMultiplier": 1.3,
         "minimumFee": "5000",
         "roundingIncrement": 1000
       },
       "queueInfo": {
         "activeCourierDeliveries": 0,
         "onRoadCount": 0,
         "inCafeBatchCount": 0,
         "queueBufferMinutes": 0,
         "note": "Kurir kafe siap di lokasi."
       }
     }
     ```

### B. Endpoint Admin (`/api/v1/admin/pricing`)
_Wajib menyertakan Header: `Authorization: Bearer <token>`._
1. **`GET /api/v1/admin/pricing/rules`** — Daftar seluruh aturan tarif pengantaran aktif dan historis.
2. **`POST /api/v1/admin/pricing/rules`** — Buat aturan tarif pengantaran baru (`deliveryType`, `baseFee`, `includedDistanceM`, `pricePerKm`, `distanceMultiplier`, `minimumFee`, `roundingIncrement`, `effectiveFrom`, `effectiveUntil?`, `isActive?`).
3. **`GET /api/v1/admin/pricing/zones`** — Daftar zona jangkauan pengantaran (`minDistanceM`, `maxDistanceM`).
4. **`POST /api/v1/admin/pricing/zones`** — Buat zona jangkauan pengantaran baru.

---

## 7. Endpoint Modul Checkout & Orders (`src/modules/orders/`)

### A. Endpoint Publik
1. **`POST /api/v1/checkout`**
   - Header Wajib: `Idempotency-Key: <unique-string>` (mencegah double-order akibat koneksi terputus).
   - Request Body:
     ```json
     {
       "customerName": "Asep Soreang",
       "customerPhone": "081234567890",
       "customerNote": "Tolong jangan terlalu manis",
       "orderType": "delivery",
       "deliveryAddress": "Jl. Raya Soreang No. 20",
       "latitude": -7.0250,
       "longitude": 107.5400,
       "deliveryType": "cafe_courier",
       "paymentMethodCode": "cash",
       "promoCode": "HEMAT5K",
       "items": [
         {
           "productId": "uuid",
           "variantId": "uuid",
           "quantity": 2,
           "note": "Less ice",
           "addons": [{ "addonOptionId": "uuid" }]
         }
       ]
     }
     ```
   - Aturan Bisnis Khusus (ADR-007):
     - Jika `paymentMethodCode = 'cash'` dan `totalAmount > 50000`, request ditolak dengan kode `400 Bad Request`.
     - Request yang mengirim `Idempotency-Key` sama dengan payload sama dalam 24 jam akan menerima order lama secara idempoten.
   - Response `201 Created`:
     ```json
     {
       "order": {
         "id": "uuid",
         "orderNumber": "SG-20261112-8821",
         "customerName": "Asep Soreang",
         "customerPhone": "081234567890",
         "orderType": "delivery",
         "status": "placed",
         "paymentStatus": "unpaid",
         "subtotal": "40000",
         "deliveryFee": "5000",
         "deliveryDiscount": "0",
         "productDiscountTotal": "5000",
         "totalAmount": "40000",
         "items": [...],
         "delivery": { ... },
         "statusHistories": [...]
       },
       "rawAccessToken": "7c8e9f...",
       "trackingUrl": "/orders/SG-20261112-8821?token=7c8e9f..."
     }
     ```

2. **`GET /api/v1/orders/:orderNumber?token=<rawAccessToken>`**
   - Melacak detail pesanan publik dengan verifikasi keamanan hash token SHA-256.
   - Tanpa query param `token` atau token tidak cocok: `401 Unauthorized`.
   - Response `200 OK`: Data pesanan lengkap beserta item snapshot, biaya, diskon, pengiriman, dan riwayat status pesanan.

### B. Endpoint Admin (`/api/v1/admin/orders`)
_Wajib menyertakan Cookie HttpOnly `sangray_staff_session` (`AdminAuthGuard` + `RolesGuard`)._
1. **`GET /api/v1/admin/orders?status=<status>`** (`owner`, `manager`, `staff`, `courier`) — Mengambil daftar pesanan masuk terurut waktu terbaru (Base64 `paymentProofUrl` dieksklusi dari list dan digantikan flag `hasPaymentProof`).
2. **`GET /api/v1/admin/orders/rating-summary`** (`owner`, `manager`, `staff`) — Ringkasan Bayesian cold-start rating dari `order_reviews`.
3. **`GET /api/v1/admin/orders/reviews?page=1&limit=20`** (`owner`, `manager` — `staff`/`courier` mendapat `403 Forbidden`) — Daftar ulasan pelanggan terbaru untuk moderasi admin.
   - Response `200 OK`:
     ```json
     {
       "data": [
         {
           "id": "uuid",
           "orderId": "uuid",
           "orderCode": "SG-20261125-ABCDEF",
           "orderNumber": "SG-20261125-ABCDEF",
           "customerName": "Budi Pelanggan",
           "rating": 5,
           "tags": ["Rasa enak"],
           "comment": "Kopi susu gula aren mantap",
           "createdAt": "2026-11-25T02:00:00.000Z"
         }
       ],
       "meta": { "page": 1, "limit": 20, "total": 1, "totalPages": 1 }
     }
     ```
4. **`DELETE /api/v1/admin/orders/:id/review`** (`owner`, `manager` — `staff`/`courier` mendapat `403 Forbidden`) — Menghapus ulasan berdasarkan `orderId` atau `reviewId` (`ParseUUIDPipe`).
   - Response `200 OK`: `{ "deleted": true, "reviewId": "uuid", "orderId": "uuid" }` atau `404 Not Found`.
5. **`GET /api/v1/admin/orders/:id`** (`owner`, `manager`, `staff`, `courier`, `ParseUUIDPipe`) — Mengambil rincian detail pesanan berdasarkan UUID.
6. **`PATCH /api/v1/admin/orders/:id/status`** (`owner`, `manager`, `staff`, `courier`, `ParseUUIDPipe`) — Mengubah status pesanan dengan state machine ketat, `SELECT ... FOR UPDATE`, RBAC kurir, dan sinkronisasi `deliveries` + `payments` (COD).

---

## 8. Endpoint Modul Payments (`src/modules/payments/`)

### A. Endpoint Publik
1. **`GET /api/v1/payments/instructions/:orderNumber?token=<rawAccessToken>`**
   - Mengambil instruksi pembayaran spesifik sesuai metode yang dipilih pada saat checkout.
   - Wajib menyertakan query param `token` valid (diverifikasi dengan SHA-256 hash).
   - Response `200 OK` (Transfer Bank Pribadi):
     ```json
     {
       "orderNumber": "SG-20261112-8821",
       "orderType": "delivery",
       "totalAmount": "40000",
       "paymentStatus": "pending",
       "paymentMethodCode": "bank_transfer",
       "instructions": {
         "type": "bank_transfer",
         "bankName": "BCA (Bank Central Asia)",
         "accountNumber": "139-082-1111",
         "accountHolder": "Sangray Cafe Soreang",
         "instruction": "Silakan transfer tepat sesuai total nominal pesanan..."
       }
     }
     ```
   - Response `200 OK` (GoPay / QRIS Merchant):
     ```json
     {
       "orderNumber": "SG-20261112-8822",
       "totalAmount": "25000",
       "paymentStatus": "pending",
       "paymentMethodCode": "gopay_qris",
       "instructions": {
         "type": "gopay_qris",
         "merchantName": "Sangray Cafe Soreang",
         "qrisImageUrl": "https://placehold.co/400x400/png?text=QRIS+Sangray+Cafe",
         "instruction": "Buka aplikasi GoPay atau m-Banking..."
       }
     }
     ```

### B. Endpoint Admin (`/api/v1/admin/payments`)
_Wajib menyertakan Cookie HttpOnly `sangray_staff_session` (`AdminAuthGuard` + `RolesGuard`)._
1. **`GET /api/v1/admin/payments/settings`** *(Deprecated — gunakan `GET /api/v1/admin/operations/settings`)* — Mengambil pengaturan rekening bank dan informasi QRIS aktif dari skema kanonis `app_settings.payment_settings`.
2. **`PUT /api/v1/admin/payments/settings`** *(Deprecated — gunakan `PUT /api/v1/admin/operations/settings`; khusus `owner`/`manager`)* — Memperbarui pengaturan rekening bank dan QRIS merchant ke skema kanonis `app_settings.payment_settings`.
3. **`POST /api/v1/admin/payments/:orderId/confirm`** (`owner`, `manager`, `staff`, `ParseUUIDPipe`) — Konfirmasi manual penerimaan dana oleh kasir/admin.
   - Request Body: `{ "transactionReference": "BCA-MUTASI-123", "note": "Dana masuk" }`
   - Mengubah `orders.payment_status` menjadi `'paid'`, `orders.status` menjadi `'confirmed'`, memperbarui baris awal `payments` (`status: 'pending'` dari checkout) menjadi `'paid'` (atau menyisipkan baru jika belum ada, dilindungi partial unique index `payments_order_paid_uq`), dan mencatat audit log ke `order_status_histories`.
   - Error `409 Conflict` jika pesanan sudah lunas, sudah dibatalkan (`cancelled`), atau melewati `payment_expires_at` (`payment_expired`).

---

## 9. Rasionalisasi & Status Depresiasi Endpoint (`F-M23` & `F-M05`)
- **Sumber Kebenaran Tunggal Koordinat Kafe:** `src/common/cafe-location.constant.ts` (`-7.027892859620936, 107.54536381349256`), dire-export oleh `PricingService` (`GET /api/v1/pricing/cafe-location`) dan digunakan oleh `DEFAULT_BUSINESS_PROFILE.mapsUrl` di `OperationsModule`.
- **Sumber Kebenaran Tunggal Tarif Ongkir:** `app_settings.delivery_operations` melalui `PricingService.calculateQuote` (`POST /api/v1/pricing/delivery-quote`). Tabel `delivery_pricing_rules` tidak lagi di-query saat kalkulasi ongkir.
- **Endpoint Deprecated / Legacy (dipertahankan sementara demi backward-compatibility test, jangan dipakai oleh fitur FE baru):**
  - `GET / PUT /api/v1/admin/payments/settings` ➔ digantikan `GET / PUT /api/v1/admin/operations/settings`.
  - `GET / POST /api/v1/admin/pricing/rules` & `GET / POST /api/v1/admin/pricing/zones` ➔ digantikan `deliveryOperations` di `PUT /api/v1/admin/operations/settings`.
  - `GET / POST /api/v1/admin/operations/hours`, `GET / POST / DELETE /api/v1/admin/operations/exceptions`, `GET / PATCH /api/v1/admin/operations/pickup-rules` ➔ digantikan `PUT /api/v1/admin/operations/settings`.
  - `POST /api/v1/promotions/validate` & `POST /api/v1/promotions/auto-applicable` ➔ digantikan `POST /api/v1/promotions/evaluate`.
  - Endpoint `/api/v1/preorder/*` & `/api/v1/admin/preorder/*` berstatus **Aktif Siaga (Staged)** menunggu UI Admin Pre-Order (Keputusan Desain #3 Opsi A).

---

## 10. Modul Metode Pengiriman & Pembayaran Dinamis (ADR-013 — Fase 1B-1)

### A. Metode Pengiriman (`/api/v1/shipping-methods` & `/api/v1/admin/shipping-methods`)
1. **`GET /api/v1/shipping-methods`** *(Publik)* — Daftar metode pengiriman aktif (`is_active = true`), terurut `sort_order ASC`.
2. **`GET /api/v1/admin/shipping-methods`** *(Cookie HttpOnly, `owner`/`manager`/`staff`)* — Daftar seluruh metode pengiriman (aktif maupun nonaktif).
3. **`POST /api/v1/admin/shipping-methods`** *(Cookie HttpOnly, `owner`/`manager`)* — Tambah metode pengiriman baru (`201 Created`; `409 Conflict` bila `code` duplikat). Jika `sortOrder` tidak dikirim, server otomatis menempatkannya di akhir (`MAX(sort_order) + 1`).
   - Validasi Zod ketat: `code` (`^[a-z0-9_]+$`), `fulfillmentKind` (`pickup | internal_courier | external_courier`), `pricingMode` (`free | flat | distance_base_per_km | tiered_zones`), `pricingConfig` divalidasi sesuai `pricingMode` (termasuk `peakHour` & pencegahan overlap `tiers`), dan `operatingHours.badge` (`'hemat' | 'instan' | null`, juga dikembalikan di `availableMethods[].badge` pada `POST /api/v1/pricing/delivery-quote`).
4. **`PATCH /api/v1/admin/shipping-methods/reorder`** *(Cookie HttpOnly, `owner`/`manager`)* — Ubah urutan tampil metode pengiriman secara atomik dalam 1 transaksi (`{ items: [{ id, sortOrder }] }`, maks 100 item, menolak ID duplikat/tidak ditemukan).
5. **`PATCH /api/v1/admin/shipping-methods/:id`** *(Cookie HttpOnly, `owner`/`manager`, `ParseUUIDPipe`)* — Ubah metode pengiriman. Menolak (`400 Bad Request`) jika menonaktifkan satu-satunya metode pengiriman aktif.
6. **`DELETE /api/v1/admin/shipping-methods/:id`** *(Cookie HttpOnly, `owner`/`manager`, `ParseUUIDPipe`)* — Hapus metode pengiriman. Jika sudah memiliki riwayat di `deliveries`, otomatis diarsipkan (`is_active = false`) dengan respons `{ deleted: false, archived: true, item }`.
7. **`POST /api/v1/admin/shipping-methods/simulate`** *(Cookie HttpOnly, `owner`/`manager`/`staff`)* — **Live Simulator** uji jarak tarif (tanpa menulis DB).
   - Request: `{ pricingMode, pricingConfig, maxDistanceM?, sampleDistancesM? }`
   - Response `200 OK`: `{ pricingMode, maxDistanceM, points: [{ distanceM, distanceKm, available, outOfRange, normalFee, peakFee, matchedTierLabel?, reason? }] }` (nominal uang diserialisasi string).

### B. Metode Pembayaran (`/api/v1/payment-methods` & `/api/v1/admin/payment-methods`)
1. **`GET /api/v1/payment-methods`** *(Publik)* — Daftar metode pembayaran aktif (`is_active = true`), terurut `sort_order ASC`.
   - Query opsional: `?orderType=delivery|pickup&shippingCode=cafe_courier` untuk menyaring metode sesuai `allowedOrderTypes` dan `allowedShippingCodes`.
2. **`GET /api/v1/admin/payment-methods`** *(Cookie HttpOnly, `owner`/`manager`/`staff`)* — Daftar seluruh metode pembayaran.
3. **`POST /api/v1/admin/payment-methods`** *(Cookie HttpOnly, `owner`/`manager`)* — Tambah metode pembayaran berbasis 3 *archetype* (`qr_image`, `account_transfer`, `pay_on_fulfillment`). `qr_image` divalidasi `isValidSafeImageUrl` maks 2 MB; `minOrderAmount`/`maxOrderAmount` bertipe `BIGINT` (`min <= max`). Jika `sortOrder` tidak dikirim, server otomatis menempatkannya di akhir (`MAX(sort_order) + 1`).
4. **`PATCH /api/v1/admin/payment-methods/reorder`** *(Cookie HttpOnly, `owner`/`manager`)* — Ubah urutan tampil metode pembayaran secara atomik dalam 1 transaksi (`{ items: [{ id, sortOrder }] }`, maks 100 item, menolak ID duplikat/tidak ditemukan).
5. **`PATCH /api/v1/admin/payment-methods/:id`** *(Cookie HttpOnly, `owner`/`manager`, `ParseUUIDPipe`)* — Ubah metode pembayaran (proteksi minimal 1 metode aktif).
6. **`DELETE /api/v1/admin/payment-methods/:id`** *(Cookie HttpOnly, `owner`/`manager`, `ParseUUIDPipe`)* — Hapus metode pembayaran; jika sudah dipakai di `orders`/`payments`, otomatis diarsipkan (`{ deleted: false, archived: true, item }`).

### C. Pembaruan Integrasi ADR-013 (Fase 1B-2)
- **`POST /api/v1/pricing/delivery-quote`:** Sumber kebenaran tarif kini berasal dari tabel `shipping_methods` (`calculateStructuredFee`). Menerima `preferredDeliveryType` dinamis (`^[a-z0-9_]+$`) dan mengembalikan tambahan `shippingMethodId`, `fulfillmentKind`, `pricingMode`, serta `availableMethods[]` (tarif & ketersediaan seluruh metode pengiriman untuk jarak tersebut).
- **`POST /api/v1/checkout`:** Menerima `deliveryType` & `paymentMethodCode` dinamis dari tabel aktif, memvalidasi `allowedOrderTypes`, `allowedShippingCodes`, `minOrderAmount`, & `maxOrderAmount` (memisahkan `cash_pickup` tanpa batas Rp 50rb dari `cash` COD Kurir), menyimpan `orders.payment_method_snapshot`, dan menautkan `deliveries.shipping_method_id` + `fulfillmentKind` di `pricing_rule_snapshot`.
- **`GET /api/v1/payments/instructions/:orderNumber?token=...`:** Mengutamakan pembacaan instruksi dari `orders.payment_method_snapshot` berbasis *archetype* (`qr_image`, `account_transfer`, `pay_on_fulfillment`), dengan fallback aman untuk order historis.
- **RBAC Kurir (`PATCH /api/v1/admin/orders/:id/status`):** Dicek berdasarkan `fulfillmentKind === 'internal_courier'` (fallback `deliveryType === 'cafe_courier'` untuk order lama).

---

## 11. Modul Notifikasi In-App & Web Push PWA VAPID (ADR-014 — Fase 2B)

### A. Publik / Pelanggan Guest (`/api/v1/notifications`)
1. **`GET /api/v1/notifications/public?since=<ISO>&category=promo|info&limit=50`** *(Publik)* — Daftar broadcast pelanggan (`audience = 'guest_broadcast'`) yang belum kedaluwarsa. Jika `since` (`firstSeenAt`) dikirim, hanya mengembalikan item dengan `is_pinned = true OR created_at >= since`, terurut `is_pinned DESC, created_at DESC`.
2. **`POST /api/v1/notifications/guest-orders`** *(Publik, Anti-IDOR)* — Body `{ orders: [{ orderNumber, accessToken }] }` (maks 25). Memverifikasi setiap `accessToken` terhadap `orders.access_token_hash` dengan `safeTimingEqual`, lalu mengembalikan notifikasi status transaksi (`audience = 'guest_order'`).
3. **`GET /api/v1/notifications/vapid-public-key`** *(Publik)* — Mengembalikan `{ enabled: boolean, publicKey: string | null }`.
4. **`POST /api/v1/notifications/push/subscribe`** & **`POST /api/v1/notifications/push/unsubscribe`** *(Publik)* — Upsert idempoten / nonaktifkan langganan Web Push `guest` (`endpoint` wajib `https://`).

### B. Admin & Kurir (`/api/v1/admin/notifications`)
1. **`GET /api/v1/admin/notifications`** *(Cookie HttpOnly, `owner`/`manager`/`staff`/`courier`)* — Mengembalikan `{ audience: 'admin'|'courier', unreadCount, items }` khusus notifikasi transaksi sesuai peran (tanpa broadcast promo).
2. **`PATCH /api/v1/admin/notifications/:id/read`** & **`PATCH /api/v1/admin/notifications/read-all`** — Menandai notifikasi staf telah dibaca.
3. **`GET /api/v1/admin/notifications/broadcasts`** (`owner`/`manager`/`staff`) & **`POST /api/v1/admin/notifications/broadcast`** (`owner`/`manager`) — Riwayat & kirim broadcast manual Promo/Info (`category`, `title`, `body`, `imageUrl?`, `targetPath?`, `isPinned?`, `expiresAt?`, `sendPush?`) + dispatch Web Push ke subscriber `guest`.
4. **`POST /api/v1/admin/notifications/push/subscribe`** & **`unsubscribe`** — Daftarkan/nonaktifkan Web Push transaksi untuk staf/kurir (`admin_user_id = req.user.id`).

### C. Trigger Otomatis & Hybrid Promo/Banner
- **Transaksi (`OrdersRepository`):** Pesanan baru → `admin`; bukti pembayaran masuk → `admin`; update status → `guest_order` (+ `courier` saat `ready` pada `internal_courier`).
- **Hybrid Promo/Banner:** `POST/PATCH /api/v1/admin/promotions` & `POST/PATCH /api/v1/admin/banners` menerima field opsional `sendNotification?: boolean` (default `false`); bila `true` dan aktif, otomatis menerbitkan broadcast `category = 'promo'` + Web Push `guest`.

---

## 12. Modul Analitik & Overview Bisnis Admin (ADR-015 — Fase 1)
1. **`GET /api/v1/admin/analytics/overview?range=today|7d|30d`** *(Cookie HttpOnly, `owner`/`manager`/`staff`; `courier` → `403`)*
   - Default `range = '7d'`, zona waktu `Asia/Jakarta` (WIB).
   - Mengembalikan `{ range, periodStart, periodEnd, kpi, revenueSeries, paymentBreakdown, fulfillmentBreakdown, topProducts, recentOrders }`.
   - Seluruh nilai rupiah bertipe `BIGINT` diserialisasi string; `revenueSeries` otomatis mengisi 24 bucket jam (`today`) atau 7/30 bucket hari (`7d`/`30d`) dengan `"0"` bila kosong; aman pada DB `0` baris (`averageOrderValue = "0"`, `revenueGrowthPct = 0 | null`).






