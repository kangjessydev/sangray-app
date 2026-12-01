# Laporan Audit Final Dual-Mode — Fase 7 (`role-inspektur`)

- **Tanggal:** 2026-11-20
- **Mode:** Audit Saja (*Read-Only* — tidak ada satu baris kode pun yang diubah)
- **Cakupan Berkas (13+ berkas):**
  1. `docs/glossary.md` & `docs/contract/v2-order-syntax-contract.md`
  2. `frontend/src/api/client.ts`
  3. `frontend/src/utils/v2OrderHelper.ts`
  4. `frontend/src/utils/v2OrderReviewStorage.ts`
  5. `frontend/src/utils/adminOrderHelpers.ts`
  6. `frontend/src/components/v2/V2FloatingOrderBar.vue`
  7. `frontend/src/components/v2/V2OrderReviewModal.vue`
  8. `frontend/src/views/OrdersV2View.vue`
  9. `frontend/src/views/TrackingV2View.vue`
  10. `frontend/src/views/InvoiceV2View.vue`
  11. `frontend/src/views/CourierV2View.vue`
  12. `frontend/src/views/AdminOrdersV2View.vue`
  13. `frontend/src/views/AdminOrderDetailV2View.vue`

---

## Ringkasan Eksekutif

- **Status Build Final:** **LULUS** (`cd frontend && npm run build` -> `vue-tsc -b && vite build` selesai dalam `18.01s`, `2367 modules transformed`, exit code `0`).
- **Mode 1 (Positive Flow):** Seluruh alur end-to-end dari Checkout/Payment -> Tracking -> Floating Bar -> Orders (`Sedang Berjalan` / `Terjadwal` / `Riwayat`) -> Rating Inline -> Modal -> Invoice -> Admin/Kurir sync terverifikasi tersambung dengan kontrak tunggal.
- **Mode 2 (Adversarial Re-Test):** Semua temuan kritis/high dari Fase 1 & Fase 2 telah tertutup. Nol regresi istilah terlarang pada teks UI yang terlihat pengguna; ditemukan **2 catatan kosmetik minor** di komentar HTML dan 1 variasi label minor (`Kurir Toko` di `TrackingV2View.vue:1007`), serta catatan sinkronisasi untuk fase Backend nanti.

---

## Mode 1 — Memastikan Jalan (*Positive Flow*)

| Tahap Alur | Bukti Implementasi (`file:baris`) | Status |
| :--- | :--- | :--- |
| **1. Build & Typecheck Produksi** | `cd frontend && npm run build` (`vue-tsc -b && vite build`, `2367 modules`, `18.01s`) | **LULUS** |
| **2. Pembayaran & Status `awaiting_payment`** | `v2OrderHelper.ts:193-241` (`hasSubmittedPaymentProof` memisahkan `awaiting_payment` belum upload -> `Menunggu Pembayaran` `step: 0` vs sudah upload -> `awaiting_verification` / `Menunggu Verifikasi Kasir` `step: 1`) | **LULUS** |
| **3. Tracking & ETA (`prepEstimateMinutes`)** | `TrackingV2View.vue:237-260` memakai `getV2OrderStatusMeta` & `getV2OrderStepper`; `v2OrderHelper.ts:492-498` membaca `prepEstimateMinutes` untuk ETA dinamis; `TrackingV2View.vue:1132` menampilkan `productDiscountTotal` | **LULUS** |
| **4. Floating Bar** | `V2FloatingOrderBar.vue:82-159` memakai `getV2OrderStatusMeta`, `getV2OrderEtaText`, dan mendukung mode `tracking` maupun prompt ulasan `completed` (`open-review` / `dismiss-review`) | **LULUS** |
| **5. Orders (Tab, Filter Terjadwal, Reorder)** | `OrdersV2View.vue:357` (`ONGOING_STATUSES`), `OrdersV2View.vue:657-701` (`Sedang Berjalan`, `Riwayat Selesai`, filter `Terjadwal`), `OrdersV2View.vue:521-595` (`handleReorder` memakai `cartStore.canAddItem` & `BigInt` aman) | **LULUS** |
| **6. Rating Inline & Modal Ulasan** | `OrdersV2View.vue:1160` merender `V2OrderReviewModal`; `V2OrderReviewModal.vue:44-113` memuat/menyimpan ulasan via `getOrderReview` & `saveOrderReview` di `v2OrderReviewStorage.ts` | **LULUS** |
| **7. Invoice / Struk Pesanan** | `InvoiceV2View.vue:304-357` lookup berdasarkan `paramId` / `queryCode` dari `findStoredV2Order`, mendukung `DEMO_INVOICE` hanya saat param kosong atau kode demo eksplisit, dan menampilkan `productDiscountTotal` (`InvoiceV2View.vue:657-662`) | **LULUS** |
| **8. Sinkronisasi Admin & Kurir ke Customer Storage** | `adminOrderHelpers.ts:325-355` (`syncOrderPatchToCustomerStorage` menyinkronkan `status`, `paymentStatus`, `prepEstimateMinutes`); dipanggil di `AdminOrdersV2View.vue:565,585`, `AdminOrderDetailV2View.vue:351,406,467`, dan `CourierV2View.vue:531` | **LULUS** |

---

## Mode 2 — Mencari Kesalahan (*Adversarial Re-Test*)

### 1. Verifikasi Penutupan Temuan Kritis/High Fase 1 & 2

| Item Uji Adversarial | Hasil Pemeriksaan & Bukti (`file:baris`) | Status |
| :--- | :--- | :--- |
| **Tidak ada kebocoran `DEMO_INVOICE` saat order ID tidak ditemukan** | `InvoiceV2View.vue:56-62` menggabungkan `paramId` ke `queryCode`. Saat `/v2/orders/SNG-NOT-FOUND/invoice` diakses dan `storedOrder` kosong, `queryCode` bernilai `'SNG-NOT-FOUND'` sehingga kondisi `!queryCode && !queryToken` (`InvoiceV2View.vue:329`) bernilai `false` dan tampil pesan error ramah (`InvoiceV2View.vue:351-353`). | **TERTUTUP** |
| **Tidak ada `BigInt` rawan crash** | `client.ts:44-76` (`formatRupiah`) memvalidasi `null/undefined`, `Number.isFinite`, serta regex `/^-?\d+$/` sebelum `BigInt(trimmed)`. `OrdersV2View.vue:540-548` membungkus input ke `Math.max(0, Math.round(toSafeNumber(...)))` sebelum `BigInt(...)`. | **TERTUTUP** |
| **Tidak ada `Invalid Date` / `NaN`** | `v2OrderHelper.ts:483-493` memakai `safeFormatTimeWib` dan `Number.isFinite(prepMinutes)`; `CourierV2View.vue:418-433` memakai `toSafeNumber`, `Number.isFinite`, dan `safeParseDate`. | **TERTUTUP** |
| **`awaiting_payment` belum vs sudah upload bukti konsisten** | `v2OrderHelper.ts:193-241` & `v2OrderReviewStorage.ts:119-143` konsisten memeriksa `paymentSubmittedAt`, `paymentProofUrl`, dan `findPaymentProofForOrder` (validasi record non-kosong via `isValidPaymentProofRecord`). `CourierV2View.vue:380` juga memfilter `o?.status !== 'awaiting_payment'`. | **TERTUTUP** |
| **`handleReorder` cek `canAddItem`** | `OrdersV2View.vue:567-574` memanggil `cartStore.canAddItem(newItem)` dan memblokir pencampuran menu reguler dengan Pre-Order dengan pesan error yang jelas. | **TERTUTUP** |
| **`discountAmount` -> `productDiscountTotal`** | `OrdersV2View.vue:895`, `TrackingV2View.vue:1132`, `InvoiceV2View.vue:657` seluruhnya memakai `productDiscountTotal`. `AdminOrderDetailV2View.vue:159` memakai `productDiscountTotal` dengan fallback defensif `?? order.value?.discountAmount`. | **TERTUTUP** |
| **`prepEstimateMinutes` tersedia di Admin Detail** | `AdminOrderDetailV2View.vue:211-283` menerima, menyimpan, dan menyinkronkan `prepEstimateMinutes` ke `syncOrderPatchToCustomerStorage` serta payload `bodyPayload.prepEstimateMinutes`. | **TERTUTUP** |
| **GoSend complete set `paymentStatus = 'paid'`** | `AdminOrdersV2View.vue:580,589` dan `AdminOrderDetailV2View.vue:462,471` (serta `updateStatus` di `AdminOrderDetailV2View.vue:217,258`) menetapkan `paymentStatus = 'paid'` saat GoSend selesai dan menyinkronkannya. | **TERTUTUP** |

### 2. Audit Grep Istilah Non-Standar

Perintah yang dijalankan:
`grep -rnEi "diracik|diseduh|seduhan|barista|bar & kitchen|orderan|gosend instan|ambil di kafe"` pada seluruh 13 berkas target.

Hasil:
- **0 temuan** pada seluruh teks UI yang dirender kepada pengguna (*zero visible UI regression*).
- **2 temuan komentar HTML** (tidak tampil di UI, murni komentar kode):
  1. `frontend/src/views/TrackingV2View.vue:997`: `<!-- Kartu Info Pengantaran / Ambil & Kontak Barista -->`
  2. `frontend/src/views/InvoiceV2View.vue:530`: `<!-- Info Pengantaran / Ambil di Kafe -->`
- *(Temuan tambahan di luar daftar grep)*: `frontend/src/views/TrackingV2View.vue:1007` masih menampilkan label `'Kurir Toko'` alih-alih `'Kurir Kafe'` sebagaimana tercantum di `docs/glossary.md:36`.

---

## Catatan & Celah Kecil untuk Fase Backend Nanti

1. **Sinkronisasi `paymentProofUrl` & `paymentSubmittedAt`:** Saat ini di frontend-only mode, status `awaiting_verification` diturunkan dari `paymentSubmittedAt` / `paymentProofUrl` / `sangray_v2_payment_proofs`. Backend perlu menyediakan field tersebut pada endpoint order & tracking sesuai `docs/contract/v2-order-syntax-contract.md` bagian 3.
2. **Persistensi `prepEstimateMinutes` & `gosendDriverNote`:** Backend perlu menerima `prepEstimateMinutes` dan `gosendDriverNote` pada endpoint update status admin (`PATCH /admin/orders/:id/status`) dan mengembalikannya pada payload detail/tracking.
3. **Pembersihan Kosmetik Opsional:** Pada iterasi frontend berikutnya, 2 komentar HTML (`TrackingV2View.vue:997`, `InvoiceV2View.vue:530`) dan label `'Kurir Toko'` (`TrackingV2View.vue:1007` -> `'Kurir Kafe'`) dapat dirapikan agar 100% seragam dengan `docs/glossary.md`.
