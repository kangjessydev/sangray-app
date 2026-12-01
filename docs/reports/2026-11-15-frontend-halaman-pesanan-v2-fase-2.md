# Laporan Kerja: Halaman Pesanan V2 (`/v2/pesanan`) — Fase 2 Selesai

**Tanggal:** 2026-11-15  
**Peran:** role-frontend (diarahkan oleh role-asisten)  
**Topik:** Kartu Pesanan Berjalan, Stepper Timeline 4-Langkah, & Rincian Biaya  
**Status:** Selesai & Terverifikasi (Build Code 0)

---

## 1. Ringkasan Eksekusi Fase 2

1. **Kartu Pesanan Berjalan (`#SNG-88219`) di [OrdersV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/OrdersV2View.vue):**
   - Header kartu menampilkan status aktif berdenyut (`Sedang Diseduh Barista`), estimasi waktu (`Estimasi tiba dalam 12–15 mnt`), serta nomor order monospace `#SNG-88219`.
   - Kotak info layanan pengantaran (`PESAN ANTAR • SOREANG`, `Jl. Sukaramai No. 111, Cingcin, Soreang`).
   - **Stepper Timeline 4-Langkah:** *Diterima → Diseduh → Diantar → Selesai* dengan ring halo sage pada langkah aktif.
   - **Item Katalog Asli & Anti-Patah Baris:** Menampilkan *Kopi Susu Aren Sangray* dan *Butter Croissant Renyah* dengan harga `shrink-0 whitespace-nowrap tabular-nums` agar nominal tidak pernah terpotong menjadi 2 baris.
   - **Bar Layanan Realistis:** Menghapus profil driver/GPS fiktif Stitch, diganti *Barista Sangray Soreang (Kurir Kafe)* dengan tombol **Chat** ke WhatsApp resmi.
   - **Tombol Aksi Bawah:** Tombol **Lihat Status** (menuju `/track/SNG-88219`) dan tombol toggle **Rincian Biaya** (membuka/menutup rincian subtotal, ongkir, diskon `NGOPIHEMAT`, dan total QRIS).

---

## 2. Bukti Verifikasi Mutu

- **TypeScript & Vite Production Build Check:**
  ```bash
  npm --prefix frontend run build
  ```
  **Hasil:**
  ```
  ✓ 2298 modules transformed.
  dist/assets/OrdersV2View-D2M31yfb.js  11.28 kB │ gzip: 3.96 kB
  ✓ built in 18.61s (Exit Code 0)
  ```
