# Laporan Peran Frontend: Halaman Pre-Order Batch V2 (`/v2/preorder`)

- **Tanggal:** 2026-11-15
- **Peran:** `role-frontend`
- **Status:** Selesai & Terverifikasi Build

## 1. Ringkasan Pekerjaan

Membuat halaman **Pre-Order Batch V2 (`/v2/preorder`)** menggunakan desain sistem V2 tanpa Stitch, dengan seluruh logika API dan aturan segregasi keranjang PO yang sama seperti V1.

## 2. Perubahan yang Dilakukan

1. **`frontend/src/views/PreorderV2View.vue`** *(Baru)*
   - Header sub-navigasi sticky (`Kembali | Pre-Order Batch`).
   - Kartu hero Batch PO Aktif (`#0F3822`) menampilkan status buka/tutup, batas tutup order, dan jadwal pengantaran/ambil.
   - Catatan pemisahan keranjang PO vs reguler + daftar produk PO dari `/preorder/active-batch` dan `/catalog?availableOnly=true`.
   - BottomSheet (`vaul-vue`) kustomisasi varian, add-on groups, catatan, dan kuantitas, serta BottomSheet konfirmasi segregasi keranjang (`cartStore.canAddItem()`).
   - `V2FloatingCartBar` mengarah ke `/v2/checkout`.

2. **`frontend/src/router/index.ts`**
   - Mendaftarkan rute `/v2/preorder` (`preorder-v2`).

3. **`CHANGELOG.md`**
   - Mencatat penambahan `/v2/preorder` di `[Unreleased] -> ### Ditambahkan`.

## 3. Verifikasi & Bukti

- **Command:** `npm --prefix frontend run build` (`vue-tsc -b && vite build`)
- **Hasil (`task-8341`):**
  - Exit code: `0`
  - `✓ 2318 modules transformed.`
  - `✓ built in 14.97s`
  - `dist/assets/PreorderV2View-CWJ0t1AE.js` (`15.72 kB`).
