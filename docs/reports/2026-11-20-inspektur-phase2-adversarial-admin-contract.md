# Laporan Audit Fase 2 — Adversarial Fault-Finding & Syntax Optimization (Admin, Kurir & Kontrak)

- **Tanggal:** 2026-11-20
- **Peran:** `role-inspektur` (Mode Audit Saja — tidak ada perubahan kode)
- **Berkas Target:**
  1. `docs/contract/v2-order-syntax-contract.md`
  2. `docs/glossary.md`
  3. `frontend/src/views/AdminOrdersV2View.vue` (1.817 baris)
  4. `frontend/src/views/AdminOrderDetailV2View.vue` (1.619 baris)
  5. `frontend/src/views/CourierV2View.vue` (1.444 baris)
  - *Berkas pendukung yang diperiksa untuk verifikasi silang:* `frontend/src/utils/adminOrderHelpers.ts`, `frontend/src/api/client.ts`

---

## Ringkasan Eksekutif

| Kategori | Kritis | Tinggi | Sedang | Rendah |
| :--- | :---: | :---: | :---: | :---: |
| **1. Mismatch Kontrak & State Admin–Kurir–Customer** | 2 | 4 | 3 | 1 |
| **2. Duplikasi & Optimasi Sintaks (DRY)** | — | 2 | 2 | — |
| **3. Konsistensi Istilah Food-Delivery** | — | — | 3 | 1 |

**Temuan Paling Tajam:**
1. **[KRITIS] Split-Brain State Total (Putus Sinkronisasi Admin ↔ Detail ↔ Kurir ↔ Customer):** `AdminOrdersV2View.vue:60,79`, `AdminOrderDetailV2View.vue:194-199`, dan `CourierV2View.vue:151,379-384` masing-masing memakai array demo in-memory terpisah dan **tidak membaca/menulis** `sangray_v2_user_orders` maupun `sangray_v2_pending_payment_<id>` di `localStorage`. Perubahan status di Admin/Kurir langsung hilang saat pindah halaman atau refresh, dan tidak pernah sampai ke Customer.
2. **[KRITIS] Crash `BigInt` di `formatRupiah` & `Invalid Date` / `NaN`:** `frontend/src/api/client.ts:44-47` memanggil `BigInt(amount || 0)` tanpa sanitasi desimal/non-numerik. Nilai string desimal Postgres/API (mis. `"53000.00"`) atau `NaN` dari agregasi (`AdminOrdersV2View.vue:188`, `CourierV2View.vue:449,464`) akan melempar `SyntaxError`/`RangeError` dan meruntuhkan render Vue.
3. **[TINGGI] Mismatch Field Kontrak (`discountAmount` vs `productDiscountTotal`):** `AdminOrderDetailV2View.vue:148` membaca `order.value?.discountAmount`, padahal kontrak `v2-order-syntax-contract.md:35` dan seluruh sisi Customer memakai `productDiscountTotal`. Diskon promo produk otomatis terbaca `0` di halaman detail admin.
4. **[TINGGI] ~450+ Baris Duplikasi BottomSheet & Helper:** 4 BottomSheet + 1 Lightbox serta ~9 fungsi helper diduplikasi hampir identik antara `AdminOrdersV2View.vue` dan `AdminOrderDetailV2View.vue` (serta sebagian ke `CourierV2View.vue`).

---

## 1. Mismatch Kontrak & State Admin–Kurir–Customer

### 1.1 Split-Brain State & Kegagalan Sinkronisasi `localStorage` (KRITIS)
- **Customer** (`CheckoutV2View.vue:809-819`, `PaymentV2View.vue:173-182,565-576`, `TrackingV2View.vue:381-382`, `OrdersV2View.vue:272-277`) menyimpan dan membaca status pesanan di `localStorage` kunci `sangray_v2_user_orders` dan `sangray_v2_pending_payment_<orderNumber>`, serta bukti bayar di `sangray_v2_payment_proofs`.
- **Admin List** (`AdminOrdersV2View.vue:60,79,388`):
  - `USE_ADMIN_ORDERS_DEMO = true` mengkloning `DEMO_ADMIN_ORDERS` ke `orders = ref(...)` di memori lokal.
  - Hanya membaca `sangray_v2_payment_proofs` (`AdminOrdersV2View.vue:388`), **tidak pernah membaca maupun menulis** `sangray_v2_user_orders` atau `sangray_v2_pending_payment_*`.
  - Listener `storage` (`AdminOrdersV2View.vue:412`) hanya memanggil `syncStoreOperations()`, **bukan** sinkronisasi order.
- **Admin Detail** (`AdminOrderDetailV2View.vue:194-199,228-238`):
  - Mencocokkan `DEMO_ADMIN_ORDERS.find((o) => o.id === orderId.value)` lalu mengkloning via `JSON.parse(JSON.stringify(demoMatch))`.
  - Saat `updateStatus`, `handleConfirmCancel`, `confirmPayment`, `confirmPickupHandover`, atau `confirmGoSendAction` dipanggil pada order demo, mutasi hanya terjadi di `order.value` in-memory. Kembali ke `AdminOrdersV2View.vue` atau refresh akan me-reset status ke awal.
- **Kurir** (`CourierV2View.vue:151-368,379-384`):
  - `USE_COURIER_DEMO_DATA = true` menggunakan `DEMO_COURIER_ORDERS` sendiri (berbeda ID dan data dari `DEMO_ADMIN_ORDERS`).
  - Listener `storage` (`CourierV2View.vue:670`) hanya memanggil `syncOperationalSettings()`, tidak membaca/menulis perubahan status ke `localStorage` atau ke state Admin/Customer.
- **Dampak:** Jika Admin dan Customer dibuka di tab yang sama atau berbeda:
  1. Pesanan baru dari Checkout Customer tidak muncul di Admin/Kurir.
  2. Konfirmasi bayar, ubah status ke `preparing`/`ready`/`delivering`/`completed`, atau pembatalan oleh Admin/Kurir **tidak pernah tersinkron** ke tab Customer maupun antar-halaman Admin ↔ Detail ↔ Kurir.
  3. Di mode produksi (`!USE_DEMO`), tidak ada risiko overwrite `localStorage` antar-tab untuk order karena data bersumber dari API, tetapi di mode V2 frontend saat ini integrasi antar-aktor benar-benar terputus.

### 1.2 Mismatch Nama Field Terhadap `v2-order-syntax-contract.md`
1. **`discountAmount` vs `productDiscountTotal` (TINGGI):**
   - Kontrak (`v2-order-syntax-contract.md:35`): field baku adalah `productDiscountTotal`.
   - `AdminOrderDetailV2View.vue:148`:
     ```ts
     () => Number(order.value?.discountAmount || 0) + Number(order.value?.deliveryDiscount || 0)
     ```
     Menggunakan `discountAmount` sehingga diskon menu/promo dari backend atau checkout V2 tidak terhitung.
2. **`prepEstimateMinutes` Tidak Terdaftar di Kontrak & Hilang di Detail (TINGGI):**
   - `AdminOrdersV2View.vue:471,481` membaca & menulis `order.prepEstimateMinutes`.
   - Field `prepEstimateMinutes` **tidak ada** di `docs/contract/v2-order-syntax-contract.md` (baik Bagian 2 maupun Bagian 3).
   - `AdminOrderDetailV2View.vue:1060-1071` ("Terima & Racik") tidak memiliki input maupun tampilan `prepEstimateMinutes` sama sekali.
3. **`gosendDriverNote` Hilang Saat API Call & Tidak Persisten ke Backend (TINGGI):**
   - `AdminOrderDetailV2View.vue:385-388`:
     ```ts
     await updateStatus('delivering', note);
     if (order.value && driverNote) {
       order.value.gosendDriverNote = driverNote;
     }
     ```
     `updateStatus('delivering', note)` memanggil `PATCH /admin/orders/:id/status` dengan `{ status, note }` lalu me-reload `fetchOrderDetail()`, kemudian baru mengisi `gosendDriverNote` secara lokal di memori. Field `gosendDriverNote` tidak pernah dikirim sebagai properti tersendiri ke API (meski masuk ke string `note` riwayat status sesuai opsi di `v2-order-syntax-contract.md:76`).
4. **Defensive Fallback Field Terlarang (`cancelReason` & `completionNote`) (RENDAH):**
   - Kontrak melarang `cancelReason` (`v2-order-syntax-contract.md:42`) dan menyatakan `completionNote` bukan kolom terpisah (`v2-order-syntax-contract.md:67`).
   - Template tetap memasang fallback `order.cancellationReason || order.cancelReason` (`AdminOrdersV2View.vue:1119`, `AdminOrderDetailV2View.vue:619`, `CourierV2View.vue:1287`) dan `order?.completionNote` (`AdminOrdersV2View.vue:315`, `AdminOrderDetailV2View.vue:165`, `CourierV2View.vue:507`). *Catatan:* Aman sebagai fallback baca, tetapi perlu dipastikan tidak ada write ke field terlarang tersebut (pengecekan: semua write di 3 file sudah memakai `cancellationReason` dan `statusHistories[].note`).
   - Di `AdminOrderDetailV2View.vue:68,259,268,281,1560`, nama variabel lokal `cancelReason` dipakai untuk input UI lalu dikirim sebagai `note` ke `PATCH /admin/orders/:id/status` (`AdminOrderDetailV2View.vue:278`) — perlu verifikasi di BE apakah `PATCH .../status` menyalin `note` ke `orders.cancellation_reason` saat `status === 'cancelled'`.

### 1.3 Inkonsistensi Transisi `paymentStatus` & `statusHistories` (TINGGI)
1. **GoSend Complete (`delivering` → `completed`) Tidak Sinkron `paymentStatus`:**
   - `AdminOrderDetailV2View.vue:398-399`: `confirmGoSendAction` (mode `'complete'`) mengatur `order.value.status = 'completed'` **dan** `order.value.paymentStatus = 'paid'`.
   - `AdminOrdersV2View.vue:560-564`: `confirmGoSendAction` (mode `'complete'`) mengatur `order.status = 'completed'`, **tanpa** mengubah `order.paymentStatus`.
2. **`statusHistories` Terlewat di `AdminOrdersV2View.vue`:**
   - `AdminOrdersV2View.vue:480-481` (`confirmAcceptAndPrepare`: `placed` → `preparing`), `AdminOrdersV2View.vue:578` (`confirmed` → `preparing`), dan `AdminOrdersV2View.vue:582` (`preparing` → `ready`) mengubah `order.status` **tanpa** menambahkan entri ke `order.statusHistories`.
   - Sebaliknya, `AdminOrderDetailV2View.vue:233-236` selalu menambahkan entri ke `order.statusHistories` pada setiap transisi.

### 1.4 Potensi Crash `BigInt` / `NaN` / Invalid Date / Memory Leak
1. **Crash `BigInt` di `formatRupiah` (KRITIS):**
   - `frontend/src/api/client.ts:44-47`:
     ```ts
     export function formatRupiah(amount: bigint | string | number): string {
       const num = typeof amount === 'bigint' ? amount : BigInt(amount || 0);
       return 'Rp ' + num.toLocaleString('id-ID');
     }
     ```
   - `AdminOrdersV2View.vue:984,999,1030,1095,1164,1266,1424,1598,1618` dan `CourierV2View.vue:618,1036,1089,1106,1275,1422` memanggil `formatRupiah(order.totalAmount)` langsung tanpa fallback.
   - `AdminOrderDetailV2View.vue:912,916` memanggil `formatRupiah(order.deliveryFee)` dan `formatRupiah(totalDiscount)`.
   - `AdminOrdersV2View.vue:188` (`completedRevenue += Number(o.totalAmount || 0)`) dan `CourierV2View.vue:449,464` (`sum + Number(o.totalAmount || 0)`) meneruskan hasil ke `formatCompactRupiah` / `formatRupiah`.
   - **Risiko:** Jika API/DB mengembalikan string desimal (`"53000.00"`), nilai non-numerik, atau hasil kalkulasi menjadi `NaN`, `BigInt(...)` melempar `SyntaxError`/`RangeError` yang tidak tertangkap dan memutus rendering seluruh halaman.
2. **Invalid Date Tanpa Guard (SEDANG):**
   - `AdminOrderDetailV2View.vue:495-504` (`formatDate`): `new Date(isoString).toLocaleDateString(...)` tanpa cek `Number.isNaN(date.getTime())` → menampilkan `"Invalid Date"`.
   - `adminOrderHelpers.ts:56-74` (`formatElapsedTime`, `getElapsedTimeBadgeClass`) dan `CourierV2View.vue:627-633` (`getElapsedTimeClass`): jika `dateInput` invalid, `diffMin` menjadi `NaN`, sehingga `formatElapsedTime` mengembalikan `"NaN hari lalu"`.
   - `adminOrderHelpers.ts:90-100` (`formatDeliveryTiming`): `fmt.format(start)` melempar `RangeError: Invalid time value` jika `deliverySlotStart` tidak valid.
3. **Timer `setTimeout` Tidak Dibersihkan di `onUnmounted` (RENDAH):**
   - `AdminOrdersV2View.vue:631` dan `AdminOrderDetailV2View.vue:488` (`handleSendEmailReceipt`) memakai `window.setTimeout(..., 450)` tanpa `clearTimeout` pada `onUnmounted` (berbeda dengan `copyOrderTimeout` di `AdminOrderDetailV2View.vue:444` dan `autoRefreshTimer` di `CourierV2View.vue:681-683` yang sudah dibersihkan dengan benar).

---

## 2. Duplikasi & Peluang Optimasi Sintaks (DRY)

### 2.1 Fungsi Helper yang Diduplikasi di `<script setup>` (TINGGI)

| Fungsi / Logika | Lokasi Duplikasi | Keterangan & Rekomendasi |
| :--- | :--- | :--- |
| `formatCancellationReason` | `AdminOrdersV2View.vue:301-306`<br>`AdminOrderDetailV2View.vue:169-174`<br>`CourierV2View.vue:493-498` | Identik 100% (hanya beda teks fallback `kasir` vs `toko`). Ekstrak ke `adminOrderHelpers.ts`. |
| `getCompletionNote` / `completionNoteText` | `AdminOrdersV2View.vue:308-317`<br>`AdminOrderDetailV2View.vue:157-167`<br>`CourierV2View.vue:500-509` | Identik 100%. Ekstrak `getOrderCompletionNote(order)` ke `adminOrderHelpers.ts`. |
| `formatCompactRupiah` | `AdminOrdersV2View.vue:226-236`<br>`CourierV2View.vue:468-478` | Identik 100%. Ekstrak ke `adminOrderHelpers.ts` atau `client.ts`. |
| `getOrderPaymentProofUrl` + `isProofZoomOpen` + `handleProofKeydown` | `AdminOrdersV2View.vue:382-406`<br>`AdminOrderDetailV2View.vue:72,176-190,437-441` | Identik 100%. Ekstrak helper + komponen Lightbox bersama. |
| `handleDirectPrint`, `handleDownloadReceipt`, `handleSendEmailReceipt` | `AdminOrdersV2View.vue:122-125,600-636`<br>`AdminOrderDetailV2View.vue:83-85,458-493` | Identik 100%. Ekstrak ke komponen `OrderReceiptPrintSheet.vue`. |
| `confirmPickupHandover`, `confirmGoSendAction` | `AdminOrdersV2View.vue:508-567`<br>`AdminOrderDetailV2View.vue:335-410` | Logika bisnis sama persis (hanya beda sumber `order` dan cabang API di Detail). |
| `getItemCustomizationText` | `CourierV2View.vue:480-491` | Mengulang fungsi `getItemCustomizationText` yang sudah ada di `adminOrderHelpers.ts:228-234`. |
| `getElapsedTimeClass` | `CourierV2View.vue:627-633` | Mengulang `getElapsedTimeBadgeClass` di `adminOrderHelpers.ts:68-74`. |
| `DEMO_COURIER_ORDERS` | `CourierV2View.vue:153-368` (215 baris) | Duplikasi struktur mock order dari `DEMO_ADMIN_ORDERS` (`adminOrderHelpers.ts:310-778`). |

### 2.2 Komponen Modal / BottomSheet yang Diduplikasi di `<template>` (TINGGI)
Terdapat **4 BottomSheet + 1 Lightbox** (~450+ baris template) yang diduplikasi hampir persis antara `AdminOrdersV2View.vue` dan `AdminOrderDetailV2View.vue`:
1. **Print & Email Struk Sheet:** `AdminOrdersV2View.vue:1130-1220` vs `AdminOrderDetailV2View.vue:1146-1233`
2. **Verifikasi Pembayaran Sheet:** `AdminOrdersV2View.vue:1224-1350` vs `AdminOrderDetailV2View.vue:1236-1334`
3. **Serah Terima Pickup Sheet:** `AdminOrdersV2View.vue:1556-1636` vs `AdminOrderDetailV2View.vue:1337-1418`
4. **Serah Terima / Selesai GoSend Sheet:** `AdminOrdersV2View.vue:1639-1749` vs `AdminOrderDetailV2View.vue:1421-1540`
5. **Lightbox Bukti Transfer:** `AdminOrdersV2View.vue:1753-1778` vs `AdminOrderDetailV2View.vue:1590-1615`

---

## 3. Konsistensi Istilah Food-Delivery (Seragam Tanpa Racikan/Seduhan Campuran)

Ditemukan percampuran istilah kopi/racikan dengan istilah food-delivery umum di Admin, Kurir, dan Helper:

| Kelompok Istilah | Kemunculan Tidak Seragam (`file:baris`) | Istilah Baku yang Disarankan |
| :--- | :--- | :--- |
| **`Orderan` vs `Pesanan`** | `AdminOrdersV2View.vue:654` memakai judul **`Orderan`**, sedangkan `AdminOrdersV2View.vue:159` (`Pesanan Baru`), semua toast (`AdminOrdersV2View.vue:444-583`), `AdminOrderDetailV2View.vue`, dan `CourierV2View.vue` memakai **`Pesanan`**. | **`Pesanan`** (seragam di semua judul, chip, dan toast). |
| **`Diracik` / `Racik` / `Barista` / `Bar & Kitchen` vs `Disiapkan` / `Diproses` / `Dapur`** | • `AdminOrdersV2View.vue:161,693`: `Diracik`<br>• `AdminOrdersV2View.vue:330,335,340,444,579,1539`: `Terima & Racik →`, `Mulai Racik →`, `Selesai Diracik (Siap)`, `siap diracik`, `mulai diracik`, `Terima & Mulai Racik`<br>• `AdminOrdersV2View.vue:722`: tab `Diproses` (bercampur dengan filter `Diracik`)<br>• `AdminOrderDetailV2View.vue:650,1060,1067,1071`: `Bar & Kitchen`, `Terima & Racik`, `Barista mulai meracik kopi & makanan`, `Mulai Racik`<br>• `CourierV2View.vue:350,651,1160`: `kitchen`, `Diracik Barista`, `Masih Diracik Barista`<br>• `adminOrderHelpers.ts:11`: `Sedang Diracik`<br>• `v2-order-syntax-contract.md:77`: `siap diproses dapur` | **`Disiapkan`** / **`Sedang Disiapkan`** (untuk status `preparing`), **`Terima & Siapkan`** / **`Mulai Siapkan`** / **`Selesai Disiapkan`**, dan **`Dapur`** (menggantikan `Barista`, `Bar & Kitchen`, `kitchen`). |
| **`Kurir Kafe` vs `Kurir`** | `AdminOrdersV2View.vue:357` (`Menunggu Kurir Kafe`) vs `AdminOrdersV2View.vue:369` (`Sedang Diantar Kurir`); `AdminOrderDetailV2View.vue:1106` (`Menunggu Kurir Kafe` vs `Sedang Diantar Kurir`); `CourierV2View.vue:702,736` (`Kurir Kafe`); `glossary.md:9` (`Kurir internal kafe`). | **`Kurir Kafe`** (konsisten untuk `cafe_courier`, termasuk `Sedang Diantar Kurir Kafe` agar kontras dengan `GoSend`). |
| **Gap Dokumentasi (`glossary.md` & Kontrak)** | `docs/glossary.md` (15 baris) dan `docs/contract/v2-order-syntax-contract.md` belum menetapkan tabel terjemahan label UI bahasa Indonesia untuk entitas order & status (`Pesanan`, `Menunggu Pembayaran`, `Sedang Disiapkan`, `Dapur`, `Kurir Kafe`). | Tambahkan sub-bagian istilah UI baku ke `docs/glossary.md` atau `docs/contract/v2-order-syntax-contract.md`. |

---

## 4. Rekomendasi Handoff

1. **`role-frontend`:**
   - Buat store/repository order demo V2 bersama berbasis `localStorage` (`sangray_v2_user_orders` + event `storage`) agar `AdminOrdersV2View`, `AdminOrderDetailV2View`, `CourierV2View`, dan Customer (`TrackingV2View`, `OrdersV2View`) berbagi sumber kebenaran yang sama di mode demo.
   - Perbaiki `formatRupiah` di `frontend/src/api/client.ts` agar aman terhadap string desimal, `null`/`undefined`, dan `NaN`; tambahkan guard `Invalid Date` di `formatDate`, `formatElapsedTime`, `getElapsedTimeBadgeClass`, dan `formatDeliveryTiming`.
   - Ganti `order.value?.discountAmount` menjadi `order.value?.productDiscountTotal` di `AdminOrderDetailV2View.vue:148`, samakan `paymentStatus = 'paid'` & pencatatan `statusHistories` di semua aksi Admin.
   - Ekstrak 4 BottomSheet + Lightbox dan helper duplikat ke `adminOrderHelpers.ts` + komponen bersama di `frontend/src/components/admin/`.
   - Seragamkan seluruh istilah UI food-delivery (`Pesanan`, `Disiapkan`, `Dapur`, `Kurir Kafe`).
2. **`role-backend` / Arsitek Kontrak:**
   - Putuskan status field `prepEstimateMinutes` dan `gosendDriverNote`: daftarkan ke `docs/contract/v2-order-syntax-contract.md` jika memang disimpan di DB/API, atau hapus dari UI jika tidak dipakai.
   - Lengkapi `docs/glossary.md` dengan daftar istilah UI food-delivery baku.
