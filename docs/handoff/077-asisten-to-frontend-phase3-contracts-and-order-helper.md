---
id: 077-asisten-to-frontend-phase3-contracts-and-order-helper
from: role-asisten
to: role-frontend
status: open
date: 2026-11-20
---

# Handoff 077: Fase 3 — Standarisasi Glossary, Kontrak Order, Sanitasi `formatRupiah`, & Helper Tunggal (`v2OrderHelper.ts`)

## Konteks
Berdasarkan hasil Dual Audit Fase 1 (`2026-11-20-inspektur-phase1-adversarial-customer.md`) & Fase 2 (`2026-11-20-inspektur-phase2-adversarial-admin-contract.md`), sebelum merefaktor halaman Customer (Fase 4) dan Admin (Fase 5), kita bangun fondasi tunggal (*Single Source of Truth*) terlebih dahulu di Fase 3.

## Ruang Lingkup Fase 3

### 1. Standarisasi `docs/glossary.md` & `docs/contract/v2-order-syntax-contract.md`
- **`docs/glossary.md`:**
  - Definisikan kamus istilah kanonis (Bahasa Inggris untuk key/enum/code, dan label UI Bahasa Indonesia food-delivery yang seragam — **dilarang membedakan racikan/seduhan vs masakan**):
    - `order` -> **Pesanan** (dilarang pakai `Orderan` atau `Transaksi` untuk objek order).
    - `awaiting_payment` (belum kirim bukti) -> **Menunggu Pembayaran** (`step: 0`).
    - `awaiting_payment` (sudah kirim bukti / `hasSubmittedPaymentProof`) -> **Menunggu Verifikasi Kasir** (`step: 1`).
    - `placed` -> **Pesanan Masuk** (`step: 1`).
    - `confirmed` -> **Dikonfirmasi** (`step: 1`).
    - `preparing` -> **Sedang Disiapkan** / stepper: **Disiapkan** (dilarang pakai `Diseduh`, `Diracik`, `Diproses`, `Barista`, `seduhan`).
    - `ready` -> **Siap Diambil** (pickup) / **Siap Diantar** (delivery) (`step: 3`).
    - `delivering` -> **Sedang Diantar** (`step: 3`).
    - `completed` -> **Selesai** (`step: 4`).
    - `cancelled` -> **Dibatalkan** (`step: 0`).
    - `gosend_estimate` -> **Estimasi GoSend** (dilarang pakai `GoSend Instan`).
    - `cafe_courier` -> **Kurir Kafe**.
    - `pickup` -> **Ambil Sendiri**.
    - `kitchen` -> **Dapur** (dilarang pakai `Bar & Kitchen` atau `Barista`).
    - `receipt` / `invoice` -> **Struk Pesanan** (sub-referensi: *No. Invoice*).
- **`docs/contract/v2-order-syntax-contract.md`:**
  - Daftarkan field `prepEstimateMinutes?: number` (opsional, misal `10 | 15 | 20 | 30`) secara resmi di kontrak order.
  - Tegaskan bahwa diskon produk menggunakan `productDiscountTotal` (bukan `discountAmount`), alasan batal `cancellationReason` (bukan `cancelReason`), catatan selesai `completionNotes` (bukan `completionNote`).
  - Tegaskan aturan `awaiting_payment` (belum upload bukti vs sudah upload bukti di `sangray_v2_payment_proofs`).

### 2. Sanitasi `formatRupiah` di `frontend/src/api/client.ts`
- Saat ini `formatRupiah` memakai `BigInt(amount || 0)` yang akan melempar `SyntaxError`/`RangeError` bila menerima string desimal (`"53000.00"`), string non-numerik, atau `NaN`.
- Perbaiki agar aman: terima `number | string | bigint | null | undefined`, konversi nilai desimal (`"53000.00"` -> `53000`, atau `Math.round(Number(val))`) / sanitasi sebelum `Intl.NumberFormat` atau `BigInt`, dan fallback aman ke `Rp 0` (tidak pernah crash maupun menampilkan `Rp NaN`).

### 3. Buat `frontend/src/utils/v2OrderHelper.ts` (Single Source of Truth)
Ekstrak logika bersama agar tidak ada lagi duplikasi antar `OrdersV2View`, `TrackingV2View`, `InvoiceV2View`, `V2FloatingOrderBar`, `AdminOrdersV2View`, dan `AdminOrderDetailV2View`:
- **Status & Stepper Mapping (`getV2OrderStatusMeta`, `getV2OrderStepper`):**
  - Menerima `order` (`status`, `orderType`, `paymentSubmittedAt`, `paymentProofUrl`, `id`, `orderNumber`, `prepEstimateMinutes`).
  - Membedakan tegas `awaiting_payment` belum upload bukti (`Menunggu Pembayaran`, `step: 0`) vs sudah upload bukti (`Menunggu Verifikasi Kasir`, `step: 1`).
  - Stepper 4-langkah seragam: `Diterima` -> `Disiapkan` -> `Diantar`/`Siap` -> `Selesai`, plus helper width progress bar aman (`Math.max(0, Math.min(100, ...))`).
- **ETA Helper (`getV2OrderEtaText`):**
  - Menghitung/memformat estimasi waktu dari `order.prepEstimateMinutes`, `deliveryTimingType` (`scheduled` vs `asap`), `deliverySlotStart`/`deliverySlotEnd`, dan `orderType` (`pickup` vs `delivery`) — **perbaiki bug `pickup` yang `asap` agar menampilkan estimasi siap di outlet, BUKAN "Langsung diantar"**.
- **Safe Date & Formatting Helpers (`safeFormatDateWib`, `safeFormatElapsedTime`, `formatV2OrderAddons`):**
  - Semua date parsing wajib punya guard `!Number.isNaN(date.getTime())` dengan fallback aman (`'-'`), tidak pernah `"Invalid Date"` atau `"NaN hari lalu"`.
  - Helper formatting addons/varian (`formatV2OrderAddons`) yang konsisten.
- **Local Order Lookup & Hydration (`findStoredV2Order`, `hydrateStoredV2Order`):**
  - Mencari order berdasarkan `orderNumber` atau `id` (case-insensitive, trim `#`) di `sangray_v2_pending_payment_*`, `sangray_v2_user_orders`, dan `sangray_v2_payment_proofs`.
  - **Penting:** Jangan menyebarkan data dummy ke order nyata!
  - Sorting order aktif berdasarkan `createdAt` / `updatedAt` terbaru (`descending`).

### 4. Sinkronkan `frontend/src/utils/v2OrderReviewStorage.ts`
- Pakai helper dari `v2OrderHelper.ts` (hindari duplikasi lookup `sangray_v2_payment_proofs` dan pastikan `{}` kosong tidak dianggap bukti bayar yang valid; salin `proof.status` jika ada).
- Urutkan hasil `getActivePaidOrders()` dari yang paling baru (`updatedAt` / `createdAt` descending).
- Perbaiki tag ulasan di `QUICK_REVIEW_TAGS`: ubah `'Barista Ramah'` -> **`'Pelayanan Ramah'`** dan pastikan tidak ada kata spesifik kopi di `V2OrderReviewModal.vue` jika masih ada (`'rasa kopi'` -> `'rasa pesanan'`).

## Catatan Penting Fase 3
- Pada Fase 3 ini, **JANGAN ubah view (`OrdersV2View`, `TrackingV2View`, `InvoiceV2View`, `AdminOrdersV2View`, `AdminOrderDetailV2View`) dulu** — itu tugas Fase 4 & Fase 5 agar perubahan tetap terisolasi dan aman.
- Jalankan `npm run build` di `frontend/` untuk memastikan tidak ada regression atau error TypeScript.
- Perbarui `CHANGELOG.md` dan tulis laporan ke `docs/reports/2026-11-20-frontend-phase3-contracts-and-order-helper.md`.
