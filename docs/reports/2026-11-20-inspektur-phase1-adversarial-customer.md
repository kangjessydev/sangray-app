# Laporan Audit Fase 1: Adversarial Fault-Finding & Syntax Optimization (Sisi Customer)

- **Tanggal:** 2026-11-20
- **Peran:** `role-inspektur` (Mode Audit Saja — Tanpa Perubahan Kode)
- **Fokus:** Pencarian bug adversarial (*edge-case*, *state/race bug*, *crash*), peluang penyederhanaan sintaks (DRY), dan audit kesiapan istilah seragam (*food-delivery* netral).

## Berkas Target
1. `frontend/src/utils/v2OrderReviewStorage.ts`
2. `frontend/src/components/v2/V2FloatingOrderBar.vue`
3. `frontend/src/components/v2/V2OrderReviewModal.vue`
4. `frontend/src/views/OrdersV2View.vue`
5. `frontend/src/views/TrackingV2View.vue`
6. `frontend/src/views/InvoiceV2View.vue`

---

## 1. Edge-Case & State Bugs

### [CRITICAL] C1. `InvoiceV2View` Mencampur Field `DEMO_INVOICE` ke Order Nyata
- **Bukti:** `frontend/src/views/InvoiceV2View.vue:309-316`
- **Masalah:** Saat memuat order dari `localStorage` (`sangray_v2_pending_payment_${lookupKey}`), kode melakukan `{ ...DEMO_INVOICE, ...parsed }`. Jika order nyata tidak memiliki field opsional (`customerName`, `customerPhone`, `deliveryAddress`, `customerNote`, `deliveryFee`, dll.), data milik pelanggan demo (`Rian Ramadhan`, `0812-3456-7890`, alamat Soreang, catatan `"Titip ke resepsionis..."`) **bocor dan tampil di struk pelanggan nyata**.

### [CRITICAL] C2. Potensi Render Crash via `BigInt(...)` pada Nominal Desimal / `NaN`
- **Bukti:**
  - `frontend/src/views/InvoiceV2View.vue:636, 646` (`BigInt(invoiceData.productDiscountTotal || 0) > 0n`)
  - `frontend/src/views/TrackingV2View.vue:1027, 1037` (`BigInt(orderData.productDiscountTotal || 0) > 0n`)
  - `frontend/src/api/client.ts:45` (`formatRupiah` memakai `BigInt(amount || 0)`, dipanggil di `TrackingV2View.vue` dan `InvoiceV2View.vue`)
  - `frontend/src/views/OrdersV2View.vue:455, 460` (`handleReorder`: `BigInt(Math.max(0, Math.round(Number(...))))`)
- **Masalah:** `BigInt()` melempar `SyntaxError` / `RangeError` jika input berupa string desimal (`"15000.00"`), string non-numerik, atau `NaN`. Di template Vue (`InvoiceV2View` & `TrackingV2View`), error ini langsung memutus render seluruh halaman struk/lacak.
- **Catatan terkait `OrdersV2View.vue`:** `OrdersV2View.vue:660, 706, 710, 714, 718, 851` memakai `Number(...).toLocaleString('id-ID')` yang akan merender `"Rp NaN"` jika nilai tidak valid.

### [HIGH] H1. Inkonsistensi State `awaiting_payment` (Belum Upload Bukti vs Sudah Upload Bukti)
- **Bukti:**
  - `frontend/src/utils/v2OrderReviewStorage.ts:154-157`: `Boolean(proofsMap[order.orderNumber] || ...)` mengembalikan `true` bahkan jika entri di `proofsMap` adalah objek kosong `{}` tanpa `submittedAt` maupun `paymentProofUrl`.
  - `frontend/src/utils/v2OrderReviewStorage.ts:130-136`: `getStoredUserOrders()` menyalin `paymentSubmittedAt` dan `paymentProofUrl` dari `proofsMap`, tetapi **tidak** menyalin `proof.status` (berbeda dengan `TrackingV2View.vue:390` dan `InvoiceV2View.vue:312`).
  - `frontend/src/views/OrdersV2View.vue:270-293, 337-344, 729-731`: `OrdersV2View` tidak membaca `sangray_v2_payment_proofs` dan tidak memakai `getActiveOrderEffectiveStatus()`. Akibatnya, order `awaiting_payment` yang **sudah** mengunggah bukti tetap berstatus `Menunggu Bayar`, menampilkan estimasi `"Segera selesaikan pembayaran..."`, dan tombol `"Bayar Sekarang"` mengarahkan ulang ke `/v2/pembayaran/...`.
  - `frontend/src/views/TrackingV2View.vue:676-721`: Banner `"Pembayaran sedang dicek kasir"` tampil untuk **semua** `orderData.status === 'awaiting_payment'`, termasuk yang **belum** mengunggah bukti pembayaran (`hasSubmittedProof` hanya dipakai untuk `statusHistories` di L391, tidak di template).
  - `frontend/src/components/v2/V2FloatingOrderBar.vue:93-99`: `case 'awaiting_payment':` langsung jatuh ke `'Menunggu Verifikasi Kasir'`, berbahaya jika komponen menerima order `awaiting_payment` yang belum mengunggah bukti.

### [HIGH] H2. `TrackingV2View` & `InvoiceV2View` Gagal Memuat Order dari `sangray_v2_user_orders`, UUID `id`, Case-Sensitivity, atau Navigasi Ulang
- **Bukti:**
  - `frontend/src/views/TrackingV2View.vue:381, 496-505` dan `frontend/src/views/InvoiceV2View.vue:299-303`
- **Masalah:**
  1. Keduanya hanya mencari key `sangray_v2_pending_payment_${id}`, **tidak** mencari di `sangray_v2_user_orders`, dan tidak mencocokkan `order.id` (UUID) terhadap `order.orderNumber`. Link dengan `:id` berupa UUID selalu gagal.
  2. `TrackingV2View.vue:497` meneruskan `paramOrderId` mentah tanpa `.trim().replace(/^#/, '').toUpperCase()`, sehingga `/v2/tracking/sng-88219` (huruf kecil) gagal menemukan key uppercase. Hal yang sama terjadi pada `InvoiceV2View.vue:299` (`lookupKey = paramId || queryCode`).
  3. **Bypass token:** `TrackingV2View.vue:496-501` saat `:id` ada di URL langsung menampilkan `localOrder` **tanpa memvalidasi `initialToken` terhadap `localOrder.accessToken`**.
  4. **Tidak reaktif terhadap perubahan route:** Tidak ada `watch(() => route.fullPath, ...)` pada `TrackingV2View` dan `InvoiceV2View`. Berpindah dari `/v2/tracking/A` ke `/v2/tracking/B` tidak memuat ulang data.
  5. **Dead loading state:** `InvoiceV2View.vue:111` mendeklarasikan `loading = ref(false)` yang tidak pernah diubah ke `true`, sehingga state loading (`L386`) tidak pernah aktif.

### [HIGH] H3. `handleReorder` (`OrdersV2View.vue`) Melewati Validasi Katalog & Cart Segregation (`preorder` vs `regular`)
- **Bukti:** `frontend/src/views/OrdersV2View.vue:453-486` vs `frontend/src/stores/cart.ts:23-36`
- **Masalah:**
  1. `handleReorder` memanggil `cartStore.addItem(...)` langsung **tanpa** memeriksa `cartStore.canAddItem(newItem)`. Jika keranjang berisi item `regular` lalu user menekan `"Pesan Lagi"` pada riwayat `preorder` (atau sebaliknya), item tercampur dan merusak aturan pemisahan keranjang.
  2. Tidak ada validasi apakah produk/varian/addon masih aktif atau tersedia di katalog, serta tidak membawa `imageUrl` ke `CartItem` (`L464-477`).
  3. Jika `order.items` kosong (`[]`), `reorderedId` tetap di-set dan tombol tetap berubah menjadi `"Ditambahkan"`.

### [MEDIUM] M1. >1 Order Aktif: Tidak Terurut & Tidak Ada Indikator Jumlah
- **Bukti:** `frontend/src/utils/v2OrderReviewStorage.ts:186-191`, `frontend/src/App.vue:53-58`
- **Masalah:** `getActivePaidOrders()` tidak mengurutkan order berdasarkan `updatedAt`/`createdAt` terbaru. `App.vue:56` hanya mengambil `activeOrders[0]` sehingga jika pelanggan memiliki >1 order aktif, bar mengambang hanya menampilkan satu order tanpa indikasi order lainnya.

### [MEDIUM] M2. Inkonsistensi Step Timeline & Progress Bar Negatif
- **Bukti:**
  - `OrdersV2View.vue:355` (`getOrderStep('awaiting_payment')` -> `0`) vs `TrackingV2View.vue:247` (`getStatusInfo('awaiting_payment').step` -> `1`).
  - `TrackingV2View.vue:774-778`: Saat status `awaiting_payment`, banner verifikasi kasir tampil **bersamaan** dengan stepper yang sudah menandai step `1 (Diterima)` aktif. Selain itu, rumus width `((currentStep - 1) / (timelineSteps.length - 1)) * 75` tidak dibungkus `Math.max(0, ...)` (berpotensi `-25%` jika `currentStep === 0`).

### [MEDIUM] M3. Format Tanggal `NaN hari lalu` / `RangeError` & `quantity: 0`
- **Bukti:**
  - `OrdersV2View.vue:806` -> `adminOrderHelpers.ts:56-66`: Jika `order.createdAt` invalid/kosong tidak terduga (`new Date('...')` = `Invalid Date`), `diffSec` menjadi `NaN` dan fungsi mengembalikan `"NaN hari lalu"`.
  - `TrackingV2View.vue:201-212, 227-235` & `InvoiceV2View.vue:149-163`: `Intl.DateTimeFormat().format(Invalid Date)` melempar `RangeError`, lalu `catch` mengembalikan string mentah dan template menempelkan `" WIB"` di belakangnya.
  - `V2FloatingOrderBar.vue:152`, `V2OrderReviewModal.vue:65`, `OrdersV2View.vue:428`: `Number(item.quantity) || 1` mengubah `quantity: 0` menjadi `1`.

### [LOW] L1. Timer `setTimeout` Tidak Dibersihkan saat `onUnmounted` & Key `undefined`
- **Bukti:**
  - `V2FloatingOrderBar.vue:60`, `OrdersV2View.vue:481`, `TrackingV2View.vue:151, 192`, `InvoiceV2View.vue:176, 244`: `setTimeout` tidak di-cleanup di `onUnmounted`.
  - `OrdersV2View.vue:643`, `TrackingV2View.vue:979, 1132`, `InvoiceV2View.vue:576, 1000`: `:key="item.id"` berisiko `undefined` karena `V2StoredOrderItem.id` bersifat opsional (`v2OrderReviewStorage.ts:26`).
  - `V2OrderReviewModal.vue:80`: `!props.order?.orderNumber` lolos jika berisi spasi `'   '`, lalu `saveOrderReview` melempar `Error`.

---

## 2. Optimasi Sintaks & Penyederhanaan (DRY)

| Area Duplikasi / Verbose | Lokasi (`file:baris`) | Saran Penyederhanaan | Estimasi Hemat |
| :--- | :--- | :--- | :--- |
| Hydration `pending_payment` + `payment_proofs` | `v2OrderReviewStorage.ts:101-140`, `OrdersV2View.vue:270-293`, `TrackingV2View.vue:378-459`, `InvoiceV2View.vue:296-323` | Pusatkan ke 1 helper `getStoredOrderByKey(key)` di `v2OrderReviewStorage.ts` | ~70 baris |
| Data demo `DEMO_*` hardcoded | `OrdersV2View.vue:98-265`, `TrackingV2View.vue:70-130`, `InvoiceV2View.vue:52-107` | Satukan ke 1 modul/fixture demo opsional | ~120 baris |
| `switch (status)` panjang | `V2FloatingOrderBar.vue:92-142`, `TrackingV2View.vue:242-299`, `OrdersV2View.vue:353-383` | Ubah ke lookup object (`Record<string, ...>`) | ~80 baris |
| `formatDate` duplikat | `TrackingV2View.vue:201-212`, `InvoiceV2View.vue:149-163` | Ekstrak 1 helper bersama `formatDateId` | ~15 baris |
| Format addons inline | `TrackingV2View.vue:994-998`, `InvoiceV2View.vue:595-599` | Pakai `getItemCustomizationText` dari `adminOrderHelpers.ts` | ~12 baris |
| Blok alamat + COD & format cetak (`print:block`) | `TrackingV2View.vue:917-935, 1110-1142`, `InvoiceV2View.vue:519-550, 974-1010` | Ekstrak helper/komponen struk cetak bersama | ~55 baris |
| Boilerplate `localStorage` JSON parse | `v2OrderReviewStorage.ts:89-99, 193-203, 255-263` | 1 helper `readStorageJson<T>(key, fallback)` | ~25 baris |
| **Total Estimasi** | | | **~377 baris** |

---

## 3. Audit Kesiapan Istilah Seragam (*Food-Delivery* Netral)

Ditemukan beberapa titik teks dan key yang masih mengikat domain **kopi / kafe / barista** serta nama outlet hardcoded:

1. **`frontend/src/utils/v2OrderReviewStorage.ts`**
   - `L22`: `'Barista Ramah'` (pada `QUICK_REVIEW_TAGS`) -> perlu istilah netral seperti `'Pelayanan Ramah'`.
2. **`frontend/src/components/v2/V2FloatingOrderBar.vue`**
   - `L108`: `'Dikonfirmasi Kafe'` -> `'Pesanan Dikonfirmasi'`.
   - `L114`: `'Sedang Diracik'` -> `'Sedang Disiapkan'`.
3. **`frontend/src/components/v2/V2OrderReviewModal.vue`**
   - `L64`: `'Pesanan Sangray'`.
   - `L237`: `placeholder="Ceritakan rasa kopi, pengemasan, atau layanan kami..."` -> hapus kata `'kopi'`.
4. **`frontend/src/views/OrdersV2View.vue`**
   - `L389`: `label: 'Diseduh'` + ikon `Coffee` -> `'Disiapkan'`.
   - `L433, L677-695, L907`: `'Barista Sangray Soreang'`, `'Siap antar setelah diseduh'`, `'Chat Barista Sangray'`.
   - `L593`: `'KURIR KAFE'` -> `'KURIR TOKO'` / `'KURIR OUTLET'`.
   - `L769`: `'Yuk pesan kopi favoritmu di Sangray Soreang sekarang!'`.
   - `L790`: `'Nikmati kembali seduhan favoritmu'` -> `'Nikmati kembali menu favoritmu'`.
   - (Catatan: memanggil `getAdminOrderStatusText('preparing')` dari `adminOrderHelpers.ts:11` yang mengembalikan `'Sedang Diracik'`).
5. **`frontend/src/views/TrackingV2View.vue`**
   - `L90` (`DEMO_ORDER`), `L258` (`'Dikonfirmasi Kafe'`), `L264` (`'Sedang Diseduh Barista'`), `L307` (`label: 'Diseduh'`), `L317` (`'Halo Barista...'`), `L559` (`'Pantau Status Seduhanmu'`), `L757` (`'Hubungi barista kami...'`), `L813` (`'Pesanan sedang diproses di kafe'`), `L837` (`'kualitas seduhan Sangray'`), `L902-903` (`'Kurir Kafe Sangray'`, `'Ambil di Kafe • Soreang'`), `L955` (`'Chat Barista'`).
6. **`frontend/src/views/InvoiceV2View.vue`**
   - `L513`: `'Ambil di Kafe'` (tidak seragam dengan `OrdersV2View.vue:809` `'Ambil Sendiri'`).
   - `L440, L443, L677, L937, L976-977`: Hardcoded brand `'Sangray Kopi & Culture'`, `'Outlet Soreang'`, `'SNG-SOREANG-'`.
