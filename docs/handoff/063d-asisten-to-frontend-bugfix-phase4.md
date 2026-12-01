# Brief Handoff: Bug-Fix Fase 4 (Maks 2 Bug: #6 Validasi `visibleVariantIds` & #9 Normalisasi `loadV2Products` + Rating Koma)

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-19
- **Status:** `open`
- **Prioritas:** Tinggi (Fase 4 — hanya kerjakan 2 bug di bawah ini)

## Ruang Lingkup Perubahan

### Bug #6: Validasi & Sanitasi `visibleVariantIds` di `frontend/src/views/AdminProductFormV2View.vue`
- Di `openEditGroupSheet` (saat mengkloning grup untuk diedit): sanitasi `visibleVariantIds` terhadap daftar `variants.value` yang masih ada (buang orphan ID; bila hasilnya kosong padahal sebelumnya terbatas, set ke `null` agar UI selaras).
- Di `saveGroupDraft`: apabila `groupDraft.value.visibleVariantIds !== null` dan `sanitizedDraftVisibleIds.length === 0` (user memilih "Pilih Varian Tertentu" tapi meng-uncheck semua varian), **jangan** diam-diam mengubah ke `null`; tampilkan `toastStore.error('Pilih minimal 1 varian atau pilih "Semua Varian"')` dan batalkan penyimpanan sheet.

### Bug #9: Normalisasi Data Lama di `loadV2Products()` (`frontend/src/utils/v2CatalogStorage.ts`) & Rating Koma (`ProductDetailV2View.vue`)
- Di `loadV2Products()` (`frontend/src/utils/v2CatalogStorage.ts`): tambahkan fungsi normalisasi ringan pada setiap produk yang dibaca dari `localStorage`:
  - Pastikan `name` & `slug` berupa string aman.
  - Pastikan `price` berupa number non-negatif valid (`Math.round(Number(p.price) || 0)`).
  - Pastikan `variants` dan `addonGroups` selalu array, tiap varian/opsi punya `name: String(x.name || '')`, serta tiap grup punya `visibleVariantIds` valid (`Array.isArray(g.visibleVariantIds) ? g.visibleVariantIds : null`) dan `displayType` valid.
  - Pastikan `rating` (bila string dengan koma seperti `'4,8'`) dinormalisasi komanya menjadi `'.'`.
- Di `ProductDetailV2View.vue` (baris ~484–492): pastikan pengecekan rating `Number(String(currentProduct.rating).replace(',', '.')) > 0` aman bila ada rating berkoma.

## Batasan
- **HANYA kerjakan Bug #6 dan Bug #9** pada `AdminProductFormV2View.vue`, `v2CatalogStorage.ts`, dan `ProductDetailV2View.vue`.
- Jangan sentuh `MenuV2View.vue` (Bug #7 & #8 adalah Fase 5) maupun `src/`.

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
