# Brief Handoff: Rating via BottomSheet & Auto-Format Angka Total Ulasan (`AdminProductFormV2View.vue`)

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-19
- **Status:** `open`
- **Prioritas:** Tinggi (permintaan langsung user)

## Ruang Lingkup Perubahan (`frontend/src/views/AdminProductFormV2View.vue`)

1. **Rating Memakai Opsi BottomSheet (`vaul-vue`):**
   - Ganti input teks `Rating` (`#meta-rating`) menjadi tombol selector (`h-11 rounded-2xl bg-[#F7FAF8] border border-gray-200 px-3.5 flex items-center justify-between text-xs font-semibold`) yang membuka **BottomSheet Pilih Rating (`isRatingSheetOpen`)**.
   - Sediakan pilihan preset siap ketuk: `Kosongkan / Tidak Tampil`, `5.0`, `4.9`, `4.8`, `4.7`, `4.6`, `4.5`, serta opsi `Isi Sendiri (Custom)` bila admin ingin angka lain (mis. `4.85` / `4.95`).

2. **Total Ulasan Memakai Input Angka + Auto-Format (`14000000` → `14jt ulasan`):**
   - Ubah input `Total Ulasan` (`#meta-reviews`) agar menerima angka murni (`type="text"`, `inputmode="numeric"`, `tabular-nums`), mis. user mengetik `1400` atau `14000000` (dengan format ribuan `14.000.000` saat diketik, atau angka murni).
   - Buat helper `formatReviewCountLabel(rawDigits)`:
     - Kosong / `0` → `null` (tidak tampil di sisi user).
     - `< 1000` → `${n} ulasan` (contoh: `850` → `850 ulasan`).
     - `1000 – 999999` → format ribuan ringkas `rb` (contoh: `1400` → `1.4rb ulasan`, `2000` → `2rb ulasan`, `12500` → `12.5rb ulasan`).
     - `>= 1000000` → format jutaan ringkas `jt` (contoh: `14000000` → `14jt ulasan`, `1500000` → `1.5jt ulasan`).
   - Tampilkan preview hasil formatnya di dalam/bawah field (mis. pill halus `Tampil: 14jt ulasan`) dan simpan hasil formatnya ke `reviewCount` saat submit (serta saat load di mode edit, parse balik string seperti `'1.4rb ulasan'` / `'14jt ulasan'` / `'890 ulasan'` ke angka agar mudah diedit ulang!).

3. **Cek Keamanan Klik & Overlay BottomSheet:**
   - Pastikan seluruh `<DrawerRoot>` (`isCategorySheetOpen`, `isPrepTimeSheetOpen`, `isRatingSheetOpen`, `isVariantSheetOpen`, `isGroupSheetOpen`, `isDeleteSheetOpen`) tertutup (`false`) secara default dan tidak ada elemen overlay yang menghalangi tombol header/back saat sheet tertutup.

## Batasan
- Hanya ubah `frontend/src/views/AdminProductFormV2View.vue`.
- Jangan sentuh `src/` maupun file lain.

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
