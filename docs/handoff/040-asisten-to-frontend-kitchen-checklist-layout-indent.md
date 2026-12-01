# Brief Handoff: Samakan 100% Layout Kitchen Checklist dengan Gambar 2 Stitch (Indentasi Kanan `1x` & Teks `#0F3822`)

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-18
- **Status:** `open`
- **Prioritas:** Tinggi (koreksi langsung dari screenshot user)

## Latar Belakang
User membandingkan hasil sebelumnya dengan Gambar 2 (Stitch). Pada hasil sebelumnya, kotak `#F7FAF8` (opsi) dan kotak `Catatan:` melebar penuh sampai ke bawah badge `1x`, sehingga tampilannya tidak sejajar rapi seperti Gambar 2. User ingin **layout-nya 100% sama persis dengan Gambar 2**, hanya saja nilai addon/opsi tidak memakai badge warna-warni melainkan teks tebal hijau emerald `#0F3822`.

## Ruang Lingkup Perubahan

### 1. `frontend/src/views/AdminOrderDetailV2View.vue` (Layout Item Kitchen Checklist)
- **Struktur 2-Kolom Per-Item (`flex items-start gap-3`):**
  - **Kolom Kiri (`shrink-0`):** Kotak qty `1x` (`h-8 w-8 rounded-xl border border-emerald-200 bg-[#F3F7F4] text-[#0F3822] text-xs font-extrabold tabular-nums flex items-center justify-center`), berubah menjadi ikon `<Check />` saat item ditandai selesai.
  - **Kolom Kanan (`flex-1 min-w-0 space-y-2.5`):**
    1. **Baris Judul & Harga:** nama produk (`text-[13px] font-bold text-gray-900`) di kiri + harga (`text-[13px] font-black text-gray-900 tabular-nums shrink-0`) di kanan.
    2. **Kotak Opsi (`rounded-2xl bg-[#F7FAF8] border border-gray-200/70 px-3.5 py-2.5`):** berada **di dalam Kolom Kanan** (sejajar dengan awal nama produk, tidak melebar ke bawah `1x`), berisi `grid grid-cols-2 gap-x-6 gap-y-1.5 text-xs`:
       - Label opsi: `text-gray-500`
       - Nilai terisi: **`font-bold text-[#0F3822]`** (tanpa badge/pill latar belakang)
       - Nilai `-`: `text-gray-400 font-normal`
    3. **Kotak Catatan (`rounded-xl bg-amber-50/75 border border-amber-200/80 px-3 py-2 text-xs`):** berada **di dalam Kolom Kanan** (sejajar dengan kotak opsi & nama produk), dengan `Catatan:` (`font-bold text-amber-900`) + isi catatan (`italic text-amber-950`).
- **Pemisah Antar Item:** garis tipis `border-b border-gray-100 pb-4 last:border-b-0 last:pb-0` (tanpa baris checkbox `"Sudah Diracik di Bar"`, tetap pertahankan tap-to-toggle di blok item).

### 2. `frontend/src/utils/adminOrderHelpers.ts` (`ord-demo-1004`)
- Pastikan item di `ord-demo-1004` (`Cold Brew Sangray Klasik` & `Roti Bakar Srikaya Pasundan`) memiliki opsi/addon yang masuk akal dan cukup kaya untuk memamerkan grid 2-kolom dengan baik (mis. `Cold Brew`: `Suhu: Es`, `Gula: Normal`, `Tingkat Es: Dipisah`; `Roti Bakar`: addon makanan `Panggang: Agak Kering`, `Olesan: Srikaya`), tetap logis sesuai jenis produknya.

## Batasan
- Hanya ubah `frontend/src/views/AdminOrderDetailV2View.vue` dan `frontend/src/utils/adminOrderHelpers.ts`.
- Jangan sentuh `src/` (backend) maupun file lain.

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
