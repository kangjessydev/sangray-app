# Brief Handoff: Perbaikan Style Input, Format Ribuan Harga, Hapus Badge Hemat, & Ganti Semua Dropdown ke BottomSheet (`AdminProductFormV2View.vue`)

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-19
- **Status:** `open`
- **Prioritas:** Tinggi (perbaikan langsung dari temuan audit `role-inspektur` dan screenshot user)

## Ruang Lingkup Perubahan (`frontend/src/views/AdminProductFormV2View.vue`)

1. **Hapus Badge `Hemat X%`:**
   - Hapus badge `Hemat X%` di header Kartu 2 (`#card-pricing-title`, baris ~1034–1039) beserta computed `discountPercent` bila tidak lagi dipakai.

2. **Hapus Semua `<input type="number">` & Format Pemisah Ribuan Harga (`22.000`):**
   - Ganti **seluruh 6 `<input type="number">`** (`#product-price`, `#product-original-price`, `#preorder-lead-days`, `#variant-draft-price`, `#group-draft-max`, `#opt-price-${opt.id}`) menjadi `type="text"` dengan `inputmode="numeric"` agar panah spinner `▲▼` hilang total.
   - Tambahkan formatter/parser ribuan Indonesia (`formatThousands(val)` / `parseDigits(str)`, mis. `22000` tampil sebagai `22.000`, `26000` tampil sebagai `26.000`; khusus `priceAdjustment` varian mendukung prefix `-` opsional bila negatif) pada 4 input harga (`Harga Jual`, `Harga Coret`, `Selisih Harga Varian`, `Harga Opsi Addon`).

3. **Seragamkan Font & Focus Style Seperti Searchbar V2:**
   - Seragamkan seluruh input teks & harga di form dan di BottomSheet ke `text-xs font-semibold text-gray-900` (tambahkan `tabular-nums` untuk angka/harga; hilangkan campuran `font-black`, `font-bold`, `font-semibold`, regular).
   - Seragamkan focus style seluruh input (termasuk `#group-draft-max`) ke gaya aktif V2: `focus:outline-none focus:bg-white focus:border-[#0F3822] focus:ring-2 focus:ring-[#0F3822]/15` (untuk input di dalam sub-kartu `#F7FAF8` yang sudah `bg-white`, tetap `focus:outline-none focus:border-[#0F3822] focus:ring-2 focus:ring-[#0F3822]/15`).

4. **Hapus Semua `<select>` Dropdown → Ganti BottomSheet `vaul-vue` / Pill Ikon:**
   - **Kategori (baris ~937–946):** ganti `<select>` dengan tombol selector `h-11 rounded-2xl bg-[#F7FAF8] border border-gray-200 px-3.5 flex items-center justify-between text-xs font-semibold` (dengan `ChevronDown`) yang membuka **BottomSheet Pilih Kategori (`vaul-vue`)**.
   - **Estimasi Waktu Saji (baris ~1081–1092):** ganti input teks dengan tombol selector yang membuka **BottomSheet Pilih Estimasi Waktu Saji (`vaul-vue`)** berisi opsi: `Kosongkan / Tidak Tampil`, `5–10 mnt`, `10–15 mnt`, `15–20 mnt`, `20–30 mnt`, dan opsi `Isi Sendiri (Custom)` bila user ingin mengetik nilai lain.
   - **Ikon Varian & Ikon Tab Opsi (baris ~1483 & ~1752):** ganti `<select>` dengan **baris pill ikon interaktif** (menampilkan langsung ikon Lucide + label ringkas: `Tanpa`, `Dingin`, `Panas`, `Kopi`, `Spesial`) sehingga mudah disentuh dan **0 `<select>` tersisa** di `AdminProductFormV2View.vue`.

## Batasan
- Hanya ubah `frontend/src/views/AdminProductFormV2View.vue`.
- Jangan sentuh `src/` maupun file lain.

## Verifikasi
- Pastikan `grep -n "<select\|type=\"number\"" frontend/src/views/AdminProductFormV2View.vue` tidak menghasilkan kecocokan apa pun.
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
