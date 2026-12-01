# Laporan Eksekusi: Perombakan Papan Antrean Kurir Kafe & Logistik Pengantaran Cerdas

- **Tanggal:** 2026-11-13
- **Peran:** `/role-frontend` & `/role-asisten`
- **Topik:** Overhaul [CourierView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CourierView.vue) — Dwitampilan Tab, Google Maps Deep Link, Penegasan Tagihan COD vs Lunas, Section Item Menu, Template WA Cepat, & Modal Konfirmasi Penerima.
- **Status:** Selesai & Terverifikasi (Build 0 error, Test 30/30 Lulus).

---

## 1. Latar Belakang & Kebutuhan
Operasional kurir di lapangan membutuhkan antarmuka yang cepat, minim salah sentuh, dan bebas distraksi saat kurir memakai perlengkapan berkendara. Berdasarkan evaluasi dan masukan user, dilakukan 6 perombakan utama pada [CourierView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CourierView.vue).

---

## 2. Rincian Perubahan yang Diterapkan

1. **Dwitampilan Tab Status Antrean:**
   - **Tab "Sedang Berjalan" (Default):** Hanya menampilkan pesanan yang aktif diantar (`ready` dan `delivering`). Layar bersih dan fokus.
   - **Tab "Riwayat Selesai":** Menampung pesanan yang telah diantar (`completed`) hari ini, berguna bagi kurir untuk merekap setoran COD di akhir shift.
   - Dilengkapi *counter badge* dinamis pada masing-masing tab.

2. **Integrasi Navigasi Google Maps Langsung:**
   - Tombol **`Buka Google Maps`** (ikon `<Navigation />`) membuka rute langsung ke titik koordinat `deliveryLatitude` & `deliveryLongitude` (atau teks alamat jika koordinat kosong) menggunakan URL resmi Google Maps.

3. **Pemisahan Tegas Section Tagihan (Zero Double-Billing):**
   - **Pesanan COD:** Banner merah/oranye peringatan bertuliskan **`Wajib Tagih Tunai (COD): Rp XX.XXX`** dengan instruksi serah terima uang tunai.
   - **Pesanan Non-Tunai (Transfer / QRIS):** Banner hijau bertuliskan **`Lunas (Non-Tunai)`** dengan peringatan tegas *`Jangan tagih uang ke pelanggan`*.

4. **Section Item Menu Pengantaran (Cross-Check Tas Kurir):**
   - Menampilkan daftar ringkasan menu yang dibawa (`1x Cold Brew`, `2x Croissant`) lengkap dengan varian dan nominal subtotal agar tidak ada menu yang tertinggal di kafe.

5. **Modal Pilihan Template Pesan WhatsApp Cepat:**
   - Tombol `Hubungi` memunculkan dialog [AppModal.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/ui/AppModal.vue) dengan opsi template siap kirim:
     1. 🛵 *Sedang Menuju Lokasi*
     2. 📍 *Sudah Sampai di Titik Antar*
     3. 💵 *Pengingat Siapkan Uang Pas COD* (otomatis terfilter hanya untuk pesanan tunai)
     4. 💬 *Chat WhatsApp Bebas*

6. **Modal Konfirmasi Selesai Diantar dengan Catatan Penerima:**
   - Menekan tombol "Selesai Diantar" membuka modal konfirmasi cepat dengan *Quick Chips* penerima:
     - `Diterima pemesan langsung`
     - `Titip di pos satpam depan`
     - `Titip di meja resepsionis`
     - `Titip ke rekan kerja/keluarga`
     - Input teks bebas untuk nama penerima spesifik.
   - Catatan otomatis terkirim via `PATCH /admin/orders/:id/status` dan langsung tercatat di riwayat audit linimasa pelanggan, sementara pesanan otomatis berpindah ke tab Riwayat Selesai.

7. **Gerbang Verifikasi Tunai COD (Pola B - Mandatory Payment Gatekeeper):**
   - **Tombol Kontekstual di Kartu:** Pesanan COD menampilkan tombol oranye `[ 💵 Terima Uang (Rp XX.XXX) & Selesai ]`, sedangkan pesanan Non-Tunai menampilkan `[ (✓) Selesai Diantar ]`.
   - **Switch Toggle Pengaman Kas di Modal:** Khusus pesanan COD, modal konfirmasi menampilkan saklar toggle verifikasi fisik uang. Tombol konfirmasi terkunci dengan label `"Terima Uang Dulu"` sampai kurir menyalakan saklar hijau `"Uang tunai telah diterima lunas"`.
   - **Sinkronisasi Backend Otomatis:** Ketika pesanan COD diselesaikan, backend [orders.module.ts](file:///home/kangjessy/Documents/projects/sangray-app/src/modules/orders/orders.module.ts) otomatis memperbarui `paymentStatus = 'paid'` dalam satu transaksi database.

---

## 3. Bukti Verifikasi
- **Frontend Build (`npm run build`):** Sukses dalam 9.63s, 0 error TypeScript / vue-tsc.
- **Backend Test Suite (`npm test`):** 30/30 unit & e2e test lulus 100%.

---

## 4. Berkas Terkait
- [CourierView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CourierView.vue)
- [CHANGELOG.md](file:///home/kangjessy/Documents/projects/sangray-app/CHANGELOG.md#L3-L15)
