# Brief Handoff: Fase B — Rating Bintang Klik & Slider Jarum Skala `0–5` + Koma (`AdminProductFormV2View.vue`)

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-19
- **Status:** `open`
- **Prioritas:** Tinggi (Fase B / Terakhir dari permintaan user)

## Ruang Lingkup Perubahan (`frontend/src/views/AdminProductFormV2View.vue`)

1. **5 Bintang Rating Dapat Diketuk Langsung:**
   - Ubah masing-masing dari 5 bintang proporsional pada Kartu 3 (**Rating & Ulasan**) menjadi `<button type="button">` interaktif (`hover:scale-110 transition-transform cursor-pointer`, `aria-label="Atur rating X bintang"`).
   - Mengetuk bintang ke-`N` (`1..5`) langsung menyetel `ratingValue` ke `N` (`1.0`, `2.0`, `3.0`, `4.0`, `5.0`). Pertahankan tombol kecil `Reset` / `0.0` untuk menyembunyikan rating (`null`).

2. **Jarum Skala (`Ruler Ticks`) di Bawah Slider Rating `0.0–5.0`:**
   - Tepat di bawah `<input id="meta-rating-slider" type="range" min="0" max="5" step="0.1" />`, tambahkan deretan **51 titik jarum skala (`tick = 0..50`)** di dalam wadah `px-[10px]` (setengah lebar thumb slider `20px`) menggunakan `flex items-start justify-between select-none pointer-events-none` agar pusat thumb slider sejajar presisi dengan tiap jarum:
     - **Bilangan bulat (`tick % 10 === 0` → `0, 1, 2, 3, 4, 5`):** jarum besar (`w-[1.5px] h-3`) + angka label `0, 1, 2, 3, 4, 5` (`text-[10px] font-bold tabular-nums`) tepat di bawahnya.
     - **Setengah (`tick % 5 === 0 && tick % 10 !== 0` → `0.5, 1.5, ..., 4.5`):** jarum sedang (`w-px h-2`).
     - **Titik koma lainnya (`0.1`):** jarum kecil (`w-px h-1`).
   - Beri warna aksen `#0F3822` (atau `#0F3822/70` untuk jarum kecil) bila `tick / 10 <= ratingValue`, dan `bg-gray-300`/`bg-gray-400` untuk sisa skala di sebelah kanan thumb.

## Batasan
- Hanya ubah `frontend/src/views/AdminProductFormV2View.vue`.
- Jangan sentuh `src/` maupun file lain.

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
