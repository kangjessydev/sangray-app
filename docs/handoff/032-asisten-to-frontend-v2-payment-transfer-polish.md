# Brief Handoff: Perbaiki Wrap Nomor Rekening & Disable Tombol Kirim Sebelum Upload Bukti

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-17
- **Status:** `open`
- **Prioritas:** Tinggi (perbaikan visual & validasi tombol di mode Transfer Bank)

## Latar Belakang
Berdasarkan screenshot pengujian user pada mode Transfer Bank di `PaymentV2View.vue`:
1. Nomor rekening `7750-1234-56` terpotong/wrap menjadi 2 baris (`7750-` dan `1234-56`) karena tombol `Salin No. Rekening` di sebelahnya terlalu lebar.
2. Tombol **Kirim Bukti Pembayaran** di sticky bottom bar masih aktif (hijau penuh) meskipun user belum mengunggah foto bukti transfer.

## Ruang Lingkup Perubahan (`frontend/src/views/PaymentV2View.vue`)
1. **Nomor Rekening 1 Baris (Tidak Wrap):**
   - Pastikan nomor rekening `7750-1234-56` tampil rapi dalam **1 baris** (`whitespace-nowrap tabular-nums`, mis. `text-base`).
   - Perampingkan tombol salin di sampingnya menjadi `Salin` (dengan `shrink-0`) agar ruang nomor rekening lega di layar mobile (`max-w-md`).
2. **Disable Tombol `Kirim Bukti Pembayaran` Sebelum Ada Bukti:**
   - Pada mode `isBankTransfer`, tombol submit utama wajib `disabled` jika `!proofPreviewUrl` (`:disabled="submitting || (isExpired && !canReupload) || (isBankTransfer && !proofPreviewUrl)"`).
   - Berikan gaya disabled yang jelas (mis. `disabled:bg-gray-200 disabled:text-gray-400 disabled:shadow-none disabled:cursor-not-allowed`) agar user langsung tahu tombol belum bisa ditekan sebelum mengunggah bukti transfer.

## Batasan
- Hanya ubah `frontend/src/views/PaymentV2View.vue`.
- Jangan sentuh `src/`, `Admin*`, maupun `CourierV2View.vue`.

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
