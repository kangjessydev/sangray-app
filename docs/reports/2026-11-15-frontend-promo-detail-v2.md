# Laporan Implementasi Halaman Detail Promo V2 (`/v2/promo/:slug`)

- **Tanggal:** 2026-11-15
- **Peran:** `role-frontend`
- **Status:** Selesai & Terverifikasi Build

## Ringkasan Perubahan

1. **Halaman Baru `PromoDetailV2View.vue`** ([PromoDetailV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/PromoDetailV2View.vue))
   - Header sub-navigasi sticky V2 (`← Kembali | Detail Promo`).
   - Pengambilan data kampanye promo dari endpoint `GET /banners/${slug.value}` dengan skeleton loading dan fallback error ke `/v2/promo`.
   - Hero banner (`#0F3822` + gradient overlay) menampilkan `imageUrl`, `ctaText`, `title`, dan `subtitle`.
   - Kartu deskripsi kampanye (`banner.content`).
   - Kartu voucher bertipe dashed amber (`banner.promotions`) dengan tombol `Salin` / `Tersalin` (`copyVoucherCode`).
   - Daftar produk promo (`banner.products`) menggunakan `prod.imagePath`, lengkap dengan BottomSheet `vaul-vue` untuk kustomisasi varian, addon, catatan, dan jumlah (`openCustomizeModal`), serta BottomSheet konfirmasi segregasi keranjang (`cartStore.canAddItem()`).
   - Integrasi `V2FloatingCartBar` yang mengarahkan `@checkout` ke `/v2/checkout`.

2. **Registrasi Rute** ([index.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/router/index.ts))
   - Menambahkan rute `/v2/promo/:slug` (`name: 'promo-detail-v2'`) tepat setelah `/v2/promo`.

3. **Pembaruan Changelog** ([CHANGELOG.md](file:///home/kangjessy/Documents/projects/sangray-app/CHANGELOG.md))
   - Menambahkan entri pada bagian `[Unreleased]` -> `### Ditambahkan`.

## Verifikasi

- Perintah: `npm --prefix frontend run build` (`vue-tsc -b && vite build`)
- Hasil: `Command exited with code 0`, `✓ 2320 modules transformed.`, `✓ built in 15.96s`
- Chunk output: `dist/assets/PromoDetailV2View-CjlCcRBI.js` (`15.71 kB │ gzip: 5.34 kB`)
