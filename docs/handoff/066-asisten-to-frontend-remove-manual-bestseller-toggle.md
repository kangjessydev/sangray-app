# Brief Handoff: Hapus Toggle Manual Best Seller & Preset `BEST SELLER` di Badge Sorotan (`AdminProductFormV2View.vue`)

- **Dari:** `role-asisten`
- **Kepada:** `role-frontend`
- **Tanggal:** 2026-11-19
- **Status:** `open`
- **Prioritas:** Normal (disetujui user sesuai keputusan bisnis: Best Seller otomatis dari query penjualan)

## Ruang Lingkup Perubahan (`frontend/src/views/AdminProductFormV2View.vue`)
1. **Hapus Toggle Manual `"Tandai sebagai Best Seller"`** dari Kartu 1 Form Produk.
   - Tetap pertahankan nilai `isBestSeller` yang sudah ada pada produk saat mode Edit (`existing.isBestSeller ?? false`) ketika memanggil `upsertV2Product`, agar filter *Terlaris* di `MenuV2View.vue` tetap berjalan di mode frontend-only sebelum backend/query penjualan aktif.
2. **Hapus opsi `BEST SELLER` dari preset `Badge Sorotan`** (`BADGE_PRESETS`), sisakan label promosi manual (*BARISTA PICK*, *WARM OVEN*, *FAVORIT*, *BARU*, serta `Kosongkan / Tidak Tampil` & `Isi Sendiri (Custom)`).

## Batasan
- Hanya ubah `frontend/src/views/AdminProductFormV2View.vue`.
- Jangan sentuh `src/` maupun file lain.

## Verifikasi
- Jalankan `npm --prefix frontend run build` (`vue-tsc -b && vite build`) dan pastikan exit code `0`.
