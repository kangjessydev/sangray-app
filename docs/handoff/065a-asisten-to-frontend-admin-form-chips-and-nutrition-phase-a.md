# Brief Handoff: Fase A — Urutan Kartu 1, 4 BottomSheet Wrapping Chip, & Preset Nutrisi Smooth (`AdminProductFormV2View.vue`)

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-19
- **Status:** `open`
- **Prioritas:** Tinggi (Fase A — hanya kerjakan bagian ini; Rating Bintang Klik & Slider Jarum dikerjakan pada Fase B)

## Ruang Lingkup Perubahan (`frontend/src/views/AdminProductFormV2View.vue`)

1. **Perbarui Urutan Field di Kartu 1:**
   - Urutkan dari atas ke bawah menjadi:
     1. **Foto Produk** (Media Uploader WebP + toggle URL)
     2. **Nama Menu**
     3. **Slug URL** (pindahkan ke tepat di bawah Nama Menu, dan hapus Kartu 5 Slug di bagian paling bawah form)
     4. **Kategori** (tombol selector `h-11 rounded-2xl bg-[#F7FAF8]` yang membuka BottomSheet `isCategorySheetOpen`)
     5. **Badge Sorotan** (tombol selector membuka `isBadgeSheetOpen`) + switch `Tandai sebagai Best Seller`
     6. **Tag Singkat** (tombol selector membuka `isTagSheetOpen`)
     7. **Nutrisi / Komposisi Bahan** + toggle teks kecil & pembungkus preset smooth
     8. **Deskripsi** (`rows="4"`)

2. **4 BottomSheet Memakai Wrapping Chip Flow (Persis `Kategori Menu` di Filter User):**
   - Terapkan pada **`isCategorySheetOpen` (Kategori)**, **`isBadgeSheetOpen` (Badge Sorotan)**, **`isTagSheetOpen` (Tag Singkat)**, dan **`isPrepTimeSheetOpen` (Estimasi Waktu Saji)**:
     - Ubah daftar Radio Card 1-kolom di dalam keempat BottomSheet tersebut menjadi **Wrapping Chip Flow** (`flex flex-wrap gap-2`):
       - Nonaktif: `h-9 px-3.5 rounded-full bg-[#E5ECE7] text-gray-800 text-xs font-semibold hover:bg-[#DCE4DE] transition cursor-pointer`
       - Aktif: `h-9 px-3.5 rounded-full bg-[#0F3822] text-white text-xs font-semibold shadow-xs inline-flex items-center gap-1.5 transition cursor-pointer` (dengan `<Check class="h-3.5 w-3.5 shrink-0" />` atau bersih)
     - Untuk `isBadgeSheetOpen`, `isTagSheetOpen`, dan `isPrepTimeSheetOpen`, tetap sertakan chip `Kosongkan / Tidak Tampil` serta chip `Isi Sendiri (Custom)` yang membuka input custom di bawahnya saat dipilih.

3. **Preset Nutrisi Tersembunyi Default + Pembungkus Smooth:**
   - Tambahkan state `isNutritionPresetsOpen = ref(false)`.
   - Di bawah field input **Nutrisi / Komposisi Bahan**, tampilkan tombol teks kecil (mis. `Pilih contoh isian nutrisi` / `Tutup contoh` dengan `<ChevronDown />` berputar `180deg`).
   - Bungkus daftar chip preset Nutrisi di dalam transisi smooth (`grid transition-[grid-template-rows,opacity] duration-200 ease-out`, `grid-rows-[0fr] opacity-0` ↔ `grid-rows-[1fr] opacity-100`) dan kotak pembungkus `rounded-2xl bg-[#F7FAF8] border border-gray-200/75 p-3 mt-2`.

## Batasan
- **HANYA ubah `frontend/src/views/AdminProductFormV2View.vue`** untuk Fase A di atas.
- Jangan sentuh Kartu Rating Bintang/Slider (itu Fase B), jangan sentuh `src/`, maupun file lain.

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
