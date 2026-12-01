---
id: 079a-asisten-to-frontend-phase5a-admin-helpers-and-courier
from: role-asisten
to: role-frontend
status: open
date: 2026-11-20
---

# Handoff 079a: Fase 5A — Helper Bersama Admin/Kurir & Sinkronisasi `CourierV2View.vue`

## Konteks
Berdasarkan hasil Audit Fase 2 (`2026-11-20-inspektur-phase2-adversarial-admin-contract.md`), pada Fase 5A ini kita merapikan fondasi helper Admin/Kurir dan `CourierV2View.vue` terlebih dahulu (2 file saja; `AdminOrdersV2View.vue` & `AdminOrderDetailV2View.vue` menyusul di Fase 5B).

## Ruang Lingkup (2 File)

### 1. `frontend/src/utils/adminOrderHelpers.ts`
- **Guard Tanggal Aman (`Invalid Date` / `NaN`):**
  - Gunakan `safeParseDate` / `safeFormatElapsedTime` dari `@/utils/v2OrderHelper` (atau guard `!Number.isNaN(date.getTime())`) pada `formatElapsedTime`, `formatDeliveryTiming`, dan helper tanggal lainnya agar tidak pernah menghasilkan `"Invalid Date"` atau `"NaN hari lalu"`.
- **Ekstrak Helper Bersama (Hilangkan Duplikasi Admin):**
  - Pindahkan/tambahkan helper kanonis berikut agar bisa dipakai bersama di `AdminOrdersV2View.vue`, `AdminOrderDetailV2View.vue`, dan `CourierV2View.vue`:
    - `formatCancellationReason(order)` (prioritaskan `cancellationReason` sesuai kontrak, dengan fallback aman).
    - `getCompletionNote(order)` (prioritaskan `completionNotes` sesuai kontrak, dengan fallback aman).
    - `getOrderPaymentProofUrl(order)` (membaca dari field order + `sangray_v2_payment_proofs`).
    - `syncOrderPatchToCustomerStorage(orderOrPatch)` — helper ringan yang bila order dengan `orderNumber` / `id` tersebut ada di `sangray_v2_user_orders` atau `sangray_v2_pending_payment_*`, ikut memperbarui `status`, `paymentStatus`, `prepEstimateMinutes`, `updatedAt` dan memanggil `notifyV2OrdersUpdated()` sehingga status perubahan di Admin/Kurir langsung sinkron di sisi Customer dalam mode frontend-only!
- **Seragamkan Istilah:** Pastikan label/copy di `adminOrderHelpers.ts` memakai istilah seragam (`Pesanan`, `Disiapkan`, `Dapur` — tanpa `Diracik`, `Barista`, `Bar & Kitchen`).

### 2. `frontend/src/views/CourierV2View.vue`
- Hapus fungsi helper lokal yang menduplikasi `adminOrderHelpers.ts` / `v2OrderHelper.ts` (misal format elapsed time, format tanggal, format addons).
- Gunakan `formatRupiah` dari `@/api/client` dan helper aman untuk semua kalkulasi angka (hindari `NaN` atau crash).
- Panggil `syncOrderPatchToCustomerStorage(...)` saat kurir mengubah status pesanan (`delivering` / `completed`) agar status pesanan Customer ikut tersinkron di `localStorage`.
- Seragamkan istilah food-delivery (`Diracik` / `Barista` / `Bar & Kitchen` -> `Disiapkan` / `Dapur`, `Orderan` -> `Pesanan`).

## Verifikasi Fase 5A
- Jangan sentuh `AdminOrdersV2View.vue` dan `AdminOrderDetailV2View.vue` dulu (itu bagian Fase 5B).
- Jalankan `npm run build` di `frontend/` dan pastikan exit code `0`.
- Perbarui `CHANGELOG.md` dan tulis laporan ke `docs/reports/2026-11-20-frontend-phase5a-admin-helpers-and-courier.md`.
