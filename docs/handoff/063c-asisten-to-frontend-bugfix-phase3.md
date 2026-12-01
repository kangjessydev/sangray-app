# Brief Handoff: Bug-Fix Fase 3 (Maks 2 Bug: #4 Bersihkan Opsi Habis & #10 Hapus Panggilan Ganda `initializeSelections`)

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-19
- **Status:** `open`
- **Prioritas:** Tinggi (Fase 3 — hanya kerjakan 2 bug di bawah ini pada `ProductDetailV2View.vue`)

## Ruang Lingkup Perubahan (`frontend/src/views/ProductDetailV2View.vue`)

### Bug #4: Opsi Addon yang Sudah `Habis` (`isAvailable === false`) Masih Tertinggal di `selectedAddonIds`, Harga, & Keranjang
- Pada `watch(selectedVariantId, ...)` (baris ~180–198):
  - Filter `nextMap[group.id]` untuk membuang ID opsi yang tidak ada di `availOptionIds` (sudah `isAvailable === false`) terlebih dahulu, baru cek bila kurang/kosong pada grup wajib (`minSelections >= 1`) untuk auto-select opsi tersedia.
- Pada `addonsTotalNumber` (baris ~289) dan `handleAddToCart` (baris ~354):
  - Tambahkan guard `opt.isAvailable !== false` saat menghitung harga addon maupun memetakan `selectedAddons` yang masuk ke `cartStore`.

### Bug #10: Pemanggilan Ganda `initializeSelections` Saat Mount
- Pada `ProductDetailV2View.vue` (baris ~172–178 & ~200–204):
  - Hilangkan pemanggilan ganda `initializeSelections` saat mount (cukup biarkan `watch(() => currentProduct.value?.id, ..., { immediate: true })` atau `onMounted` setelah `refreshCatalogFromStorage()`, tanpa memanggil dua kali secara redundan). Pastikan mode tambah baru maupun mode edit keranjang (`editCartItemId`) tetap terinisialisasi dengan benar.

## Batasan
- **HANYA ubah `frontend/src/views/ProductDetailV2View.vue`** untuk Bug #4 dan Bug #10.
- Jangan sentuh bug #6, #7, #8, #9, maupun `src/`.

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
