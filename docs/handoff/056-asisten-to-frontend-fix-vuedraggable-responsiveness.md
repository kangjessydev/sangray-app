# Brief Handoff: Perbaiki Sensitivitas & Kelancaran Drag-and-Drop di `AdminMenuV2View.vue`

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-19
- **Status:** `open`
- **Prioritas:** Tinggi (perbaikan langsung keluhan user saat drag di laptop / DevTools mobile)

## Akar Masalah yang Ditemukan (`AdminMenuV2View.vue` baris 335–349)
1. Saat menguji di laptop memakai Chrome DevTools mode HP, browser mengirim event sentuh (`touch`). Dengan `:delay="200"` dan `:touch-start-threshold="5"`, gerakan pointer sekecil 6px selama 200ms membatalkan drag.
2. Pada `<article>` terdapat `transition-[transform,box-shadow] duration-150` yang bentrok dengan kalkulasi `transform` milik SortableJS saat drag berlangsung.
3. Mode native HTML5 drag default sering terasa kaku di beberapa browser desktop; `:force-fallback="true"` di SortableJS membuat drag jauh lebih konsisten dan responsif di desktop maupun mobile.

## Ruang Lingkup Perubahan (`frontend/src/views/AdminMenuV2View.vue`)
1. Pada `<VueDraggable>` (baris 335–344):
   - Tambahkan `:force-fallback="true"` dan `:fallback-on-body="true"` serta `:fallback-tolerance="4"`.
   - Ringankan threshold sentuh agar tidak mudah batal saat dipakai di laptop/DevTools maupun HP: `:delay="120"`, `:delay-on-touch-only="true"`, `:touch-start-threshold="12"`.
   - Tambahkan `fallback-class="shadow-xl ring-2 ring-[#0F3822] scale-[1.02]"` agar kartu yang sedang diseret terlihat jelas melayang mengikuti kursor/jari.
2. Pada `<article>` di dalam `<VueDraggable>` (baris 345–349):
   - Hapus `transition-[transform,box-shadow] duration-150` dan `scale-[1.01]` dari `chosen-class` agar tidak bentrok dengan `transform` SortableJS.
   - Pastikan `draggable="false"` pada `<img>` (bila masih ada) serta `select-none cursor-grab active:cursor-grabbing`.

## Batasan
- Hanya ubah `frontend/src/views/AdminMenuV2View.vue`.
- Jangan sentuh `src/` maupun file lain.

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
