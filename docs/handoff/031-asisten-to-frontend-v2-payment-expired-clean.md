# Brief Handoff: Rapikan Tampilan Expired State di PaymentV2View

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-17
- **Status:** `open`
- **Prioritas:** Tinggi (perbaikan visual & UX langsung atas umpan balik screenshot user)

## Latar Belakang
Pada screenshot pengujian user, tampilan `Expired` di `PaymentV2View.vue` masih menampilkan:
1. Tumpukan kotak bersarang yang kurang rapi dan tombol WhatsApp yang terpotong/wrap 2 baris.
2. Tautan `Reset Timer (Mode Demo)` yang membuat UI terlihat seperti demo.
3. Kartu `Bayar dengan QRIS` / `Transfer Bank` serta tombol `Salin Nominal` yang masih tampil padahal waktu sudah habis (berisiko user tetap transfer ke order kadaluarsa).

## Ruang Lingkup Perubahan (`frontend/src/views/PaymentV2View.vue`)

1. **Sembunyikan seluruh elemen pembayaran aktif saat `isExpired && !canReupload`:**
   - Sembunyikan kartu `Bayar dengan QRIS` / `Transfer Bank` (QR code, nomor rekening, Unduh QRIS, Salin No. Rekening, instruksi, upload bukti).
   - Sembunyikan sticky bottom bar tombol submit (`Saya Sudah Bayar` / `Kirim Bukti Pembayaran`).
   - Sembunyikan kartu `Total Tagihan` dengan tombol `Salin Nominal`.

2. **Hapus `Reset Timer (Mode Demo)`:**
   - Hilangkan tombol/tautan `Reset Timer (Mode Demo)` dari UI agar tampil seperti aplikasi produksi asli (fungsi `resetDemoTimer` dapat dihapus jika tidak lagi dipakai).

3. **Ganti dengan 1 Kartu Expired State yang Bersih & Lega:**
   - Hilangkan tumpukan kotak bersarang; gunakan **satu** kartu putih `rounded-3xl bg-white border border-gray-200/80 p-5 shadow-2xs space-y-5` yang rapi:
     - Header/ilustrasi status: ikon `Clock` dalam lingkaran lembut (`h-12 w-12 rounded-2xl bg-amber-50 text-amber-700 mx-auto`), pill status `Waktu Habis`, judul **"Batas Waktu Pembayaran Berakhir"**, dan deskripsi ringkas: pesanan dibatalkan otomatis, detail pembayaran disembunyikan demi keamanan, dan tidak ada dana terpotong jika belum transfer.
     - Ringkasan singkat 1 kotak `#F7FAF8` (`rounded-2xl p-3.5`): menampilkan `Total Tagihan` (`tabular-nums`) dan `Metode` (`QRIS` / `Transfer Bank`) secara sejajar kiri-kanan, **tanpa** tombol `Salin Nominal`.
     - CTA yang rapi dan tidak patah aneh:
       - Tombol utama full-width (`h-12 rounded-full bg-[#0F3822] text-white font-bold`): **"Pesan Ulang"**.
       - Tautan/tombol sekunder di bawahnya yang muat rapi dalam **1 baris** (`whitespace-nowrap` / copy ringkas, mis. **"Sudah terlanjur bayar? Hubungi Kasir"** dengan ikon `MessageCircle` kecil) menuju `wa.me` kasir.

## Batasan
- Hanya ubah `frontend/src/views/PaymentV2View.vue`.
- Jangan sentuh `src/`, `Admin*`, maupun `CourierV2View.vue`.

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
