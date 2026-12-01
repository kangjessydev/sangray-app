# Laporan Pengerjaan — Tahap D3: Beranda, Menu, Detail Produk, & Pre-Order Dinamis + Bugfix Audit A1

- **Tanggal:** 2026-11-21
- **Peran:** `role-frontend`
- **Referensi Handoff:** [089-asisten-to-frontend-stage-d3-home-menu-detail-preorder.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/089-asisten-to-frontend-stage-d3-home-menu-detail-preorder.md)
- **Standar Acuan:** Vercel Web Interface Guidelines v1.0 (`.agents/references/anti-ai-slop-ui.md`), `docs/conventions.md`, `docs/glossary.md`

---

## Ringkasan Perubahan

| Berkas | Baris Akhir | Ringkasan Perubahan |
|---|---|---|
| [v2CatalogStorage.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/utils/v2CatalogStorage.ts) | 1.014 | Tambah helper favorit lokal tunggal (`V2_FAVORITES_STORAGE_KEY = 'sangray_v2_favorite_products'`, `V2_FAVORITES_UPDATED_EVENT`, `loadV2FavoriteProductSlugs`, `saveV2FavoriteProductSlugs`, `isV2ProductFavorite`, `toggleV2ProductFavorite`) dengan `try/catch` aman. |
| [HomeV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/HomeV2View.vue) | 985 | Hapus kartu member palsu (`Rian Ramadhan` / `1.250 Poin` / `Gold Member` / dead button), duplikasi banner `Spesial Pekan Ini`, voucher hardcode, & 4 produk hardcode; tambah Search Bar cepat (`/menu?q=...`), kartu lokasi guest aktif (`V2AddressMapSheet` lazy-loaded), Voucher Tersedia dinamis (`v2PromoStorage.ts` + `<V2VoucherDetailSheet>`), Katalog Menu & Pilihan Terlaris/Menu Hemat dinamis (`v2CatalogStorage.ts`), validasi `canAddItem()` + `<V2BottomSheet>` segregasi, dan kartu Pre-Order dinamis. |
| [MenuV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/MenuV2View.vue) | 1.059 | Hapus kupon palsu `SANGRAYRASA` → ganti strip promo dinamis dari `v2PromoStorage.ts` + `<V2VoucherDetailSheet>`; tambah tombol pintasan `Jadwalin` → `/preorder` dekat `V2FulfillmentSwitcher`; tambah chip filter `Favorit` dari `sangray_v2_favorite_products`; dukung query `?q=` & `?search=1` (auto-fill & focus input); hapus referensi `'barista'` di `getBadgeBgClass()`. |
| [ProductDetailV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/ProductDetailV2View.vue) | 1.058 | Tutup kebocoran segregasi keranjang via `cartStore.canAddItem()` + `<V2BottomSheet>`; aktifkan `isFavorite` permanen di `localStorage` + toast; reset `quantity = 1`, `kitchenNotes = ''`, & muat ulang `isFavorite` di `initializeSelections()`; dukung unselect opsi pada grup opsional (`minSelections === 0 && maxSelections === 1`, termasuk tipe `radio` berbasis `<button role="radio">`); tambah guard `handleBack()`; seragamkan `'Catatan untuk Barista'` → `'Catatan untuk Dapur'`. |
| [PreorderV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/PreorderV2View.vue) | 865 | Hidupkan produk Pre-Order (`isPreorder: true`) dari `loadV2Products()`; ganti semua `BigInt(...)` mentah dengan `toSafeBigInt()` & `formatRupiah()`; validasi `minSelections` & `isAvailable` di modal; gunakan `prod.slug` konsisten sebagai `productId`; perbaiki `activeCartItemDetail` (`Pre-Order` vs `Menu Reguler`); migrasikan 2 drawer `vaul-vue` mentah ke `<V2BottomSheet>`; tambah guard `handleBack()`; seragamkan `'siap diseduh'` → `'siap disiapkan'`. |

---

## Bukti Verifikasi

### 1. Build & Type-Check (`vue-tsc -b && vite build`)
```text
$ cd frontend && npm run build
> sangray-cafe-pwa@0.1.0 build
> vue-tsc -b && vite build

✓ 2406 modules transformed.
dist/assets/PreorderV2View-6t5yheDC.js                                                  20.58 kB │ gzip:  6.80 kB
dist/assets/HomeV2View-BJ7FVxbu.js                                                      33.86 kB │ gzip: 10.43 kB
dist/assets/MenuV2View-Dx4Frhz1.js                                                      36.61 kB │ gzip: 10.65 kB
dist/assets/ProductDetailV2View-1_PPFmTu.js                                             46.30 kB │ gzip: 12.19 kB
dist/assets/V2AddressMapSheet.vue_vue_type_script_setup_true_lang-Dx-b_CJJ.js          162.53 kB │ gzip: 47.96 kB
dist/assets/index-DTTedXz7.js                                                          231.74 kB │ gzip: 80.57 kB
✓ built in 14.99s
Exit code: 0
```
*(Catatan performa: `V2AddressMapSheet` di-load secara asinkron via `defineAsyncComponent` di `HomeV2View.vue`, sehingga bundle `leaflet` tetap terpisah di chunk `V2AddressMapSheet` dan tidak membebani initial load Beranda.)*

### 2. Grep Istilah Terlarang & Data Mock
```text
$ grep -nE "Rian Ramadhan|1\.250 Poin|Gold Member|SANGRAYRASA|Rekomendasi Barista|Catatan untuk Barista|siap diseduh|barista|Diracik" \
  frontend/src/views/HomeV2View.vue \
  frontend/src/views/MenuV2View.vue \
  frontend/src/views/ProductDetailV2View.vue \
  frontend/src/views/PreorderV2View.vue || echo "ZERO_MATCHES"
ZERO_MATCHES
```

---

## Checklist SOP & Standar Produksi

- [x] **Bebas Mocking Liar:** Seluruh data produk, kategori, promo, favorit, dan alamat guest dibaca secara dinamis dari `v2CatalogStorage.ts`, `v2PromoStorage.ts`, `useLocationStore`, dan `useGuestProfileStore`.
- [x] **Segregasi Keranjang (PO vs Reguler):** Validasi `cartStore.canAddItem()` terpasang di `HomeV2View.vue`, `MenuV2View.vue`, `ProductDetailV2View.vue`, dan `PreorderV2View.vue` dengan konfirmasi `<V2BottomSheet>`.
- [x] **Semantik & A11y:** Tombol menggunakan `<button type="button">` dengan `:focus-visible`, radio opsional memakai `role="radiogroup"` & `role="radio"` + `:aria-checked`, angka harga/kuantitas memakai `tabular-nums`, dan gambar memiliki dimensi/aspect-ratio eksplisit.
- [x] **Standar Bottom Sheet:** Seluruh sheet baru & hasil migrasi di `PreorderV2View.vue` memakai `<V2BottomSheet>` (0 import `vaul-vue` mentah baru).
- [x] **Disiplin Jejak Perubahan:** [CHANGELOG.md](file:///home/kangjessy/Documents/projects/sangray-app/CHANGELOG.md) telah diperbarui di bagian `[Unreleased]` (`Dihapus & Alasan` dan `Diubah`).

---

## Log Penyimpangan
- Tidak ada penyimpangan dari ruang lingkup Handoff 089. Sebagai penyempurnaan minor yang selaras dengan konvensi proyek, kedua drawer `vaul-vue` mentah di `PreorderV2View.vue` sekalian dimigrasikan ke `<V2BottomSheet>` dan rute navigasi internal di 4 view diseragamkan ke rute bersih (`/menu`, `/promo`, `/preorder`, `/checkout`, `/akun`).
