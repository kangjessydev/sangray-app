# Brief Handoff: Perbaiki 10 Bug Hasil Audit Bug-Hunt pada Katalog, Form Admin, Detail Produk, & Menu User

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-19
- **Status:** `open`
- **Prioritas:** Tinggi (seluruh 10 temuan bug nyata dari `role-inspektur`)

## Ruang Lingkup Perbaikan (4 File)

### 1. `frontend/src/utils/v2CatalogStorage.ts`
- **Normalisasi data lama pada `loadV2Products()`:**
  - Pastikan setiap produk yang dibaca dari `localStorage` ter-normalisasi aman: `price` angka valid, `variants` & `addonGroups` selalu array, tiap varian/opsi punya `name` string (non-null), tiap grup addon punya `visibleVariantIds` valid (`Array.isArray(g.visibleVariantIds) ? g.visibleVariantIds : null`), `displayType` valid, dan `rating` aman (konversi `,` ke `.` bila ada).
- **Presisi `reviewCountNumber`:**
  - Tambahkan field opsional `reviewCountNumber?: number | null` pada `V2CatalogProduct` (selain `reviewCount?: string | null` untuk tampilan) agar angka mentah seperti `1499` atau `1499999` tidak hilang presisi saat diedit ulang.

### 2. `frontend/src/views/AdminProductFormV2View.vue`
- **Presisi `reviewCountNumber`:**
  - Saat load mode Edit: prioritaskan `existing.reviewCountNumber` bila tersedia (fallback `parseReviewCountLabelToDigits(existing.reviewCount)`).
  - Saat `handleSubmit`: simpan `reviewCountNumber: parsedReviewDigits` bersama `reviewCount: formattedReviewCountLabel.value`.
- **Reset state nested drawer (`isOptionBadgeSheetOpen` & `editingOptionBadgeIndex`):**
  - Tambahkan `watch(isGroupSheetOpen, (open) => { if (!open) { isOptionBadgeSheetOpen.value = false; editingOptionBadgeIndex.value = null; } })` dan `watch(isOptionBadgeSheetOpen, (open) => { if (!open) editingOptionBadgeIndex.value = null; })`.
- **Validasi & sanitasi `visibleVariantIds` pada `openEditGroupSheet` & `saveGroupDraft`:**
  - Di `openEditGroupSheet`: sanitasi `visibleVariantIds` terhadap `variants.value` yang aktif (bila ada ID orphan dari data lama, buang; jika jadi kosong padahal sebelumnya terbatas, set `null`).
  - Di `saveGroupDraft`: apabila `groupDraft.value.visibleVariantIds !== null` dan `sanitizedDraftVisibleIds.length === 0`, jangan diam-diam mengubah ke `null` — tampilkan `toastStore.error('Pilih minimal 1 varian atau pilih "Semua Varian"')` dan batalkan simpan.

### 3. `frontend/src/views/ProductDetailV2View.vue`
- **Validasi grup wajib saat opsi habis (`availCount < group.minSelections`):**
  - Pada `missingRequiredGroups`, jika `availCount < group.minSelections`, kembalikan `true` (grup wajib yang opsinya habis tidak boleh lolos ke keranjang) dan tampilkan keterangan jelas di UI/tombol bahwa opsi wajib sedang habis.
- **Konversi `BigInt` aman (`safeBigInt`):**
  - Tambahkan helper `toSafeBigInt(val: unknown): bigint => BigInt(Math.round(Number(val) || 0))` dan gunakan di `handleAddToCart` serta perhitungan harga agar tidak pernah melempar `RangeError`/`SyntaxError`.
- **Filter ID opsi habis di `watch(selectedVariantId)` & kalkulasi harga/keranjang:**
  - Pada `watch(selectedVariantId)`, buang ID di `nextMap[group.id]` yang tidak ada di `availOptionIds`, baru cek jika kurang/kosong untuk auto-select opsi default tersedia.
  - Tambahkan guard `opt.isAvailable !== false` di `addonsTotalNumber` dan `handleAddToCart`.
- **Rating koma & `initializeSelections` redundan:**
  - Pada pengecekan rating (`Number(String(currentProduct.rating).replace(',', '.')) > 0`), dukung koma desimal dengan aman.
  - Hilangkan pemanggilan ganda `initializeSelections` saat mount (`onMounted` cukup refresh bila perlu, atau biarkan `watch` memanggil sekali secara bersih).

### 4. `frontend/src/views/MenuV2View.vue`
- **Konversi `BigInt` aman:** gunakan `BigInt(Math.round(Number(...) || 0))` saat `quickAddToCart`.
- **Trim & Null-safe di `productHasAvailableVariantOrOption`:** gunakan `(v.name || '').trim().toLowerCase()` dan `(o.name || '').trim().toLowerCase()` agar cocok dengan target chip.
- **Sembunyikan chip dari produk habis:** pada `dynamicTaxonomyChips` / `productHasAvailableVariantOrOption`, lewati produk yang `product.isAvailable === false` sehingga chip taksonomi hanya muncul untuk opsi yang benar-benar bisa dipesan.

## Batasan
- Hanya ubah 4 file di atas.
- Jangan sentuh `src/` (backend).

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
