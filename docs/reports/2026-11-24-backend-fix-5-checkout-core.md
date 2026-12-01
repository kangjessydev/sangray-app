# Laporan Fase `Fix-5` — Backend Checkout Core, Kuota, Add-on/Radius, Toko Buka & Idempotency

- **Tanggal:** 2026-11-24
- **Peran:** `role-backend`
- **Gelombang / Prioritas:** Gelombang 3 — **P0 (Wajib Rilis)**
- **Referensi Roadmap:** [2026-11-24-master-fix-roadmap.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/reports/2026-11-24-master-fix-roadmap.md#L277-L291)

---

## 1. Status Temuan yang Ditutup (12 Temuan — Sisi Backend)

| ID | Severity | Status Sisi BE | Ringkasan Perbaikan |
| :--- | :---: | :---: | :--- |
| **`F-C05`** | `CRITICAL` | **SELESAI** | `OrdersRepository.createGuestOrder` kini memanggil `evaluatePromotionsStacking()` dan `normalizePromoCode()` dari `promotions.helper.ts`, menutup diskrepansi validasi `validUntil` (WIB), `promoType`, `targetPaymentMethod`, `poBatchId`, `applicableCourier`, dan kode case-insensitive. |
| **`F-C06`** | `CRITICAL` | **SELESAI** | Penegakan kuota atomik di dalam transaksi DB: increment kondisional `promotions.usage_count` (`WHERE usage_limit IS NULL OR usage_count < usage_limit`), cek `maxUsesPerCustomer` per nomor telepon ternormalisasi, serta lock `SELECT ... FOR UPDATE` pada `po_batches` untuk memverifikasi `isActive`, jendela order, dan `max_quota` + menyimpan `orders.po_batch_id`. |
| **`F-C07`** | `CRITICAL` | **SELESAI** | Validasi batch anti-N+1 di checkout: wajib memilih `variantId` jika produk punya varian aktif, kepemilikan `addonOptionId` ke `productId` terkait (`isActive`/`isAvailable`), `visibleVariantIds`, anti-duplikat `addonOptionId`, serta `minSelections`/`maxSelections` pada seluruh grup aktif termasuk grup wajib yang tidak dikirim client. |
| **`F-C08`** | `CRITICAL` | **SELESAI (Sisi BE)** | Menolak koordinat `(0, 0)` pada delivery di `orders.dto.ts`, menghapus hardcode radius `3000m` di `orders.repository.ts` (sepenuhnya mendelegasikan batas radius dinamis `delivery_operations.courierMaxDistanceKm` ke `PricingService.calculateQuote`), dan memperbaiki konversi koordinat agar `0` tidak dianggap falsy. *(Sisi FE diserahkan ke `Fix-12`.)* |
| **`F-C09`** | `CRITICAL` | **SELESAI (Sisi BE)** | Klaim `idempotency_keys` dilakukan secara atomik di awal transaksi DB (menghapus key expired terlebih dahulu, menangkap PG `23505` pada `idempotency_keys_scope_key_*` untuk concurrent duplicate request ➔ mengembalikan replay aman `201` dengan `idempotentReplay: true, rawAccessToken: null` tanpa `500` dan tanpa pemotongan kuota ganda). *(Sisi FE diserahkan ke `Fix-12`.)* |
| **`F-C17`** | `CRITICAL` | **SELESAI (Sisi BE)** | Validasi server-side di `createGuestOrder`: menolak pesanan reguler saat toko tutup (`OperationsService.getStoreStatus(now)` WIB, termasuk tutup darurat & `business_exceptions`), menolak `pickup` jika `isPickupEnabled === false`, dan menolak metode pembayaran yang dinonaktifkan pada `payment_settings` kanonis (`qrisEnabled`, `bankTransferEnabled`, `codEnabled`). |
| **`F-H04`** | `HIGH` | **SELESAI (DTO BE)** | Memasang `.strict()` pada `checkoutSchema`, `checkoutItemSchema`, dan `checkoutItemAddonSchema`, serta membatasi `items.max(50)` dan `addons.max(20)` per item. |
| **`F-H07`** | `HIGH` | **SELESAI (Sisi BE)** | Memblokir metode pembayaran `cash` (COD) ketika `orderType === 'delivery'` dan `deliveryType === 'gosend_estimate'` (`400 Bad Request`). *(Sisi FE batas COD diserahkan ke `Fix-12`.)* |
| **`F-H10`** | `HIGH` | **SELESAI (Sisi BE)** | Memvalidasi `deliverySlotStart` & `deliverySlotEnd` di `checkoutSchema`: wajib berpasangan, `deliverySlotStart` tidak di masa lalu (toleransi 5 menit), dan `deliverySlotEnd > deliverySlotStart`. |
| **`F-M04`** | `MEDIUM` | **SELESAI** | Prefix tanggal `orderNumber` menggunakan waktu WIB (`getLocalJakartaTime`), sufiks menggunakan 6 karakter hex kriptografis (`crypto.randomBytes(3).toString('hex').toUpperCase()`), dan dilengkapi retry hingga 5x bila terjadi tabrakan unique index `orders_order_number_*`. |
| **`F-M08`** | `MEDIUM` | **SELESAI** | Validasi panjang header `Idempotency-Key <= 100` karakter di `PublicOrdersController.checkout` (`400 Bad Request`, mencegah PG `22001`). |
| **`F-L04`** | `LOW` | **SELESAI** | Karena evaluasi promo menggunakan `evaluatePromotionsStacking()`, voucher `free_delivery` pada pesanan `pickup` ditolak `400` dan tidak ada promo dengan `discountAmount <= 0n` yang dicatat ke `order_discounts`. |

*(Bonus aman untuk `Fix-6`: `orders.payment_expires_at` kini diisi otomatis `+30 menit` saat order non-COD berstatus `awaiting_payment` dibuat.)*

---

## 2. Ringkasan Perubahan per File & Jumlah Baris

| File | Lokasi Utama (`file:baris`) | Perubahan Baris | Ringkasan |
| :--- | :--- | :---: | :--- |
| [orders.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders.dto.ts) | `L5-L152` | `+75 / -20` | `.strict()` pada schema checkout + nested item/addon, `items.max(50)`, `addons.max(20)`, tolak `(0, 0)`, validasi `deliverySlotStart`/`deliverySlotEnd`, dan field opsional `exitIntentClaimed`. |
| [orders.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders.module.ts) | `L30`, `L59-L72`, `L179` | `+7 / -1` | Impor `OperationsModule`, validasi `Idempotency-Key.length <= 100`, dan kontrak replay `idempotentReplay: true, rawAccessToken: null`. |
| [orders.repository.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders.repository.ts) | `L12-L103`, `L154-L660` | `+622 / -273` | Inject `OperationsService`; helper WIB `generateOrderNumber`, `buildCustomerPhoneVariants`, `extractPgError`; validasi toko buka/pickup/payment channels/COD GoSend; validasi batch varian wajib & add-on integrity; isolasi PO batch & lock kuota `FOR UPDATE`; promo stacking via `evaluatePromotionsStacking` + increment atomik `usage_count` + `maxUsesPerCustomer`; klaim atomik `idempotency_keys` + penanganan concurrent `23505` replay + retry `orderNumber`. |
| [orders-checkout-dto.spec.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders-checkout-dto.spec.ts) | `L1-L132` | `+132 / -0` | 5 unit test baru untuk hardening DTO checkout (`F-H04`, `F-C08`, `F-H10`). |
| [orders.spec.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders.spec.ts) | `L407-L411` | `+3 / -3` | Menyelaraskan slot uji H-1 hari ini (`23:00–23:50`) agar tidak berada di masa lalu saat diuji malam hari. |

---

## 3. Bukti Verifikasi Nyata

### A. Build (`npm run build`)
```text
> cafe-ordering-api@0.1.0 build
> nest build
(exit 0)
```

### B. Unit Test DTO Checkout (`node --test dist/modules/orders/orders-checkout-dto.spec.js`)
```text
▶ Checkout DTO Hardening (Fix-5)
  ✔ menerima payload pickup valid tanpa field tambahan (8.85ms)
  ✔ [F-H04] menolak unknown field di root, item, dan addon (.strict()) (2.06ms)
  ✔ [F-H04] menolak items > 50 dan addons > 20 per item (1.06ms)
  ✔ [F-C08] menolak koordinat (0, 0) untuk order delivery (0.75ms)
  ✔ [F-H10] menolak deliverySlotStart di masa lalu, end <= start, atau slot tidak berpasangan (2.31ms)
ℹ tests 5 | pass 5 | fail 0
```

### C. Full Test Suite (`npm test` — perbandingan terhadap baseline 95/103)
```text
ℹ tests 108
ℹ suites 33
ℹ pass 100
ℹ fail 8
```
*(+5 PASS baru dari unit test `Fix-5`; 8 fail identik dengan baseline V1 legacy di `orders`/`preorder`/`pricing` — **0 regresi baru**.)*

### D. Live HTTP Smoke Test (`PORT=3196`, server dimatikan & seluruh baris uji sementara dibersihkan setelah selesai)
1. Unknown field (`evilField: true`) ➔ **`400 Bad Request`** (`Unrecognized key: "evilField"`)
2. `items.length === 51` ➔ **`400 Bad Request`** (`Maksimal 50 baris item per pesanan`)
3. Koordinat `(0, 0)` pada `delivery` ➔ **`400 Bad Request`** (`Koordinat pengantaran (0, 0) tidak valid...`)
4. `Idempotency-Key` 101 karakter ➔ **`400 Bad Request`** (`Header Idempotency-Key maksimal 100 karakter`)
5. COD pada `gosend_estimate` ➔ **`400 Bad Request`** (`Metode pembayaran Tunai / COD tidak tersedia untuk pengantaran via GoSend...`)
6. Produk punya varian aktif tanpa `variantId` ➔ **`400 Bad Request`** (`Produk 'Smoke Kopi Fix5' mewajibkan pemilihan varian`)
7. Grup add-on wajib (`minSelections: 1`) kosong ➔ **`400 Bad Request`** (`Produk 'Smoke Kopi Fix5' mewajibkan minimal 1 pilihan pada grup 'Gula'`)
8. Add-on invalid / bukan milik produk ➔ **`400 Bad Request`** (`Opsi add-on tidak valid, tidak aktif, atau bukan milik produk...`)
9. Delivery `cafe_courier` di luar jam/radius dinamis `delivery_operations` ➔ **`400 Bad Request`**
10. **2 request paralel** dengan `Idempotency-Key` identik + voucher lowercase (`usageLimit: 1`) ➔ **`201` & `201`** (0 error `500`), keduanya mengembalikan `orderNumber: "SG-20261124-8AAAC5"` (`SG-YYYYMMDD-<6 HEX>`), diskon `5000`, 1 respons mengembalikan `rawAccessToken` dan 1 respons mengembalikan `idempotentReplay: true, rawAccessToken: null`, serta `usage_count === 1`.
11. Checkout ke-2 dengan `Idempotency-Key` baru memakai voucher yang sama (`usageLimit: 1`) ➔ **`409 Conflict`** (`Kuota penggunaan kode promo ... sudah habis.`)
12. Checkout saat toko tutup darurat (`business_exceptions.is_closed = true`) ➔ **`409 Conflict`** (`Smoke test tutup darurat`)

---

## 4. Checklist SOP `role-backend`
- [x] Membaca masukan wajib (`SKILL.md`, `conventions.md`, `master-fix-roadmap.md`, laporan `Fix-4`).
- [x] Phase-Gating ketat (hanya 3 file aplikasi inti: `orders.dto.ts`, `orders.module.ts`, `orders.repository.ts` + unit test; tidak menyentuh method `Fix-6`).
- [x] Anti-N+1 query pada validasi produk, varian aktif, grup add-on, dan opsi add-on.
- [x] Transaksi atomik DB untuk klaim idempotency, lock kuota PO (`FOR UPDATE`), dan increment kuota promo.
- [x] Verifikasi nyata: `npm run build` (`exit 0`), `npm test` (`100/108 PASS`, 0 regresi), dan 12/12 skenario live HTTP smoke test `PORT=3196` PASS.
- [x] Memperbarui `CHANGELOG.md` (termasuk sub-bagian `Dihapus & Alasan`) dan tracker `Fix-5` menjadi `DONE`.

---

## 5. Catatan Handoff Singkat
- **Untuk `Fix-6` (`role-backend` — State Machine, Payment Confirm, Expiry & Token Guard):**
  - Kolom `orders.payment_expires_at` sudah terisi otomatis (`+30 menit`) saat order non-COD berstatus `awaiting_payment` dibuat di `createGuestOrder`. `Fix-6` dapat langsung memanfaatkannya untuk validasi expiry & sweeper pembatalan otomatis, serta menangani `updateOrderStatus`, `submitPaymentProof`, `createOrderReview`, `getOrderReview`, dan `enrichOrderDetails`.
- **Untuk `Fix-12` (`role-frontend` — Checkout & `v2PromoStorage.ts`):**
  - Respons replay idempotent `POST /api/v1/checkout` kini konsisten mengembalikan `{ idempotentReplay: true, order, rawAccessToken: null, trackingUrl }`. Pastikan FE menyimpan `Idempotency-Key` per draft keranjang dan menangani `idempotentReplay: true` tanpa menganggap `rawAccessToken: null` sebagai kegagalan pembuatan order.
  - Kirim koordinat aktual dari peta (tanpa fallback `(0, 0)`), pastikan slot terjadwal berada di masa depan, dan kirim `exitIntentClaimed: true` bila pengguna mengklaim promo exit-intent.
