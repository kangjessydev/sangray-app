# Laporan Pengerjaan — role-frontend: Tahap D2B Customer Promo, Voucher Detail Sheet, Banner Dinamis, & Bridge Checkout

- **Tanggal:** 2026-11-21
- **Peran:** `role-frontend`
- **Handoff Acuan:** [088b-asisten-to-frontend-stage-d2b-customer-promo-voucher-detail.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/088b-asisten-to-frontend-stage-d2b-customer-promo-voucher-detail.md)
- **Status:** Selesai & Terverifikasi (`vue-tsc -b && vite build` exit code `0`)

---

## 1. Ringkasan Perubahan

Seluruh halaman dan komponen Promo/Banner di sisi Customer telah dihubungkan 100% secara dinamis ke `v2PromoStorage.ts` dan `v2CatalogStorage.ts`, menghapus seluruh data mock kontradiktif serta dead code Loyalty, dan menyambungkan bridge voucher terpilih ke `CheckoutV2View.vue`.

| File | Aksi | Ringkasan Perubahan |
|---|---|---|
| [V2VoucherDetailSheet.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/V2VoucherDetailSheet.vue) | Baru | Bottom-sheet detail promo berbasis `<V2BottomSheet>` dengan header badge jenis promo & salin kode, baris masa berlaku, 3 accordion terstruktur (S&K auto-generate + `promo.terms`, Cara Pakai, Deskripsi), dan sticky CTA bawah (`Pakai Voucher`/`Lepas Voucher` atau `Belanja Sekarang`/`Lanjut ke Checkout`). |
| [PromoV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/PromoV2View.vue) | Refactor | 100% dinamis dari `v2PromoStorage.ts` & `v2CatalogStorage.ts`; hapus `SANGRAYRASA`, klaim palsu `NGOPIHEMAT` 40% & timer loop-reset, `comboItems` hardcode, serta dead code Loyalty (`Sangray Beans`); tambah filter pill (`Semua`, `Voucher`, `Diskon Bayar`, `Diskon Ongkir`, `Paket Kombo`), masa berlaku, badge stackable/eksklusif, integrasi `<V2VoucherDetailSheet>`, & validasi `cartStore.canAddItem()` pada kombo. |
| [V2HomeBannerCarousel.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/V2HomeBannerCarousel.vue) | Diubah | Membaca `getActiveV2HomeBanners()` secara reaktif (`sangray-v2-promos-updated`, `storage`, `focus`) dengan fallback aman saat daftar banner kosong (`v-if="slides.length > 0"`). |
| [PromoDetailV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/PromoDetailV2View.vue) | Diubah | Menghapus hard-error mode frontend-only; memuat kampanye via `findV2HomeBannerBySlug(slug)` + voucher terkait + daftar produk berdiskon/kombo dari `v2CatalogStorage.ts`; migrasi 2 drawer `vaul-vue` mentah ke `<V2BottomSheet>`; seragamkan `'catatan barista...'` → `'catatan dapur...'` dan `'transaksi'` → `'pesanan'`. |
| [CheckoutV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/CheckoutV2View.vue) | Diubah | Auto-apply `getSelectedCheckoutVoucherCode()` saat mount & event `sangray-v2-promos-updated`/`storage`; bersihkan `saveSelectedCheckoutVoucherCode(null)` saat voucher dilepas atau pesanan berhasil dibuat; filter daftar voucher aktif & exit-intent menggunakan `isPromoCurrentlyUsable()`. |
| [CHANGELOG.md](file:///home/kangjessy/Documents/projects/sangray-app/CHANGELOG.md) | Diubah | Mencatat penghapusan mock/dead code beserta alasannya di `Dihapus & Alasan`, penambahan `V2VoucherDetailSheet.vue` di `Ditambahkan`, dan perubahan 4 file di `Diubah`. |

---

## 2. Bukti Verifikasi

### A. Type-Check & Production Build (`cd frontend && npm run build`)
- **Hasil:** Exit code `0` (`vue-tsc -b && vite build`, built in `14.56s`).
- **Metrik Chunk Terkait:**
  - `dist/assets/V2VoucherDetailSheet.vue_vue_type_script_setup_true_lang-CCXH2kGl.js`: `15.92 kB` (gzip `5.22 kB`)
  - `dist/assets/PromoDetailV2View-BCUYDKJu.js`: `21.87 kB` (gzip `7.12 kB`)
  - `dist/assets/PromoV2View-BrhROVLY.js`: `24.33 kB` (gzip `8.08 kB`)
  - `dist/assets/CheckoutV2View-BrwDhoe_.js`: `62.90 kB` (gzip `16.72 kB`)
  - `dist/assets/index-DUAqODa2.js`: `229.74 kB` (gzip `79.71 kB`)

### B. Audit Bersih Mock, Dead Code, & Istilah
Perintah:
```bash
grep -rnE "SANGRAYRASA|Sangray Beans|catatan barista|vaul-vue|mode frontend-only" \
  frontend/src/components/v2/V2VoucherDetailSheet.vue \
  frontend/src/views/PromoV2View.vue \
  frontend/src/components/v2/V2HomeBannerCarousel.vue \
  frontend/src/views/PromoDetailV2View.vue
```
- **Hasil:** `CLEAN: 0 matches` (exit code `0`).

---

## 3. Checklist SOP & Standar Anti-AI-Slop
- [x] **Wrapper BottomSheet Standar:** Seluruh bottom sheet baru & hasil migrasi memakai `<V2BottomSheet>` (0 import `vaul-vue` mentah di file yang disentuh).
- [x] **Tipografi & Angka:** Seluruh nominal harga, potongan, minimal belanja, tanggal berlaku, dan jumlah promo memakai `tabular-nums`.
- [x] **Aksesibilitas & Semantik:** Tombol menggunakan `<button type="button">` dengan `aria-label` / `aria-expanded` / `focus-visible:ring-2`, target sentuh >= 40–44px, serta transisi spesifik tanpa `transition-all`.
- [x] **Data Nyata & Reaktivitas:** 100% tersambung ke `v2PromoStorage.ts` & `v2CatalogStorage.ts`, reaktif lintas tab (`storage`, `focus`) dan dalam tab yang sama (`sangray-v2-promos-updated`), lengkap dengan cleanup listener & timer di `onUnmounted()`.
- [x] **Segregasi Keranjang:** Add-to-cart pada `PromoV2View.vue` dan `PromoDetailV2View.vue` memvalidasi `cartStore.canAddItem()` sebelum menambahkan item.

---

## 4. Log Penyimpangan
Tidak ada penyimpangan dari ruang lingkup Handoff `088b`.
