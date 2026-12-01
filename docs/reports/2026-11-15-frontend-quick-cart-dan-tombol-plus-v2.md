# Laporan Peran Frontend: Quick Cart Per-Item Edit/Hapus & Tombol `+` Pintar V2

- **Tanggal:** 2026-11-15
- **Peran:** `role-frontend`
- **Status:** Selesai & Terverifikasi Build

## 1. Ringkasan Pekerjaan

Menyelesaikan dua fase peningkatan alur keranjang V2:
1. **Fase 1:** Edit & hapus per baris item di `V2QuickCartDrawer.vue` serta koneksi nyata `useCartStore()` dan mode edit `?editCartItemId=...` di `ProductDetailV2View.vue`.
2. **Fase 2:** Aturan tombol `+` pintar di `HomeV2View.vue` dan `MenuV2View.vue` agar produk dengan varian/add-on membuka halaman detail produk terlebih dahulu, sedangkan produk tanpa opsi langsung masuk keranjang.

## 2. Perubahan yang Dilakukan

1. **`frontend/src/components/v2/V2QuickCartDrawer.vue`**
   - Menghapus tombol `Hapus` (kosongkan semua) di header.
   - Menambahkan tombol **`Ubah`** (menuju `/v2/produk/:slug?editCartItemId=...`) dan tombol **`Hapus`** per baris item (`cartStore.removeItem()`).
   - Menampilkan label *"Racikan standar"* jika belum ada varian/add-on/catatan.

2. **`frontend/src/views/ProductDetailV2View.vue`**
   - Menghubungkan `handleAddToCart()` ke `useCartStore()` (`addItem` dan `updateItem`).
   - Mendukung mode edit via query `?editCartItemId=...` dengan *pre-fill* tipe sajian, sugar level, ice level, milk choice, topping, catatan barista, dan kuantitas, serta mengubah teks CTA menjadi **`Simpan Perubahan`**.

3. **`frontend/src/views/HomeV2View.vue` & `frontend/src/views/MenuV2View.vue`**
   - Mengarahkan klik tombol `+` pada menu minuman bervarian/add-on ke `/v2/produk/:slug`.
   - Mempertahankan *quick add* 1-klik khusus untuk produk polos tanpa opsi (`pastry` / `Paket Kombo`).

## 3. Verifikasi & Bukti

- **Command:** `npm --prefix frontend run build` (`vue-tsc -b && vite build`)
- **Hasil (`task-8232`):**
  - Exit code: `0`
  - `✓ 2314 modules transformed.`
  - `✓ built in 14.13s`
  - `dist/assets/HomeV2View-BbLBBCXT.js` (`19.98 kB`), `dist/assets/MenuV2View-DFeMW2fO.js` (`29.52 kB`), `dist/assets/ProductDetailV2View-DcggW6WB.js` (`53.52 kB`).
