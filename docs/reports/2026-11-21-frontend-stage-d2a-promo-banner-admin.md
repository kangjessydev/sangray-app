# Laporan Pekerjaan `role-frontend`: Tahap D2A — Schema Detail Voucher, Manajemen Banner Beranda, & Proteksi Storage

- **Tanggal:** 2026-11-21
- **Peran:** `role-frontend`
- **Acuan Handoff:** [088a-asisten-to-frontend-stage-d2a-promo-banner-storage-admin.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/handoff/088a-asisten-to-frontend-stage-d2a-promo-banner-storage-admin.md)
- **Status:** Selesai & Terverifikasi (`vue-tsc -b && vite build` exit code `0`)

---

## 1. Ringkasan Perubahan

### A. Fondasi Storage & Kontrak (`v2PromoStorage.ts` & `v2-promo-syntax-contract.md`)
- [v2PromoStorage.ts](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/utils/v2PromoStorage.ts) (`1.032` baris):
  - **Perluasan `V2PromoRule` (L18-L37):** Menambahkan `validUntil?: string | null` (ISO lokal `YYYY-MM-DD`), `terms?: string`, dan `howToUse?: string` serta mengisi nilai realistis pada `DEFAULT_V2_PROMOS` (L111-L212).
  - **Validasi Masa Berlaku (L259-L287 & L583-L611):** Menambahkan `getLocalIsoDateString()`, `normalizeValidUntil()`, `isPromoExpired()`, dan `isPromoCurrentlyUsable()`. Promo dengan `validUntil < today` otomatis dikecualikan dari `evaluateCheckoutPromos()` maupun `simulatePromoMargin()`, dan voucher kedaluwarsa yang diketik pelanggan menghasilkan pesan error eksplisit.
  - **Selected Checkout Voucher Bridge (L8-L9, L249-L257, L490-L520):** Menambahkan `saveSelectedCheckoutVoucherCode()`, `getSelectedCheckoutVoucherCode()`, storage key `sangray_v2_selected_voucher_code`, serta custom event `sangray-v2-promos-updated` untuk meneruskan voucher terpilih ke halaman Checkout pada Tahap D2B.
  - **Manajemen Banner Beranda `V2HomeBanner` (L44-L60, L214-L247, L522-L621):** Menambahkan tipe `V2HomeBanner` & `V2HomeBannerTheme` (`'forest' | 'espresso' | 'sage'`), `DEFAULT_V2_HOME_BANNERS` (3 banner Sangray berute bersih `/promo`, `/menu`, `/preorder`), `loadV2HomeBanners()`, `saveV2HomeBanners()`, `getActiveV2HomeBanners()`, `findV2HomeBannerBySlug()`, `upsertV2HomeBanner()`, `deleteV2HomeBanner()`, `toggleV2HomeBannerActive()`, serta `slugifyBannerText()`.
  - **Proteksi `QuotaExceededError` (L1-L4, L417-L488, L544-L621):** Menggunakan `safeLocalStorageSetItem()` dari `v2OperationalStorage.ts` dan mengembalikan `V2StorageMutationResult<T>` (`{ ok, isQuotaExceeded, data }`) tanpa menelan error secara diam-diam.
- [v2-promo-syntax-contract.md](file:///home/kangjessy/Documents/projects/sangray-app/docs/contract/v2-promo-syntax-contract.md): Memperbarui kontrak baku agar mencerminkan field baru `V2PromoRule`, aturan kedaluwarsa `validUntil < today`, entitas `V2HomeBanner`, bridge voucher terpilih, event `sangray-v2-promos-updated`, dan proteksi `QuotaExceededError`.

### B. Manajemen Promo & Banner di Admin (`AdminPromosV2View.vue` & `AdminBannerManagerSection.vue`)
- [AdminBannerManagerSection.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/components/v2/admin/promos/AdminBannerManagerSection.vue) (baru, `759` baris):
  - Sub-komponen modular berbasis `<V2BottomSheet>` (nol import `vaul-vue` mentah) untuk CRUD Banner Beranda: live preview visual tema (`forest`, `espresso`, `sage`), urutan tampil (`sortOrder` dengan `tabular-nums`), slug otomatis/editable, preset rute tujuan (`/promo`, `/menu`, `/preorder`, `/promo/:slug`), keterkaitan `promoCode` opsional, toggle aktif/nonaktif dengan `aria-label`, konfirmasi hapus, serta toast error jujur bila penyimpanan penuh.
- [AdminPromosV2View.vue](file:///home/kangjessy/Documents/projects/sangray-app/frontend/src/views/AdminPromosV2View.vue) (`1.433` baris):
  - Menambahkan tab switcher **Aturan Promo** vs **Banner Beranda** (L610-L668) dengan tombol header `+ Tambah` / `+ Banner` yang kontekstual.
  - Menambahkan input **Masa Berlaku (`validUntil`)** (dengan tombol cepat *"Jadikan Berlaku Setiap Hari"*), **Syarat & Ketentuan Tambahan (`terms`)**, dan **Cara Pakai (`howToUse`)** pada form promo (L1177-L1234), serta indikator masa berlaku dan badge **Kedaluwarsa** pada kartu promo (L806-L837).
  - Memigrasikan kedua drawer mentah `vaul-vue` di `AdminPromosV2View.vue` ke wrapper standar `<V2BottomSheet>`.
  - **Perbaikan Temuan Audit A3:**
    1. Menangani `result.ok === false` / `result.isQuotaExceeded` pada `handleToggleActive()`, `submitPromoForm()`, dan `confirmDeletePromo()` dengan toast error jujur (tanpa toast sukses palsu).
    2. Menambahkan `aria-label` dinamis pada switch status kartu promo (`Nonaktifkan/Aktifkan promo ...`) dan switch status di form (`Nonaktifkan/Aktifkan status promo`) beserta ring `:focus-visible`.
    3. Memperbaiki `buildDraftPromoRule()` agar input persentase kosong bernilai `0` (tidak dipaksa `1%`) dan membaca ongkir acuan simulator dari `loadDeliveryOperations().cafeCourierFee` (menghapus konstanta hardcode `10000`).
    4. Menyeragamkan istilah `'GoSend'` menjadi `'Estimasi GoSend'` pada `DELIVERY_TARGET_OPTIONS` dan `formatTargetSummary()`.

---

## 2. Verifikasi & Bukti

1. **Type-Check & Production Build (`cd frontend && npm run build`):**
   - `vue-tsc -b && vite build` selesai dengan **exit code `0`** dalam `14.29s`.
   - Output chunk relevan:
     - `dist/assets/v2PromoStorage-zsoAz24c.js` (`13.31 kB` | gzip `4.44 kB`)
     - `dist/assets/AdminPromosV2View-D4cKmwUS.js` (`58.04 kB` | gzip `13.48 kB`)
2. **Audit Grep Kepatuhan:**
   - `grep -nE "vaul-vue|DrawerRoot|SAMPLE_DELIVERY_FEE|'GoSend'" frontend/src/views/AdminPromosV2View.vue frontend/src/components/v2/admin/promos/AdminBannerManagerSection.vue` → **0 hasil** (bersih).
3. **Changelog:**
   - [CHANGELOG.md](file:///home/kangjessy/Documents/projects/sangray-app/CHANGELOG.md) diperbarui di bagian `[Unreleased]`.

---

## 3. Catatan Lanjutan
- Tahap D2B selanjutnya dapat langsung mengonsumsi `getActiveV2HomeBanners()`, `findV2HomeBannerBySlug()`, `saveSelectedCheckoutVoucherCode()`, `getSelectedCheckoutVoucherCode()`, `V2_PROMOS_UPDATED_EVENT`, serta field `validUntil`/`terms`/`howToUse` pada `V2HomeBannerCarousel.vue`, `HomeV2View.vue`, `PromoV2View.vue`, `PromoDetailV2View.vue`, dan `CheckoutV2View.vue`.
