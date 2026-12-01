# Laporan Fase 8C: Full Invoice Tracking, Cetak Struk Thermal (80mm), WhatsApp Direct Link, dan Progressive Upselling Bar

Tanggal: 14 November 2026  
Status: Selesai & Terverifikasi (Build 0 Error, 63/63 Tests Passing)  
Pelaksana: `role-frontend`, `role-copywriter`, `role-inspektur`

---

## 1. Ringkasan Pekerjaan

Fase 8C menyelesaikan seluruh poin kebutuhan pelanggan terkait pelacakan faktur resmi (*Full Invoice*), pencetakan struk ramah printer kasir thermal 80mm dan ekspor PDF, integrasi konfirmasi instan ke WhatsApp admin tanpa biaya API, serta bilah penyemangat belanja bertingkat (*Progressive Upselling Bar*) untuk mendongkrak omzet (AOV).

---

## 2. Rincian Implementasi Berkas

### A. Full Invoice Tracking & Thermal Receipt (`TrackView.vue`)
- **[TrackView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/TrackView.vue)**:
  - **Itemized Invoice & Status Stepper**:
    - Menampilkan nomor pesanan (dengan tombol salin cepat 1-ketukan).
    - Status perjalanan pesanan interaktif (*Diterima -> Dikonfirmasi -> Dimasak -> Siap -> Selesai*).
    - Informasi pengantaran & penerima, termasuk jadwal tegas untuk pesanan Pre-Order Batch (*Hari, Tanggal Bulan Tahun & Jam Batch*).
    - Rincian item menu: kuantitas, harga satuan, varian terpilih, addon, catatan khusus per produk, serta subtotal per baris (`tabular-nums`).
    - Rincian biaya transparan: Subtotal menu, Biaya Pengantaran (Kurir Kafe / GoSend), Diskon Menu, Subsidi Ongkir, Biaya Layanan Kafe (Rp 0), dan Total Pembayaran.
  - **Cetak Struk Thermal 80mm & PDF (`window.print()` + `@media print`)**:
    - Tombol *"Cetak Struk"* memicu pencetakan dokumen.
    - Menggunakan stylesheet cetak khusus `@media print`: seluruh elemen navigasi, header web, tombol aksi, dan form pelacakan disembunyikan.
    - Hanya elemen struk thermal `#thermal-receipt` monokrom monospace 80mm yang dicetak dengan format nota kasir kafe profesional (header Sangray Cafe Soreang, rincian produk, subtotal/diskon/ongkir, tanda tangan terima kasih).
  - **WhatsApp Direct Link 1-Ketukan (`wa.me`)**:
    - Tombol *"Chat WA"* menghubungkan pelanggan langsung ke WhatsApp Admin Sangray (`0812-3456-7890`).
    - Format pesan otomatis terisi rapi: Nomor Pesanan, Nama Pelanggan, No HP, Tipe Layanan, Total Biaya, Status Pembayaran, dan Daftar Menu tanpa membutuhkan biaya API WhatsApp berbayar.

### B. Progressive Upselling Bar (`CartDrawer.vue` & `CheckoutView.vue`)
- **[CartDrawer.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/CartDrawer.vue)** & **[CheckoutView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CheckoutView.vue)**:
  - Mengintegrasikan ambang batas Tiered Delivery Rp 25.000 (`TIERED_THRESHOLD`).
  - Jika subtotal < Rp 25.000:
    - Menampilkan persentase progress bar dinamis (`Math.min(100, Math.round((subtotal / 25000) * 100))`).
    - Teks penyemangat humanis: *"Tambah Rp X.XXX lagi untuk dapat Hemat / Gratis Ongkir!"*.
  - Jika subtotal >= Rp 25.000:
    - Menampilkan lencana hijau perayaan: *"Selamat! Kamu berhak Hemat / Gratis Ongkir!"*.

---

## 3. Bukti Verifikasi

1. **Frontend Vite Build:**
   ```
   ✓ 2268 modules transformed.
   dist/index.html                                 1.10 kB │ gzip:   0.60 kB
   dist/assets/index-C7E-azOA.css                 78.01 kB │ gzip:  16.47 kB
   dist/assets/index-DMFslldM.js                 611.47 kB │ gzip: 175.05 kB
   ✓ built in 15.74s (0 error, 0 warning fatal)
   ```
2. **Backend Test Suite:**
   ```
   ℹ tests 63
   ℹ suites 25
   ℹ pass 63
   ℹ fail 0
   ```
