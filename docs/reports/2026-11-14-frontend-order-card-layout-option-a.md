# Laporan Pengerjaan: Penataan Ulang Tata Letak Kartu Pesanan Opsi A & Standardisasi Bahasa Indonesia

**Tanggal:** 2026-11-14  
**Peran:** `/role-frontend`  
**Topik:** Penerapan Layout Kartu Pesanan Opsi A (Operator & Kitchen First) dan Standardisasi Bahasa Indonesia pada Dasbor Admin  
**Status:** Selesai & Terverifikasi  

---

## 1. Ringkasan Eksekutif

Menindaklanjuti arahan user, tim frontend mengimplementasikan **Opsi A** untuk penataan kartu pesanan pada Papan Pesanan Admin (`AdminView.vue`) dan menstandarisasi seluruh istilah status maupun metode pembayaran ke dalam **Bahasa Indonesia**.

### Hasil Perbaikan:
1. **Hierarki Visual Opsi A (Operator & Kitchen First):**
   - **Baris 1:** Metadata ringkas `#1001` • `<Bike /> Antar Kurir` di kiri atas, disandingkan dengan badge waktu tunggu relatif `🕒 46 mnt lalu` di pojok kanan atas.
   - **Indikator Urgensi Waktu Otomatis (`getElapsedTimeClass`):**
     - `< 15 menit`: Abu-abu netral (`bg-gray-100 text-gray-700`).
     - `15–30 menit`: Kuning/Amber (`bg-amber-50 text-amber-800 border-amber-200/70`).
     - `> 30 menit`: Merah mawar peringatan (`bg-rose-50 text-rose-700 border-rose-200/70 font-black`).
   - **Baris 2:** Nama Pelanggan (`text-sm font-extrabold`) dan nomor telepon di kiri, disandingkan dengan Badge Status Operasional Bahasa Indonesia di kanan.
2. **Standardisasi Bahasa Indonesia Produk:**
   - Status pesanan tidak lagi menampilkan teks kode bahasa Inggris:
     - `placed` ➔ `Pesanan Masuk`
     - `confirmed` ➔ `Dikonfirmasi`
     - `preparing` ➔ `Sedang Diracik`
     - `ready` ➔ `Siap Saji`
     - `delivering` ➔ `Diantar`
     - `completed` ➔ `Selesai`
     - `cancelled` ➔ `Dibatalkan`
   - Keterangan metode pembayaran di kiri bawah:
     - `via CASH` ➔ `via Tunai (COD)`
     - `via BANK_TRANSFER` ➔ `via Transfer Bank`
     - `via GOPAY_QRIS` ➔ `via QRIS`
   - Penyelarasan label status di [AdminOrderDetailView.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminOrderDetailView.vue).

---

## 2. Bukti Verifikasi

1. **Frontend Build:**
   ```bash
   $ cd frontend && npm run build
   ✓ 2252 modules transformed.
   dist/index.html                                 1.10 kB │ gzip:   0.59 kB
   dist/assets/index-BbnypnXk.css                 60.22 kB │ gzip:  13.99 kB
   dist/assets/AdminProductFormView-CoMN5ycD.js   17.85 kB │ gzip:   5.11 kB
   dist/assets/AdminOrderDetailView-CHBZTCfs.js   22.48 kB │ gzip:   6.42 kB
   dist/assets/index-hbhpVOqV.js                 477.20 kB │ gzip: 143.28 kB
   ✓ built in 10.39s (0 errors)
   ```

2. **Backend Tests:**
   Semua 30 tes backend tetap lulus 100%.

---

## 3. Log Penyimpangan

*Tidak ada penyimpangan.* Seluruh perubahan mengikuti persetujuan user.
