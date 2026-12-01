# Brief Handoff: Design-Sync Fase 1 — Samakan Gaya Form Utama Admin dengan User V2 (`AdminProductFormV2View.vue`)

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-19
- **Status:** `open`
- **Prioritas:** Tinggi (Fase 1 dari 2 fase penyelarasan gaya UI User V2 -> Form Admin V2)

## Ruang Lingkup Perubahan (`frontend/src/views/AdminProductFormV2View.vue`)

### 1. Kategori Memakai Wrapping Chip Flow (Persis `Kategori Menu` User V2)
- Ganti tombol selector dropdown-style Kategori pada Kartu 1 (dan/atau hilangkan kebutuhan membuka sheet hanya untuk memilih 5 kategori) menjadi **Wrapping Chip Flow** (`flex flex-wrap gap-2`):
  - Tidak terpilih: `rounded-full bg-[#E5ECE7] text-gray-800 px-3.5 py-2 text-xs font-bold hover:bg-[#DCE6DF]`
  - Terpilih: `rounded-full bg-[#0F3822] text-white px-3.5 py-2 text-xs font-bold inline-flex items-center gap-1.5` dengan ikon `<Check class="h-3.5 w-3.5" />` di kiri.
- Terapkan gaya chip `#E5ECE7` yang sama untuk **Preset Nutrisi** di bawah input Nutrisi.

### 2. Custom Range Slider Rating (Persis `Rentang Harga` User V2)
- Perbarui `<input type="range" min="0" max="5" step="0.1" />` pada Kartu 3 (**Rating**) agar tampil identik dengan slider **`Rentang Harga`** di `Filter & Preferensi Menu` User V2:
  - Track progres dinamis: warna `#0F3822` di sebelah kiri thumb (`(ratingNumber / 5) * 100%`) dan `#E5ECE7` di sebelah kanan thumb (`linear-gradient(to right, #0F3822 0%, #0F3822 X%, #E5ECE7 X%, #E5ECE7 100%)`), tinggi `h-1.5 rounded-full`.
  - Thumb bulat solid `#0F3822` (`w-5 h-5 rounded-full bg-[#0F3822] shadow-sm cursor-pointer`) untuk `-webkit-slider-thumb` dan `-moz-range-thumb` di `<style scoped>`.

### 3. Seragamkan Hierarki 3 Jenis Tombol (Primary, Secondary, Outline)
- **Primary:** `rounded-full bg-[#0F3822] text-white font-bold` (CTA utama `Simpan Menu`, konfirmasi).
- **Secondary:** `rounded-full bg-[#E5ECE7] text-[#0F3822] hover:bg-[#DCE6DF] font-bold` (gunakan pada tombol aksi tambah sekunder seperti `+ Tambah Varian`, `+ Tambah Grup Opsi`, `+ Tambah Opsi`, dan tombol preset).
- **Outline:** `rounded-full bg-white border border-gray-200 text-gray-800 hover:bg-gray-50 font-bold` (untuk aksi netral/batal/sekunder).

## Batasan
- Hanya ubah `frontend/src/views/AdminProductFormV2View.vue`.
- BottomSheet `Segmented Control` & `Radio Card` akan dikerjakan pada **Fase 2** (`064b`).
- Jangan sentuh `src/` maupun file lain.

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
