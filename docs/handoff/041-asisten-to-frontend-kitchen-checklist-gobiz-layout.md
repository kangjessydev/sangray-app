# Brief Handoff: Polish Kitchen Checklist Gaya GoBiz/GrabMerchant (1-Kolom Anti-Patah, Catatan Menyatu, Catatan Transaksi di Luar)

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-18
- **Status:** `open`
- **Prioritas:** Tinggi (disetujui user berdasarkan referensi GoBiz / GrabMerchant)

## Ruang Lingkup Perubahan (`frontend/src/views/AdminOrderDetailV2View.vue`)

1. **Kotak Opsi & Catatan Per-Item Menyatu (Dalam 1 Pembungkus `#F7FAF8` di Kolom Kanan `1x`):**
   - Ubah daftar opsi di dalam kotak `#F7FAF8` (`rounded-2xl bg-[#F7FAF8] border border-gray-200/70 px-3.5 py-2.5`) dari `grid-cols-2` menjadi **1 kolom vertikal** (`space-y-1.5 text-xs`) dengan pasangan **label kiri – nilai kanan** (`flex items-baseline justify-between gap-3`):
     - Label kiri: `text-gray-500 shrink-0` (tanpa titik dua atau rapi `Suhu`, `Gula`, `Tingkat Es`).
     - Nilai kanan: `font-bold text-[#0F3822] text-right` (teks tebal hijau solid Sangray, tanpa badge warna-warni).
   - **Satukan Catatan Per-Item (`item.note`) ke dalam pembungkus `#F7FAF8` yang sama:**
     - Apabila ada opsi di atasnya, pisahkan dengan **garis tipis** (`border-t border-gray-200/80 pt-2 mt-2`).
     - Apabila item tidak punya opsi/addon sama sekali tetapi punya `item.note`, kotak `#F7FAF8` tetap tampil berisi catatan tersebut (tanpa garis atas).
     - Gaya catatan per-item di dalam kotak: `text-xs leading-snug` dengan label **`Catatan:`** (`font-bold text-amber-800`) dan isi catatan (`italic text-gray-800`).
   - Hapus kotak kuning terpisah untuk catatan per-item.

2. **Pindahkan `CATATAN PELANGGAN` (Catatan Transaksi) Keluar dari Kartu `KITCHEN CHECKLIST`:**
   - Keluarkan blok `CATATAN PELANGGAN` (`parsedNoteAndCod.cleanNote`) dari dalam `<section>` `KITCHEN CHECKLIST`.
   - Jadikan kartu/blok mandiri di luar `KITCHEN CHECKLIST` (antara Kartu `KITCHEN CHECKLIST` dan Kartu Rincian Pembayaran, bergaya `rounded-3xl bg-amber-50/75 border border-amber-200/80 p-4 shadow-2xs`) agar `KITCHEN CHECKLIST` murni berisi daftar item racikan dan tidak terasa penuh.

## Batasan
- Hanya ubah `frontend/src/views/AdminOrderDetailV2View.vue`.
- Jangan sentuh `src/` (backend) maupun file lain.

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
