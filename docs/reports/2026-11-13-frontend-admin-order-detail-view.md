# Laporan Pekerjaan: Halaman Detail Pesanan Admin & Alur Navigasi Kartu Interaktif

**Tanggal:** 2026-11-13  
**Peran:** `role-frontend`  
**Topik:** Pembuatan Halaman Detail Pesanan Mobile-First (`AdminOrderDetailView.vue`), Rute `/admin/orders/:id`, dan Integrasi Klik Kartu pada `AdminView.vue`

---

## 1. Ringkasan Kebutuhan
* Pengguna meminta agar kartu pesanan di papan operasional admin tidak langsung memicu perubahan status di dalam kartu, melainkan dapat diklik untuk membuka halaman detail tersendiri dengan pendekatan *mobile-first*.
* Tim peran (`role-asisten`, `role-mobile`, `role-frontend`, `role-inspektur`) telah merumuskan konsep POS/KDS mobile-first dan disetujui oleh pengguna.

---

## 2. Berkas yang Dibuat & Diperbarui
1. `frontend/src/views/AdminOrderDetailView.vue` (Berkas Baru):
   - **Sticky Top Bar:** Tombol kembali ke `/admin?tab=orders`, judul nomor pesanan, dan tombol cepat WhatsApp.
   - **Status Hero Banner:** Penanda status aktif dengan warna semantik tegas (Menunggu, Dikonfirmasi, Diracik, Siap, Selesai, Dibatalkan), deskripsi tahapan, dan waktu pembaruan.
   - **Informasi Pemesan & Pemenuhan:** Nama pembeli, nomor HP dengan pintasan telepon/WA, tipe pemenuhan (Pickup Mandiri vs Antar Kurir), alamat tujuan, dan estimasi jarak km.
   - **Kitchen Checklist:** Rincian kuantitas, nama produk, varian, daftar addon, harga satuan, dan sorotan catatan khusus barista.
   - **Rincian Pembayaran:** Status lunas/belum bayar, metode pembayaran, rincian biaya (subtotal, ongkir, diskon), dan tombol konfirmasi lunas manual jika belum dibayar.
   - **Riwayat Perubahan Status (Timeline Log):** Menampilkan histori perubahan status pesanan secara kronologis.
   - **Sticky Bottom Action Bar (Thumb Zone):** Tombol aksi utama ergonomis sesuai alur operasional:
     - `placed` ➜ **Terima Pesanan**
     - `confirmed` ➜ **Mulai Racik ☕**
     - `preparing` ➜ **Pesanan Siap Saji / Kirim ✅**
     - `ready` ➜ **Selesaikan Pesanan 🏁**
     - Tombol sekunder: **Batalkan** dengan modal konfirmasi dialog.

2. `frontend/src/router/index.ts`:
   - Mendaftarkan rute dinamis `/admin/orders/:id` dengan lazy loading `AdminOrderDetailView.vue`.

3. `frontend/src/App.vue`:
   - Menyembunyikan `BottomNav` di rute `/admin/orders/` agar area bawah layar sepenuhnya diprioritaskan untuk Sticky Action Bar operasional barista.

4. `frontend/src/views/AdminView.vue`:
   - Menghapus tombol aksi status langsung di dalam kartu (menghindari ketidaksengajaan sentuh).
   - Menjadikan seluruh area kartu (pada Mode List maupun Mode Grid) dapat diklik untuk navigasi langsung ke `/admin/orders/:id`.
   - Tombol `Chat WA` tetap dipertahankan dengan `@click.stop` agar admin dapat mengirim pesan tanpa membuka halaman detail.

---

## 3. Bukti Verifikasi
- **Frontend Build (`npm run build`):**
  - Berhasil dalam 9.42 detik tanpa error TypeScript atau Vue template.
  - Chunk baru terisolasi: `dist/assets/AdminOrderDetailView-BpNHWoiv.js` (20.66 kB).
- **Backend Tests (`npm test`):**
  - 30/30 unit & e2e test suite lulus 100%.
