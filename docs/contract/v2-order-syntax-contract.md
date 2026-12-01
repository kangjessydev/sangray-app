# Kontrak Baku Sintaks & Skema Order V2 (Single Source of Truth)

- **Tujuan:** Menjadi acuan tunggal (*single source of truth*) penamaan field, tipe data, dan nilai enum di **Frontend**, **Backend (`src/`)**, dan **Database**, agar tidak terjadi ketidakcocokan sintaks saat integrasi.
- **Sumber Induk:** [database-schema.md](./database-schema.md) dan [api-specs.md](./api-specs.md).

---

## 1. Enum Baku (Wajib Sama Persis di FE, BE, & DB)

| Field | Nilai Enum Resmi | Catatan Penting (Larangan) |
| :--- | :--- | :--- |
| `order.status` | `'awaiting_payment' \| 'placed' \| 'confirmed' \| 'preparing' \| 'ready' \| 'delivering' \| 'completed' \| 'cancelled'` | **Dilarang** memakai `'done'`, `'expired'`, atau `'paid'` sebagai `order.status`. Order habis waktu memakai `status: 'cancelled'` dengan `cancellationReason: 'payment_expired'`. |
| `order.paymentStatus` | `'unpaid' \| 'pending' \| 'paid' \| 'partially_refunded' \| 'refunded'` | Order `cash` (COD) baru dimulai dengan `'unpaid'`; order non-cash (`gopay_qris` / `bank_transfer`) baru dimulai dengan `'pending'`. |
| `paymentMethodCode` / `paymentMethodCodeSnapshot` | `'cash' \| 'bank_transfer' \| 'gopay_qris'` | **Selalu kode mesin**, bukan label tampilan seperti `'QRIS'`, `'GoPay / QRIS'`, atau `'Transfer Bank'`. |
| `order.orderType` | `'delivery' \| 'pickup'` | — |
| `deliveryType` / `order.delivery.deliveryType` | `'cafe_courier' \| 'gosend_estimate'` | **Dilarang** mengirim `'gosend_instant'` atau `'gosend'`. |
| `deliveryTimingType` | `'asap' \| 'scheduled' \| 'preorder'` | Untuk `'scheduled'`, sertakan `deliverySlotStart` & `deliverySlotEnd`. |

---

## 2. Nama Field Baku Entitas Order

### A. Level Order (`orders`)
- `id`: string (UUID di BE/DB; string unik di demo)
- `orderNumber`: string (format `SG-YYYYMMDD-XXXX`)
- `customerName`: string
- `customerPhone`: string
- `customerEmail`: string (opsional)
- `orderType`: `'delivery' | 'pickup'`
- `deliveryAddress`: string (opsional; patokan dapat diparsing dari format `... (Patokan: ...)`)
- `straightLineDistanceM`: number (opsional, meter)
- `latitude` / `longitude`: number (opsional)
- `subtotal`: number | string
- `deliveryFee`: number | string
- `productDiscountTotal`: number | string (diskon menu/promo — **wajib** `productDiscountTotal`, bukan `discountAmount`)
- `deliveryDiscount`: number | string (diskon ongkir)
- `totalAmount`: number | string
- `paymentMethodCodeSnapshot`: `'cash' | 'bank_transfer' | 'gopay_qris'`
- `paymentStatus`: `'unpaid' | 'pending' | 'paid' | 'partially_refunded' | 'refunded'`
- `status`: enum `order.status`
- `prepEstimateMinutes`: number (opsional, estimasi waktu penyiapan dapur dalam menit, misal `10 | 15 | 20 | 30`)
- `customerNote`: string (catatan pelanggan; tag COD di dalam format `[COD: Uang Pas]` atau `[COD Bayar: 50000]`)
- `cancellationReason`: string (alasan batal — **wajib** `cancellationReason`, bukan `cancelReason`)
- `completionNotes`: string (opsional, catatan penyelesaian bila ada di payload — **wajib** `completionNotes`, bukan `completionNote`)
- `createdAt`: ISO-8601 string

### B. Level Pengiriman (`order.delivery`)
- `order.delivery.deliveryType`: `'cafe_courier' | 'gosend_estimate'` (bukan `order.deliveryType` langsung di root API)
- `order.delivery.deliveryTimingType`: `'asap' | 'scheduled' | 'preorder'`
- `order.delivery.deliverySlotStart` / `deliverySlotEnd`: ISO-8601 / string slot (opsional)

### C. Level Item (`order.items[]`)
- `id`: string
- `productId`: string (UUID di BE/DB)
- `productNameSnapshot`: string
- `variantNameSnapshot`: string (opsional)
- `quantity`: number
- `unitPriceSnapshot`: number | string
- `subtotal`: number | string
- `note`: string (opsional; **bukan** `notes`)
- `addons`: array dari:
  - `addonGroupNameSnapshot`: string (contoh: `'Gula'`, `'Tingkat Es'`, `'Susu'`, `'Topping'`)
  - `addonNameSnapshot`: string (contoh: `'Normal'`, `'Dipisah'`, `'Oat Milk'`)
  - `addonPriceSnapshot`: number | string

### D. Riwayat Status (`order.statusHistories[]`)
- `id`: string
- `newStatus`: enum `order.status`
- `note`: string (termasuk catatan penyelesaian seperti `'Diserahkan langsung ke pelanggan'`, `'Diserahkan via GoSend...'`, bukan kolom terpisah `completionNote` di tabel `orders`)
- `createdAt`: ISO-8601 string

---

## 3. Tambahan Fitur V2 (Catatan Sinkronisasi untuk Backend & Database Nanti)
Fitur-fitur V2 berikut sudah dirancang di Frontend dan perlu disiapkan saat fase Backend/DB berikutnya:
1. **`paymentProofUrl` & `paymentSubmittedAt` serta Aturan `awaiting_payment`:**
   - Status `awaiting_payment` terbagi dua fase tampilan di UI:
     - **Belum upload bukti bayar** (`!paymentSubmittedAt && !paymentProofUrl` dan tidak ada record valid di `sangray_v2_payment_proofs`): label **Menunggu Pembayaran** (`step: 0`).
     - **Sudah upload bukti/konfirmasi bayar** (memiliki `paymentSubmittedAt` atau `paymentProofUrl`, atau record valid di `sangray_v2_payment_proofs`): label **Menunggu Verifikasi Kasir** (`step: 1`).
     - Objek kosong `{}` di `sangray_v2_payment_proofs` **tidak boleh** dianggap sebagai bukti bayar yang valid.
2. **`prepEstimateMinutes`:** estimasi durasi penyiapan di dapur (opsional, misal `10 | 15 | 20 | 30` menit) untuk menghitung ETA di halaman Tracking & Daftar Pesanan.
3. **`cancellationReason: 'payment_expired'`:** auto-cancel saat countdown pembayaran habis (15 menit QRIS, 30 menit Transfer Bank).
4. **`gosendDriverNote`:** catatan opsional info driver/resi GoSend saat serah terima (`ready` → `delivering`, dapat disimpan di `deliveries` atau `order_status_histories.note`).
5. **Konfirmasi Pembayaran Manual:** sesuai `api-specs.md`, `POST /api/v1/admin/payments/:orderId/confirm` mengubah `paymentStatus: 'paid'` dan `status: 'confirmed'` (di UI Admin tetap tampil siap diproses dapur).
