# Laporan Audit-2 (`role-inspektur` — Audit-Only Mode): Checkout, Kalkulasi Harga, Promo/Voucher, Ongkir & Race Condition

- **Tanggal Audit:** 2026-11-24
- **Peran:** `role-inspektur` (**MODE AUDIT SAJA / READ-ONLY** — 0 baris kode aplikasi diubah)
- **Target:** Sangray App (`/home/kangjessy/Documents/projects/sangray-app`)
- **Profil Risiko Proyek:** **Ketat** (`docs/project-brief.md:37` — transaksi uang & pesanan nyata)
- **Acuan Standar (Open Attribution):**
  - OWASP API Security Top 10 (2023) — API3 (BOPLA), API4 (Unrestricted Resource Consumption), API6 (Unrestricted Access to Sensitive Business Flows)
  - Konvensi & Protokol Internal Sangray (`docs/conventions.md`, `docs/project-brief.md`)

---

## 1. Ringkasan Eksekutif & Skor Kesehatan Kode

**Status Kelayakan Produksi:** **TIDAK SIAP RILIS — PERLU PERBAIKAN KRITIS SEBELUM PRODUKSI**

Meskipun backend sudah menghitung harga dasar produk dan subtotal di sisi server menggunakan `bigint` (tidak percaya angka harga/subtotal dari client), audit adversarial menemukan **celah bisnis dan integritas transaksi yang serius** pada alur checkout, promo, validasi add-on/varian, radius pengiriman, dan idempotency:

| Severity | Jumlah Temuan | Fokus Utama |
| :--- | :---: | :--- |
| **CRITICAL** | **5** | Diskrepansi promo FE vs BE (`validUntil`/`promoType` bypass + diskon otomatis hilang), tanpa kuota promo/PO (`usageLimit`), bypass validasi add-on/varian, bypass radius kurir via fallback koordinat kafe, race condition & kegagalan idempotency |
| **HIGH** | **6** | Checkout lolos saat toko tutup/pickup mati/kanal bayar mati, inkonsistensi aturan COD (GoSend & batas Rp 50rb), tanpa batas jumlah item & tanpa rate limit, stacking `exit_intent` menembus non-stackable, perbedaan TZ/batas jam FE vs BE, slot jadwal tanpa validasi server |
| **MEDIUM** | **6** | Unhandled 500 error `BigInt()` di quote/promo, entropi `orderNumber` rendah & UTC, tabel `payments` tidak diisi & tarif `deliveryPricingRules` diabaikan, persentase promo > 100%, God-View `CheckoutV2View.vue` (1.191 baris) & `Number()` atas BIGINT, header `Idempotency-Key` tanpa batas panjang |
| **LOW** | **3** | Promo `free_delivery` dicatat Rp 0 pada `pickup`, konstanta radius `location.ts` (3 km) vs default 1 km, tanpa konfirmasi selisih harga sebelum redirect pembayaran |
| **Total** | **20** | |

---

## 2. Matriks Sinkronisasi Alur Data End-to-End (Checkout, Pricing & Promo)

| Fitur / Elemen UI | Endpoint Backend | Tabel & Kolom DB | Status Alur Data |
| :--- | :--- | :--- | :--- |
| Keranjang & Subtotal (`CheckoutV2View.vue`, `cart.ts`) | `POST /api/v1/checkout` (`orders.module.ts:46`) | `products`, `product_variants`, `product_addon_options`, `order_items`, `order_item_addons` | **SEBAGIAN PUTUS** — Harga diambil dari DB, tetapi kepemilikan add-on (`productId`), `minSelections`/`maxSelections`, dan kewajiban varian tidak divalidasi (`orders.repository.ts:163-226`) |
| Preview Promo & Stacking (`CheckoutV2View.vue:374`) | `POST /api/v1/promotions/evaluate` (`promotions.controller.ts:44`) | `promotions` | **TIDAK SINKRON DENGAN CHECKOUT** — `POST /checkout` tidak memanggil `evaluatePromotionsStacking`; promo otomatis (`payment_method`, `delivery`, `exit_intent`) tampil di UI tapi hilang saat order dibuat (`orders.repository.ts:361-416`) |
| Kuota Promo & Kuota Batch PO | `POST /api/v1/checkout` | `promotions` (tanpa kolom kuota), `po_batches.max_quota` | **PUTUS TOTAL** — Tidak ada kolom `usage_limit`/`usage_count` di `promotions` dan `po_batches.max_quota` tidak pernah dicek/di-lock |
| Estimasi Ongkir & Radius (`CheckoutV2View.vue:697`) | `POST /api/v1/pricing/delivery-quote` (`pricing.module.ts:28`) | `app_settings (delivery_operations)`, `delivery_pricing_rules` | **SEBAGIAN PUTUS** — Frontend tidak memanggil `/pricing/delivery-quote` (hitung lokal dengan TZ browser); fallback koordinat ke lokasi kafe mem-bypass radius; `orders.repository.ts:351` hardcode 3000m |
| Jadwal Pengantaran (`CheckoutV2View.vue:210`) | `GET /api/v1/operations/delivery-slots` | `orders.delivery_slot_start`, `delivery_slot_end` | **PUTUS** — Frontend hardcode 5 slot waktu & tidak memanggil `/operations/delivery-slots`; backend tidak memvalidasi tanggal/jam slot |
| Metode Pembayaran & Toggle Kanal | `PUT /api/v1/admin/operations/settings` vs `POST /api/v1/checkout` | `app_settings (payment_settings)` vs `payment_methods` | **PUTUS** — Toggle admin menulis ke `app_settings`, sedangkan checkout hanya membaca `payment_methods.is_active` |
| Pencatatan Pembayaran | `POST /api/v1/checkout` | `orders.payment_status`, `payments` | **SEBAGIAN PUTUS** — Tabel `payments` tidak di-insert saat transaksi checkout (`orders.repository.ts:438-535`) |
| Idempotency Checkout | `POST /api/v1/checkout` (`Idempotency-Key`) | `idempotency_keys` | **RENTAN RACE CONDITION** — Cek di luar transaksi (`orders.module.ts:59`), expired key memicu `23505`, frontend generate key baru tiap klik (`CheckoutV2View.vue:851`) |

---

## 3. Rincian Temuan Berbasis Bukti

### A. CRITICAL

#### [C-01] Diskrepansi Fatal Kalkulasi Promo antara Preview (`POST /promotions/evaluate`) vs Checkout (`POST /checkout`)
- **Lokasi:**
  - `src/modules/orders/orders.repository.ts:361-416`
  - `src/modules/promotions/promotions.helper.ts:136-357`
  - `frontend/src/views/CheckoutV2View.vue:361-410, 704-707, 880-909`
- **Bukti & Analisis Adversarial:**
  1. `POST /checkout` **tidak pernah memanggil `evaluatePromotionsStacking`**. Di `CheckoutV2View.vue`, pelanggan melihat total tagihan yang sudah dipotong oleh promo otomatis `payment_method` (mis. diskon QRIS), `delivery` (subsidi ongkir), dan `exit_intent` (diklaim via modal). Namun payload `POST /checkout` (`CheckoutV2View.vue:880-909`) hanya mengirim `promoCode` (tidak mengirim `exitIntentClaimed`), dan `orders.repository.ts:366-416` hanya memproses 1 kode `dto.promoCode`. Pelanggan akan ditagih **lebih mahal** di halaman pembayaran dibandingkan `grandTotal` yang disetujui di halaman checkout.
  2. **Bypass `validUntil`:** `orders.repository.ts:368-378` hanya memeriksa `startsAt` dan `endsAt`, **tidak memeriksa `validUntil` (`YYYY-MM-DD`)** seperti yang dilakukan `isPromoExpiredByDate` di `promotions.helper.ts:63-72`. Jika admin mengatur batas berlaku lewat `validUntil` (field standar form promo V2), kupon yang sudah kedaluwarsa tetap bisa dipakai langsung via `curl` ke `POST /checkout`.
  3. **Bypass `promoType` & `targetPaymentMethod`:** `orders.repository.ts:366-416` tidak memeriksa `promo.promoType === 'voucher'` maupun `promo.targetPaymentMethod`. Penyerang dapat mengambil `code` milik promo khusus `gopay_qris` atau `exit_intent` (yang diekspos publik di `GET /promotions/active`) lalu mengirimkannya di `promoCode` dengan `paymentMethodCode: "cash"` dan tetap mendapat diskon!
  4. **Case-Sensitivity Mismatch:** `orders.repository.ts:373` memakai `eq(promotions.code, dto.promoCode)` tanpa `.toUpperCase()`, sementara `createPromotion` (`promotions.dto.ts:35`) menyimpan huruf kapital dan `evaluate`/`validate` menormalisasi dengan `.toUpperCase()`.
- **Rekomendasi:** Satukan kalkulasi promo checkout dengan `evaluatePromotionsStacking` (atau service promo bersama) di dalam `POST /checkout`, validasi `validUntil` (WIB), `promoType`, `targetPaymentMethod`, `poBatchId`, `applicableCourier`, dan normalisasi `.toUpperCase()`.

#### [C-02] Tidak Ada Batas Kuota Promo (`usageLimit` / `usageCount`) maupun Penegakan Kuota Batch PO (`maxQuota`) — Unlimited & Race Condition Exploitation
- **Lokasi:**
  - `src/database/schema.ts:197-223` (tabel `promotions`)
  - `src/database/schema.ts:24-39` (tabel `po_batches`, kolom `maxQuota` baris 32)
  - `src/modules/orders/orders.repository.ts:260-300, 366-416, 514-522`
- **Bukti & Analisis Adversarial:**
  - Tabel `promotions` belum memiliki kolom `usage_limit`, `usage_count`, maupun `max_uses_per_customer`. Tidak ada guard maupun atomic increment saat checkout. Penyerang dapat mengulang penggunaan voucher bernilai tinggi secara masif atau paralel tanpa batas.
  - Tabel `po_batches` sudah memiliki kolom `maxQuota` (`schema.ts:32`), namun `orders.repository.ts:274-300` hanya mengecek `orderOpensAt` dan `orderClosesAt`, sama sekali tidak mengecek apakah jumlah pesanan sudah mencapai `maxQuota`.
- **Rekomendasi:** Tambahkan migrasi maju untuk `usage_limit`, `usage_count` (default 0), dan `max_uses_per_customer` pada `promotions`; lakukan increment atomik di dalam transaksi DB (`UPDATE promotions SET usage_count = usage_count + 1 WHERE id = $1 AND (usage_limit IS NULL OR usage_count < usage_limit) RETURNING id`) serta lock/hitung kuota `po_batches.max_quota` secara atomik.

#### [C-03] Bypass Validasi Kepemilikan Add-on, Aturan `minSelections`/`maxSelections`, dan Varian Produk di `POST /checkout`
- **Lokasi:**
  - `src/modules/orders/orders.repository.ts:152-248`
  - `src/database/schema.ts:65-94`
- **Bukti & Analisis Adversarial:**
  1. **Add-on lintas produk:** Query `dbAddonDetails` (`orders.repository.ts:164-182`) hanya memfilter `inArray(productAddonOptions.id, allAddonOptionIds)` dan `isAvailable = true`. Tidak ada verifikasi bahwa `productAddonGroups.productId === prod.id` dan `productAddonGroups.isActive === true`. Client dapat mengirim `addonOptionId` milik produk lain.
  2. **Bypass grup wajib & batas pilihan:** Kolom `minSelections`, `maxSelections`, dan `visibleVariantIds` pada `product_addon_groups` (`schema.ts:74-77`) sama sekali tidak divalidasi di `orders.repository.ts:213-226`. Client dapat melewati grup add-on wajib berbayar (`minSelections >= 1`), melampaui `maxSelections`, atau mengirim `addonOptionId` yang sama berulang kali dalam 1 array `addons`.
  3. **Bypass varian wajib:** `orders.repository.ts:201-208` hanya memvalidasi `variantId` *jika* client mengirimkannya. Jika sebuah produk memiliki daftar varian aktif (mis. seluruh ukuran adalah varian dengan penyesuaian harga), client cukup menghilangkan `variantId` untuk mendapatkan `basePrice` saja.
- **Rekomendasi:** Ambil seluruh grup add-on aktif dan varian aktif untuk `productIds` terkait, lalu validasi: (a) setiap `addonOptionId` milik grup aktif produk tersebut & cocok dengan `visibleVariantIds`, (b) tidak ada duplikat `addonOptionId` per item, (c) jumlah pilihan per grup memenuhi `minSelections <= count <= maxSelections`, dan (d) jika produk memiliki varian aktif, `variantId` wajib diisi.

#### [C-04] Bypass Radius Pengiriman (1 km / 3 km) via Fallback Koordinat Kafe, Bug Koordinat `(0, 0)`, dan Hardcode `3000m` Kontradiktif
- **Lokasi:**
  - `frontend/src/views/CheckoutV2View.vue:258-266, 889-896`
  - `src/modules/orders/orders.repository.ts:351-353, 466-467`
  - `src/modules/orders/orders.dto.ts:52-53`
  - `src/modules/pricing/pricing.service.ts:25-31, 139-144`
- **Bukti & Analisis Adversarial:**
  1. **Fallback koordinat ke lokasi kafe:** Saat user belum memilih pin peta (`guestStore.profile.latitude === null`), `CheckoutV2View.vue:258-266` mengembalikan `isInCafeCourierRange = true` dan `isInGoSendRange = true`. Lalu saat submit (`CheckoutV2View.vue:889-896`), frontend diam-diam mengirim `SANGRAY_CAFE_COORDS.lat` & `lng`! Backend menghitung jarak Haversine = **0 meter**, sehingga pesanan dengan alamat teks di luar kota tetap lolos sebagai `cafe_courier` dengan tarif termurah.
  2. **Bug falsy pada koordinat `0`:** Di `orders.repository.ts:466-467`: `deliveryLatitude: dto.latitude ? dto.latitude.toString() : null`. Jika penyerang mengirim `latitude: 0, longitude: 0`, nilai `0` lolos Zod (`orders.dto.ts:52-53`) lalu berubah menjadi `null` saat insert, melanggar constraint DB `orders_fulfillment_ck` (`schema.ts:138`) dan memicu 500 error.
  3. **Hardcode `3000m` bentrok dengan setting dinamis:** `pricing.helper.ts:63` sudah memvalidasi `courierMaxDistanceKm` dari `app_settings` (default `1` km di `operations.dto.ts:237`). Namun `orders.repository.ts:351` men-hardcode `if (dto.deliveryType === 'cafe_courier' && quote.straightLineDistanceM > 3000)`. Jika admin memperluas radius ke 4–5 km lewat pengaturan, checkout tetap ditolak oleh hardcode 3000m ini.
- **Rekomendasi:** Wajibkan user memilih pin lokasi pada `orderType === 'delivery'` (hapus fallback ke `SANGRAY_CAFE_COORDS` dan set `isIn*Range = false` jika koordinat belum ada); perbaiki `dto.latitude !== undefined ? dto.latitude.toString() : null`; tolak koordinat `(0, 0)` (Null Island); hapus hardcode `3000` di `orders.repository.ts:351` agar sepenuhnya mengikuti `pricingService`.

#### [C-05] Race Condition & Kegagalan Idempotency Key pada Request Paralel, Key Kedaluwarsa, dan Network Retry
- **Lokasi:**
  - `src/modules/orders/orders.module.ts:52-68`
  - `src/modules/orders/orders.repository.ts:100-126, 524-532`
  - `frontend/src/views/CheckoutV2View.vue:851`
- **Bukti & Analisis Adversarial:**
  1. **TOCTOU Race Condition:** `checkIdempotency` dijalankan di luar transaksi (`orders.module.ts:59`), lalu `tx.insert(idempotencyKeys)` baru dilakukan di akhir transaksi (`orders.repository.ts:526`). Jika 2 request paralel datang bersamaan dengan `Idempotency-Key` sama, keduanya lolos `checkIdempotency`, request kedua gagal dengan error PostgreSQL `23505` (500 Internal Server Error) alih-alih mengembalikan idempotent replay.
  2. **Expired key permanen crash:** Di `orders.repository.ts:108-110`, jika `existing.expiresAt < new Date()`, fungsi mengembalikan `null` tanpa menghapus baris lama. Saat `tx.insert(idempotencyKeys)` dieksekusi, unique index `idempotency_keys_scope_key_uq` pasti gagal (`23505`).
  3. **Idempotency tidak berfungsi saat retry di Frontend:** `CheckoutV2View.vue:851` membuat key baru (`SG-IDEM-${Date.now()}-...`) di dalam `handleSubmitCheckout()`. Jika request pertama sukses di server namun putus di jaringan (timeout), lalu user menekan tombol submit lagi, frontend mengirim key berbeda dan membuat **pesanan ganda**.
- **Rekomendasi:** Lakukan klaim idempotency di awal transaksi (`INSERT ... ON CONFLICT DO NOTHING` atau tangkap `23505` lalu baca ulang record + bandingkan `requestHash`); hapus/replace key yang sudah expired; di frontend, buat `checkoutAttemptKey` (`crypto.randomUUID()`) yang persisten selama isi keranjang & parameter checkout tidak berubah, dan reset hanya setelah order sukses atau keranjang diubah.

---

### B. HIGH

#### [H-01] Checkout Tidak Memvalidasi Status Toko Tutup / Tutup Darurat, `isPickupEnabled`, maupun Toggle Kanal Pembayaran Admin
- **Lokasi:**
  - `src/modules/orders/orders.repository.ts:128-138, 342-359`
  - `src/modules/operations/operations.module.ts:484-525`
  - `src/modules/pricing/pricing.service.ts:111-114`
- **Bukti:**
  - `createGuestOrder` tidak pernah memanggil `OperationsService.getStoreStatus()` atau membaca `app_settings.store_operations`. Pesanan tetap masuk saat kafe tutup / tutup darurat.
  - Saat `dto.orderType === 'pickup'`, `orders.repository.ts:342` melompati `pricingService.calculateQuote`, sehingga pengecekan `if (!deliverySettings.isPickupEnabled)` (`pricing.service.ts:112`) tidak pernah dieksekusi.
  - Admin mematikan `codEnabled` / `qrisEnabled` / `bankTransferEnabled` lewat `PUT /admin/operations/settings` (`operations.module.ts:497-520`) hanya mengubah `app_settings.payment_settings`, **tidak** mengubah `payment_methods.is_active` yang menjadi satu-satunya cek di `orders.repository.ts:130-137`.
- **Rekomendasi:** Validasi status operasional toko (kecuali untuk PO/terjadwal sesuai kebijakan), panggil `pricingService.calculateQuote` juga untuk `pickup`, dan sinkronkan `payment_settings` dengan `payment_methods` atau baca `payment_settings` di `createGuestOrder`.

#### [H-02] Inkonsistensi Aturan Pembayaran COD antara Backend dan Frontend
- **Lokasi:**
  - `src/modules/orders/orders.repository.ts:420-425`
  - `frontend/src/views/CheckoutV2View.vue:669-671`
  - `frontend/src/components/v2/checkout/CheckoutPaymentSheet.vue:83-111`
- **Bukti:**
  - Backend tidak melarang `paymentMethodCode: 'cash'` ketika `deliveryType === 'gosend_estimate'`. Penyerang dapat membuat order GoSend dengan metode COD (selama `<= Rp 50.000`).
  - Sebaliknya, frontend (`isCodAllowed`) melarang COD untuk GoSend, tetapi **tidak mengecek batas maksimal Rp 50.000** (`grandTotal <= 50000n`), sehingga pelanggan baru mendapat penolakan setelah menekan tombol "Pesan Sekarang".
- **Rekomendasi:** Blokir `paymentMethodCode === 'cash'` untuk `deliveryType === 'gosend_estimate'` di backend, dan tambahkan kondisi `grandTotal.value <= 50000n` beserta keterangan jelas pada `isCodAllowed` di frontend.

#### [H-03] Tanpa Batas Jumlah Baris Item (`items.max`), Tanpa `.strict()` di `checkoutSchema`, dan Tanpa Rate Limiting pada `POST /checkout`
- **Lokasi:**
  - `src/modules/orders/orders.dto.ts:5-60`
  - `src/modules/orders/orders.repository.ts:473-487`
  - `src/app.module.ts:43-62`, `src/modules/orders/orders.module.ts:46-69`
- **Bukti:**
  - `items: z.array(checkoutItemSchema).min(1)` tidak memiliki batas atas `.max(...)`. Penyerang dapat mengirim 5.000 baris item duplikat dengan `quantity: 50` (total 250.000 unit), memicu 5.000 sequential `INSERT` di dalam transaksi (`orders.repository.ts:473-487`) hingga mengunci pool koneksi DB (DoS).
  - `checkoutSchema`, `checkoutItemSchema`, dan `checkoutItemAddonSchema` tidak menggunakan `.strict()` (melanggar `docs/conventions.md:29`).
  - Tidak ada rate limiting (`@nestjs/throttler`) pada `POST /checkout` (melanggar `docs/conventions.md:34`).
- **Rekomendasi:** Tambahkan `.strict()` pada seluruh schema checkout, batasi `items.max(50)` dan `addons.max(20)` (atau total qty maksimal), ubah insert `orderItems` menjadi batch insert, dan pasang rate limiting pada `POST /checkout`.

#### [H-04] Promo `exit_intent` Menembus Larangan Stacking (`isStackable: false`)
- **Lokasi:**
  - `src/modules/promotions/promotions.helper.ts:211-268`
  - `frontend/src/utils/v2PromoStorage.ts:817-874`
- **Bukti:**
  - Ketika pelanggan menggunakan voucher non-stackable (`eligibleVoucher.isStackable === false`), `chosenPayment` dan `chosenDelivery` di-set `null` (baris 223-224). Namun di baris 263-268, `if (input.exitIntentClaimed)` tetap dievaluasi dan ditambahkan **tanpa** memeriksa `eligibleVoucher.isStackable` maupun `p.isStackable` pada promo `exit_intent`.
- **Rekomendasi:** Terapkan aturan `isStackable` secara konsisten terhadap `exit_intent` (baik terhadap voucher eksklusif maupun promo otomatis eksklusif).

#### [H-05] Perbedaan Timezone & Batas Jam Operasional / GoSend Peak Hour antara Frontend vs Backend
- **Lokasi:**
  - `src/modules/pricing/pricing.helper.ts:6-15` & `src/modules/pricing/pricing.service.ts:146`
  - `frontend/src/utils/v2OperationalStorage.ts:276-291, 428-440`
  - `frontend/src/views/CheckoutV2View.vue:170-191, 697-702`
- **Bukti:**
  - Backend memakai timezone `Asia/Jakarta` (WIB) dengan rentang `[start, end)` (`cur >= start && cur < end`). Selain itu `isTimeInOperatingRange` di backend tidak mendukung rentang lintas tengah malam (mis. `22:00`–`02:00`).
  - Frontend memakai `now.getHours()` (timezone lokal browser pelanggan, bukan WIB) dengan rentang inklusif `[start, end]` (`currentMinutes <= endMinutes`).
  - `CheckoutV2View.vue` tidak pernah memanggil `POST /pricing/delivery-quote`; seluruh tampilan ongkir & status peak hour hanya hasil hitung lokal browser.
- **Rekomendasi:** Gunakan `Intl.DateTimeFormat(..., { timeZone: 'Asia/Jakarta' })` dan operator `<` (eksklusif di `end`) secara seragam di frontend, serta panggil `POST /pricing/delivery-quote` saat koordinat/metode kirim berubah agar tampilan ongkir FE selalu 100% cocok dengan BE.

#### [H-06] Tidak Ada Validasi Slot Jadwal Pengantaran di Backend & Daftar Slot Hardcode di Frontend
- **Lokasi:**
  - `src/modules/orders/orders.dto.ts:49-50, 84-92`
  - `src/modules/orders/orders.repository.ts:458-464`
  - `frontend/src/views/CheckoutV2View.vue:206-210, 762-776`
- **Bukti:**
  - Backend menerima sembarang ISO datetime untuk `deliverySlotStart` & `deliverySlotEnd` tanpa memeriksa apakah slot sudah lewat (`< now`), `deliverySlotEnd <= deliverySlotStart`, atau di luar jam buka.
  - Frontend men-hardcode `scheduleSlots = ['16:30 - 17:00', ...]` (tidak memanggil `GET /operations/delivery-slots`) dan membangun ISO string menggunakan `d.setHours()` (timezone lokal browser).
- **Rekomendasi:** Validasi `deliverySlotStart > now`, `deliverySlotEnd > deliverySlotStart`, serta kecocokan jam operasional di backend; hubungkan `CheckoutScheduleSheet` dengan `GET /operations/delivery-slots`.

---

### C. MEDIUM

#### [M-01] Unhandled 500 Internal Server Error akibat `BigInt()` Tanpa Validasi Ketat pada Endpoint Pricing & Promo
- **Lokasi:**
  - `src/modules/pricing/pricing.dto.ts:14` & `src/modules/pricing/pricing.service.ts:147-152`
  - `src/modules/promotions/promotions.controller.ts:52-63`
- **Bukti:**
  - `deliveryQuoteSchema` mengizinkan `subtotal: z.union([z.bigint(), z.number(), z.string()]).optional()`. Input `"abc"` atau `12.5` lolos Zod lalu melempar `SyntaxError`/`RangeError` saat `BigInt(dto.subtotal)` dipanggil -> 500 error.
  - `POST /promotions/auto-applicable` tidak menggunakan `ZodValidationPipe` sama sekali; input `subtotal: "abc"` langsung crash 500.
- **Rekomendasi:** Gunakan helper `nonNegativeBigInt` (yang sudah ada di masing-masing `.dto.ts`) dan pasang `ZodValidationPipe` pada `POST /promotions/auto-applicable`.

#### [M-02] Entropi `orderNumber` Rendah (4 Digit Acak) & Menggunakan Tanggal UTC (Bukan WIB)
- **Lokasi:** `src/modules/orders/orders.repository.ts:428-430`
- **Bukti:** `new Date().toISOString().slice(0, 10)` menghasilkan tanggal UTC (antara pukul 00:00–06:59 WIB, nomor pesanan tercetak tanggal kemarin). `Math.floor(1000 + Math.random() * 9000)` hanya menyediakan 9.000 kombinasi per hari tanpa mekanisme retry jika terjadi kolisi unique constraint `orders_order_number_uq`.
- **Rekomendasi:** Gunakan `getLocalJakartaTime().dateStr` untuk tanggal WIB dan tambahkan entropi (mis. 6 karakter alfanumerik dari `crypto.randomBytes`) plus retry loop pada error `23505`.

#### [M-03] Tabel `payments` Tidak Diisi Saat Checkout, Tarif `deliveryPricingRules` Diabaikan, dan Koordinat Kafe Hardcode
- **Lokasi:**
  - `src/modules/orders/orders.repository.ts:438-535` (tidak ada insert ke tabel `payments`)
  - `src/modules/pricing/pricing.service.ts:25-31, 169-191`
  - `frontend/src/stores/location.ts:5-9`
- **Bukti:**
  - Transaksi checkout tidak membuat record awal di tabel `payments` (`schema.ts:160-166`).
  - `PricingService.calculateQuote` men-query `deliveryPricingRules` namun hanya mengambil `distanceMultiplier`; tarif `baseFee`/`pricePerKm`/`roundingIncrement` di tabel tersebut tidak pernah dipakai karena ongkir diambil flat dari `app_settings.delivery_operations`.
  - Koordinat kafe di-hardcode di 2 tempat (`pricing.service.ts:28-29` dan `location.ts:6-7`), dengan presisi berbeda (`-7.027892859620936` vs `-7.027893`), serta berbeda pula dengan `DEFAULT_BUSINESS_PROFILE.mapsUrl` (`-7.0252,107.5454` di `operations.dto.ts:261`).
- **Rekomendasi:** Putuskan sumber kebenaran tunggal tarif pengiriman & koordinat kafe, dan buat record awal di tabel `payments` dalam transaksi checkout bila tabel tersebut aktif digunakan modul `payments`.

#### [M-04] `createPromotionSchema` Mengizinkan Diskon Persentase > 100% & `findAutoApplicablePromotion` Mengabaikan `validUntil`
- **Lokasi:**
  - `src/modules/promotions/promotions.dto.ts:38-39`
  - `src/modules/promotions/promotions.service.ts:166-220`
- **Bukti:** Admin dapat menyimpan promo `discountType: 'percentage'` dengan `discountValue: 150`. Selain itu `findAutoApplicablePromotion` tidak mengecek `isPromoExpiredByDate(promo.validUntil, now)`.
- **Rekomendasi:** Tambahkan `.superRefine` pada `basePromotionSchema` agar `discountType === 'percentage'` membatasi `1n <= discountValue <= 100n`, dan tambahkan cek `validUntil` di `findAutoApplicablePromotion`.

#### [M-05] God-View `CheckoutV2View.vue` (1.191 Baris), Pelanggaran Aturan `Number()` atas BIGINT, Tidak Ada Batas Qty 50 di Cart, dan Fallback Promo Lokal Tidak Sinkron
- **Lokasi:**
  - `frontend/src/views/CheckoutV2View.vue:1-1191` (khususnya `303-304, 350-351, 375-376, 711-712`)
  - `frontend/src/stores/cart.ts:102-140`
  - `frontend/src/utils/v2PromoStorage.ts:14, 275-297, 780-795`
- **Bukti:**
  - `CheckoutV2View.vue` berukuran **1.191 baris** (jauh di atas batas `<= 600–700` baris di `docs/conventions.md:51`).
  - `CheckoutV2View.vue` mengonversi `cartStore.subtotal` dan `deliveryFee` dengan `Number(...)` (melanggar `docs/conventions.md:30`: dilarang `Number()` atas uang BIGINT).
  - `cart.ts` tidak membatasi `quantity <= 50` seperti `orders.dto.ts:16`.
  - Fallback `evaluateCheckoutPromos` di `v2PromoStorage.ts:780-795` tidak mendukung `discountType === 'free_delivery'`, tidak memvalidasi `applicableCourier` untuk voucher, dan memakai tanggal lokal browser (`getLocalIsoDateString`).
- **Rekomendasi:** Pecah logika checkout ke composable terpisah (`useCheckoutPricing`, `useCheckoutSubmit`), kirim string BIGINT alih-alih `Number()`, terapkan batas qty 50 di `cart.ts`, dan samakan aturan fallback lokal dengan backend.

#### [M-06] Header `Idempotency-Key` Tidak Divalidasi Panjang Maksimalnya
- **Lokasi:** `src/modules/orders/orders.module.ts:52-56` vs `src/database/schema.ts:264`
- **Bukti:** Kolom DB `idempotency_keys.key` adalah `varchar(100)`, tetapi controller hanya mengecek `trim().length === 0`. Mengirim header sepanjang > 100 karakter menyebabkan PostgreSQL melempar error `22001` (500 Internal Server Error).
- **Rekomendasi:** Validasi `cleanKey.length <= 100` (dan karakter aman) di controller/pipe dengan `400 Bad Request`.

---

### D. LOW

#### [L-01] Promo `free_delivery` Dicatat dengan Diskon Rp 0 pada Pesanan `pickup`
- **Lokasi:** `src/modules/orders/orders.repository.ts:404-406, 514-522`
- **Bukti:** Jika pelanggan memilih `orderType: 'pickup'` (`deliveryFee = 0n`) dan memasukkan kode promo `free_delivery` dengan `applicableCourier: 'all'`, pesanan tetap menerima promo tersebut dan mencatat baris `order_discounts` bernilai `0n` (berisiko menghabiskan kuota promo bila kuota sudah diterapkan).
- **Rekomendasi:** Tolak promo `free_delivery` saat `orderType === 'pickup'`.

#### [L-02] Konstanta `MAX_CAFE_COURIER_DISTANCE_M = 3000` di `location.ts` Tidak Sinkron dengan Default `1` km
- **Lokasi:** `frontend/src/stores/location.ts:12` vs `src/modules/operations/operations.dto.ts:237` & `frontend/src/utils/v2OperationalStorage.ts:131`
- **Bukti:** `location.ts` men-hardcode batas 3.000 meter, sedangkan default operasional V2 adalah `1` km (dan dinamis dari `app_settings`).
- **Rekomendasi:** Baca batas radius dinamis dari operational settings daripada konstanta hardcode.

#### [L-03] Tidak Ada Deteksi / Konfirmasi Selisih Harga Jika Harga Katalog atau Promo Berubah Saat User di Halaman Checkout
- **Lokasi:** `frontend/src/views/CheckoutV2View.vue:911-984`
- **Bukti:** `cartStore` menyimpan harga saat item ditambahkan ke keranjang. Jika admin mengubah harga produk sebelum user klik "Pesan Sekarang", server menghitung dengan harga baru (benar secara keamanan), namun frontend langsung melakukan redirect ke halaman pembayaran tanpa memberi tahu user bahwa total tagihan berubah dari yang ditampilkan sebelumnya.
- **Rekomendasi:** Bandingkan `serverOrder.totalAmount` dengan `grandTotal.value` (atau tampilkan notifikasi toast informasi bila terdapat penyesuaian harga/diskon dari server).

---

## 4. Ringkasan Rekomendasi Handoff Per Peran

1. **`role-database`:**
   - Buat migrasi maju penambahan kolom `usage_limit`, `usage_count`, `max_uses_per_customer` pada tabel `promotions` beserta check constraint (`usage_count >= 0`, `usage_limit is null or usage_limit > 0`).
2. **`role-backend`:**
   - Perbaiki seluruh temuan **C-01 s/d C-05**, **H-01 s/d H-06**, **M-01 s/d M-04**, **M-06**, dan **L-01**:
     - Satukan kalkulasi promo checkout dengan `evaluatePromotionsStacking`, atomic increment kuota promo & PO, validasi kepemilikan add-on/grup wajib/varian, klaim idempotency atomik dalam transaksi, validasi toko buka & toggle kanal pembayaran & `isPickupEnabled`, blokir COD pada GoSend, validasi slot jadwal, batas `items.max` + `.strict()` + rate limit, serta perbaikan `BigInt()` & `orderNumber` WIB.
3. **`role-frontend`:**
   - Perbaiki temuan **C-04**, **C-05**, **H-02**, **H-05**, **H-06**, **M-05**, **L-02**, **L-03**:
     - Hapus fallback koordinat ke `SANGRAY_CAFE_COORDS` (wajibkan pin peta untuk delivery), simpan `idempotencyKey` persisten per percobaan checkout, sinkronkan batas COD Rp 50.000, panggil `POST /pricing/delivery-quote` & `GET /operations/delivery-slots`, gunakan WIB di frontend, batasi qty 50 di `cart.ts`, dan pecah `CheckoutV2View.vue` (1.191 baris).
