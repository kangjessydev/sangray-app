---
id: 088b-asisten-to-frontend-stage-d2b-customer-promo-voucher-detail
from: role-asisten
to: role-frontend
status: open
date: 2026-11-21
---

# Handoff 088b: Tahap D2B — Promo Dinamis, Bottom-Sheet Detail Voucher, & Banner Dinamis (Sisi Customer)

## Konteks
Tahap D2A (`088a`) telah memperluas `v2PromoStorage.ts` (`validUntil`, `terms`, `howToUse`, `saveSelectedCheckoutVoucherCode`/`getSelectedCheckoutVoucherCode`, dan `V2HomeBanner`) serta manajemennya di `AdminPromosV2View.vue`.
Pada Tahap D2B ini, kita sambungkan seluruh tampilan Promo, Detail Voucher, Banner Beranda, dan Checkout di sisi Customer agar 100% dinamis dari Admin (menghapus seluruh data mock/hardcode dan dead code Loyalty).

## Ruang Lingkup Tahap D2B

### 1. Buat `frontend/src/components/v2/V2VoucherDetailSheet.vue` (Baru, berbasis `<V2BottomSheet>`)
- Desain ala Gambar 3 GoFood dengan identitas Sangray V2 (`#0F3822` forest green, `tabular-nums`, A11y penuh):
  - Header visual/badge jenis promo (`Voucher`, `Diskon Bayar`, `Diskon Ongkir`) + judul promo + kode voucher (dengan tombol salin jika `kind === 'voucher'`).
  - Baris **Masa Berlaku** (`Berlaku hingga DD MMM YYYY` jika `validUntil` ada, atau `Berlaku setiap hari`).
  - 3 bagian terstruktur rapi (accordion atau kartu ringkas):
    1. **Syarat & Ketentuan:** Auto-generate poin dari rule `V2PromoRule` (`minSubtotal`, `maxDiscount`, `paymentMethods`, `deliveryTypes`, `isStackable`: *"Bisa digabung dengan promo otomatis"* vs *"Eksklusif, tidak dapat digabung"*) + `promo.terms` (jika diisi Admin).
    2. **Cara Pakai:** Tampilkan `promo.howToUse` jika diisi Admin, atau template default yang akurat sesuai `kind` (`voucher` vs otomatis saat checkout).
    3. **Deskripsi Promo:** Tampilkan `promo.description`.
  - **Sticky CTA Bawah:**
    - Untuk `kind === 'voucher'`: tombol **Pakai Voucher** (menyimpan via `saveSelectedCheckoutVoucherCode(promo.code)` + toast konfirmasi) atau **Lepas Voucher** bila sudah terpilih.
    - Untuk promo otomatis (`payment_method` / `delivery_method`): tombol **Belanja Sekarang** → `/menu` (atau `/checkout` jika keranjang sudah berisi item).

### 2. Refactor `frontend/src/views/PromoV2View.vue`
- **Tarik 100% Data dari `v2PromoStorage.ts` & `v2CatalogStorage.ts`:**
  - Tampilkan seluruh promo aktif & belum kedaluwarsa (`isPromoCurrentlyUsable`, kecuali `exit_intent` yang memang khusus modal keluar checkout) dengan filter pill yang sesuai (`Semua`, `Voucher`, `Diskon Bayar`, `Diskon Ongkir`, `Paket Kombo`).
  - Hapus seluruh data mock/kontradiktif: hapus `SANGRAYRASA`, hapus klaim palsu `NGOPIHEMAT = Diskon 40% Kopi Susu Aren` & timer fiktif loop-reset!
  - Badge jumlah promo aktif di header menghitung secara dinamis dari promo aktif aktual.
  - Tampilkan **masa berlaku** (`Berlaku hingga ...` / `Berlaku setiap hari`) dan badge `Bisa Digabung` / `Eksklusif` pada setiap kartu promo.
  - Tap kartu promo membuka `<V2VoucherDetailSheet>`; tombol `Pakai` pada voucher langsung menyimpan via `saveSelectedCheckoutVoucherCode(promo.code)` dan menyinkronkan status tombol (`Dipakai ✓` / `Pakai`).
  - Untuk **Kampanye Banner Spesial**: baca dari `getActiveV2HomeBanners()` (klik banner → `targetPath`, atau `/promo/:slug`).
  - Untuk **Paket Kombo**: tarik dinamis dari produk berkategori/tag kombo atau berdiskon di `v2CatalogStorage.ts` (atau sembunyikan section bila tidak ada produk kombo aktif di katalog — pastikan add-to-cart cek `cartStore.canAddItem()`!).
  - **Hapus Dead Code Loyalty Beans & S&K Poin Sangray Beans** (bentrok dengan mode non-login), serta ganti istilah `transaksi` → `pesanan`.

### 3. Hidupkan `frontend/src/views/PromoDetailV2View.vue` & Sinkronkan `V2HomeBannerCarousel.vue`
- **`V2HomeBannerCarousel.vue`:** Ganti array 3 slide hardcode menjadi membaca `getActiveV2HomeBanners()` dari `v2PromoStorage.ts` (reaktif terhadap event `sangray-v2-promos-updated` & `storage`), dengan fallback aman bila kosong.
- **`PromoDetailV2View.vue`:**
  - Hapus hard-error `"Promo tidak tersedia pada mode frontend-only."`!
  - Cari banner lewat `findV2HomeBannerBySlug(slug)` dari `v2PromoStorage.ts`: bila ditemukan, tampilkan hero banner, deskripsi, kode promo terkait (jika `banner.promoCode` ada, dengan tombol salin & *Pakai Voucher*), serta daftar produk promo/berdiskon dari `v2CatalogStorage.ts` (validasi `canAddItem()`). Bila slug tidak ditemukan, tampilkan empty/not-found state yang rapi.
  - Seragamkan istilah: `'catatan barista...'` → `'catatan dapur...'`, `'transaksi'` → `'pesanan'`.

### 4. Sambungkan Bridge Voucher di `frontend/src/views/CheckoutV2View.vue`
- Saat `CheckoutV2View.vue` mount (dan saat event `sangray-v2-promos-updated`), cek `getSelectedCheckoutVoucherCode()`: bila ada kode voucher terpilih dari halaman Promo dan belum ada voucher yang diterapkan di Checkout, otomatis terapkan kode tersebut ke `applyPromo(...)`! Dan saat user melepas voucher di Checkout, bersihkan `saveSelectedCheckoutVoucherCode(null)`.

## Verifikasi Tahap D2B
- Jalankan `cd frontend && npm run build` (`vue-tsc -b && vite build`) dan pastikan **exit code 0**.
- Pastikan 0 sisa `SANGRAYRASA`, `Sangray Beans`, `catatan barista` pada file yang diubah.
- Perbarui `CHANGELOG.md` di `[Unreleased]` (`Dihapus & Alasan` untuk dead code Loyalty & mock promo, serta `Ditambahkan` / `Diubah`) dan tulis laporan ke `docs/reports/2026-11-21-frontend-stage-d2b-customer-promo-voucher.md`.
