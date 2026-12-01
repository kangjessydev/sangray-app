# Laporan Fase 8B: Tiered Delivery Engine, Voucher PO Spesifik, dan Auto-Apply Promo

Tanggal: 14 November 2026  
Status: Selesai & Terverifikasi (Build 0 Error, 63/63 Tests Passing)  
Pelaksana: `role-backend`, `role-database`, `role-frontend`

---

## 1. Ringkasan Pekerjaan

Fase 8B mengimplementasikan mesin ongkos kirim berjenjang cerdas (*Tiered Delivery Pricing Engine*), dukungan kupon voucher khusus batch Pre-Order (PO) dan filter kurir spesifik, serta kapabilitas auto-apply promo tanpa perlu mengetik kode secara manual.

---

## 2. Rincian Perubahan Berkas

### A. Database Skema & Migrasi (`role-database`)
- **[schema.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/database/schema.ts)**:
  - Kolom `po_batch_id`: UUID nullable dengan FK ke `po_batches.id`.
  - Kolom `applicable_courier`: varchar(30) default `'all'` (`'all' | 'cafe_courier' | 'gosend_estimate'`).
  - Kolom `is_auto_apply`: boolean default `false`.
- **[0007_promotions_po_courier.sql](file:///home/kangjessy/Documents/projects/sangray-app/src/database/migrations/0007_promotions_po_courier.sql)**:
  - Migrasi DDL berhasil dieksekusi via `psql` pada basis data PostgreSQL `cafe_ordering`.

### B. Backend Engine & Validasi (`role-backend`)
- **[pricing.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/pricing/pricing.dto.ts)**:
  - Menambahkan parameter `subtotal` opsional pada skema `deliveryQuoteSchema`.
- **[pricing.service.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/pricing/pricing.service.ts)**:
  - Mesin Tiered Delivery:
    - **Zona 1 (Tetangga < 500m)**:
      - Subtotal >= Rp 25.000: Ongkir Rp 0 (Gratis).
      - Subtotal < Rp 25.000: Ongkir Rp 3.000 (biaya subsidi pesanan kecil).
    - **Zona 2 (Kurir Kafe 500m - 3.0km)**:
      - Subtotal >= Rp 25.000: Ongkir Rp 5.000.
      - Subtotal < Rp 25.000: Ongkir Rp 8.000 (biaya normal).
    - **Zona 3 (Jarak > 3.0km)**:
      - Terkunci GoSend Only.
- **[promotions.dto.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/promotions/promotions.dto.ts)** & **[promotions.service.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/promotions/promotions.service.ts)**:
  - Validasi ketat jika kupon dikhususkan untuk batch PO tertentu (`poBatchId`) atau kurir tertentu (`applicableCourier`).
  - Endpoint baru `POST /api/v1/promotions/auto-applicable` untuk mengevaluasi promo aktif `is_auto_apply = true`.
- **[orders.repository.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders.repository.ts)**:
  - Menyertakan validasi PO batch dan kurir saat checkout pesanan.
- **[pricing.spec.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/pricing/pricing.spec.ts)**:
  - 2 pengujian unit & E2E baru untuk memverifikasi logika Tiered Delivery.

### C. Frontend Antarmuka & Reaktivitas (`role-frontend`)
- **[types/index.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/types/index.ts)**:
  - Memperbarui interface `Promotion` dengan `poBatchId`, `applicableCourier`, dan `isAutoApply`.
- **[AdminPromotionsModal.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/AdminPromotionsModal.vue)**:
  - Form admin untuk memilih kurir (`all`, `cafe_courier`, `gosend_estimate`), memilih batch PO terkait (dropdown dinamis dari `/admin/preorder/batches`), serta toggle switch Auto-Apply.
  - Tag visual pada kartu daftar promo: Badge `Auto-Apply`, `Khusus [Nama Batch]`, dan `[Kurir Saja]`.
- **[CheckoutView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CheckoutView.vue)**:
  - `fetchDeliveryQuote()` mengirimkan `subtotal` keranjang belanja ke server.
  - Watcher reaktif `cartStore.subtotal` secara otomatis me-refresh tarif ongkos kirim berjenjang saat subtotal melewati batas Rp 25.000.
  - Fungsi `checkAutoApplicablePromo()` secara transparan memanggil `POST /promotions/auto-applicable`, memasang kupon otomatis, dan menampilkan badge emas `"Otomatis"`.

---

## 3. Bukti Verifikasi

1. **Frontend Vite Build:**
   ```
   ✓ 2266 modules transformed.
   dist/index.html                                 1.10 kB
   dist/assets/index-CpUcyn43.css                 77.45 kB
   dist/assets/index-HtB72xAu.js                 591.74 kB
   ✓ built in 17.27s (0 errors, 0 warnings fatal)
   ```
2. **Backend Unit & E2E Test Suite:**
   ```
   ℹ tests 63
   ℹ suites 25
   ℹ pass 63
   ℹ fail 0
   ```
