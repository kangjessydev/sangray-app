# Brief Handoff: Bug-Fix Fase 5 (Terakhir — Bug #7 & Bug #8 di `MenuV2View.vue`)

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-19
- **Status:** `open`
- **Prioritas:** Tinggi (Fase 5 / Terakhir — hanya kerjakan 2 bug di bawah ini pada `MenuV2View.vue`)

## Ruang Lingkup Perubahan (`frontend/src/views/MenuV2View.vue`)

### Bug #7: Chip Filter Varian Custom Gagal Cocok Jika Nama Punya Spasi
- Pada `productHasAvailableVariantOrOption` (baris ~123–143):
  - Gunakan `(v.name || '').trim().toLowerCase()` dan `(o.name || '').trim().toLowerCase()` saat memanggil `matcher(...)`, agar selaras dengan `targetName` di `dynamicTaxonomyChips` yang sudah memakai `.trim()`.

### Bug #8: Produk `Habis` (`isAvailable === false`) Tetap Memunculkan Chip Taksonomi
- Pada `productHasAvailableVariantOrOption` (dan/atau `dynamicTaxonomyChips`):
  - Lewati produk apabila `product.isAvailable === false` (`if (product.isAvailable === false) return false;`), sehingga chip taksonomi tidak memunculkan filter yang seluruh produknya sedang habis.

## Batasan
- **HANYA ubah `frontend/src/views/MenuV2View.vue`** untuk Bug #7 dan Bug #8.
- Jangan sentuh file lain maupun `src/`.

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
