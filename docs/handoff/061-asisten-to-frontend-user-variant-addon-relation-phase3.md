# Brief Handoff: Fase 3 — Implementasi Relasi Varian ↔ Grup Addon & Guard Rating di User V2 (`ProductDetailV2View.vue` & `MenuV2View.vue`)

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-19
- **Status:** `open`
- **Prioritas:** Tinggi (Fase 3 / Terakhir dari 3 fase yang disetujui user)

## Ruang Lingkup Perubahan

### 1. `frontend/src/views/ProductDetailV2View.vue`
- **Filter `activeAddonGroups` berdasarkan `selectedVariantId` (`visibleVariantIds`):**
  - Jika `(currentProduct.value.variants || []).length === 0`, abaikan `visibleVariantIds` (tampilkan semua grup aktif).
  - Jika `g.visibleVariantIds && g.visibleVariantIds.length > 0`, grup hanya termasuk `activeAddonGroups` apabila `selectedVariantId.value` ada di dalam `g.visibleVariantIds`.
  - Pastikan `missingRequiredGroups`, `addonsTotalNumber`, dan `handleAddToCart` memakai `activeAddonGroups` yang sudah terfilter ini, sehingga grup tersembunyi (mis. `Tingkat Es Batu` saat memilih `Hot`) tidak ikut dihitung ke harga, tidak masuk keranjang, dan tidak memblokir validasi wajib.
- **Auto-pilih opsi wajib saat berpindah varian (`watch(selectedVariantId, ...)`):**
  - Ketika user berpindah varian (mis. `Hot` → `Iced`) dan muncul grup wajib (`minSelections >= 1`) yang belum memiliki pilihan tersedia di `selectedAddonIds`, otomatis pilih opsi pertama yang `isAvailable !== false`.
- **Guard Rating `> 0`:**
  - Pada `v-if` badge rating, gunakan `currentProduct.rating && Number(currentProduct.rating) > 0` agar nilai `'0'` / `'0.0'` tidak pernah tampil.

### 2. `frontend/src/views/MenuV2View.vue`
- **Filter Taksonomi (`productHasAvailableVariantOrOption`):**
  - Bila sebuah grup addon memiliki `g.visibleVariantIds && g.visibleVariantIds.length > 0 && (product.variants || []).length > 0`, pastikan minimal ada 1 varian yang cocok di `product.variants` dengan `v.isAvailable !== false` sebelum opsi di grup tersebut dihitung cocok untuk filter taksonomi (mis. bila varian `Iced` habis/tidak tersedia, produk tidak lagi lolos filter `Less Ice`).

## Batasan
- Hanya ubah `frontend/src/views/ProductDetailV2View.vue` dan `frontend/src/views/MenuV2View.vue`.
- Jangan sentuh `src/`, `AdminProductFormV2View.vue`, maupun `v2CatalogStorage.ts`.

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
