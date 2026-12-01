# Brief Handoff: Hapus Tombol Panah `↑`/`↓` di Mode Atur Urutan (Fokus Drag-and-Drop Bersih)

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-19
- **Status:** `open`
- **Prioritas:** Tinggi (perbaikan visual langsung dari screenshot user)

## Latar Belakang
Pada mode Atur Urutan di `AdminMenuV2View.vue`, dua tombol panah `↑` dan `↓` di sebelah kanan membuat ruang kartu sempit (nama produk, kategori `Signa...`, dan `Rp 22.000` terpotong/wrap) padahal kartu sudah mendukung drag-and-drop (`delay: 200`, `delay-on-touch-only: true`).

## Ruang Lingkup Perubahan (`frontend/src/views/AdminMenuV2View.vue`)
1. **Hapus tombol panah `↑` / `↓` (`ArrowUp` / `ArrowDown`)** dan fungsi `moveReorderItem` dari kartu mode Atur Urutan agar ruang teks nama menu, kategori, dan harga (`whitespace-nowrap`) lega dan tidak terpotong.
2. **Pastikan pengalaman "tahan sebentar di kotak lalu geser" mulus di HP & Laptop:**
   - Pastikan seluruh area kartu di `<VueDraggable>` memiliki `select-none cursor-grab active:cursor-grabbing` (tidak ada `handle` yang membatasi hanya di ikon grip, sehingga menahan di bagian mana saja pada kotak kartu langsung bisa menggeser).
   - Pertahankan `:delay="200"`, `:delay-on-touch-only="true"`, `:touch-start-threshold="5"`, `:animation="180"`, dan `chosen-class` yang jelas saat kartu diangkat (mis. bayangan & border `#0F3822/40`).

## Batasan
- Hanya ubah `frontend/src/views/AdminMenuV2View.vue`.
- Jangan sentuh `src/` maupun file lain.

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
