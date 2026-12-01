# Brief Handoff: Tahap 1A — Penyeragaman Kontrak Sintaks V2 (Helper Bersama & Sisi User)

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-18
- **Status:** `open`
- **Prioritas:** Tinggi (mengacu pada `docs/contract/v2-order-syntax-contract.md`)

## Acuan Wajib
Baca `docs/contract/v2-order-syntax-contract.md` sebelum mengedit. Semua field dan enum wajib mengikuti kontrak baku tersebut.

## Ruang Lingkup Perubahan (Tahap 1A: Helper & Sisi User)

### 1. `frontend/src/utils/adminOrderHelpers.ts`
- Perbarui helper & `DEMO_ADMIN_ORDERS` agar patuh 100% pada `v2-order-syntax-contract.md`:
  - Tambahkan helper kecil `getOrderDeliveryType(order)` yang membaca `order?.delivery?.deliveryType ?? order?.deliveryType` (normalisasi legacy `'gosend'` -> `'gosend_estimate'`).
  - `getAdminPaymentMethodText`: hanya pakai kode resmi `'cash' | 'bank_transfer' | 'gopay_qris'` (hapus `'qris'` non-baku atau map aman jika perlu).
  - Pada `DEMO_ADMIN_ORDERS`:
    - Gunakan `delivery: { deliveryType: 'cafe_courier' | 'gosend_estimate' }` (bila `orderType === 'delivery'`).
    - Gunakan `cancellationReason` (bukan `cancelReason`).
    - Gunakan `paymentStatus: 'pending'` untuk order non-cash yang belum lunas (`awaiting_payment`), dan `'unpaid'` untuk `cash` (COD).
    - Gunakan `addonGroupNameSnapshot` dan `addonNameSnapshot` pada `items[].addons` (ganti `groupNameSnapshot`/`optionNameSnapshot`).
    - Catatan selesai (`completionNote` lama) pindahkan ke `statusHistories[].note` (atau pertahankan kompatibilitas tampilan di helper).
  - Pastikan `getOrderItemDetailRows` membaca `addon?.addonGroupNameSnapshot` dan `addon?.addonNameSnapshot` (dengan fallback `groupNameSnapshot`/`optionNameSnapshot` bila ada).

### 2. `frontend/src/views/CheckoutV2View.vue`
- Ganti seluruh nilai `'gosend_instant'` menjadi **`'gosend_estimate'`** (sesuai `orders.dto.ts` & `v2-order-syntax-contract.md`).
- Perbarui `pendingSnapshot` agar patuh 100% ke kontrak:
  - `paymentMethodCodeSnapshot: paymentMethodCode.value` (`'cash' | 'bank_transfer' | 'gopay_qris'`)
  - `paymentStatus: isCod ? 'unpaid' : 'pending'`
  - `productDiscountTotal: Number(promoDiscountAmount.value || 0n)`
  - `delivery: payload.orderType === 'delivery' ? { deliveryType: payload.deliveryType, deliveryTimingType: payload.deliveryTimingType, deliverySlotStart: payload.deliverySlotStart, deliverySlotEnd: payload.deliverySlotEnd } : undefined`
  - Sertakan `latitude`, `longitude`, `customerNote: payload.customerNote` (bukan `notes`).
  - Pada `items[].addons`: gunakan **`addonGroupNameSnapshot`**, **`addonNameSnapshot`**, **`addonPriceSnapshot`**, serta `unitPriceSnapshot`, `note`.
- Simpan juga ringkasan order ke daftar lokal `localStorage` (`sangray_v2_user_orders`) agar terbaca di `OrdersV2View.vue`.

### 3. `frontend/src/views/PaymentV2View.vue`
- Hapus `'paid'` dari array pengecekan `order.value.status` (`isOrderPaidOrSubmitted` cukup cek `order.value.paymentStatus === 'paid' || ['awaiting_payment', 'placed', 'confirmed', ...].includes(order.value.status)`).
- Gunakan `cancellationReason: 'payment_expired'` (bukan `cancelReason`) saat countdown habis.
- Perbarui juga entry yang sesuai di `sangray_v2_user_orders` saat status berubah ke `awaiting_payment` atau `cancelled`.

### 4. `frontend/src/views/TrackingV2View.vue` & `frontend/src/views/InvoiceV2View.vue`
- Gunakan `parseDeliveryAddress` dan `parseOrderNoteAndCod` dari `@/utils/adminOrderHelpers` agar:
  - Alamat dan `Patokan` terpisah bersih.
  - Tag `[COD Bayar: ...]` / `[COD: Uang Pas]` di `customerNote` tidak tampil mentah sebagai `"Patokan:"`.
- Baca metode pembayaran menggunakan kode mesin `paymentMethodCodeSnapshot` (`'cash' | 'bank_transfer' | 'gopay_qris'`), bukan membandingkan string label `'Transfer Bank'`.
- Baca `addons` menggunakan `addonNameSnapshot` (dengan fallback aman).
- Baca `cancellationReason` (bukan `cancelReason`).
- Pada `InvoiceV2View.vue`: tampilkan `item.note` pada rincian item (seragam dengan Tracking & Admin), dan samakan link Tracking ke `/v2/tracking/${id}`.

### 5. `frontend/src/views/OrdersV2View.vue`
- Hubungkan daftar pesanan user ke `localStorage` (`sangray_v2_user_orders` + fallback data demo ber-kontrak baku), gunakan `order.status` & `order.paymentMethodCodeSnapshot` baku.
- Untuk order berstatus `awaiting_payment`, tampilkan tombol/aksi menuju `/v2/pembayaran/${order.orderNumber}`; untuk status aktif/selesai arahkan ke `/v2/tracking/${order.orderNumber}` dan `/v2/invoice/${order.orderNumber}`.
- Gunakan `item.note` (bukan `item.notes`) dan pertahankan `addons` saat `handleReorder`.

## Batasan
- Tahap 1A hanya mengubah 6 file di atas (`adminOrderHelpers.ts`, `CheckoutV2View.vue`, `PaymentV2View.vue`, `TrackingV2View.vue`, `InvoiceV2View.vue`, `OrdersV2View.vue`).
- Admin & Kurir (`AdminOrdersV2View.vue`, `AdminOrderDetailV2View.vue`, `CourierV2View.vue`) akan dikerjakan pada **Tahap 1B** setelah ini.
- Jangan sentuh `src/` (backend).

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
