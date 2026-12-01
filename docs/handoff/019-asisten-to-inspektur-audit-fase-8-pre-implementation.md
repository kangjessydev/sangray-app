# Handoff 019: role-asisten → role-inspektur

- **Dari:** `role-asisten`   **Untuk:** `role-inspektur`
- **Tanggal:** 2026-11-14
- **Status:** done
- **Selesai Pada:** 2026-11-14
- **Laporan Audit:** `docs/reports/2026-11-14-inspektur-audit-kelayakan-fase-8.md`
- **Hasil:** Disetujui (Layak Eksekusi tanpa Regresi)

## Masalah / Kebutuhan
User telah merumuskan serangkaian kebutuhan perbaikan lanjutan, optimasi ergonomis mobile, serta strategi ekonomi pengiriman untuk Sangray Cafe. Sebelum peran pembangun (`role-database`, `role-backend`, `role-frontend`) mulai mengeksekusi kode, `role-inspektur` diminta melakukan audit kelayakan menyeluruh dari 4 dimensi: **Frontend & Mobile PWA**, **Backend Logic & Pricing Engine**, **Database Schema**, dan **Operasional Kafe / KDS**.

## Rincian Masalah yang Perlu Diaudit

1. **Audit Sisi Frontend & Mobile PWA:**
   - **Bug Pemilihan Kurir > 3 km:** Pada [frontend/src/views/CheckoutView.vue:942-975](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CheckoutView.vue#L942-L975), opsi Kurir Kafe tetap tampil dan dapat diklik meskipun server mendeteksi jarak > 3.000m (`quoteType === 'gosend_estimate'`). Diperlukan disable/hide dan auto-lock ke GoSend.
   - **Bug Tombol Tambah Menu pada Checkout PO:** Pada [frontend/src/views/CheckoutView.vue:1366-1379](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CheckoutView.vue#L1366-L1379), banner *"Mau tambah cemilan atau kopi?"* memiliki tombol yang mengarah ke `/` (menu reguler). Diperlukan `v-if="!hasPreorderItems"` untuk menyembunyikannya.
   - **Smart Auto-Select Kurir Termurah:** Desain mekanisme otomatis yang membandingkan tarif Kurir Kafe vs GoSend dan menetapkan opsi termurah sebagai default dengan badge *"Paling Hemat"*.
   - **Progressive Upselling Bar (Pesan Penyemangat):** Rancangan bar edukasi diskon ongkir (misal: *"Tambah Rp 10.000 lagi untuk nikmati diskon ongkir!"*).
   - **Invoice Struk Cetak Mobile:** Kesiapan styling `@media print` untuk mencetak invoice struk termal / PDF gratis di browser tanpa library berat.

2. **Audit Sisi Backend Logic & Pricing Engine:**
   - **Tiered Delivery Engine (`src/modules/pricing/pricing.service.ts`):**
     - Standar tarif dasar kurir kafe: Rp 8.000.
     - Zona 1 (< 500m): Rp 0 jika subtotal >= 25.000, Rp 3.000 jika subtotal < 25.000.
     - Zona 2 (500m - 3 km): Rp 5.000 flat jika subtotal >= 25.000, Rp 8.000 flat jika subtotal < 25.000.
     - Zona 3 (> 3 km): Kurir kafe nonaktif, wajib GoSend estimate.
   - **Cut-off Waktu Operasional Kurir Kafe (18:00 WIB) & Grace Period:**
     - Mekanisme validasi jam server dan toleransi submit 10 menit.
   - **Voucher Ongkir Khusus Pre-Order:**
     - Validasi kupon promo agar dapat dibatasi ke `po_batch_id` tertentu dan kurir tertentu (`applicable_courier`).
     - Mekanisme auto-apply voucher PO saat checkout.

3. **Audit Sisi Database:**
   - Kolom tambahan pada tabel `promotions` di `src/database/schema.ts`:
     - `po_batch_id` (uuid references `po_batches.id`, onDelete set null, nullable).
     - `applicable_courier` (varchar 30, check in `'all'`, `'cafe_courier'`, `'gosend_estimate'`).
   - Kelayakan skema, idempotency migrasi Drizzle, dan integritas foreign keys.

4. **Audit Sisi Operasional Kafe:**
   - Desain URL WhatsApp Direct Link (`https://wa.me/628xxx?text=...`) pada halaman sukses untuk konfirmasi gratis ke admin kafe.

## Bukti
- `docs/decisions.md` (ADR-011)
- `frontend/src/views/CheckoutView.vue` (baris 942-975, 1366-1379)
- `src/modules/pricing/pricing.service.ts` (baris 21-120)
- `src/database/schema.ts` (tabel `promotions`, baris 176-184)

## Tindakan yang Disarankan
- Lakukan inspeksi menyeluruh terhadap kode eksisting dan rancangan arsitektur di ADR-011.
- Identifikasi potensi *breaking changes*, risiko regresi pada 61 tes eksisting, dan pertimbangan performa mobile.
- Terbitkan Laporan Audit Kelayakan Pra-Implementasi di `docs/reports/YYYY-MM-DD-inspektur-audit-kelayakan-fase-8.md`.

## Di luar cakupan
- Dilarang keras mengubah kode sumber aplikasi (Audit-Only Mode).

## Kriteria Selesai
- Dokumen laporan audit pra-implementasi memuat checklist kelayakan 4 pilar (Frontend/Mobile, Backend, Database, Operasional).
- Penilaian risiko regresi dan rekomendasi urutan eksekusi fase.

## Disetujui user
Menunggu persetujuan eksekusi audit oleh user.
