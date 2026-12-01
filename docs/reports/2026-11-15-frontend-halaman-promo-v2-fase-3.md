# Laporan Kerja: Halaman Promo & Kupon V2 - Fase 3 Selesai

**Tanggal:** 2026-11-15  
**Peran:** role-frontend (diarahkan oleh role-asisten)  
**Topik:** Kartu Tiket Voucher Perforasi "Voucher Saya Siap Pakai" pada Halaman Promo V2  
**Status:** Selesai & Terverifikasi (Build Code 0)

---

## 1. Ringkasan Eksekusi Fase 3

Sesuai instruksi dan panduan mockup Stitch pengguna (`uploaded_media_1794712930014.jpg`), Fase 3 berfokus pada pembangunan modul **"Voucher Saya Siap Pakai"** dengan desain tiket perforasi fisik (*perforated ticket*) yang elegan dan interaktif:

1. **Header Bagian:**
   - Ikon tiket berwarna karamel/oranye (`#C75A1F`), judul tebal `Voucher Saya Siap Pakai`, dan indikator ketersediaan `2 Tersedia`.
2. **Detail Geometri Tiket Perforasi (Anti-Flat Design):**
   - Menggunakan potongan setengah lingkaran (*semi-circular cutout notches*) di tepi atas dan bawah (`-top-2` dan `-bottom-2`) berdiameter `w-4 h-4` dengan warna latar belakang yang menyatu mulus dengan canvas (`#F3F7F4`).
   - Garis pembatas vertikal putus-putus (*dashed divider*) `border-r-2 border-dashed border-gray-200` pada jarak 84px dari sisi kiri.
3. **Stub Kategori Kiri (84px):**
   - **Tiket 1 (Ongkir):** Latar sage lembut (`#EAF2EC`), ikon `Truck` dalam lingkaran hijau, label tebal `ONGKIR`.
   - **Tiket 2 (Diskon):** Latar oranye/krem lembut (`#FDF2E9`), ikon `Coffee` dalam lingkaran hangat, label tebal `DISKON`.
4. **Badan Tiket Kanan:**
   - **Voucher 1:** `Gratis Ongkir s/d 15rb` + Lencana merah muda pastel `Besok Habis` (`bg-[#FFEBEB] text-[#D32F2F]`), syarat belanja minimal Rp 35.000 Soreang, dan batas waktu `Berlaku s/d 23.59 WIB`.
   - **Voucher 2:** `Diskon 30% Espresso Base` + Lencana emas/tan `Spesial` (`bg-[#FFF3E6] text-[#B86B1B]`), batas potongan Rp 12.000, serta kode kupon interaktif `SANGRAYRASA` yang dapat disalin langsung dengan umpan balik visual instan.
5. **Tombol Interaksi [ Pakai ]:**
   - Tombol hijau tua Sangray `[ Pakai ]` yang dapat diklik untuk menerapkan voucher secara reaktif, bertransisi menjadi `[ Terpasang ✓ ]` berlatar sage lembut.

---

## 2. Berkas yang Diubah

- [PromoV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/PromoV2View.vue):
  - Menambahkan tipe data dan daftar reaktif `userVouchers` (`id`, `type`, `title`, `badgeLabel`, `badgeType`, `desc`, `code`, `metaText`, `metaIcon`).
  - Menambahkan handler interaksi `handleToggleApplyVoucher()` dan fungsi salin kode kupon `handleCopyVoucherCode()`.
  - Menambahkan template kartu perforasi lengkap dengan semi-circular cutouts, garis putus-putus, styling stub kiri, dan tombol aksi reaktif.
- [CHANGELOG.md](file:///home/kangjessy/Documents/projects/sangray-app/CHANGELOG.md): Mencatat rincian fitur Fase 3 pada bagian `[Unreleased]`.

---

## 3. Bukti Verifikasi Mutu

- **TypeScript & Vite Production Build Check:**
  ```bash
  npm --prefix frontend run build
  ```
  **Hasil:**
  ```
  ✓ 2294 modules transformed.
  dist/assets/PromoV2View-DTdTg8-T.js    11.36 kB │ gzip: 4.04 kB
  ✓ built in 15.01s (Exit Code 0)
  ```

---

## 4. Rencana Langkah Berikutnya (Fase 4)

Fase 4 (fase terakhir untuk halaman promo) mencakup:
1. **Paket Kombo Hemat Ngopi:**
   - Menyajikan 2 kartu kombo tanpa teks terpotong:
     - `Kombo Sarapan Soreang` (1 Aren Sangray + 1 Butter Croissant) - Rp 34.000 (coret Rp 40.000) dengan badge `HEMAT 15%` & tombol `[ + Pesan ]`.
     - `Kombo Rame-Rame (4 Cup)` (4 Cup Signature Aren Sangray dingin) - Rp 75.000 (coret Rp 88.000) dengan badge `HEMAT 13rb` & tombol `[ + Pesan ]`.
2. **Kartu Loyalitas Sangray Beans:**
   - Menampilkan status saldo 350 Beans, tombol `[ Tukar Beans ]`, serta milestone *1 Cup Free Americano (Cukup 300 Beans untuk klaim gratis)* dengan ikon centang verifikasi hijau.
3. **Accordion Syarat & Ketentuan Promo:**
   - Kartu accordion dengan toggle buka/tutup yang memuat 3 butir ketentuan pemakaian promo & beans.
